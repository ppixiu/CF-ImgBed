import { ActionError } from 'astro:actions';
import type { AppSettings, ResolvedAppSettings } from '~/lib/consts';
import {
    APP_SETTINGS_KEY,
    CONFIG_KEYS,
    DEFAULT_APP_SETTINGS,
} from '~/lib/consts';
import { isValidSiteDomain, sanitizeImagePrefix } from '~/lib/utils';

async function readLegacySettings(kv: KVNamespace): Promise<AppSettings> {
    const [
        defaultCopyFormat,
        customImagePrefix,
        enableHotlinkProtection,
        allowedDomainsStr,
        siteDomain,
        convertToWebP,
        uploadMaxFileSizeMb,
        uploadMaxFilesPerUpload,
    ] = await Promise.all([
        kv.get(CONFIG_KEYS.defaultCopyFormat, { type: 'text', cacheTtl: 60 }),
        kv.get(CONFIG_KEYS.customImagePrefix, { type: 'text', cacheTtl: 60 }),
        kv.get(CONFIG_KEYS.enableHotlinkProtection, {
            type: 'text',
            cacheTtl: 60,
        }),
        kv.get(CONFIG_KEYS.allowedDomains, { type: 'text', cacheTtl: 60 }),
        kv.get(CONFIG_KEYS.siteDomain, { type: 'text', cacheTtl: 60 }),
        kv.get(CONFIG_KEYS.convertToWebP, { type: 'text', cacheTtl: 60 }),
        kv.get(CONFIG_KEYS.uploadMaxFileSizeMb, {
            type: 'text',
            cacheTtl: 60,
        }),
        kv.get(CONFIG_KEYS.uploadMaxFilesPerUpload, {
            type: 'text',
            cacheTtl: 60,
        }),
    ]);

    const legacy: AppSettings = {};

    if (defaultCopyFormat !== null)
        legacy.defaultCopyFormat = defaultCopyFormat;
    if (customImagePrefix !== null)
        legacy.customImagePrefix = customImagePrefix;
    if (enableHotlinkProtection !== null) {
        legacy.enableHotlinkProtection = enableHotlinkProtection === 'true';
    }
    if (allowedDomainsStr !== null) {
        try {
            const parsed = JSON.parse(allowedDomainsStr);
            if (Array.isArray(parsed)) {
                legacy.allowedDomains = parsed
                    .map((d) => String(d).trim())
                    .filter(Boolean);
            }
        } catch {
            // Ignore malformed legacy allowedDomains
        }
    }
    if (siteDomain !== null) legacy.siteDomain = siteDomain;
    if (convertToWebP !== null) legacy.convertToWebP = convertToWebP === 'true';
    if (uploadMaxFileSizeMb !== null) {
        const parsed = Number(uploadMaxFileSizeMb);
        if (!Number.isNaN(parsed) && parsed >= 1) {
            legacy.uploadMaxFileSizeMb = parsed;
        }
    }
    if (uploadMaxFilesPerUpload !== null) {
        const parsed = Number(uploadMaxFilesPerUpload);
        if (!Number.isNaN(parsed) && parsed >= 1) {
            legacy.uploadMaxFilesPerUpload = parsed;
        }
    }

    return legacy;
}

/**
 * Loads consolidated application settings from KV (`config:appSettings`).
 * Automatically falls back to legacy individual `config:*` keys if the consolidated
 * key has never been written.
 */
export async function getAppSettings(
    kv: KVNamespace,
    options: { cacheTtl?: number } = { cacheTtl: 60 },
): Promise<ResolvedAppSettings> {
    let settings: AppSettings | null = null;
    const kvOptions =
        options.cacheTtl && options.cacheTtl > 0
            ? { type: 'text' as const, cacheTtl: options.cacheTtl }
            : { type: 'text' as const };

    const settingsStr = await kv.get(APP_SETTINGS_KEY, kvOptions);

    if (settingsStr) {
        try {
            settings = JSON.parse(settingsStr) as AppSettings;
        } catch (e) {
            console.error(
                `Failed to parse app settings from KV (${APP_SETTINGS_KEY}):`,
                e,
            );
        }
    }

    if (!settings) {
        settings = await readLegacySettings(kv);
    }

    return {
        ...DEFAULT_APP_SETTINGS,
        ...settings,
        // Preserve explicit empty string for customImagePrefix, only default when undefined
        customImagePrefix:
            settings.customImagePrefix !== undefined
                ? settings.customImagePrefix
                : DEFAULT_APP_SETTINGS.customImagePrefix,
    };
}

/**
 * Merges and persists partial application settings into KV (`config:appSettings`).
 */
export async function updateAppSettings(
    kv: KVNamespace,
    patch: Partial<AppSettings>,
): Promise<ResolvedAppSettings> {
    const currentSettings = await getAppSettings(kv, { cacheTtl: 0 });
    const updatedSettings: ResolvedAppSettings = { ...currentSettings };

    if (Object.prototype.hasOwnProperty.call(patch, 'defaultCopyFormat')) {
        updatedSettings.defaultCopyFormat =
            patch.defaultCopyFormat || DEFAULT_APP_SETTINGS.defaultCopyFormat;
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'customImagePrefix')) {
        updatedSettings.customImagePrefix = sanitizeImagePrefix(
            patch.customImagePrefix,
        );
    }

    if (
        Object.prototype.hasOwnProperty.call(patch, 'enableHotlinkProtection')
    ) {
        updatedSettings.enableHotlinkProtection = Boolean(
            patch.enableHotlinkProtection,
        );
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'allowedDomains')) {
        updatedSettings.allowedDomains = (patch.allowedDomains || [])
            .map((d) => String(d).trim())
            .filter((d) => d.length > 0);
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'siteDomain')) {
        const newSiteDomain = (patch.siteDomain || '')
            .trim()
            .replace(/\/+$/, '');
        if (newSiteDomain === '') {
            updatedSettings.siteDomain = '';
        } else if (isValidSiteDomain(newSiteDomain)) {
            updatedSettings.siteDomain = newSiteDomain;
        } else {
            throw new ActionError({
                code: 'BAD_REQUEST',
                message: `无效的自定义域名格式: ${newSiteDomain}`,
            });
        }
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'convertToWebP')) {
        updatedSettings.convertToWebP = Boolean(patch.convertToWebP);
    }

    if (Object.prototype.hasOwnProperty.call(patch, 'uploadMaxFileSizeMb')) {
        const val = Number(patch.uploadMaxFileSizeMb);
        updatedSettings.uploadMaxFileSizeMb =
            Number.isNaN(val) || val < 1
                ? DEFAULT_APP_SETTINGS.uploadMaxFileSizeMb
                : Math.floor(val);
    }

    if (
        Object.prototype.hasOwnProperty.call(patch, 'uploadMaxFilesPerUpload')
    ) {
        const val = Number(patch.uploadMaxFilesPerUpload);
        updatedSettings.uploadMaxFilesPerUpload =
            Number.isNaN(val) || val < 1
                ? DEFAULT_APP_SETTINGS.uploadMaxFilesPerUpload
                : Math.floor(val);
    }

    await kv.put(APP_SETTINGS_KEY, JSON.stringify(updatedSettings));
    return updatedSettings;
}
