// For Image Metadata
export interface ImageMetadata {
    id: string;
    r2Key: string;
    fileName: string;
    contentType: string;
    size: number;
    uploadedAt: string;
    userId?: string;
    uploadPath?: string;
}

export interface UploadedImageResult extends ImageMetadata {
    url: string;
}

// For API Key Records
export interface ApiKeyRecord {
    id: string;
    name: string;
    userId: string;
    key: string;
    hashedKey: string;
    createdAt: string;
    lastUsedAt?: string;
    expiresAt?: string;
    permissions: string[];
    status: 'active' | 'revoked';
}

export interface ApiKeyListMetadata {
    status?: 'active' | 'revoked';
    userId?: string;
}

export interface AppSettings {
    defaultCopyFormat?: string;
    customImagePrefix?: string;
    enableHotlinkProtection?: boolean;
    allowedDomains?: string[];
    siteDomain?: string;
    convertToWebP?: boolean;
    uploadMaxFileSizeMb?: number;
    uploadMaxFilesPerUpload?: number;
}

export type ResolvedAppSettings = Required<AppSettings>;

export const CONFIG_KEYS: Record<keyof AppSettings, string> = {
    defaultCopyFormat: 'config:defaultCopyFormat',
    customImagePrefix: 'config:customImagePrefix',
    enableHotlinkProtection: 'config:enableHotlinkProtection',
    allowedDomains: 'config:allowedDomains',
    siteDomain: 'config:siteDomain',
    convertToWebP: 'config:convertToWebp',
    uploadMaxFileSizeMb: 'config:uploadMaxFileSizeMb',
    uploadMaxFilesPerUpload: 'config:uploadMaxFilesPerUpload',
};

export const APP_SETTINGS_KEY = 'config:appSettings';

export const DEFAULT_IMAGE_PREFIX = 'img';
export const DEFAULT_MAX_FILE_SIZE_MB = 20;
export const DEFAULT_MAX_FILES_PER_UPLOAD = 10;

export const DEFAULT_APP_SETTINGS: ResolvedAppSettings = {
    defaultCopyFormat: 'markdown',
    customImagePrefix: DEFAULT_IMAGE_PREFIX,
    enableHotlinkProtection: false,
    allowedDomains: [],
    siteDomain: '',
    convertToWebP: false,
    uploadMaxFileSizeMb: DEFAULT_MAX_FILE_SIZE_MB,
    uploadMaxFilesPerUpload: DEFAULT_MAX_FILES_PER_UPLOAD,
};

export const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    // 'image/svg+xml', // SVGs can contain scripts; enable with caution and ensure sanitization if used.
];

export const MIME_TYPE_TO_EXTENSION: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/svg+xml': '.svg',
};

export const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60; // 7 days
