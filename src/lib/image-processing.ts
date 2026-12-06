import type { UploadedImageResult } from './consts';
import { escapeHtml } from './utils';

export interface FileWithHash extends File {
    contentHash?: string;
}

export type LinkFormat = 'url' | 'markdown' | 'html' | 'bbcode';

export const LINK_FORMATS: LinkFormat[] = ['url', 'markdown', 'html', 'bbcode'];

export function formatImageLink(
    file: UploadedImageResult,
    format: LinkFormat,
): { label: string; value: string } {
    switch (format) {
        case 'url':
            return { label: 'URL', value: file.url };
        case 'markdown':
            return {
                label: 'Markdown',
                value: `![${file.fileName}](${file.url})`,
            };
        case 'html':
            return {
                label: 'HTML',
                value: `<img src="${file.url}" alt="${escapeHtml(file.fileName)}" />`,
            };
        case 'bbcode':
            return { label: 'BBCode', value: `[img]${file.url}[/img]` };
    }
}

export async function getFileContentHash(file: File): Promise<string> {
    try {
        const buffer = await file.arrayBuffer();
        const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (error) {
        console.error('Error getting file content hash:', error);
        return `error-${file.name}-${file.size}-${Date.now()}`;
    }
}

function makeTimestampedName(prefix: string, mimeType: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const extension = (mimeType.split('/')[1] || 'png').split('+')[0];
    return `${prefix}-${timestamp}.${extension}`;
}

async function attachContentHash(file: File): Promise<FileWithHash> {
    const hash = await getFileContentHash(file);
    return Object.assign(file, { contentHash: hash });
}

/**
 * Extracts image files from clipboard data (direct files, image URLs, or embedded HTML data URIs).
 */
export async function extractFilesFromClipboard(
    clipboardData: DataTransfer,
): Promise<FileWithHash[]> {
    const newFilesBatch: FileWithHash[] = [];
    let processedAnyContent = false;

    const genericImageNameRegex =
        /^(image|screenshot|capture|pasted image|img|pic)\d*\.(jpe?g|png|gif|webp|svg)$/i;

    if (clipboardData.items) {
        const items = Array.from(clipboardData.items);
        for (const item of items) {
            if (item.kind === 'file' && item.type.startsWith('image/')) {
                const rawPastedFile = item.getAsFile();
                if (rawPastedFile) {
                    const originalName = rawPastedFile.name;
                    const hasNoExtension = !originalName.includes('.');
                    const needsRename =
                        genericImageNameRegex.test(originalName) ||
                        (originalName &&
                            hasNoExtension &&
                            rawPastedFile.type.startsWith('image/'));

                    const fileToProcess = needsRename
                        ? new File(
                              [rawPastedFile],
                              makeTimestampedName(
                                  'clipboard-image',
                                  rawPastedFile.type,
                              ),
                              {
                                  type: rawPastedFile.type,
                                  lastModified: rawPastedFile.lastModified,
                              },
                          )
                        : rawPastedFile;

                    newFilesBatch.push(await attachContentHash(fileToProcess));
                    processedAnyContent = true;
                }
            } else if (item.kind === 'string' && item.type === 'text/plain') {
                const text = await new Promise<string>((resolve) =>
                    item.getAsString(resolve),
                );
                if (
                    /^https?:\/\/.*\.(jpe?g|png|gif|webp|svg)(\?.*)?$/i.test(
                        text,
                    )
                ) {
                    try {
                        const response = await fetch(text, { mode: 'cors' });
                        if (!response.ok) continue;
                        const blob = await response.blob();
                        if (blob.type.startsWith('image/')) {
                            const urlParts = text.split('/');
                            let fileName =
                                urlParts[urlParts.length - 1].split('?')[0];
                            if (
                                !fileName ||
                                /^image\.(jpe?g|png|gif|webp|svg)$/i.test(
                                    fileName,
                                )
                            ) {
                                fileName = makeTimestampedName(
                                    'pasted-url',
                                    blob.type,
                                );
                            }
                            const file = new File([blob], fileName, {
                                type: blob.type,
                            });
                            newFilesBatch.push(await attachContentHash(file));
                            processedAnyContent = true;
                        }
                    } catch (e) {
                        console.error('从URL获取图片失败:', e);
                    }
                }
            }
        }
    }

    if (!processedAnyContent && clipboardData.items) {
        for (const item of Array.from(clipboardData.items)) {
            if (item.type.startsWith('image/')) {
                const blob = item.getAsFile();
                if (blob) {
                    const file = new File(
                        [blob],
                        makeTimestampedName('clipboard-image', blob.type),
                        {
                            type: blob.type,
                            lastModified:
                                blob instanceof File
                                    ? blob.lastModified
                                    : Date.now(),
                        },
                    );
                    newFilesBatch.push(await attachContentHash(file));
                    processedAnyContent = true;
                }
            }
        }
    }

    if (!processedAnyContent) {
        const html = clipboardData.getData('text/html');
        if (html) {
            const parsedDoc = new DOMParser().parseFromString(
                html,
                'text/html',
            );
            const images = parsedDoc.querySelectorAll('img');
            for (const img of Array.from(images)) {
                if (img.src.startsWith('data:image/')) {
                    try {
                        const response = await fetch(img.src);
                        if (!response.ok) continue;
                        const blob = await response.blob();
                        const file = new File(
                            [blob],
                            makeTimestampedName('embedded-image', blob.type),
                            { type: blob.type },
                        );
                        newFilesBatch.push(await attachContentHash(file));
                    } catch (e) {
                        console.error('处理嵌入图片失败:', e);
                    }
                }
            }
        }
    }

    return newFilesBatch;
}

export interface WebPConversionResult {
    success: boolean;
    file: File;
    originalName: string;
    newName?: string;
}

/**
 * Converts a raster image file to WebP using an offscreen Canvas element.
 * Falls back to returning the original file if conversion fails.
 */
export function convertFileToWebP(
    file: File,
    quality: number = 0.8,
): Promise<WebPConversionResult> {
    return new Promise((resolve) => {
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);

        const cleanup = () => URL.revokeObjectURL(objectUrl);

        image.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = image.naturalWidth;
                canvas.height = image.naturalHeight;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    cleanup();
                    resolve({ success: false, file, originalName: file.name });
                    return;
                }
                ctx.drawImage(image, 0, 0);
                canvas.toBlob(
                    (blob) => {
                        cleanup();
                        if (blob) {
                            const lastDot = file.name.lastIndexOf('.');
                            const baseName =
                                lastDot > 0
                                    ? file.name.substring(0, lastDot)
                                    : file.name;
                            const newFileName = `${baseName}.webp`;
                            resolve({
                                success: true,
                                file: new File([blob], newFileName, {
                                    type: 'image/webp',
                                }),
                                originalName: file.name,
                                newName: newFileName,
                            });
                        } else {
                            resolve({
                                success: false,
                                file,
                                originalName: file.name,
                            });
                        }
                    },
                    'image/webp',
                    quality,
                );
            } catch (error) {
                console.error(`Error converting ${file.name} to WebP:`, error);
                cleanup();
                resolve({ success: false, file, originalName: file.name });
            }
        };

        image.onerror = () => {
            cleanup();
            resolve({ success: false, file, originalName: file.name });
        };

        image.src = objectUrl;
    });
}
