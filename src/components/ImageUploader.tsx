import { Fragment } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { actions } from 'astro:actions';
import type { AppSettings } from '~/lib/consts';
import {
    convertFileToWebP,
    extractFilesFromClipboard,
    formatImageLink,
    LINK_FORMATS,
    type FileWithHash,
    type LinkFormat,
} from '~/lib/image-processing';
import DropZone from './uploader/DropZone';
import FilePreviewGrid, {
    type ImagePreviewItem,
} from './uploader/FilePreviewGrid';
import ImageCropperModal from './uploader/ImageCropperModal';
import UploadResultList, {
    type UploadResultState,
} from './uploader/UploadResultList';

interface ImageUploaderProps {
    isLoggedIn?: boolean;
}

export default function ImageUploader({
    isLoggedIn = false,
}: ImageUploaderProps) {
    const [currentFiles, setCurrentFiles] = useState<FileWithHash[]>([]);
    const [uploadDirectory, setUploadDirectory] = useState<string>('');
    const [uploading, setUploading] = useState<boolean>(false);
    const [uploadResult, setUploadResult] = useState<UploadResultState | null>(
        null,
    );
    const [imagePreviews, setImagePreviews] = useState<ImagePreviewItem[]>([]);
    const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
    const [editingFile, setEditingFile] = useState<File | null>(null);

    useEffect(() => {
        if (!isLoggedIn) {
            setAppSettings({ convertToWebP: false });
            return;
        }
        const fetchAppSettings = async () => {
            try {
                const result = await actions.admin.getAppSettings({});
                if (result.data) {
                    setAppSettings(result.data);
                } else {
                    setAppSettings({ convertToWebP: false });
                }
            } catch (error) {
                console.error('Error fetching app settings:', error);
                setAppSettings({ convertToWebP: false });
            }
        };
        fetchAppSettings();
    }, [isLoggedIn]);

    const addFilesToState = useCallback((newFilesArray: FileWithHash[]) => {
        if (newFilesArray.length === 0) return;

        setCurrentFiles((prevFiles) => {
            const imageFiles = newFilesArray.filter((file) =>
                file.type.startsWith('image/'),
            );
            const trulyNewFiles = imageFiles.filter((newFile) => {
                if (
                    newFile.contentHash &&
                    prevFiles.some(
                        (existing) =>
                            existing.contentHash &&
                            existing.contentHash === newFile.contentHash,
                    )
                ) {
                    return false;
                }
                const isMetadataDuplicate = prevFiles.some(
                    (existing) =>
                        existing.name === newFile.name &&
                        existing.size === newFile.size &&
                        existing.lastModified === newFile.lastModified,
                );
                return !isMetadataDuplicate;
            });
            return [...prevFiles, ...trulyNewFiles];
        });
    }, []);

    // Manage object URLs for file thumbnails
    useEffect(() => {
        const nextPreviews = currentFiles.map((file) => ({
            file,
            url: URL.createObjectURL(file),
        }));
        setImagePreviews(nextPreviews);

        return () => {
            nextPreviews.forEach((p) => URL.revokeObjectURL(p.url));
        };
    }, [currentFiles]);

    // Global clipboard paste support
    useEffect(() => {
        const handlePaste = async (event: ClipboardEvent) => {
            if (!event.clipboardData) return;
            const activeEl = document.activeElement;
            if (
                activeEl &&
                (activeEl.tagName === 'INPUT' ||
                    activeEl.tagName === 'TEXTAREA')
            ) {
                // Allow normal text pasting into form inputs when no image files are pasted
                const hasImageFile = Array.from(event.clipboardData.items).some(
                    (item) =>
                        item.kind === 'file' && item.type.startsWith('image/'),
                );
                if (!hasImageFile) return;
            }

            event.preventDefault();
            const pastedFiles = await extractFilesFromClipboard(
                event.clipboardData,
            );
            if (pastedFiles.length > 0) {
                addFilesToState(pastedFiles);
            }
        };

        document.addEventListener('paste', handlePaste);
        return () => document.removeEventListener('paste', handlePaste);
    }, [addFilesToState]);

    const removeFile = useCallback((indexToRemove: number) => {
        setCurrentFiles((prev) =>
            prev.filter((_, idx) => idx !== indexToRemove),
        );
    }, []);

    const handleSaveEditedFile = useCallback(
        (originalFile: File, editedFile: File) => {
            setCurrentFiles((prevFiles) => {
                const fileIndex = prevFiles.findIndex(
                    (f) =>
                        f.name === originalFile.name &&
                        f.lastModified === originalFile.lastModified &&
                        f.size === originalFile.size,
                );
                if (fileIndex !== -1) {
                    const updated = [...prevFiles];
                    updated[fileIndex] = editedFile;
                    return updated;
                }
                return [...prevFiles, editedFile];
            });
        },
        [],
    );

    const handleUpload = async () => {
        if (currentFiles.length === 0) {
            setUploadResult({
                success: false,
                message: '请选择要上传的文件。',
                results: [],
                error: true,
            });
            return;
        }

        setUploading(true);
        setUploadResult(null);

        const filesToUpload: File[] = [];
        const conversionResults: Array<{
            originalName: string;
            newName?: string;
            status: 'converted' | 'failed' | 'skipped';
        }> = [];

        const shouldConvertToWebP = Boolean(appSettings?.convertToWebP);

        for (const file of currentFiles) {
            if (
                shouldConvertToWebP &&
                file.type.startsWith('image/') &&
                file.type !== 'image/webp' &&
                file.type !== 'image/svg+xml'
            ) {
                const res = await convertFileToWebP(file);
                filesToUpload.push(res.file);
                conversionResults.push({
                    originalName: res.originalName,
                    newName: res.newName,
                    status: res.success ? 'converted' : 'failed',
                });
            } else {
                filesToUpload.push(file);
                conversionResults.push({
                    originalName: file.name,
                    status: 'skipped',
                });
            }
        }

        const formData = new FormData();
        filesToUpload.forEach((file) => formData.append('files', file));
        const uploadDir = uploadDirectory.trim();
        if (uploadDir) {
            formData.append('uploadDirectory', uploadDir);
        }

        const buildFailureResults = (msg: string): UploadResultState => ({
            success: false,
            message: `上传失败: ${msg}`,
            results: filesToUpload.map((f) => {
                const conv = conversionResults.find(
                    (cr) => (cr.newName || cr.originalName) === f.name,
                );
                return {
                    success: false,
                    fileName: f.name,
                    message: '上传失败',
                    conversionStatus: conv?.status,
                };
            }),
            error: true,
        });

        try {
            const actionResponse = await actions.image.upload(formData);

            if (actionResponse.error) {
                let errorMessage = actionResponse.error.message;
                if (
                    actionResponse.error.code === 'BAD_REQUEST' &&
                    (actionResponse.error as any).fields
                ) {
                    const fieldErrors = Object.values(
                        (actionResponse.error as any).fields,
                    )
                        .flat()
                        .join(', ');
                    errorMessage = fieldErrors || errorMessage;
                }
                setUploadResult(buildFailureResults(errorMessage));
                return;
            }

            const data = actionResponse.data;
            if (
                !data ||
                typeof data.success !== 'boolean' ||
                !Array.isArray(data.results)
            ) {
                setUploadResult({
                    success: false,
                    message: '上传响应格式不正确或不完整。',
                    results: [],
                    error: true,
                });
                return;
            }

            const finalResults = data.results.map((br) => {
                const conv = conversionResults.find(
                    (cr) => (cr.newName || cr.originalName) === br.fileName,
                );
                return {
                    success: Boolean(br.success),
                    fileName: br.fileName || '未知文件',
                    data: br.data,
                    message: br.message,
                    conversionStatus: conv?.status || 'skipped',
                };
            });

            setUploadResult({
                success: data.success,
                message:
                    data.message ||
                    (data.success
                        ? '上传操作已处理。'
                        : '上传操作部分失败或包含错误。'),
                results: finalResults,
                error: !data.success,
            });

            // Auto-copy default format when a single file uploads successfully
            const successfulFiles = finalResults.filter(
                (r) => r.success && r.data,
            );
            if (successfulFiles.length === 1 && successfulFiles[0].data) {
                const rawFormat = (
                    appSettings?.defaultCopyFormat ||
                    localStorage.getItem('defaultCopyFormat') ||
                    'url'
                ).toLowerCase() as LinkFormat;
                const format = LINK_FORMATS.includes(rawFormat)
                    ? rawFormat
                    : 'url';
                const { value } = formatImageLink(
                    successfulFiles[0].data,
                    format,
                );
                navigator.clipboard?.writeText(value).catch(() => {});
            }

            if (data.success) {
                setCurrentFiles([]);
            } else {
                const uploadedOriginalNames = successfulFiles.map((r) => {
                    const conv = conversionResults.find(
                        (cr) => cr.newName === r.fileName,
                    );
                    return conv ? conv.originalName : r.fileName;
                });
                setCurrentFiles((prev) =>
                    prev.filter((f) => !uploadedOriginalNames.includes(f.name)),
                );
            }
        } catch (error: any) {
            console.error('Upload error:', error);
            setUploadResult(
                buildFailureResults(error?.message || '未知网络错误'),
            );
        } finally {
            setUploading(false);
        }
    };

    return (
        <Fragment>
            <div className="flex justify-center w-full py-8">
                <div className="card-enhanced w-full max-w-2xl lg:max-w-4xl p-8 space-y-6">
                    <div className="space-y-6">
                        <DropZone
                            files={currentFiles}
                            onFilesAdded={addFilesToState}
                        />
                        <FilePreviewGrid
                            previews={imagePreviews}
                            onEdit={setEditingFile}
                            onRemove={removeFile}
                        />
                    </div>

                    {/* Upload Directory Input */}
                    <div className="space-y-3">
                        <label
                            htmlFor="upload-directory"
                            className="flex items-center gap-2 text-sm font-medium text-text"
                        >
                            <span className="material-symbols-outlined text-base">
                                folder
                            </span>
                            指定上传目录 (可选)
                        </label>
                        <input
                            type="text"
                            id="upload-directory"
                            name="upload-directory"
                            placeholder="例如：wallpapers/nature"
                            className="input-enhanced w-full"
                            value={uploadDirectory}
                            onInput={(e) =>
                                setUploadDirectory(
                                    (e.target as HTMLInputElement).value,
                                )
                            }
                        />
                        <p className="text-xs text-text-muted flex items-center gap-2">
                            <span className="material-symbols-outlined text-xs">
                                info
                            </span>
                            留空将上传到根目录，使用斜杠分隔多级目录
                        </p>
                    </div>

                    {/* Upload Button */}
                    <div className="flex justify-center">
                        <button
                            id="upload-button"
                            className="btn-enhanced btn-primary-enhanced py-4 px-8 text-base font-medium rounded-2xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 min-w-48"
                            onClick={handleUpload}
                            disabled={uploading || currentFiles.length === 0}
                        >
                            {uploading ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    <span>
                                        正在上传 {currentFiles.length} 个文件...
                                    </span>
                                </>
                            ) : (
                                <>
                                    <span className="material-symbols-outlined">
                                        cloud_upload
                                    </span>
                                    <span>
                                        开始上传
                                        {currentFiles.length > 0
                                            ? ` (${currentFiles.length})`
                                            : ''}
                                    </span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {uploadResult && <UploadResultList result={uploadResult} />}

            <ImageCropperModal
                file={editingFile}
                onClose={() => setEditingFile(null)}
                onSave={handleSaveEditedFile}
            />
        </Fragment>
    );
}
