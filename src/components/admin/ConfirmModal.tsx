import type { FunctionalComponent } from 'preact';
import BaseDialog from './BaseDialog';

export interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmText?: string;
    cancelText?: string;
}

const ConfirmModal: FunctionalComponent<ConfirmModalProps> = ({
    isOpen,
    title,
    message,
    onConfirm,
    onCancel,
    confirmText = '确定',
    cancelText = '取消',
}) => {
    return (
        <BaseDialog
            isOpen={isOpen}
            title={title || '请确认'}
            icon="help"
            iconVariant="warning"
            onClose={onCancel}
            actions={
                <>
                    <button
                        className="btn-enhanced btn-ghost-enhanced px-3 py-1.5 text-sm rounded-lg"
                        onClick={onCancel}
                    >
                        {cancelText}
                    </button>
                    <button
                        className="btn-enhanced btn-error-enhanced px-3 py-1.5 text-sm rounded-lg"
                        onClick={onConfirm}
                    >
                        {confirmText}
                    </button>
                </>
            }
        >
            <p className="text-text-secondary text-sm whitespace-pre-wrap leading-relaxed">
                {message}
            </p>
        </BaseDialog>
    );
};

export default ConfirmModal;
