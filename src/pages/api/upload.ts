import type { APIRoute } from 'astro';
import { getExtensionFromMimeType, sanitizePathSegment } from '~/lib/utils';
import { extractApiKeyFromRequest, verifyApiKey } from '~/services/auth';
import { uploadImageFiles } from '~/services/image';
import { getAppSettings } from '~/services/settings';

function jsonResponse(body: Record<string, unknown>, status: number): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

async function parseMultipartUpload(
    request: Request,
): Promise<{ files: File[]; uploadDirectory: string }> {
    const formData = await request.formData();
    const rawUploadDir = (formData.get('uploadDirectory') as string) || '';
    const files = Array.from(formData.entries())
        .filter(([, value]) => value instanceof File && value.size > 0)
        .map(([, file]) => file as File);

    return {
        files,
        uploadDirectory: sanitizePathSegment(rawUploadDir),
    };
}

async function parseJsonPicGoUpload(
    request: Request,
): Promise<{ files: File[]; uploadDirectory: string }> {
    const jsonData = (await request.json()) as Record<string, any>;
    const files: File[] = [];

    if (Array.isArray(jsonData.list)) {
        for (const item of jsonData.list) {
            if (typeof item !== 'string' || !item.startsWith('data:')) {
                continue;
            }
            try {
                const matches = item.match(/^data:([^;]+);base64,(.+)$/);
                if (!matches || matches.length !== 3) continue;

                const mimeType = matches[1];
                const binaryData = atob(matches[2]);
                const buffer = new Uint8Array(binaryData.length);
                for (let i = 0; i < binaryData.length; i++) {
                    buffer[i] = binaryData.charCodeAt(i);
                }

                const extension = getExtensionFromMimeType(mimeType);
                files.push(
                    new File([buffer], `image${extension}`, {
                        type: mimeType,
                    }),
                );
            } catch (e) {
                console.error('处理 base64 图片数据失败:', e);
            }
        }
    }

    const rawUploadDir =
        (jsonData.uploadDirectory as string) ||
        (jsonData.directory as string) ||
        '';

    return {
        files,
        uploadDirectory: sanitizePathSegment(rawUploadDir),
    };
}

async function parseBinaryUpload(
    request: Request,
    contentType: string,
): Promise<{ files: File[]; uploadDirectory: string }> {
    const files: File[] = [];
    let uploadDirectory = '';

    try {
        const buffer = await request.arrayBuffer();
        if (buffer.byteLength > 0) {
            const fileType = contentType || 'application/octet-stream';
            const extension = getExtensionFromMimeType(fileType);
            const searchParams = new URL(request.url).searchParams;
            const fileName =
                searchParams.get('filename') || `image${extension}`;

            files.push(new File([buffer], fileName, { type: fileType }));
            uploadDirectory = sanitizePathSegment(
                searchParams.get('directory') || '',
            );
        }
    } catch (e) {
        console.error('处理二进制数据失败:', e);
    }

    return { files, uploadDirectory };
}

export const POST: APIRoute = async ({
    request,
    locals,
}): Promise<Response> => {
    const { IMGBED_R2, IMGBED_KV } = locals.runtime.env;

    if (!IMGBED_R2 || !IMGBED_KV) {
        return jsonResponse(
            { success: false, message: '服务器配置错误: 存储未配置' },
            500,
        );
    }

    const apiKeyDetails = await verifyApiKey(
        extractApiKeyFromRequest(request),
        IMGBED_KV,
        locals.runtime.ctx,
    );
    if (!apiKeyDetails) {
        return jsonResponse(
            { success: false, message: '未授权: 无效的 API Key' },
            401,
        );
    }

    try {
        const appSettings = await getAppSettings(IMGBED_KV);
        const contentType = request.headers.get('Content-Type') || '';

        const { files: filesToProcess, uploadDirectory } = contentType.includes(
            'multipart/form-data',
        )
            ? await parseMultipartUpload(request)
            : contentType.includes('application/json')
              ? await parseJsonPicGoUpload(request)
              : await parseBinaryUpload(request, contentType);

        if (filesToProcess.length === 0) {
            return jsonResponse(
                { success: false, message: '没有上传文件或文件格式错误' },
                400,
            );
        }

        if (filesToProcess.length > appSettings.uploadMaxFilesPerUpload) {
            return jsonResponse(
                {
                    success: false,
                    message: `文件过多，每次最多上传 ${appSettings.uploadMaxFilesPerUpload} 个文件`,
                },
                400,
            );
        }

        const outcome = await uploadImageFiles({
            files: filesToProcess,
            uploadDirectory,
            userId: apiKeyDetails.userId,
            kv: IMGBED_KV,
            r2: IMGBED_R2,
            requestUrl: new URL(request.url),
        });

        if (!outcome.someSuccess) {
            return jsonResponse(
                {
                    success: false,
                    message: '所有文件上传失败',
                    results: outcome.results,
                },
                500,
            );
        }

        return jsonResponse(
            {
                success: outcome.allSuccess,
                message: outcome.allSuccess
                    ? `成功上传 ${outcome.successfulUploads.length} 个文件`
                    : `部分文件上传成功 (${outcome.successfulUploads.length}/${filesToProcess.length})`,
                data: outcome.successfulUploads.map((r) => r.data),
                results: outcome.results,
            },
            200,
        );
    } catch (error: any) {
        console.error('API 上传处理错误:', error);
        return jsonResponse(
            {
                success: false,
                message: `服务器错误: ${error?.message || '未知错误'}`,
            },
            500,
        );
    }
};
