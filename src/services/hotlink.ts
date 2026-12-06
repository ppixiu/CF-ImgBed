import type { ResolvedAppSettings } from '~/lib/consts';

export interface ResolvedImageSlug {
    imageId: string;
    imageIdWithExt: string;
}

/**
 * Validates the request slug against the configured image access prefix
 * and extracts the image ID.
 */
export function resolveImageSlug(
    slug: string,
    configuredImagePrefix: string,
): { ok: true; data: ResolvedImageSlug } | { ok: false; reason: string } {
    const normalizedPrefix = configuredImagePrefix
        .trim()
        .replace(/^\/+|\/+$/g, '');
    const slugParts = slug.split('/');
    let imageIdWithExt: string;

    if (normalizedPrefix === '') {
        if (slugParts.length > 1) {
            return {
                ok: false,
                reason: 'Not found (unexpected path segments)',
            };
        }
        imageIdWithExt = slugParts[0];
    } else {
        if (slugParts.length < 2) {
            return {
                ok: false,
                reason: 'Not found (missing required prefix)',
            };
        }
        const urlPrefix = slugParts.slice(0, -1).join('/');
        if (urlPrefix !== normalizedPrefix) {
            return {
                ok: false,
                reason: 'Not found (invalid prefix)',
            };
        }
        imageIdWithExt = slugParts[slugParts.length - 1];
    }

    const lastDot = imageIdWithExt.lastIndexOf('.');
    const imageId =
        lastDot > 0 ? imageIdWithExt.substring(0, lastDot) : imageIdWithExt;

    if (!imageId) {
        return { ok: false, reason: 'Not found' };
    }

    return { ok: true, data: { imageId, imageIdWithExt } };
}

/**
 * Checks whether the request's Referer is permitted under hotlink protection settings.
 */
export function isHotlinkAllowed(
    request: Request,
    settings: Pick<
        ResolvedAppSettings,
        'enableHotlinkProtection' | 'allowedDomains' | 'siteDomain'
    >,
): boolean {
    if (!settings.enableHotlinkProtection) {
        return true;
    }

    const referer = request.headers.get('Referer');
    if (!referer) {
        return true; // Allow direct access without Referer
    }

    const ownHosts = new Set<string>();
    try {
        ownHosts.add(new URL(request.url).host.toLowerCase());
    } catch {
        console.warn('Slug Route: Invalid request URL format:', request.url);
    }

    if (settings.siteDomain) {
        try {
            const siteUrl = /^https?:\/\//i.test(settings.siteDomain)
                ? settings.siteDomain
                : `https://${settings.siteDomain}`;
            ownHosts.add(new URL(siteUrl).host.toLowerCase());
        } catch {
            console.warn(
                'Slug Route: Invalid siteDomain format:',
                settings.siteDomain,
            );
        }
    }

    try {
        const refererUrl = new URL(referer);
        const refererHost = refererUrl.host.toLowerCase();
        const refererHostname = refererUrl.hostname.toLowerCase();

        if (ownHosts.has(refererHost)) {
            return true;
        }

        return settings.allowedDomains.some((rawDomain) => {
            const domain = rawDomain
                .trim()
                .replace(/^https?:\/\//i, '')
                .replace(/\/.*$/, '')
                .toLowerCase();
            if (!domain) return false;
            return (
                refererHost === domain ||
                refererHostname === domain ||
                refererHostname.endsWith(`.${domain}`)
            );
        });
    } catch {
        console.warn('Slug Route: Invalid referer URL format:', referer);
        return false;
    }
}
