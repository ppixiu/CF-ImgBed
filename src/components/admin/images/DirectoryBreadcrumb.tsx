import { Fragment, type FunctionalComponent } from 'preact';
import { formatBytes } from '~/lib/utils';

interface DirectoryBreadcrumbProps {
    currentPath: string;
    totalSize?: number;
    onNavigate: (path: string) => void;
}

const DirectoryBreadcrumb: FunctionalComponent<DirectoryBreadcrumbProps> = ({
    currentPath,
    totalSize,
    onNavigate,
}) => {
    const segments = currentPath.split('/').filter(Boolean);

    return (
        <div className="card-enhanced p-6">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                        <span className="material-symbols-outlined text-primary">
                            folder_open
                        </span>
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-text">
                            当前目录
                        </h3>
                        <p className="text-text-secondary text-sm">
                            浏览和管理图片文件
                        </p>
                    </div>
                </div>
                {typeof totalSize === 'number' && (
                    <div className="flex items-center gap-2 text-sm text-text-secondary">
                        <span className="material-symbols-outlined text-xs">
                            data_usage
                        </span>
                        <span>总大小：{formatBytes(totalSize)}</span>
                    </div>
                )}
            </div>

            <div className="flex items-center space-x-2 flex-wrap text-sm">
                <span className="material-symbols-outlined text-primary text-base">
                    folder
                </span>
                <button
                    className="text-primary hover:text-primary-dark transition-colors font-medium"
                    onClick={(e) => {
                        e.preventDefault();
                        onNavigate('');
                    }}
                >
                    根目录
                </button>
                {segments.map((segment, index) => {
                    const segmentPath = segments.slice(0, index + 1).join('/');
                    const isLast = index === segments.length - 1;

                    return (
                        <Fragment key={segmentPath}>
                            <span className="text-text-muted">/</span>
                            {isLast ? (
                                <span className="text-text font-medium px-2 py-1 bg-primary/10 rounded-lg">
                                    {segment}
                                </span>
                            ) : (
                                <button
                                    className="text-primary hover:text-primary-dark transition-colors font-medium"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        onNavigate(segmentPath);
                                    }}
                                >
                                    {segment}
                                </button>
                            )}
                        </Fragment>
                    );
                })}
            </div>
        </div>
    );
};

export default DirectoryBreadcrumb;
