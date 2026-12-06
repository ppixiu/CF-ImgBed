import type { FunctionalComponent } from 'preact';

export interface DisplayApiKey {
    id: string;
    name: string;
    key: string;
    createdAt: string;
    lastUsedAt?: string;
    permissions: string[];
}

interface ApiKeyTableProps {
    apiKeys: DisplayApiKey[];
    disabled: boolean;
    onCopy: (apiKey: string) => void;
    onRevoke: (key: DisplayApiKey) => void;
}

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
};

const ApiKeyTable: FunctionalComponent<ApiKeyTableProps> = ({
    apiKeys,
    disabled,
    onCopy,
    onRevoke,
}) => {
    return (
        <div className="card-enhanced p-0 overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full min-w-full">
                    <thead className="bg-primary/5 border-b border-border-light">
                        <tr>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                名称
                            </th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                Key 前缀
                            </th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                创建日期
                            </th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                最后使用
                            </th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                权限
                            </th>
                            <th className="px-6 py-4 text-center text-xs font-semibold text-text-secondary uppercase tracking-wider">
                                操作
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border-light">
                        {apiKeys.map((key, index) => {
                            const displayPrefix = key.key
                                ? key.key.split('_').slice(0, 3).join('_')
                                : 'N/A';

                            return (
                                <tr
                                    key={key.id}
                                    className="hover:bg-primary/5 transition-colors duration-200 animate-fade-in"
                                    style={{
                                        animationDelay: `${index * 50}ms`,
                                    }}
                                >
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                                                <span className="material-symbols-outlined text-primary text-sm">
                                                    vpn_key
                                                </span>
                                            </div>
                                            <div>
                                                <div className="text-sm font-medium text-text">
                                                    {key.name || '未命名'}
                                                </div>
                                                <div className="text-xs text-text-secondary">
                                                    API Key
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-mono font-medium bg-surface border border-border-light text-text-secondary">
                                            {displayPrefix}...
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-text-secondary">
                                        {new Date(
                                            key.createdAt,
                                        ).toLocaleDateString(
                                            'zh-CN',
                                            DATE_OPTIONS,
                                        )}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        {key.lastUsedAt ? (
                                            <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 bg-success rounded-full"></div>
                                                <span className="text-sm text-text-secondary">
                                                    {new Date(
                                                        key.lastUsedAt,
                                                    ).toLocaleDateString(
                                                        'zh-CN',
                                                        DATE_OPTIONS,
                                                    )}
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 bg-warning rounded-full"></div>
                                                <span className="text-sm text-warning">
                                                    从未使用
                                                </span>
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex flex-wrap gap-1">
                                            {key.permissions.map(
                                                (permission, idx) => (
                                                    <span
                                                        key={idx}
                                                        className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-primary/10 text-primary border border-primary/20"
                                                    >
                                                        {permission}
                                                    </span>
                                                ),
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <button
                                                className="btn-enhanced btn-ghost-enhanced p-2 rounded-lg inline-flex items-center gap-1.5 text-sm hover:scale-105 transition-all duration-200"
                                                title="复制完整的 API Key"
                                                onClick={() => onCopy(key.key)}
                                                disabled={disabled}
                                            >
                                                <span className="material-symbols-outlined text-sm">
                                                    content_copy
                                                </span>
                                                <span>复制</span>
                                            </button>
                                            <button
                                                className="btn-enhanced btn-error-enhanced p-2 rounded-lg inline-flex items-center gap-1.5 text-sm hover:scale-105 transition-all duration-200"
                                                onClick={() => onRevoke(key)}
                                                disabled={disabled}
                                            >
                                                <span className="material-symbols-outlined text-sm">
                                                    delete
                                                </span>
                                                <span>撤销</span>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default ApiKeyTable;
