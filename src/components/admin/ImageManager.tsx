import type { FunctionalComponent } from 'preact';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { actions } from 'astro:actions';
import type { ImageMetadata } from '~/lib/consts';
import { useAdminModals } from '~/hooks/useAdminModals';
import AdminModalsHost from './AdminModalsHost';
import BatchActionBar from './images/BatchActionBar';
import DirectoryBreadcrumb from './images/DirectoryBreadcrumb';
import DirectoryGrid from './images/DirectoryGrid';
import ImageCard from './images/ImageCard';

const ImageManager: FunctionalComponent = () => {
    const [images, setImages] = useState<ImageMetadata[]>([]);
    const [directories, setDirectories] = useState<string[]>([]);
    const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
    const [currentDirectoryPath, setCurrentDirectoryPath] =
        useState<string>('');
    const [currentDirectoryTotalSize, setCurrentDirectoryTotalSize] = useState<
        number | undefined
    >(undefined);
    const [appSettings, setAppSettings] = useState<{
        customImagePrefix?: string;
    } | null>(null);

    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const modals = useAdminModals();
    const { showAlert, showConfirm, showPrompt, alertModal } = modals;

    const fetchAppSettings = useCallback(async () => {
        try {
            const result = await actions.admin.getAppSettings({});
            if (result.error) throw result.error;
            setAppSettings(result.data ?? { customImagePrefix: 'img' });
        } catch {
            setAppSettings({ customImagePrefix: 'img' });
        }
    }, []);

    const fetchDirectoryContents = useCallback(
        async (directoryPath: string = '') => {
            setIsLoading(true);
            setErrorMessage(null);
            setSelectedItems(new Set());

            try {
                const result = await actions.image.listDirectoryContents({
                    path: directoryPath,
                });
                if (result.error) {
                    throw new Error(result.error.message);
                }

                if (result.data) {
                    setImages(result.data.images || []);
                    setDirectories(result.data.directories || []);
                    setCurrentDirectoryPath(directoryPath);
                    setCurrentDirectoryTotalSize(
                        result.data.currentDirectoryTotalSize || undefined,
                    );
                }
            } catch (error: any) {
                console.error('Failed to fetch directory contents:', error);
                setErrorMessage(`无法加载目录内容: ${error.message}`);
                showAlert('加载失败', `无法加载目录内容: ${error.message}`);
            } finally {
                setIsLoading(false);
            }
        },
        [showAlert],
    );

    useEffect(() => {
        const initialize = async () => {
            await fetchAppSettings();
            await fetchDirectoryContents('');
        };
        initialize();
    }, [fetchAppSettings, fetchDirectoryContents]);

    const selectedImageIds = useMemo(
        () =>
            images
                .filter((img) => selectedItems.has(img.id))
                .map((img) => img.id),
        [images, selectedItems],
    );

    const hasSelectedImages = selectedImageIds.length > 0;
    const allCurrentlySelected = useMemo(
        () =>
            images.length > 0 &&
            images.every((img) => selectedItems.has(img.id)),
        [images, selectedItems],
    );

    const handleSelectAllChange = useCallback(
        (checked: boolean) => {
            setSelectedItems(
                checked ? new Set(images.map((img) => img.id)) : new Set(),
            );
        },
        [images],
    );

    const handleToggleSelect = useCallback(
        (imageId: string, checked: boolean) => {
            setSelectedItems((prev) => {
                const next = new Set(prev);
                if (checked) {
                    next.add(imageId);
                } else {
                    next.delete(imageId);
                }
                return next;
            });
        },
        [],
    );

    const deleteItems = useCallback(
        async (imageIds: string[], isSingle: boolean) => {
            if (imageIds.length === 0) return;

            const confirmMessage = isSingle
                ? '确定要删除这张图片吗？此操作不可撤销。'
                : `确定要删除 ${imageIds.length} 张选中的图片吗？此操作不可撤销。`;

            const confirmed = await showConfirm('确认删除', confirmMessage);
            if (!confirmed) return;

            setIsProcessing(true);
            try {
                const result = await actions.image.deleteImagesAction({
                    imageIds,
                });
                if (result.error) {
                    throw new Error(result.error.message);
                }
                showAlert('删除成功', result.data?.message || '图片已成功删除');
                fetchDirectoryContents(currentDirectoryPath);
                setSelectedItems(new Set());
            } catch (error: any) {
                console.error('Failed to delete images:', error);
                showAlert('删除失败', `删除图片失败: ${error.message}`);
            } finally {
                setIsProcessing(false);
            }
        },
        [showConfirm, showAlert, fetchDirectoryContents, currentDirectoryPath],
    );

    const promptForDirectoryAndMove = useCallback(
        async (imageIds: string[]) => {
            if (imageIds.length === 0) return;

            const directoryPath = await showPrompt(
                '移动图片',
                '请输入目标目录路径 (留空表示根目录):',
                {
                    initialValue: currentDirectoryPath,
                    placeholder: '输入目录名称...',
                },
            );
            if (directoryPath === null) return;

            setIsProcessing(true);
            try {
                const result = await actions.image.moveImagesAction({
                    imageIds,
                    targetDirectory: directoryPath.trim(),
                });
                if (result.error) {
                    throw new Error(result.error.message);
                }
                showAlert('移动成功', result.data?.message || '图片已成功移动');
                fetchDirectoryContents(currentDirectoryPath);
                setSelectedItems(new Set());
            } catch (error: any) {
                console.error('Failed to move images:', error);
                showAlert('移动失败', `移动图片失败: ${error.message}`);
            } finally {
                setIsProcessing(false);
            }
        },
        [showPrompt, showAlert, fetchDirectoryContents, currentDirectoryPath],
    );

    let content;
    if (
        errorMessage &&
        !alertModal.isOpen &&
        images.length === 0 &&
        directories.length === 0
    ) {
        content = (
            <div className="card-enhanced p-8 text-center border-error/20 bg-error/5">
                <div className="flex items-center justify-center mb-4">
                    <div className="w-16 h-16 bg-error/10 rounded-2xl flex items-center justify-center">
                        <span className="material-symbols-outlined text-error text-2xl">
                            error
                        </span>
                    </div>
                </div>
                <h3 className="text-lg font-medium text-error mb-2">
                    加载失败
                </h3>
                <p className="text-text-secondary">{errorMessage}</p>
                <button
                    className="btn-enhanced mt-4 px-4 py-2 bg-error/10 text-error border border-error/20 hover:bg-error/20"
                    onClick={() => window.location.reload()}
                >
                    重新加载
                </button>
            </div>
        );
    } else if (isLoading && images.length === 0 && directories.length === 0) {
        content = (
            <div className="card-enhanced p-8 text-center">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
                    <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                </div>
                <p className="text-text-secondary">
                    正在加载{' '}
                    <span className="font-medium text-text">
                        {currentDirectoryPath || '根目录'}
                    </span>{' '}
                    中的内容...
                </p>
            </div>
        );
    } else if (
        !isLoading &&
        images.length === 0 &&
        directories.length === 0 &&
        currentDirectoryPath === ''
    ) {
        content = (
            <div className="card-enhanced p-12 text-center">
                <div className="w-20 h-20 bg-primary/5 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <span className="material-symbols-outlined text-primary text-4xl">
                        photo_library
                    </span>
                </div>
                <h3 className="text-2xl font-bold text-text mb-3">暂无图片</h3>
                <p className="text-text-secondary mb-8 max-w-md mx-auto">
                    您的图床还没有任何图片。开始上传第一张图片，构建您的专属图片库吧！
                </p>
                <a
                    href="/"
                    className="btn-enhanced btn-primary-enhanced px-6 py-3 rounded-xl inline-flex items-center gap-2"
                >
                    <span className="material-symbols-outlined">
                        add_photo_alternate
                    </span>
                    <span>立即上传图片</span>
                </a>
            </div>
        );
    } else {
        content = (
            <div className="space-y-6">
                <DirectoryBreadcrumb
                    currentPath={currentDirectoryPath}
                    totalSize={currentDirectoryTotalSize}
                    onNavigate={fetchDirectoryContents}
                />

                {(isLoading || isProcessing) &&
                    (images.length > 0 || directories.length > 0) && (
                        <div className="card-enhanced p-4 bg-primary/5 border-primary/20">
                            <div className="flex items-center justify-center gap-3">
                                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                <span className="text-text-secondary">
                                    {isProcessing
                                        ? '正在处理操作...'
                                        : '正在加载内容...'}
                                </span>
                            </div>
                        </div>
                    )}

                <div className="space-y-4">
                    {images.length === 0 &&
                        directories.length === 0 &&
                        currentDirectoryPath !== '' &&
                        !isLoading && (
                            <div className="card-enhanced p-12 text-center">
                                <div className="w-16 h-16 bg-primary/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                    <span className="material-symbols-outlined text-primary text-2xl">
                                        folder_open
                                    </span>
                                </div>
                                <p className="text-text-secondary">
                                    此目录为空。
                                </p>
                            </div>
                        )}

                    <DirectoryGrid
                        directories={directories}
                        currentPath={currentDirectoryPath}
                        onOpenDirectory={fetchDirectoryContents}
                    />

                    {images.length > 0 && (
                        <div className="card-enhanced p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                                    <span className="material-symbols-outlined text-primary text-sm">
                                        photo_library
                                    </span>
                                </div>
                                <h4 className="font-medium text-text">
                                    图片文件
                                </h4>
                                <span className="text-sm text-text-secondary">
                                    ({images.length} 张)
                                </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {images.map((image, index) => (
                                    <ImageCard
                                        key={image.id}
                                        image={image}
                                        customImagePrefix={
                                            appSettings?.customImagePrefix
                                        }
                                        isSelected={selectedItems.has(image.id)}
                                        animationDelayMs={
                                            (directories.length + index) * 50
                                        }
                                        onToggleSelect={handleToggleSelect}
                                        onMove={(id) =>
                                            promptForDirectoryAndMove([id])
                                        }
                                        onDelete={(id) =>
                                            deleteItems([id], true)
                                        }
                                    />
                                ))}
                            </div>
                        </div>
                    )}

                    {(images.length > 0 || directories.length > 0) && (
                        <BatchActionBar
                            totalSelectedCount={selectedItems.size}
                            hasSelectedImages={hasSelectedImages}
                            allSelected={allCurrentlySelected}
                            onSelectAllChange={handleSelectAllChange}
                            onBatchMove={() =>
                                promptForDirectoryAndMove(selectedImageIds)
                            }
                            onBatchDelete={() =>
                                deleteItems(selectedImageIds, false)
                            }
                        />
                    )}
                </div>
            </div>
        );
    }

    return (
        <>
            {content}
            <AdminModalsHost modals={modals} />
        </>
    );
};

export default ImageManager;
