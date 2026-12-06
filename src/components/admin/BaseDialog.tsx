import type { ComponentChildren, FunctionalComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

export interface BaseDialogProps {
    isOpen: boolean;
    title: string;
    icon: string;
    iconVariant?: 'primary' | 'warning' | 'error';
    onClose: () => void;
    onOpen?: () => void;
    children: ComponentChildren;
    actions: ComponentChildren;
}

const ICON_VARIANT_STYLES = {
    primary: {
        wrapper: 'bg-primary/10',
        icon: 'text-primary',
    },
    warning: {
        wrapper: 'bg-warning/10',
        icon: 'text-warning',
    },
    error: {
        wrapper: 'bg-error/10',
        icon: 'text-error',
    },
} as const;

const BaseDialog: FunctionalComponent<BaseDialogProps> = ({
    isOpen,
    title,
    icon,
    iconVariant = 'primary',
    onClose,
    onOpen,
    children,
    actions,
}) => {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const modal = dialogRef.current;
        if (!modal) return;

        if (isOpen) {
            if (!modal.open) {
                modal.showModal();
                onOpen?.();
            }
        } else if (modal.open) {
            modal.close();
        }
    }, [isOpen, onOpen]);

    useEffect(() => {
        const modal = dialogRef.current;
        if (!modal) return;

        const handleDialogClose = () => {
            onClose();
        };
        modal.addEventListener('close', handleDialogClose);
        return () => {
            modal.removeEventListener('close', handleDialogClose);
        };
    }, [onClose]);

    const handleBackdropClick = (e: MouseEvent) => {
        if (e.target === dialogRef.current) {
            dialogRef.current?.close();
        }
    };

    const iconStyle = ICON_VARIANT_STYLES[iconVariant];

    return (
        <dialog ref={dialogRef} className="modal" onClick={handleBackdropClick}>
            <div className="card-enhanced p-0 w-[22rem] max-w-[calc(100vw-2rem)] mx-auto my-auto text-sm">
                <div className="p-5">
                    <div className="flex items-center gap-3 mb-3">
                        <div
                            className={`w-8 h-8 ${iconStyle.wrapper} rounded-lg flex items-center justify-center flex-shrink-0`}
                        >
                            <span
                                className={`material-symbols-outlined text-lg ${iconStyle.icon}`}
                            >
                                {icon}
                            </span>
                        </div>
                        <h3 className="text-base font-semibold text-text">
                            {title}
                        </h3>
                    </div>
                    {children}
                </div>

                <div className="px-5 py-3 bg-surface/50 border-t border-border-light flex flex-wrap justify-end gap-2">
                    <form method="dialog" className="flex flex-wrap gap-2">
                        {actions}
                    </form>
                </div>
            </div>
        </dialog>
    );
};

export default BaseDialog;
