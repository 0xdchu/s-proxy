import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";

export interface ConfirmOptions {
  title: string;
  /** Multi-line text is kept (white-space: pre-line). */
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * Replacement for window.confirm (which shows NOTHING in the macOS webview).
 *   const confirm = useConfirm();
 *   if (await confirm({ title, body, confirmLabel, cancelLabel, danger: true })) { ... }
 * Cancel is focused first (Radix AlertDialog default), so Enter never confirms a destructive action.
 */
export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return fn;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((o) => {
    // A second request while one is open resolves the first as "cancelled".
    resolver.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setOpts(o);
    });
  }, []);

  const settle = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpts(null);
  };
  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <AlertDialog.Root open={opts !== null} onOpenChange={(open) => !open && settle(false)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="ui-overlay" />
          <AlertDialog.Content className="ui-dialog" onEscapeKeyDown={() => settle(false)}>
            <AlertDialog.Title className="ui-dialog-title">{opts?.title}</AlertDialog.Title>
            <AlertDialog.Description className="ui-dialog-body">{opts?.body}</AlertDialog.Description>
            <div className="ui-dialog-footer">
              <AlertDialog.Cancel asChild>
                <Button variant="secondary" onClick={() => settle(false)}>
                  {opts?.cancelLabel}
                </Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button variant={opts?.danger ? "danger" : "primary"} onClick={() => settle(true)}>
                  {opts?.confirmLabel}
                </Button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ConfirmContext.Provider>
  );
}
