import type { APIRoute } from 'astro';
import type { ImageMetadata } from '~/lib/consts';
import { isHotlinkAllowed, resolveImageSlug } from '~/services/hotlink';
import { getAppSettings } from '~/services/settings';

export const prerender = false;

const IGNORED_SLUGS = ['favicon.png', 'favicon.svg', 'robots.txt'];

export const GET: APIRoute = async ({
    params,
    locals,
    request,
}): Promise<Response> => {
    const slug = params.slug;
    if (!slug) {
        return new Response('Not found', { status: 404 });
    }

    if (
        slug.startsWith('.') ||
        IGNORED_SLUGS.some((prefix) => slug.startsWith(prefix))
    ) {
        return new Response('Not found', { status: 404 });
    }

    const { IMGBED_KV, IMGBED_R2 } = locals.runtime.env;
    if (!IMGBED_KV || !IMGBED_R2) {
        console.error('KV or R2 not configured for image serving.');
        return new Response('Server configuration error', { status: 500 });
    }

    // 1. Load consolidated settings (cached in KV edge cache, with legacy fallback)
    const appSettings = await getAppSettings(IMGBED_KV);

    // 2. Validate prefix and extract imageId
    const slugResolution = resolveImageSlug(
        slug,
        appSettings.customImagePrefix,
    );
    if (!slugResolution.ok) {
        console.warn(`Access denied (${slugResolution.reason}). Slug: ${slug}`);
        return new Response(slugResolution.reason, { status: 404 });
    }
    const { imageId } = slugResolution.data;

    // 3. Hotlink protection check before touching image metadata / R2
    if (!isHotlinkAllowed(request, appSettings)) {
        console.warn(
            `Slug Route: Hotlink attempt blocked for imageId ${imageId} from referer: ${request.headers.get('Referer')}`,
        );
        return new Response('Hotlinking not allowed', { status: 403 });
    }

    // 4. Fetch ImageMetadata from KV
    const metadataString = await IMGBED_KV.get(`image:${imageId}`, 'text');
    if (!metadataString) {
        console.warn(
            `Image metadata not found for imageId: ${imageId} (slug: ${slug})`,
        );
        return new Response('Image metadata not found', { status: 404 });
    }

    let metadata: ImageMetadata;
    try {
        metadata = JSON.parse(metadataString) as ImageMetadata;
        if (!metadata.r2Key || !metadata.contentType || !metadata.fileName) {
            throw new Error(
                'Essential metadata fields (r2Key, contentType, fileName) are missing.',
            );
        }
    } catch (e: any) {
        console.error(
            `Slug Route: Error parsing metadata for imageId ${imageId}:`,
            e.message,
        );
        return new Response('Error retrieving image details', { status: 500 });
    }

    // 5. Check Cloudflare Cache API
    const requestUrl = new URL(request.url);
    const cacheKeyString = new URL(
        `/r2-cache/${encodeURIComponent(metadata.r2Key)}`,
        requestUrl.origin,
    ).toString();

    const defaultCache = locals.runtime.caches?.default;
    if (defaultCache) {
        try {
            const cachedResponse = await defaultCache.match(cacheKeyString);
            if (cachedResponse) {
                // Wrap in a new Response so headers are mutable in Workers runtime
                const hitResponse = new Response(
                    cachedResponse.body as ReadableStream | null,
                    {
                        status: cachedResponse.status,
                        statusText: cachedResponse.statusText,
                        headers: new Headers(cachedResponse.headers as any),
                    },
                );
                hitResponse.headers.set('X-Cache-Status', 'HIT');
                return hitResponse;
            }
        } catch (e) {
            console.error(
                'Cache API match error:',
                e,
                'with key:',
                cacheKeyString,
            );
        }
    }

    // 6. Fetch image object from R2
    const r2Object = await IMGBED_R2.get(metadata.r2Key);
    if (r2Object === null) {
        console.error(
            `Slug Route: R2 object not found for key ${metadata.r2Key} (imageId: ${imageId}).`,
        );
        return new Response('Image file not found in storage', { status: 404 });
    }

    // 7. Build response headers
    const responseHeaders = new Headers();
    responseHeaders.set(
        'Content-Type',
        r2Object.httpMetadata?.contentType || metadata.contentType,
    );

    if (r2Object.httpMetadata?.contentLanguage) {
        responseHeaders.set(
            'Content-Language',
            r2Object.httpMetadata.contentLanguage,
        );
    }

    const encodedFileName = encodeURIComponent(metadata.fileName);
    responseHeaders.set(
        'Content-Disposition',
        `inline; filename*=UTF-8''${encodedFileName}`,
    );

    if (r2Object.httpMetadata?.contentEncoding) {
        responseHeaders.set(
            'Content-Encoding',
            r2Object.httpMetadata.contentEncoding,
        );
    }

    responseHeaders.set(
        'Cache-Control',
        r2Object.httpMetadata?.cacheControl ||
            'public, max-age=604800, immutable',
    );

    if (r2Object.httpMetadata?.cacheExpiry) {
        const expiry = r2Object.httpMetadata.cacheExpiry;
        if (expiry instanceof Date) {
            responseHeaders.set('Expires', expiry.toUTCString());
        } else if (typeof expiry === 'string') {
            const parsedDate = new Date(expiry);
            if (!Number.isNaN(parsedDate.getTime())) {
                responseHeaders.set('Expires', parsedDate.toUTCString());
            }
        }
    }

    responseHeaders.set('ETag', r2Object.httpEtag);
    responseHeaders.set('Content-Length', String(r2Object.size));
    responseHeaders.set('X-Cache-Status', 'MISS');

    const r2DerivedResponse = new Response(
        r2Object.body as unknown as BodyInit,
        {
            headers: responseHeaders,
            status: 200,
        },
    );

    if (r2DerivedResponse.ok && defaultCache) {
        locals.runtime.ctx.waitUntil(
            defaultCache.put(
                cacheKeyString,
                r2DerivedResponse.clone() as unknown as any,
            ),
        );
    }

    return r2DerivedResponse;
};
