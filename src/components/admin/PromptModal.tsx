import type { FunctionalComponent } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import BaseDialog from './BaseDialog';

export interface PromptModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    initialValue?: string;
    onConfirm: (value: string) => void;
    onCancel: () => void;
    confirmText?: string;
    cancelText?: string;
    inputPlaceholder?: string;
}

const PromptModal: FunctionalComponent<PromptModalProps> = ({
    isOpen,
    title,
    message,
    initialValue = '',
    onConfirm,
    onCancel,
    confirmText = '确定',
    cancelText = '取消',
    inputPlaceholder = '请输入...',
}) => {
    const [inputValue, setInputValue] = useState(initialValue);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            setInputValue(initialValue);
        }
    }, [isOpen, initialValue]);

    const handleOpen = useCallback(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
    }, []);

    return (
        <BaseDialog
            isOpen={isOpen}
            title={title || '请输入'}
            icon="edit"
            iconVariant="primary"
            onClose={onCancel}
            onOpen={handleOpen}
            actions={
                <>
                    <button
                        className="btn-enhanced btn-ghost-enhanced px-3 py-1.5 text-sm rounded-lg"
                        onClick={onCancel}
                    >
                        {cancelText}
                    </button>
                    <button
                        className="btn-enhanced btn-primary-enhanced px-3 py-1.5 text-sm rounded-lg"
                        onClick={() => onConfirm(inputValue)}
                    >
                        {confirmText}
                    </button>
                </>
            }
        >
            {message && (
                <p className="text-text-secondary text-sm whitespace-pre-wrap leading-relaxed mb-3">
                    {message}
                </p>
            )}
            <div className="mb-2">
                <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onInput={(e) =>
                        setInputValue((e.target as HTMLInputElement).value)
                    }
                    placeholder={inputPlaceholder}
                    className="input-enhanced w-full !py-2 text-sm"
                />
            </div>
        </BaseDialog>
    );
};

export default PromptModal;
