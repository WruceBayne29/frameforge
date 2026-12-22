import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

/**
 * A modal dialog on Base UI: focus is trapped and returned, Escape and the backdrop close it.
 * Always open while mounted; the parent unmounts it to close.
 */
export function Modal({
  title,
  onClose,
  className = '',
  testId,
  children,
}: {
  title: string;
  onClose: () => void;
  className?: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-backdrop" />
        <Dialog.Viewport className="modal-viewport">
          <Dialog.Popup className={`modal${className ? ` ${className}` : ''}`} data-testid={testId}>
            <header className="modal-head">
              <Dialog.Title className="modal-title">{title}</Dialog.Title>
              <Dialog.Close className="icon-btn" aria-label="Close">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </Dialog.Close>
            </header>
            <div className="modal-body">{children}</div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
