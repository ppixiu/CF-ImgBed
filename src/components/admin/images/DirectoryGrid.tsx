import type { FunctionalComponent } from 'preact';

interface DirectoryGridProps {
    directories: string[];
    currentPath: string;
    onOpenDirectory: (path: string) => void;
}

const DirectoryGrid: FunctionalComponent<DirectoryGridProps> = ({
    directories,
    currentPath,
    onOpenDirectory,
}) => {
    if (directories.length === 0) return null;

    return (
        <div className="card-enhanced p-6">
            <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 bg-warning/10 rounded-lg flex items-center justify-center">
                    <span className="material-symbols-outlined text-warning text-sm">
                        folder
                    </span>
                </div>
                <h4 className="font-medium text-text">文件夹</h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {directories.map((dirName, index) => (
                    <div
                        key={dirName}
                        className="group p-4 border border-border-light rounded-xl hover:border-primary/20 hover:bg-primary/5 transition-all duration-200 cursor-pointer animate-fade-in"
                        style={{ animationDelay: `${index * 50}ms` }}
                        onClick={() =>
                            onOpenDirectory(
                                currentPath
                                    ? `${currentPath}/${dirName}`
                                    : dirName,
                            )
                        }
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-warning/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200">
                                <span className="material-symbols-outlined text-warning">
                                    folder
                                </span>
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-text truncate">
                                    {dirName}
                                </div>
                                <div className="text-xs text-text-secondary">
                                    文件夹
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default DirectoryGrid;
