import type { FunctionalComponent } from 'preact';

export interface ImagePreviewItem {
    file: File;
    url: string;
}

interface FilePreviewGridProps {
    previews: ImagePreviewItem[];
    onEdit: (file: File) => void;
    onRemove: (index: number) => void;
}

const FilePreviewGrid: FunctionalComponent<FilePreviewGridProps> = ({
    previews,
    onEdit,
    onRemove,
}) => {
    if (previews.length === 0) return null;

    return (
        <div className="card-enhanced p-6 bg-gradient-subtle border-primary/10">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary text-lg">
                        photo_library
                    </span>
                </div>
                <div>
                    <h4 className="font-semibold text-text text-lg">
                        已选择的图片
                    </h4>
                    <p className="text-sm text-text-secondary">
                        共 {previews.length} 个文件
                    </p>
                </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {previews.map((preview, index) => (
                    <div
                        key={`${preview.file.name}-${preview.file.lastModified}-${index}`}
                        className="relative aspect-square cursor-pointer overflow-hidden rounded-2xl bg-surface border border-border-light hover:border-primary/50 hover:shadow-lg transition-all duration-300 group"
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit(preview.file);
                        }}
                    >
                        <img
                            src={preview.url}
                            alt={`预览 ${preview.file.name}`}
                            className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                            <span className="material-symbols-outlined text-white text-2xl">
                                edit
                            </span>
                        </div>
                        <button
                            type="button"
                            className="absolute top-2 right-2 w-6 h-6 bg-error hover:bg-error/80 text-white rounded-full flex items-center justify-center hover:scale-110 transition-all duration-200 shadow-md"
                            title={`移除 ${preview.file.name}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                onRemove(index);
                            }}
                        >
                            <span className="material-symbols-outlined text-sm">
                                close
                            </span>
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default FilePreviewGrid;
