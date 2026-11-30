import * as RToast from "@radix-ui/react-toast";
import { Cross2Icon } from "@radix-ui/react-icons";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type ToastTone = "info" | "success" | "error";
type ToastItem = { id: number; message: string; tone: ToastTone };
type ToastFn = (message: string, tone?: ToastTone) => void;

const ToastContext = createContext<ToastFn | null>(null);

/** `const toast = useToast(); toast("Saved", "success")` */
export function useToast(): ToastFn {
  const fn = useContext(ToastContext);
  if (!fn) throw new Error("useToast must be used inside <ToastProvider>");
  return fn;
}

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const toast = useCallback<ToastFn>((message, tone = "info") => {
    setItems((cur) => [...cur.slice(-3), { id: nextId++, message, tone }]);
  }, []);
  const remove = (id: number) => setItems((cur) => cur.filter((t) => t.id !== id));
  const value = useMemo(() => toast, [toast]);
  return (
    <ToastContext.Provider value={value}>
      <RToast.Provider swipeDirection="right" duration={4500}>
        {children}
        {items.map((t) => (
          <RToast.Root
            key={t.id}
            className={`ui-toast ui-toast-${t.tone}`}
            type={t.tone === "error" ? "foreground" : "background"}
            onOpenChange={(open) => !open && remove(t.id)}
          >
            <RToast.Description className="ui-toast-text">{t.message}</RToast.Description>
            <RToast.Close className="ui-toast-close" aria-label="Close">
              <Cross2Icon />
            </RToast.Close>
          </RToast.Root>
        ))}
        <RToast.Viewport className="ui-toast-viewport" label="Notifications" />
      </RToast.Provider>
    </ToastContext.Provider>
  );
}
