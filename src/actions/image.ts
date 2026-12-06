import { defineAction, ActionError } from 'astro:actions';
import { z } from 'astro:schema';
import type { ApiKeyRecord } from '~/lib/consts';
import {
    extractApiKeyFromRequest,
    requireKv,
    requireStorage,
    requireUser,
    verifyApiKey,
} from '~/services/auth';
import {
    deleteImages,
    listDirectoryContents,
    moveImages,
    uploadImageFiles,
} from '~/services/image';
import { getAppSettings } from '~/services/settings';

export const image = {
    upload: defineAction({
        accept: 'form',
        input: z.object({
            uploadDirectory: z.string().optional(),
        }),
        handler: async (input, context) => {
            const { locals, request } = context;
            const { kv, r2 } = requireStorage(locals);
            const user = locals.user;

            let apiKeyDetails: false | Pick<ApiKeyRecord, 'userId' | 'id'> =
                false;
            if (!user) {
                apiKeyDetails = await verifyApiKey(
                    extractApiKeyFromRequest(request),
                    kv,
                    locals.runtime.ctx,
                );
                if (!apiKeyDetails) {
                    throw new ActionError({
                        code: 'UNAUTHORIZED',
                        message: 'Unauthorized',
                    });
                }
            }

            const appSettings = await getAppSettings(kv);
            const formData = await request.formData();
            const filesToProcess = formData
                .getAll('files')
                .filter((f): f is File => f instanceof File);

            if (filesToProcess.length === 0) {
                throw new ActionError({
                    code: 'BAD_REQUEST',
                    message: 'No files uploaded or files key is missing.',
                });
            }

            if (filesToProcess.length > appSettings.uploadMaxFilesPerUpload) {
                throw new ActionError({
                    code: 'BAD_REQUEST',
                    message: `Too many files. Maximum ${appSettings.uploadMaxFilesPerUpload} files allowed per upload.`,
                });
            }

            const outcome = await uploadImageFiles({
                files: filesToProcess,
                uploadDirectory: input.uploadDirectory,
                userId:
                    user?.userId ||
                    (apiKeyDetails ? apiKeyDetails.userId : undefined),
                kv,
                r2,
                requestUrl: new URL(request.url),
            });

            if (!outcome.someSuccess) {
                const firstFailure = outcome.results.find((r) => !r.success);
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: firstFailure?.message
                        ? `All files failed to upload: ${firstFailure.message}`
                        : 'All files failed to upload.',
                });
            }

            return {
                success: outcome.allSuccess,
                message: outcome.allSuccess
                    ? `Successfully uploaded ${outcome.successfulUploads.length} files.`
                    : `Partially completed: ${outcome.successfulUploads.length} of ${filesToProcess.length} files uploaded.`,
                results: outcome.results,
            };
        },
    }),

    listDirectoryContents: defineAction({
        input: z.object({ path: z.string().optional() }),
        handler: async ({ path: requestedPath = '' }, { locals }) => {
            requireUser(locals);
            const kv = requireKv(locals);
            try {
                return await listDirectoryContents(kv, requestedPath);
            } catch (e: any) {
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to retrieve directory contents: ${e.message || e}`,
                });
            }
        },
    }),

    deleteImagesAction: defineAction({
        input: z.object({ imageIds: z.array(z.string()) }),
        handler: async ({ imageIds }, { locals }) => {
            requireUser(locals);
            const { kv, r2 } = requireStorage(locals);

            if (!imageIds || imageIds.length === 0) {
                return {
                    message: 'No image IDs provided to delete.',
                    results: { deleted: [], failed: [] },
                };
            }

            const results = await deleteImages(kv, r2, imageIds);

            if (results.failed.length > 0 && results.deleted.length === 0) {
                const failureReasons = results.failed
                    .map((f) => `${f.id}: ${f.reason}`)
                    .join('; ');
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to delete any of the specified images. Errors: ${failureReasons}`,
                });
            }

            return { message: 'Image deletion process completed.', results };
        },
    }),

    moveImagesAction: defineAction({
        input: z.object({
            imageIds: z.array(z.string()),
            targetDirectory: z.string(),
        }),
        handler: async ({ imageIds, targetDirectory }, { locals }) => {
            requireUser(locals);
            const { kv, r2 } = requireStorage(locals);

            if (!imageIds || imageIds.length === 0) {
                return {
                    message: 'No image IDs provided to move.',
                    results: { moved: [], failed: [] },
                };
            }

            const results = await moveImages(kv, r2, imageIds, targetDirectory);

            if (results.failed.length > 0 && results.moved.length === 0) {
                const failureReasons = results.failed
                    .map((f) => `${f.id}: ${f.reason}`)
                    .join('; ');
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to move any of the specified images. Errors: ${failureReasons}`,
                });
            }

            return { message: 'Image move process completed.', results };
        },
    }),
};
