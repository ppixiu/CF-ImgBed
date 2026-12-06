import { nanoid } from 'nanoid';
import type { ImageMetadata, UploadedImageResult } from '~/lib/consts';
import { ALLOWED_MIME_TYPES } from '~/lib/consts';
import {
    buildPublicImageUrl,
    getFileExtension,
    sanitizePathSegment,
} from '~/lib/utils';
import { batchGetKvJson, listAllKvKeys } from './kv';
import { getAppSettings } from './settings';

export interface ProcessedFileResult {
    success: boolean;
    fileName: string;
    data?: UploadedImageResult;
    message?: string;
}

export interface BatchUploadOutcome {
    allSuccess: boolean;
    someSuccess: boolean;
    successfulUploads: ProcessedFileResult[];
    results: ProcessedFileResult[];
    maxFilesPerUpload: number;
}

function buildKvImageMetadataOption(metadata: ImageMetadata): {
    metadata?: ImageMetadata;
} {
    // Cloudflare KV list metadata limit is 1024 bytes; keep a safe margin.
    const serialized = JSON.stringify(metadata);
    if (new TextEncoder().encode(serialized).byteLength <= 900) {
        return { metadata };
    }
    return {};
}

function isValidImageMetadata(value: unknown): value is ImageMetadata {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Partial<ImageMetadata>;
    return (
        typeof candidate.id === 'string' &&
        typeof candidate.r2Key === 'string' &&
        typeof candidate.fileName === 'string' &&
        typeof candidate.uploadedAt === 'string'
    );
}

/**
 * Shared image upload processor used by both Astro actions and the REST `/api/upload` endpoint.
 */
export async function uploadImageFiles(params: {
    files: File[];
    uploadDirectory?: string;
    userId?: string;
    kv: KVNamespace;
    r2: R2Bucket;
    requestUrl: URL;
}): Promise<BatchUploadOutcome> {
    const { files, uploadDirectory, userId, kv, r2, requestUrl } = params;
    const appSettings = await getAppSettings(kv);

    const maxFileSizeBytes = appSettings.uploadMaxFileSizeMb * 1024 * 1024;
    const maxFilesPerUpload = appSettings.uploadMaxFilesPerUpload;
    const saneUploadDir = sanitizePathSegment(uploadDirectory);

    const processedFileResults: ProcessedFileResult[] = [];
    let allSuccess = true;
    let someSuccess = false;

    for (const file of files) {
        if (!(file instanceof File) || file.size === 0) {
            processedFileResults.push({
                success: false,
                fileName: file?.name || 'unknown_file',
                message: '文件为空或无效。',
            });
            allSuccess = false;
            continue;
        }

        if (file.size > maxFileSizeBytes) {
            processedFileResults.push({
                success: false,
                fileName: file.name,
                message: `文件大小超过限制 (${appSettings.uploadMaxFileSizeMb}MB)。`,
            });
            allSuccess = false;
            continue;
        }

        if (!ALLOWED_MIME_TYPES.includes(file.type)) {
            processedFileResults.push({
                success: false,
                fileName: file.name,
                message: `无效的文件类型: ${file.type}。允许的类型: ${ALLOWED_MIME_TYPES.join(', ')}。`,
            });
            allSuccess = false;
            continue;
        }

        try {
            const fileBuffer = await file.arrayBuffer();
            const imageId = nanoid(10);
            const fileExtension = getFileExtension(file.name, file.type);
            const r2ObjectKey = saneUploadDir
                ? `${saneUploadDir}/${imageId}${fileExtension}`
                : `${imageId}${fileExtension}`;

            await r2.put(r2ObjectKey, fileBuffer, {
                httpMetadata: { contentType: file.type },
            });

            const metadata: ImageMetadata = {
                id: imageId,
                r2Key: r2ObjectKey,
                fileName: file.name,
                contentType: file.type,
                size: file.size,
                uploadedAt: new Date().toISOString(),
                userId,
                uploadPath: saneUploadDir || undefined,
            };

            await kv.put(
                `image:${imageId}`,
                JSON.stringify(metadata),
                buildKvImageMetadataOption(metadata),
            );

            const publicUrl = buildPublicImageUrl(
                appSettings.siteDomain,
                requestUrl.origin,
                appSettings.customImagePrefix,
                imageId,
                fileExtension,
            );

            processedFileResults.push({
                success: true,
                fileName: file.name,
                data: { ...metadata, url: publicUrl },
            });
            someSuccess = true;
        } catch (e: any) {
            console.error(`Failed to upload ${file.name}:`, e);
            processedFileResults.push({
                success: false,
                fileName: file.name,
                message: e?.message || '未知错误',
            });
            allSuccess = false;
        }
    }

    const successfulUploads = processedFileResults.filter((r) => r.success);
    return {
        allSuccess,
        someSuccess,
        successfulUploads,
        results: processedFileResults,
        maxFilesPerUpload,
    };
}

/**
 * Lists images and immediate subdirectories for a given path.
 * Uses KV list metadata directly when present, and falls back to concurrent
 * batched `kv.get` calls for legacy records without list metadata.
 */
