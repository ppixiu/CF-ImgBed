import type { FunctionalComponent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { FileWithHash } from '~/lib/image-processing';

interface DropZoneProps {
    files: FileWithHash[];
    onFilesAdded: (files: FileWithHash[]) => void;
}

const DropZone: FunctionalComponent<DropZoneProps> = ({
    files,
    onFilesAdded,
}) => {
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleDrop = (event: DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
            onFilesAdded(Array.from(event.dataTransfer.files));
        }
    };

    const handleInputChange = (event: Event) => {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files.length > 0) {
            onFilesAdded(Array.from(input.files));
            input.value = '';
        }
    };

    return (
        <div className="space-y-4">
            <div
                id="drop-zone"
                className={`w-full cursor-pointer text-center flex flex-col items-center justify-center group relative overflow-hidden bg-gradient-to-br from-surface to-surface-variant border-2 border-dashed rounded-[20px] transition-all duration-300 ease-out hover:border-primary hover:-translate-y-1 hover:shadow-lg hover:bg-primary/5 ${
                    isDragging
                        ? 'scale-105 border-primary bg-primary/10'
                        : 'border-border'
                }`}
                style={{
                    padding: '3rem 2rem',
                    minHeight: '200px',
                    height: 'auto',
                }}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
            >
                <div className="flex flex-col items-center">
                    <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300">
                        <span className="material-symbols-outlined text-3xl text-primary">
                            cloud_upload
                        </span>
                    </div>
                    <h3 className="text-xl font-semibold text-text mb-2">
                        拖拽上传图片
                    </h3>
                    <p className="text-text-secondary mb-4 max-w-md">
                        拖拽文件到此处，点击选择文件，或使用 Ctrl+V 粘贴图片
                    </p>
                    <div className="flex items-center gap-6 text-sm text-text-muted">
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-sm">
                                image
                            </span>
                            <span>支持多种格式</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-sm">
                                layers
                            </span>
                            <span>批量上传</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-sm">
                                edit
                            </span>
                            <span>实时编辑</span>
                        </div>
                    </div>
                </div>
                <input
                    ref={fileInputRef}
                    type="file"
                    id="file-input"
                    multiple
                    className="hidden"
                    accept="image/*"
                    onChange={handleInputChange}
                />
            </div>

            {files.length > 0 && (
                <div className="p-4 bg-primary/5 rounded-xl border border-primary/20 text-sm text-text-secondary break-words">
                    <strong>已选择 ({files.length}):</strong>
                    {files.length === 1 ? (
                        <span> {files[0].name}</span>
                    ) : (
                        <div className="mt-1 space-y-0.5">
                            {files.slice(0, 3).map((file, idx) => (
                                <span
                                    key={`${file.name}-${file.lastModified}-${idx}`}
                                    className="block"
                                >
                                    {file.name}
                                </span>
                            ))}
                            {files.length > 3 && (
                                <span className="block text-text-secondary">
                                    ...以及其他 {files.length - 3} 个文件
                                </span>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default DropZone;
