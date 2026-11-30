import * as Dialog from "@radix-ui/react-dialog";
import { Cross2Icon } from "@radix-ui/react-icons";
import type { ReactNode } from "react";

/** General dialog (forms etc.). For yes/no questions use useConfirm() instead. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  closeLabel = "Close",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="ui-overlay" />
        <Dialog.Content className="ui-dialog" aria-describedby={description ? undefined : undefined}>
          <Dialog.Title className="ui-dialog-title">{title}</Dialog.Title>
          {description ? <Dialog.Description className="ui-dialog-body">{description}</Dialog.Description> : null}
          <div className="ui-dialog-content">{children}</div>
          {footer ? <div className="ui-dialog-footer">{footer}</div> : null}
          <Dialog.Close className="ui-dialog-x" aria-label={closeLabel}>
            <Cross2Icon />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
