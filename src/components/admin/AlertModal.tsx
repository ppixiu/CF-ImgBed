import type { FunctionalComponent } from 'preact';
import BaseDialog from './BaseDialog';

export interface AlertModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    onClose: () => void;
    inputValue?: string;
    inputReadOnly?: boolean;
    primaryButtonText?: string;
    onPrimaryAction?: () => void;
    secondaryButtonText?: string;
    onSecondaryAction?: () => void;
}

const AlertModal: FunctionalComponent<AlertModalProps> = ({
    isOpen,
    title,
    message,
    onClose,
    inputValue,
    inputReadOnly = true,
    primaryButtonText,
    onPrimaryAction,
    secondaryButtonText,
    onSecondaryAction,
}) => {
    return (
        <BaseDialog
            isOpen={isOpen}
            title={title || '提示'}
            icon="info"
            iconVariant="primary"
            onClose={onClose}
            actions={
                <>
                    {secondaryButtonText && onSecondaryAction && (
                        <button
                            className="btn-enhanced btn-ghost-enhanced px-3 py-1.5 text-sm rounded-lg"
                            onClick={onSecondaryAction}
                        >
                            {secondaryButtonText}
                        </button>
                    )}
                    <button
                        className="btn-enhanced btn-primary-enhanced px-3 py-1.5 text-sm rounded-lg"
                        onClick={onPrimaryAction}
                    >
                        {primaryButtonText || '确定'}
                    </button>
                </>
            }
        >
            <p className="text-text-secondary text-sm whitespace-pre-wrap mb-3 leading-relaxed">
                {message}
            </p>
            {typeof inputValue === 'string' && (
                <div className="mb-2">
                    <input
                        type="text"
                        value={inputValue}
                        readOnly={inputReadOnly}
                        className="input-enhanced w-full font-mono text-xs !py-2"
                        onFocus={(e: FocusEvent) => {
                            const target = e.target as HTMLInputElement | null;
                            target?.select();
                        }}
                    />
                </div>
            )}
        </BaseDialog>
    );
};

export default AlertModal;
