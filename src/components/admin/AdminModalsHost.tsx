import type { FunctionalComponent } from 'preact';
import type { AdminModalsController } from '~/hooks/useAdminModals';
import AlertModal from './AlertModal';
import ConfirmModal from './ConfirmModal';
import PromptModal from './PromptModal';

interface AdminModalsHostProps {
    modals: AdminModalsController;
}

const AdminModalsHost: FunctionalComponent<AdminModalsHostProps> = ({
    modals,
}) => {
    const { alertModal, confirmModal, promptModal, closeAlertModal } = modals;

    return (
        <>
            <AlertModal
                isOpen={alertModal.isOpen}
                title={alertModal.title}
                message={alertModal.message}
                inputValue={alertModal.inputValue}
                inputReadOnly={alertModal.inputReadOnly}
                primaryButtonText={alertModal.primaryButtonText}
                onPrimaryAction={alertModal.onPrimaryAction}
                secondaryButtonText={alertModal.secondaryButtonText}
                onSecondaryAction={alertModal.onSecondaryAction}
                onClose={closeAlertModal}
            />
            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText={confirmModal.confirmText}
                cancelText={confirmModal.cancelText}
                onConfirm={confirmModal.onConfirm}
                onCancel={confirmModal.onCancel}
            />
            <PromptModal
                isOpen={promptModal.isOpen}
                title={promptModal.title}
                message={promptModal.message}
                initialValue={promptModal.initialValue}
                inputPlaceholder={promptModal.inputPlaceholder}
                confirmText={promptModal.confirmText}
                cancelText={promptModal.cancelText}
                onConfirm={promptModal.onConfirm}
                onCancel={promptModal.onCancel}
            />
        </>
    );
};

export default AdminModalsHost;
