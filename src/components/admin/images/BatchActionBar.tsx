import type { FunctionalComponent } from 'preact';

interface BatchActionBarProps {
    totalSelectedCount: number;
    hasSelectedImages: boolean;
    allSelected: boolean;
    onSelectAllChange: (checked: boolean) => void;
    onBatchMove: () => void;
    onBatchDelete: () => void;
}

const BatchActionBar: FunctionalComponent<BatchActionBarProps> = ({
    totalSelectedCount,
    hasSelectedImages,
    allSelected,
    onSelectAllChange,
    onBatchMove,
    onBatchDelete,
}) => {
    return (
        <div className="card-enhanced p-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                        <span className="material-symbols-outlined text-primary text-sm">
                            checklist
                        </span>
                    </div>
                    <div>
                        <div className="text-sm font-medium text-text">
                            批量操作
                        </div>
                        <div className="text-xs text-text-secondary">
                            已选中{' '}
                            <span className="font-medium text-text">
                                {totalSelectedCount}
                            </span>{' '}
                            项
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <input
                        type="checkbox"
                        className="w-4 h-4 text-primary bg-background border-2 border-border rounded focus:ring-primary/20 focus:ring-2"
                        onChange={(e) =>
                            onSelectAllChange(
                                (e.target as HTMLInputElement).checked,
                            )
                        }
                        checked={allSelected}
                        title={allSelected ? '取消全选' : '全选'}
                    />
                    <button
                        className="btn-enhanced btn-ghost-enhanced px-4 py-2 rounded-lg inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!hasSelectedImages}
                        onClick={onBatchMove}
                        title="批量移动选中的图片"
                    >
                        <span className="material-symbols-outlined text-sm">
                            drive_file_move
                        </span>
                        <span>批量移动</span>
                    </button>
                    <button
                        className="btn-enhanced btn-error-enhanced px-4 py-2 rounded-lg inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!hasSelectedImages}
                        onClick={onBatchDelete}
                        title="批量删除选中的图片"
                    >
                        <span className="material-symbols-outlined text-sm">
                            delete
                        </span>
                        <span>批量删除</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BatchActionBar;
