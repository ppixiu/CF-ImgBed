import type { FunctionalComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import Cropper from 'cropperjs';

interface ImageCropperModalProps {
    file: File | null;
    onClose: () => void;
    onSave: (originalFile: File, editedFile: File) => void;
}

const CROPPER_TEMPLATE = `
<cropper-canvas background>
  <cropper-image rotatable scalable translatable></cropper-image>
  <cropper-shade hidden></cropper-shade>
  <cropper-handle action="select" plain></cropper-handle>
  <cropper-selection initial-coverage="0.5" movable resizable outlined aspect-ratio="NaN">
    <cropper-grid role="grid" bordered covered></cropper-grid>
    <cropper-crosshair centered></cropper-crosshair>
    <cropper-handle action="move" theme-color="rgba(255, 255, 255, 0.35)"></cropper-handle>
    <cropper-handle action="n-resize"></cropper-handle>
    <cropper-handle action="e-resize"></cropper-handle>
    <cropper-handle action="s-resize"></cropper-handle>
    <cropper-handle action="w-resize"></cropper-handle>
    <cropper-handle action="ne-resize"></cropper-handle>
    <cropper-handle action="nw-resize"></cropper-handle>
    <cropper-handle action="se-resize"></cropper-handle>
    <cropper-handle action="sw-resize"></cropper-handle>
  </cropper-selection>
</cropper-canvas>
`;

const ImageCropperModal: FunctionalComponent<ImageCropperModalProps> = ({
    file,
    onClose,
    onSave,
}) => {
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [cropperElements, setCropperElements] = useState<{
        image: any;
        selection: any;
    } | null>(null);
    const imageRef = useRef<HTMLImageElement>(null);

    // Manage object URL & body scroll lock
    useEffect(() => {
        if (!file) {
            setImageUrl(null);
            setCropperElements(null);
            return;
        }

        const url = URL.createObjectURL(file);
        setImageUrl(url);

        const scrollY = window.scrollY;
        document.body.style.position = 'fixed';
        document.body.style.top = `-${scrollY}px`;
        document.body.style.width = '100%';
        document.body.style.overflow = 'hidden';

        return () => {
            URL.revokeObjectURL(url);
            document.body.style.position = '';
            document.body.style.top = '';
            document.body.style.width = '';
            document.body.style.overflow = '';
            window.scrollTo(0, scrollY);
        };
    }, [file]);

    // ESC key to close
    useEffect(() => {
        if (!file) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [file, onClose]);

    // Initialize Cropper.js v2
    useEffect(() => {
        if (!imageUrl || !imageRef.current) return;

        const imgEl = imageRef.current;
        const cropper = new Cropper(imgEl, {
            template: CROPPER_TEMPLATE,
            container: '.cropper-container',
        });

        const hostEl = cropper.container as HTMLElement;
        const canvasEl = hostEl.querySelector(
            'cropper-canvas',
        ) as HTMLElement | null;

        const updateDimensions = () => {
            if (hostEl && canvasEl) {
                const hostHeight = hostEl.offsetHeight;
                if (hostHeight > 0) {
                    canvasEl.style.height = `${hostHeight}px`;
                }
                canvasEl.style.width = '100%';
            }
        };

        const handleImageLoad = () => {
            requestAnimationFrame(() => {
                updateDimensions();
                cropper.getCropperImage()?.$center?.('contain');
                cropper.getCropperSelection()?.$reset?.();
            });
        };

        if (imgEl.complete) {
            handleImageLoad();
        } else {
            imgEl.addEventListener('load', handleImageLoad, { once: true });
        }

        setCropperElements({
            image: cropper.getCropperImage(),
            selection: cropper.getCropperSelection(),
        });

        return () => {
            cropper.getCropperCanvas()?.remove();
            setCropperElements(null);
        };
    }, [imageUrl]);

    if (!file || !imageUrl) return null;

    const handleConfirmEdit = async () => {
        if (!cropperElements?.selection || !cropperElements?.image) {
            onClose();
            return;
        }

        try {
            const transform = cropperElements.image.$getTransform?.();
            const scaleX = transform ? Math.abs(transform[0]) : 1;
            const scaleY = transform ? Math.abs(transform[3]) : 1;

            const selWidth =
                typeof cropperElements.selection.width === 'number'
                    ? cropperElements.selection.width
                    : 0;
            const selHeight =
                typeof cropperElements.selection.height === 'number'
                    ? cropperElements.selection.height
                    : 0;

            const outputWidth = scaleX > 0 ? Math.round(selWidth / scaleX) : 0;
            const outputHeight =
                scaleY > 0 ? Math.round(selHeight / scaleY) : 0;

            if (outputWidth === 0 || outputHeight === 0) {
                console.error(
                    'Calculated output dimensions are zero, cannot crop.',
                );
                onClose();
                return;
            }

            const canvas = await cropperElements.selection.$toCanvas({
                width: outputWidth,
                height: outputHeight,
            });

            if (!canvas) {
                console.error('Failed to get canvas from cropper selection.');
                onClose();
                return;
            }

            canvas.toBlob(
                (blob: Blob | null) => {
                    if (blob) {
                        const editedFile = new File([blob], file.name, {
                            type: blob.type || file.type,
                            lastModified: Date.now(),
                        });
                        onSave(file, editedFile);
                    } else {
                        console.error('Failed to convert canvas to Blob.');
                    }
                    onClose();
                },
                file.type,
                0.92,
            );
        } catch (error) {
            console.error('Error getting cropped canvas:', error);
            onClose();
        }
    };

    return createPortal(
        <div
            id="image-preview-modal"
            className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
            style={{ zIndex: 9999 }}
            onClick={onClose}
        >
            <div
                className="card-enhanced flex w-full flex-col animate-scale-in m-auto overflow-y-auto"
                style={{
                    maxWidth: 'min(95vw, 1200px)',
                    maxHeight: 'min(95vh, 800px)',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-4 sm:p-6 pb-4 border-b border-border-light flex-shrink-0">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center flex-shrink-0">
                            <span className="material-symbols-outlined text-primary text-lg">
                                edit
                            </span>
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3 className="text-lg sm:text-xl font-bold text-text">
                                图片编辑
                            </h3>
                            <p className="text-xs sm:text-sm text-text-secondary truncate">
                                {file.name}
                            </p>
                        </div>
                    </div>
                    <button
                        className="w-10 h-10 rounded-xl bg-surface hover:bg-error/10 border border-border-light hover:border-error/20 flex items-center justify-center transition-all duration-200 group flex-shrink-0"
                        onClick={onClose}
                        title="关闭编辑器"
                    >
                        <span className="material-symbols-outlined text-text-secondary group-hover:text-error text-lg">
                            close
                        </span>
                    </button>
                </div>

                {/* Cropper Container */}
                <div className="cropper-container flex-1 min-h-[300px] sm:min-h-[400px] relative rounded-2xl overflow-hidden bg-surface border border-border-light mx-4 sm:mx-6 my-4">
                    <img
                        ref={imageRef}
                        src={imageUrl}
                        alt={`编辑 ${file.name}`}
                        className="block h-full w-full object-contain"
                    />
                </div>

                {/* Editing Controls */}
                {cropperElements?.image && (
                    <div className="px-4 sm:px-6 py-4 border-t border-border-light flex-shrink-0">
                        <h4 className="text-sm font-medium text-text mb-3 flex items-center gap-2">
                            <span className="material-symbols-outlined text-sm">
                                tune
                            </span>
                            编辑工具
                        </h4>
                        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                            <button
                                className="btn-enhanced btn-ghost-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() =>
                                    cropperElements.image.$zoom?.(0.1)
                                }
                                title="放大"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    zoom_in
                                </span>
                                <span className="hidden sm:inline">放大</span>
                            </button>
                            <button
                                className="btn-enhanced btn-ghost-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() =>
                                    cropperElements.image.$zoom?.(-0.1)
                                }
                                title="缩小"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    zoom_out
                                </span>
                                <span className="hidden sm:inline">缩小</span>
                            </button>
                            <button
                                className="btn-enhanced btn-ghost-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() =>
                                    cropperElements.image.$rotate?.('45deg')
                                }
                                title="右旋45°"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    rotate_right
                                </span>
                                <span className="hidden sm:inline">右旋</span>
                            </button>
                            <button
                                className="btn-enhanced btn-ghost-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() =>
                                    cropperElements.image.$rotate?.('-45deg')
                                }
                                title="左旋45°"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    rotate_left
                                </span>
                                <span className="hidden sm:inline">左旋</span>
                            </button>
                            <button
                                className="btn-enhanced btn-ghost-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() =>
                                    cropperElements.image.$scale?.(-1, 1)
                                }
                                title="水平翻转"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    flip
                                </span>
                                <span className="hidden sm:inline">水平</span>
                            </button>
                            <button
                                className="btn-enhanced btn-ghost-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() =>
                                    cropperElements.image.$scale?.(1, -1)
                                }
                                title="垂直翻转"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    flip
                                </span>
                                <span className="hidden sm:inline">垂直</span>
                            </button>
                            <button
                                className="btn-enhanced btn-warning-enhanced px-2 py-2 text-xs flex items-center justify-center gap-1 sm:px-3 sm:text-sm sm:gap-2"
                                onClick={() => {
                                    cropperElements.image.$resetTransform?.();
                                    cropperElements.image.$center?.('contain');
                                    cropperElements.selection?.$reset?.();
                                }}
                                title="重置"
                            >
                                <span className="material-symbols-outlined text-sm">
                                    refresh
                                </span>
                                <span className="hidden sm:inline">重置</span>
                            </button>
                        </div>
                    </div>
                )}

                {/* Action Buttons */}
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-border-light flex flex-col sm:flex-row gap-2 sm:gap-3 sm:justify-end flex-shrink-0">
                    <button
                        className="btn-enhanced btn-ghost-enhanced px-4 py-2 sm:px-6 sm:py-3 flex items-center justify-center gap-2 text-sm sm:text-base"
                        onClick={onClose}
                    >
                        <span className="material-symbols-outlined text-sm">
                            close
                        </span>
                        取消编辑
                    </button>
                    <button
                        className="btn-enhanced btn-primary-enhanced px-4 py-2 sm:px-6 sm:py-3 flex items-center justify-center gap-2 text-sm sm:text-base"
                        onClick={handleConfirmEdit}
                    >
                        <span className="material-symbols-outlined text-sm">
                            check
                        </span>
                        确认修改
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default ImageCropperModal;
