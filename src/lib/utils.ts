import { MIME_TYPE_TO_EXTENSION } from './consts';

export function escapeHtml(unsafe: string): string {
    if (typeof unsafe !== 'string') return '';
    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Generates a SHA-256 hex digest of the input string using Web Crypto API.
 */
export async function simpleHash(data: string): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
        const msgUint8 = new TextEncoder().encode(data);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    console.warn(
        'Web Crypto API (crypto.subtle) not available. Falling back to insecure simpleHash.',
    );
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
        const char = data.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0;
    }
    return `fallback_sha256_${hash.toString(16)}`;
}

export function sanitizePathSegment(path?: string): string {
    if (!path || typeof path !== 'string') {
        return '';
    }
    const sanePath = path
        .trim()
        .replace(/\\/g, '/')
        .replace(/^\/+|\/+$/g, '');
    const segments = sanePath.split('/').filter((segment) => {
        const trimmedSegment = segment.trim();
        if (
            trimmedSegment === '' ||
            trimmedSegment === '.' ||
            trimmedSegment === '..'
        ) {
            return false;
        }
        return /^[a-zA-Z0-9-_]+$/.test(trimmedSegment);
    });
    return segments
        .join('/')
        .trim()
        .replace(/^\/+|\/+$/g, '');
}

/**
 * Sanitizes a string to be used as an image URL prefix.
 * Allows alphanumeric characters, hyphens, and underscores; removes slashes.
 */
export function sanitizeImagePrefix(prefix?: string): string {
    if (!prefix || typeof prefix !== 'string') {
        return '';
    }
    return prefix
        .trim()
        .replace(/^\/+|\/+$/g, '')
        .replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Validates a hostname or origin (e.g. "img.example.com" or "https://img.example.com").
 */
export function isValidSiteDomain(value?: string): boolean {
    if (!value || typeof value !== 'string' || value.length > 253) {
        return false;
    }
    const trimmed = value.trim().replace(/\/+$/, '');
    if (!trimmed) return false;

    const candidateUrl = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;

    try {
        const parsed = new URL(candidateUrl);
        if (
            (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
            parsed.pathname !== '/' ||
            parsed.search !== '' ||
            parsed.hash !== '' ||
            parsed.username !== '' ||
            parsed.password !== ''
        ) {
            return false;
        }
        const hostname = parsed.hostname;
        // Allow localhost for dev or standard domain names with 2-63 char TLD
        const hostnamePattern =
            /^(?:localhost|(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63})$/;
        return hostnamePattern.test(hostname);
    } catch {
        return false;
    }
}

export function getFileExtension(fileName: string, mimeType?: string): string {
    const lastDot = fileName.lastIndexOf('.');
    if (lastDot > 0 && lastDot < fileName.length - 1) {
        return fileName.slice(lastDot);
    }
    if (mimeType) {
        const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
        return MIME_TYPE_TO_EXTENSION[cleanMime] || '';
    }
    return '';
}

export function getExtensionFromMimeType(mimeType: string): string {
    const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
    return MIME_TYPE_TO_EXTENSION[cleanMime] || '.bin';
}

export function buildImagePath(
    customImagePrefix: string | undefined,
    imageId: string,
    fileExtension: string,
): string {
    const normalizedPrefix = (customImagePrefix ?? 'img')
        .trim()
        .replace(/^\/+|\/+$/g, '');
    return normalizedPrefix
        ? `/${normalizedPrefix}/${imageId}${fileExtension}`
        : `/${imageId}${fileExtension}`;
}

export function buildPublicImageUrl(
    siteDomain: string | undefined,
    fallbackOrigin: string,
    customImagePrefix: string | undefined,
    imageId: string,
    fileExtension: string,
): string {
    let baseUrl = siteDomain?.trim() || fallbackOrigin;
    if (
        baseUrl &&
        !baseUrl.startsWith('http://') &&
        !baseUrl.startsWith('https://')
    ) {
        baseUrl = `https://${baseUrl}`;
    }
    baseUrl = baseUrl.replace(/\/+$/, '');
    const imagePath = buildImagePath(customImagePrefix, imageId, fileExtension);
    return `${baseUrl}${imagePath}`;
}

export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}
