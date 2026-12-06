import { defineAction, ActionError } from 'astro:actions';
import { z } from 'astro:schema';
import { customAlphabet } from 'nanoid';

import type { ApiKeyListMetadata, ApiKeyRecord } from '~/lib/consts';
import { simpleHash } from '~/lib/utils';
import { requireKv, requireUser } from '~/services/auth';
import { batchGetKvJson, listAllKvKeys } from '~/services/kv';
import { getAppSettings, updateAppSettings } from '~/services/settings';

const API_KEY_ALPHABET =
    '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const generateSecureId = customAlphabet(API_KEY_ALPHABET);

export const admin = {
    getDashboardStats: defineAction({
        handler: async (_, { locals }) => {
            requireUser(locals);
            const kv = requireKv(locals);
            try {
                const [imageKeys, apiKeyKeys] = await Promise.all([
                    listAllKvKeys(kv, 'image:'),
                    listAllKvKeys<ApiKeyListMetadata>(kv, 'apikey_record:'),
                ]);

                let activeApiKeyCount = 0;
                const keysWithoutMetadata: string[] = [];

                for (const key of apiKeyKeys) {
                    if (
                        key.metadata &&
                        typeof key.metadata.status === 'string'
                    ) {
                        if (key.metadata.status === 'active') {
                            activeApiKeyCount++;
                        }
                    } else {
                        keysWithoutMetadata.push(key.name);
                    }
                }

                // Fallback for legacy API key records whose metadata was cleared on previous updates
                if (keysWithoutMetadata.length > 0) {
                    const legacyRecords = await batchGetKvJson<ApiKeyRecord>(
                        kv,
                        keysWithoutMetadata,
                    );
                    for (const item of legacyRecords) {
                        if (item.value?.status === 'active') {
                            activeApiKeyCount++;
                        }
                    }
                }

                return {
                    totalImageCount: imageKeys.length,
                    activeApiKeyCount,
                };
            } catch (e: any) {
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to retrieve dashboard statistics: ${e.message || e}`,
                });
            }
        },
    }),

    listApiKeys: defineAction({
        handler: async (_, { locals }) => {
            const user = requireUser(locals);
            const kv = requireKv(locals);
            try {
                const allKeys = await listAllKvKeys<ApiKeyListMetadata>(
                    kv,
                    'apikey_record:',
                );
                const candidateNames = allKeys
                    .filter((k) => {
                        if (!k.metadata) return true;
                        if (
                            k.metadata.status &&
                            k.metadata.status !== 'active'
                        ) {
                            return false;
                        }
                        if (
                            k.metadata.userId &&
                            k.metadata.userId !== user.userId
                        ) {
                            return false;
                        }
                        return true;
                    })
                    .map((k) => k.name);

                const fetched = await batchGetKvJson<ApiKeyRecord>(
                    kv,
                    candidateNames,
                );

                const userApiKeys: Partial<ApiKeyRecord>[] = [];
                for (const { value: record } of fetched) {
                    if (
                        record &&
                        record.userId === user.userId &&
                        record.status === 'active'
                    ) {
                        userApiKeys.push({
                            id: record.id,
                            name: record.name,
                            key: record.key,
                            createdAt: record.createdAt,
                            lastUsedAt: record.lastUsedAt,
                            permissions: record.permissions,
                        });
                    }
                }
                return userApiKeys;
            } catch (e: any) {
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to retrieve API keys: ${e.message || e}`,
                });
            }
        },
    }),

    createApiKey: defineAction({
        input: z.object({
            name: z.string().optional(),
            permissions: z.array(z.string()).optional(),
        }),
        handler: async (input, { locals }) => {
            const user = requireUser(locals);
            const kv = requireKv(locals);

            const keyName =
                input.name?.trim() || `API Key ${generateSecureId(5)}`;
            const permissions = input.permissions || ['upload'];
            const keyId = generateSecureId(16);
            const publicIdPart = generateSecureId(12);
            const secretKeyPart = generateSecureId(32);
            const fullApiKey = `imgbed_sk_${publicIdPart}_${secretKeyPart}`;
            const hashedFullApiKey = await simpleHash(fullApiKey);

            const newApiKeyRecord: ApiKeyRecord = {
                id: keyId,
                name: keyName,
                userId: user.userId,
                key: fullApiKey,
                hashedKey: hashedFullApiKey,
                createdAt: new Date().toISOString(),
                permissions,
                status: 'active',
            };

            try {
                await kv.put(
                    `apikey_record:${keyId}`,
                    JSON.stringify(newApiKeyRecord),
                    {
                        metadata: {
                            status: newApiKeyRecord.status,
                            userId: newApiKeyRecord.userId,
                        },
                    },
                );
                await kv.put(`apikey_public_id:${publicIdPart}`, keyId);
                return {
                    message:
                        'API Key generated successfully. Store it securely.',
                    apiKey: fullApiKey,
                    record: {
                        id: newApiKeyRecord.id,
                        name: newApiKeyRecord.name,
                        key: newApiKeyRecord.key,
                        createdAt: newApiKeyRecord.createdAt,
                        permissions: newApiKeyRecord.permissions,
                        status: newApiKeyRecord.status,
                    },
                };
            } catch (e: any) {
                try {
                    await kv.delete(`apikey_record:${keyId}`);
                    await kv.delete(`apikey_public_id:${publicIdPart}`);
                } catch (cleanupError) {
                    console.error(
                        'Failed to cleanup API key artifacts after an error:',
                        cleanupError,
                    );
                }
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to generate API key: ${e.message || e}`,
                });
            }
        },
    }),

    revokeApiKey: defineAction({
        input: z.object({ keyId: z.string().min(1, 'Missing keyId') }),
        handler: async ({ keyId }, { locals }) => {
            const user = requireUser(locals);
            const kv = requireKv(locals);
            try {
                const recordKey = `apikey_record:${keyId}`;
                const recordString = await kv.get(recordKey, 'text');
                if (!recordString) {
                    throw new ActionError({
                        code: 'NOT_FOUND',
                        message: 'API Key not found',
                    });
                }

                const record = JSON.parse(recordString) as ApiKeyRecord;
                if (record.userId !== user.userId) {
                    throw new ActionError({
                        code: 'FORBIDDEN',
                        message: 'Forbidden',
                    });
                }

                const prefixParts = record.key.split('_');
                const publicIdPartToDelete =
                    prefixParts.length === 4 &&
                    prefixParts[0] === 'imgbed' &&
                    prefixParts[1] === 'sk'
                        ? prefixParts[2]
                        : null;

                await kv.delete(recordKey);
                if (publicIdPartToDelete) {
                    await kv.delete(`apikey_public_id:${publicIdPartToDelete}`);
                }

                return { message: 'API Key deleted successfully' };
            } catch (e: any) {
                if (e instanceof ActionError) throw e;
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to delete API key: ${e.message || e}`,
                });
            }
        },
    }),

    getAppSettings: defineAction({
        handler: async (_, { locals }) => {
            requireUser(locals);
            const kv = requireKv(locals);
            try {
                return await getAppSettings(kv);
            } catch (e: any) {
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to retrieve settings: ${e.message || e}`,
                });
            }
        },
    }),

    updateAppSettings: defineAction({
        input: z
            .object({
                defaultCopyFormat: z.string().optional(),
                customImagePrefix: z.string().optional(),
                enableHotlinkProtection: z.boolean().optional(),
                allowedDomains: z.array(z.string()).optional(),
                siteDomain: z.string().optional(),
                convertToWebP: z.boolean().optional(),
                uploadMaxFileSizeMb: z.number().int().min(1).optional(),
                uploadMaxFilesPerUpload: z.number().int().min(1).optional(),
            })
            .partial(),
        handler: async (newSettingsToUpdate, { locals }) => {
            requireUser(locals);
            const kv = requireKv(locals);
            try {
                await updateAppSettings(kv, newSettingsToUpdate);
                return { message: 'Settings updated successfully' };
            } catch (e: any) {
                if (e instanceof ActionError) throw e;
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: `Failed to update settings: ${e.message || e}`,
                });
            }
        },
    }),
};