export async function listDirectoryContents(
    kv: KVNamespace,
    requestedPath: string = '',
) {
    const currentPathNormalized = sanitizePathSegment(requestedPath);
    const allKeys = await listAllKvKeys<ImageMetadata>(kv, 'image:');

    const allImages: ImageMetadata[] = [];
    const legacyKeysToFetch: string[] = [];

    for (const key of allKeys) {
        if (isValidImageMetadata(key.metadata)) {
            allImages.push(key.metadata);
        } else {
            legacyKeysToFetch.push(key.name);
        }
    }

    if (legacyKeysToFetch.length > 0) {
        const fetchedLegacy = await batchGetKvJson<ImageMetadata>(
            kv,
            legacyKeysToFetch,
        );
        for (const item of fetchedLegacy) {
            if (isValidImageMetadata(item.value)) {
                allImages.push(item.value);
            }
        }
    }

    const itemsInDirectory: ImageMetadata[] = [];
    const subdirectories = new Set<string>();

    for (const image of allImages) {
        const imageNormalizedUploadPath = sanitizePathSegment(
            image.uploadPath || '',
        );

        if (currentPathNormalized === '') {
            if (imageNormalizedUploadPath === '') {
                itemsInDirectory.push(image);
            } else {
                subdirectories.add(imageNormalizedUploadPath.split('/')[0]);
            }
        } else if (imageNormalizedUploadPath === currentPathNormalized) {
            itemsInDirectory.push(image);
        } else if (
            imageNormalizedUploadPath.startsWith(`${currentPathNormalized}/`)
        ) {
            const relativePath = imageNormalizedUploadPath.substring(
                currentPathNormalized.length + 1,
            );
            subdirectories.add(relativePath.split('/')[0]);
        }
    }

    itemsInDirectory.sort(
        (a, b) =>
            new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
    );

    const currentDirectoryTotalSize = itemsInDirectory.reduce(
        (sum, img) => sum + (img.size || 0),
        0,
    );

    return {
        path: currentPathNormalized,
        images: itemsInDirectory,
        directories: Array.from(subdirectories).sort(),
        currentDirectoryTotalSize,
    };
}

export async function deleteImages(
    kv: KVNamespace,
    r2: R2Bucket,
    imageIds: string[],
) {
    const results = {
        deleted: [] as string[],
        failed: [] as { id: string; reason: string }[],
    };

    for (const imageId of imageIds) {
        const metadataKey = `image:${imageId}`;
        try {
            const metadataString = await kv.get(metadataKey, 'text');
            if (!metadataString) {
                results.failed.push({
                    id: imageId,
                    reason: 'Image metadata not found in KV.',
                });
                continue;
            }
            const metadata = JSON.parse(metadataString) as ImageMetadata;
            await r2.delete(metadata.r2Key);
            await kv.delete(metadataKey);
            results.deleted.push(imageId);
        } catch (e: any) {
            results.failed.push({
                id: imageId,
                reason: e?.message || 'Unknown error during deletion',
            });
        }
    }

    return results;
}

export async function moveImages(
    kv: KVNamespace,
    r2: R2Bucket,
    imageIds: string[],
    targetDirectory: string,
) {
    const normalizedTargetDir = sanitizePathSegment(targetDirectory);
    const results = {
        moved: [] as { id: string; newR2Key: string }[],
        failed: [] as { id: string; reason: string }[],
    };

    for (const imageId of imageIds) {
        const metadataKey = `image:${imageId}`;
        try {
            const metadataString = await kv.get(metadataKey, 'text');
            if (!metadataString) {
                results.failed.push({
                    id: imageId,
                    reason: 'Image metadata not found in KV.',
                });
                continue;
            }
            const metadata = JSON.parse(metadataString) as ImageMetadata;
            const currentImageDir = sanitizePathSegment(
                metadata.uploadPath || '',
            );
            if (currentImageDir === normalizedTargetDir) continue;

            const oldR2Key = metadata.r2Key;
            const fileExtension = getFileExtension(
                metadata.fileName,
                metadata.contentType,
            );
            const newR2ObjectKey = normalizedTargetDir
                ? `${normalizedTargetDir}/${imageId}${fileExtension}`
                : `${imageId}${fileExtension}`;

            const r2Object = await r2.get(oldR2Key);
            if (!r2Object) {
                results.failed.push({
                    id: imageId,
                    reason: `R2 object not found at ${oldR2Key}.`,
                });
                await kv.delete(metadataKey);
                continue;
            }

            const objectBodyArrayBuffer = await r2Object.arrayBuffer();
            await r2.put(newR2ObjectKey, objectBodyArrayBuffer, {
                httpMetadata: r2Object.httpMetadata,
                customMetadata: r2Object.customMetadata,
            });

            const updatedMetadata: ImageMetadata = {
                ...metadata,
                r2Key: newR2ObjectKey,
                uploadPath: normalizedTargetDir || undefined,
            };

            await kv.put(
                metadataKey,
                JSON.stringify(updatedMetadata),
                buildKvImageMetadataOption(updatedMetadata),
            );
            await r2.delete(oldR2Key);
            results.moved.push({
                id: imageId,
                newR2Key: newR2ObjectKey,
            });
        } catch (e: any) {
            results.failed.push({
                id: imageId,
                reason: e?.message || 'Unknown error during move',
            });
        }
    }

    return results;
}
