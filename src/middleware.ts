import { defineMiddleware } from 'astro:middleware';
import { getSessionCookieName, getSessionUser } from '~/services/auth';

const PROTECTED_ROUTES = ['/admin'];

export const onRequest = defineMiddleware(async (context, next) => {
    const { locals, cookies, redirect, url } = context;
    const { IMGBED_KV } = locals.runtime.env;

    const cookieName = getSessionCookieName(url);
    const sessionIdFromCookie = cookies.get(cookieName)?.value;

    let user = null;
    if (sessionIdFromCookie && IMGBED_KV) {
        user = await getSessionUser(sessionIdFromCookie, IMGBED_KV);
    } else if (sessionIdFromCookie && !IMGBED_KV) {
        console.error(
            '[Middleware] IMGBED_KV not available, cannot validate session.',
        );
    }

    locals.user = user;

    const currentPath = url.pathname;
    if (currentPath.startsWith('/_actions')) {
        return next();
    }

    const isProtectedRoute = PROTECTED_ROUTES.some((route) =>
        currentPath.startsWith(route),
    );

    if (isProtectedRoute && !user) {
        return redirect('/login', 302);
    }

    if (user && currentPath === '/login') {
        return redirect('/admin', 302);
    }

    return next();
});
