import { defineAction, ActionError } from 'astro:actions';
import { z } from 'astro:schema';
import { nanoid } from 'nanoid';
import { SESSION_DURATION_SECONDS } from '~/lib/consts';
import {
    clearSessionCookie,
    getSessionCookieName,
    requireKv,
    setSessionCookie,
    timingSafeEqualString,
} from '~/services/auth';

export const user = {
    login: defineAction({
        accept: 'form',
        input: z.object({
            username: z.string().min(3, {
                message: 'Username must be at least 3 characters long',
            }),
            password: z.string().min(6, {
                message: 'Password must be at least 6 characters long',
            }),
        }),
        handler: async ({ username, password }, context) => {
            const { locals, cookies, request } = context;
            const { AUTH_USERNAME, AUTH_PASSWORD } = locals.runtime.env;
            const kv = requireKv(locals);

            if (!AUTH_USERNAME || !AUTH_PASSWORD) {
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message:
                        'Server setup issue: Authentication credentials not configured.',
                });
            }

            const [usernameValid, passwordValid] = await Promise.all([
                timingSafeEqualString(username, AUTH_USERNAME),
                timingSafeEqualString(password, AUTH_PASSWORD),
            ]);

            if (!usernameValid || !passwordValid) {
                throw new ActionError({
                    code: 'UNAUTHORIZED',
                    message: 'Invalid username or password.',
                });
            }

            const sessionId = nanoid(32);
            const sessionData = { userId: 'admin_user_01', username };

            try {
                await kv.put(
                    `session:${sessionId}`,
                    JSON.stringify(sessionData),
                    { expirationTtl: SESSION_DURATION_SECONDS },
                );
                setSessionCookie(
                    cookies,
                    sessionId,
                    new URL(request.url),
                    SESSION_DURATION_SECONDS,
                );

                return { success: true, redirectTo: '/admin' };
            } catch (e: any) {
                console.error('Error creating session or storing in KV:', e);
                throw new ActionError({
                    code: 'INTERNAL_SERVER_ERROR',
                    message: e.message || 'Failed to create session.',
                });
            }
        },
    }),

    logout: defineAction({
        accept: 'json',
        handler: async (_, { locals, cookies, request }) => {
            const { IMGBED_KV } = locals.runtime.env;
            const requestUrl = new URL(request.url);
            const cookieName = getSessionCookieName(requestUrl);
            const sessionId = cookies.get(cookieName)?.value;

            if (sessionId && IMGBED_KV) {
                try {
                    await IMGBED_KV.delete(`session:${sessionId}`);
                } catch (e) {
                    console.error(
                        `Action: Error deleting session ${sessionId} from KV:`,
                        e,
                    );
                }
            }

            clearSessionCookie(cookies, requestUrl);
            return { success: true, redirectTo: '/login' };
        },
    }),
};
