import type { AstroCookies } from 'astro';
import { ActionError } from 'astro:actions';
import type { ApiKeyRecord } from '~/lib/consts';
import { SESSION_DURATION_SECONDS } from '~/lib/consts';
import { simpleHash } from '~/lib/utils';

export interface SessionUser {
    userId: string;
    username: string;
}

export function getSessionCookieName(requestUrl: URL): string {
    return requestUrl.protocol === 'https:' ? '__Secure-sid' : 'sid';
}

export async function getSessionUser(
    sessionId: string,
    kv: KVNamespace,
): Promise<SessionUser | null> {
    if (!sessionId) return null;
    try {
        const sessionDataString = await kv.get(`session:${sessionId}`, 'text');
        if (!sessionDataString) return null;
        return JSON.parse(sessionDataString) as SessionUser;
    } catch (e) {
        console.error('Error retrieving session from KV:', e);
        return null;
    }
}

export function setSessionCookie(
    cookies: AstroCookies,
    sessionId: string,
    requestUrl: URL,
    maxAgeSeconds: number = SESSION_DURATION_SECONDS,
): void {
    const isSecureContext = requestUrl.protocol === 'https:';
    const cookieName = getSessionCookieName(requestUrl);
    cookies.set(cookieName, sessionId, {
        path: '/',
        httpOnly: true,
        secure: isSecureContext,
        sameSite: 'lax',
        maxAge: maxAgeSeconds,
    });
}

export function clearSessionCookie(
    cookies: AstroCookies,
    requestUrl: URL,
): void {
    const isSecureContext = requestUrl.protocol === 'https:';
    const cookieName = getSessionCookieName(requestUrl);
    cookies.set(cookieName, '', {
        path: '/',
        httpOnly: true,
        secure: isSecureContext,
        sameSite: 'lax',
        expires: new Date(0),
    });
}

/**
 * Constant-time string comparison via SHA-256 digest XOR to avoid timing leaks
 * across arbitrary string lengths.
 */
export async function timingSafeEqualString(
    a: string,
    b: string,
): Promise<boolean> {
    const encoder = new TextEncoder();
    const [hashA, hashB] = await Promise.all([
        crypto.subtle.digest('SHA-256', encoder.encode(a)),
        crypto.subtle.digest('SHA-256', encoder.encode(b)),
    ]);
    const bytesA = new Uint8Array(hashA);
    const bytesB = new Uint8Array(hashB);
    let diff = 0;
    for (let i = 0; i < bytesA.length; i++) {
        diff |= bytesA[i] ^ bytesB[i];
    }
    return diff === 0;
}

export function requireUser(locals: App.Locals): SessionUser {
    if (!locals.user) {
        throw new ActionError({
            code: 'UNAUTHORIZED',
            message: 'Unauthorized',
        });
    }
    return locals.user;
}

export function requireKv(locals: App.Locals): KVNamespace {
    const kv = locals.runtime.env.IMGBED_KV;
    if (!kv) {
        throw new ActionError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Server configuration error: KV Namespace not found.',
        });
    }
    return kv;
}

export function requireStorage(locals: App.Locals): {
    kv: KVNamespace;
    r2: R2Bucket;
} {
    const { IMGBED_KV, IMGBED_R2 } = locals.runtime.env;
    if (!IMGBED_KV || !IMGBED_R2) {
        throw new ActionError({
            code: 'INTERNAL_SERVER_ERROR',
            message:
                'Server configuration error: KV or R2 Namespace not found.',
        });
    }
    return { kv: IMGBED_KV, r2: IMGBED_R2 };
}

export function extractApiKeyFromRequest(request: Request): string | null {
    const xApiKey = request.headers.get('X-API-Key');
    if (xApiKey) return xApiKey.trim();

    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    return null;
}

/**
 * Validates an API key against KV storage and asynchronously updates lastUsedAt
 * while preserving KV list metadata.
 */
export async function verifyApiKey(
    apiKeyFromHeader: string | null,
    kv: KVNamespace,
    ctx?: ExecutionContext,
): Promise<false | Pick<ApiKeyRecord, 'userId' | 'id'>> {
    if (!apiKeyFromHeader) {
        return false;
    }
    const parts = apiKeyFromHeader.split('_');
    if (parts.length !== 4 || parts[0] !== 'imgbed' || parts[1] !== 'sk') {
        console.warn('无效的 API key 格式');
        return false;
    }
    const publicIdPart = parts[2];
    const recordId = await kv.get(`apikey_public_id:${publicIdPart}`, 'text');
    if (!recordId) {
        console.warn(`未找到 API key 记录: ${publicIdPart}`);
        return false;
    }

    const recordString = await kv.get(`apikey_record:${recordId}`, 'text');
    if (!recordString) {
        console.warn(`未找到 API key 记录 (inconsistent state): ${recordId}`);
        return false;
    }

    try {
        const record = JSON.parse(recordString) as ApiKeyRecord;
        const hashedApiKeyFromHeader = await simpleHash(apiKeyFromHeader);
        const hashMatches = await timingSafeEqualString(
            record.hashedKey,
            hashedApiKeyFromHeader,
        );

        if (record.status === 'active' && hashMatches) {
            if (record.permissions.includes('upload')) {
                const updatedRecord: ApiKeyRecord = {
                    ...record,
                    lastUsedAt: new Date().toISOString(),
                };
                const updatePromise = kv
                    .put(
                        `apikey_record:${recordId}`,
                        JSON.stringify(updatedRecord),
                        {
                            metadata: {
                                status: updatedRecord.status,
                                userId: updatedRecord.userId,
                            },
                        },
                    )
                    .catch((err) =>
                        console.error(
                            `更新 API key 最后使用时间失败 ${recordId}:`,
                            err,
                        ),
                    );
                if (ctx) {
                    ctx.waitUntil(updatePromise);
                }
                return { userId: record.userId, id: record.id };
            } else {
                console.warn(`API key ${recordId} 没有上传权限`);
            }
        } else {
            if (record.status !== 'active') {
                console.warn(
                    `API key ${recordId} 不是激活状态 (status: ${record.status})`,
                );
            }
            if (!hashMatches) {
                console.warn(`API key ${recordId} 哈希不匹配`);
            }
        }
    } catch (e) {
        console.error(`解析 API key 记录错误 ${recordId}:`, e);
    }
    return false;
}
