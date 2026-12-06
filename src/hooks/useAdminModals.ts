import { useCallback, useRef, useState } from 'preact/hooks';

export interface AlertModalOptions {
    inputValue?: string;
    inputReadOnly?: boolean;
    primaryButtonText?: string;
    onPrimaryAction?: () => void;
    secondaryButtonText?: string;
    onSecondaryAction?: () => void;
}

export interface AlertModalState extends AlertModalOptions {
    isOpen: boolean;
    title: string;
    message: string;
}

export interface ConfirmModalState {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel: () => void;
}

export interface PromptModalState {
    isOpen: boolean;
    title: string;
    message: string;
    initialValue: string;
    inputPlaceholder?: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: (value: string) => void;
    onCancel: () => void;
}

export function useAdminModals() {
    const [alertModal, setAlertModal] = useState<AlertModalState>({
        isOpen: false,
        title: '',
        message: '',
    });

    const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => {},
        onCancel: () => {},
    });

    const [promptModal, setPromptModal] = useState<PromptModalState>({
        isOpen: false,
        title: '',
        message: '',
        initialValue: '',
        onConfirm: () => {},
        onCancel: () => {},
    });

    // Guard against double-resolving when dialog 'close' fires after explicit confirm
    const confirmSettledRef = useRef(false);
    const promptSettledRef = useRef(false);

    const showAlert = useCallback(
        (title: string, message: string, options?: AlertModalOptions) => {
            setAlertModal({
                isOpen: true,
                title,
                message,
                ...options,
            });
        },
        [],
    );

    const closeAlertModal = useCallback(() => {
        setAlertModal((prev) => ({ ...prev, isOpen: false }));
    }, []);

    const showConfirm = useCallback(
        (
            title: string,
            message: string,
            confirmText: string = '确定',
            cancelText: string = '取消',
        ): Promise<boolean> => {
            confirmSettledRef.current = false;
            return new Promise((resolve) => {
                const settle = (value: boolean) => {
                    if (confirmSettledRef.current) return;
                    confirmSettledRef.current = true;
                    setConfirmModal((prev) => ({ ...prev, isOpen: false }));
                    resolve(value);
                };

                setConfirmModal({
                    isOpen: true,
                    title,
                    message,
                    confirmText,
                    cancelText,
                    onConfirm: () => settle(true),
                    onCancel: () => settle(false),
                });
            });
        },
        [],
    );

    const showPrompt = useCallback(
        (
            title: string,
            message: string,
            options?: {
                initialValue?: string;
                placeholder?: string;
                confirmText?: string;
                cancelText?: string;
            },
        ): Promise<string | null> => {
            promptSettledRef.current = false;
            return new Promise((resolve) => {
                const settle = (value: string | null) => {
                    if (promptSettledRef.current) return;
                    promptSettledRef.current = true;
                    setPromptModal((prev) => ({ ...prev, isOpen: false }));
                    resolve(value);
                };

                setPromptModal({
                    isOpen: true,
                    title,
                    message,
                    initialValue: options?.initialValue ?? '',
                    inputPlaceholder: options?.placeholder ?? '请输入...',
                    confirmText: options?.confirmText ?? '确定',
                    cancelText: options?.cancelText ?? '取消',
                    onConfirm: (value: string) => settle(value),
                    onCancel: () => settle(null),
                });
            });
        },
        [],
    );

    return {
        alertModal,
        confirmModal,
        promptModal,
        showAlert,
        closeAlertModal,
        showConfirm,
        showPrompt,
    };
}

export type AdminModalsController = ReturnType<typeof useAdminModals>;
