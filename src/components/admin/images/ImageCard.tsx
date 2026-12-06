import type { FunctionalComponent } from 'preact';
import type { ImageMetadata } from '~/lib/consts';
import { buildImagePath, formatBytes, getFileExtension } from '~/lib/utils';

interface ImageCardProps {
    image: ImageMetadata;
    customImagePrefix?: string;
    isSelected: boolean;
    animationDelayMs: number;
    onToggleSelect: (imageId: string, checked: boolean) => void;
    onMove: (imageId: string) => void;
    onDelete: (imageId: string) => void;
}

const ImageCard: FunctionalComponent<ImageCardProps> = ({
    image,
    customImagePrefix,
    isSelected,
    animationDelayMs,
    onToggleSelect,
    onMove,
    onDelete,
}) => {
    const ext = getFileExtension(image.fileName, image.contentType);
    const url = buildImagePath(customImagePrefix, image.id, ext);

    return (
        <div
            className="group card-enhanced p-4 hover:shadow-lg transition-all duration-200 animate-fade-in"
            style={{ animationDelay: `${animationDelayMs}ms` }}
        >
            <div className="flex items-center justify-between mb-3">
                <input
                    type="checkbox"
                    className="w-4 h-4 text-primary bg-background border-2 border-border rounded focus:ring-primary/20 focus:ring-2"
                    checked={isSelected}
                    onChange={(e) =>
                        onToggleSelect(
                            image.id,
                            (e.target as HTMLInputElement).checked,
                        )
                    }
                />
                <span className="text-xs text-text-secondary">
                    {formatBytes(image.size)}
                </span>
            </div>

            <div className="aspect-square rounded-xl overflow-hidden bg-surface border border-border-light mb-3">
                <img
                    src={url}
                    alt={image.fileName}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    loading="lazy"
                />
            </div>

            <div className="space-y-2">
                <div
                    className="text-sm font-medium text-text truncate"
                    title={image.fileName}
                >
                    {image.fileName}
                </div>
                <div className="text-xs text-text-secondary">
                    {new Date(image.uploadedAt).toLocaleDateString('zh-CN')}
                </div>
                <div className="flex items-center gap-1">
                    <span
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-surface border border-border-light text-text-secondary truncate"
                        title={image.id}
                    >
                        {image.id.substring(0, 8)}...
                    </span>
                </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
                <button
                    className="btn-enhanced btn-ghost-enhanced flex-1 p-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-sm hover:scale-105 transition-all duration-200"
                    onClick={() => window.open(url, '_blank')}
                    title="查看图片"
                >
                    <span className="material-symbols-outlined text-sm">
                        visibility
                    </span>
                </button>
                <button
                    className="btn-enhanced btn-ghost-enhanced flex-1 p-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-sm hover:scale-105 transition-all duration-200"
                    onClick={() => onMove(image.id)}
                    title="移动图片"
                >
                    <span className="material-symbols-outlined text-sm">
                        drive_file_move
                    </span>
                </button>
                <button
                    className="btn-enhanced btn-error-enhanced flex-1 p-2 rounded-lg inline-flex items-center justify-center gap-1.5 text-sm hover:scale-105 transition-all duration-200"
                    onClick={() => onDelete(image.id)}
                    title="删除图片"
                >
                    <span className="material-symbols-outlined text-sm">
                        delete
                    </span>
                </button>
            </div>
        </div>
    );
};

export default ImageCard;
