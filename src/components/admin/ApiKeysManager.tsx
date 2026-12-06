import type { FunctionalComponent } from 'preact';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { actions } from 'astro:actions';
import { useAdminModals } from '~/hooks/useAdminModals';
import AdminModalsHost from './AdminModalsHost';
import ApiKeyTable, { type DisplayApiKey } from './api-keys/ApiKeyTable';

const ApiKeysManager: FunctionalComponent = () => {
    const [apiKeys, setApiKeys] = useState<DisplayApiKey[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const modals = useAdminModals();
    const { showAlert, closeAlertModal, showConfirm, showPrompt, alertModal } =
        modals;

    const sortedApiKeys = useMemo(
        () =>
            [...apiKeys].sort(
                (a, b) =>
                    new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime(),
            ),
        [apiKeys],
    );

    const fetchApiKeys = useCallback(async () => {
        setIsLoading(true);
        setErrorMessage(null);
        try {
            const result = await actions.admin.listApiKeys({});
            if (result.error) {
                throw new Error(result.error.message);
            }
            const validKeys = (result.data || []).filter(
                (key) => typeof key.id === 'string',
            );
            setApiKeys(validKeys as DisplayApiKey[]);
        } catch (error: any) {
            console.error('Failed to fetch API keys:', error);
            setErrorMessage(`无法加载 API Keys: ${error.message}`);
            showAlert('加载错误', `无法加载 API Keys: ${error.message}`);
            setApiKeys([]);
        } finally {
            setIsLoading(false);
        }
    }, [showAlert]);

    useEffect(() => {
        fetchApiKeys();
    }, [fetchApiKeys]);

    const handleGenerateKey = useCallback(
        async (name: string) => {
            setIsProcessing(true);
            setErrorMessage(null);
            try {
                const result = await actions.admin.createApiKey({
                    name: name.trim(),
                });
                if (result.error) {
                    throw new Error(result.error.message);
                }
                if (!result.data?.apiKey) {
                    throw new Error('从 createApiKey 操作未返回 API Key。');
                }
                const newApiKey = result.data.apiKey;
                showAlert('API Key 已生成', '请妥善保管您的 API Key。', {
                    inputValue: newApiKey,
                    inputReadOnly: true,
                    primaryButtonText: '复制并关闭',
                    onPrimaryAction: () => {
                        navigator.clipboard
                            .writeText(newApiKey)
                            .then(() =>
                                showAlert('已复制', 'API Key 已复制到剪贴板！'),
                            )
                            .catch((err) => {
                                console.error('无法复制 API Key: ', err);
                                showAlert(
                                    '复制失败',
                                    '无法自动复制，请手动复制。',
                                );
                            });
                        closeAlertModal();
                        fetchApiKeys();
                    },
                    secondaryButtonText: '关闭',
                    onSecondaryAction: () => {
                        closeAlertModal();
                        fetchApiKeys();
                    },
                });
            } catch (error: any) {
                console.error('生成 API Key 失败:', error);
                showAlert('生成失败', `生成 API Key 失败: ${error.message}`);
            } finally {
                setIsProcessing(false);
            }
        },
        [showAlert, closeAlertModal, fetchApiKeys],
    );

    const handleOpenGenerateModal = useCallback(async () => {
        const keyName = await showPrompt(
            '生成 API Key',
            '请输入新 API Key 的名称 (可选):',
            {
                initialValue: '',
                placeholder: '例如：My Test Key',
                confirmText: '生成',
            },
        );
        if (keyName !== null) {
            handleGenerateKey(keyName);
        }
    }, [showPrompt, handleGenerateKey]);

    const executeRevokeAction = useCallback(
        async (keyToExecute: DisplayApiKey) => {
            setIsProcessing(true);
            setErrorMessage(null);
            try {
                const result = await actions.admin.revokeApiKey({
                    keyId: keyToExecute.id,
                });
                if (result.error) {
                    throw new Error(result.error.message);
                }
                showAlert(
                    '操作成功',
                    result.data?.message ||
                        `API Key "${keyToExecute.name || keyToExecute.key}" 已成功撤销。`,
                );
                fetchApiKeys();
            } catch (error: any) {
                console.error(
                    `[ApiKeysManager] Error revoking API Key ${keyToExecute.id}:`,
                    error,
                );
                showAlert('撤销失败', `撤销 API Key 失败: ${error.message}`);
            } finally {
                setIsProcessing(false);
            }
        },
        [showAlert, fetchApiKeys],
    );

    const handleOpenRevokeModal = useCallback(
        async (key: DisplayApiKey) => {
            const keyIdentifier =
                key.name ||
                (key.key
                    ? key.key.split('_').slice(0, 3).join('_')
                    : '未知Key');
            const confirmed = await showConfirm(
                '确认撤销 API Key',
                `您确定要撤销 API Key "${keyIdentifier}" 吗？此操作不可逆。`,
                '确认撤销',
                '取消',
            );
            if (confirmed) {
                executeRevokeAction(key);
            }
        },
        [showConfirm, executeRevokeAction],
    );

    const handleCopyKey = useCallback(
        async (apiKeyToCopy: string) => {
            if (!apiKeyToCopy) {
                showAlert('复制错误', '没有可复制的 API Key。');
                return;
            }
            try {
                await navigator.clipboard.writeText(apiKeyToCopy);
                showAlert('已复制', 'API Key 已成功复制到剪贴板！');
            } catch (err) {
                console.error('无法复制 API Key: ', err);
                showAlert(
                    '复制失败',
                    '无法自动将 API Key 复制到剪贴板。请手动选择并复制。',
                );
            }
        },
        [showAlert],
    );

    let content;
    if (isLoading && apiKeys.length === 0) {
        content = (
            <div className="card-enhanced p-8 text-center animate-pulse">
                <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                </div>
                <h3 className="text-lg font-medium text-text mb-2">
                    正在加载 API Keys
                </h3>
                <p className="text-text-secondary">请稍等片刻...</p>
            </div>
        );
    } else if (errorMessage && !alertModal.isOpen && apiKeys.length === 0) {
        content = (
            <div className="card-enhanced p-6 border-error/20 bg-error/5">
                <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-error/10 rounded-xl flex items-center justify-center flex-shrink-0">
                        <span className="material-symbols-outlined text-error">
                            error
                        </span>
                    </div>
                    <div>
                        <h3 className="font-medium text-error mb-1">
                            加载失败
                        </h3>
                        <p className="text-text-secondary text-sm">
                            {errorMessage}
                        </p>
                    </div>
                </div>
            </div>
        );
    } else if (apiKeys.length === 0 && !isLoading) {
        content = (
            <div className="card-enhanced p-12 text-center">
                <div className="w-20 h-20 bg-success/5 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <span className="material-symbols-outlined text-success text-4xl">
                        vpn_key
                    </span>
                </div>
                <h3 className="text-2xl font-bold text-text mb-3">
                    暂无 API Keys
                </h3>
                <p className="text-text-secondary mb-8 max-w-md mx-auto">
                    您还没有创建任何 API Key。生成一个 API Key
                    以便通过程序访问，支持 PicGo 等第三方工具。
                </p>
                <button
                    onClick={handleOpenGenerateModal}
                    className="btn-enhanced btn-primary-enhanced px-6 py-3 rounded-xl inline-flex items-center gap-2"
                    disabled={isProcessing || isLoading}
                >
                    <span className="material-symbols-outlined">add</span>
                    <span>生成首个 API Key</span>
                </button>
            </div>
        );
    } else {
        content = (
            <ApiKeyTable
                apiKeys={sortedApiKeys}
                disabled={isProcessing || isLoading}
                onCopy={handleCopyKey}
                onRevoke={handleOpenRevokeModal}
            />
        );
    }

    return (
        <>
            <div className="flex justify-end items-center mb-6">
                <button
                    onClick={handleOpenGenerateModal}
                    className="btn-enhanced btn-primary-enhanced px-6 py-3 rounded-xl inline-flex items-center gap-2 hover:scale-105 transition-all duration-200"
                    disabled={isProcessing || isLoading}
                >
                    {isLoading && apiKeys.length === 0 ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                            <span>加载中</span>
                        </>
                    ) : isProcessing ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                            <span>处理中</span>
                        </>
                    ) : (
                        <>
                            <span className="material-symbols-outlined">
                                add
                            </span>
                            <span>生成新的 API Key</span>
                        </>
                    )}
                </button>
            </div>

            {errorMessage && !alertModal.isOpen && apiKeys.length > 0 && (
                <div className="card-enhanced p-4 mb-6 border-error/20 bg-error/5">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 bg-error/10 rounded-xl flex items-center justify-center flex-shrink-0">
                            <span className="material-symbols-outlined text-error">
                                error
                            </span>
                        </div>
                        <div>
                            <h3 className="font-medium text-error mb-1">
                                操作失败
                            </h3>
                            <p className="text-text-secondary text-sm">
                                {errorMessage}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {content}
            <AdminModalsHost modals={modals} />
        </>
    );
};

export default ApiKeysManager;
