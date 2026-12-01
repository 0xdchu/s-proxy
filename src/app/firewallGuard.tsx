import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { firewallGuardStatus } from "../api";
import type { FirewallGuardView } from "../types";

interface GuardValue {
  /** null until the first answer arrives. */
  view: FirewallGuardView | null;
  checking: boolean;
  recheck: () => void;
}

const GuardContext = createContext<GuardValue | null>(null);

const EVERY_MS = 15_000;
const UNKNOWN: FirewallGuardView = { level: "unknown", problems: [], kernelDir: "" };

export function useFirewallGuard(): GuardValue {
  const v = useContext(GuardContext);
  if (!v) throw new Error("useFirewallGuard must be used inside <FirewallGuardProvider>");
  return v;
}

/**
 * One read-only check shared by every screen: on start, every 15 s while the window is visible,
 * and when it regains focus. A failed call is shown as "unknown", never as "active".
 */
export function FirewallGuardProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<FirewallGuardView | null>(null);
  const [checking, setChecking] = useState(false);
  const inFlight = useRef(false); // never overlap checks

  const recheck = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    firewallGuardStatus()
      .then(setView)
      .catch(() => setView(UNKNOWN))
      .finally(() => {
        inFlight.current = false;
        setChecking(false);
      });
  }, []);

  useEffect(() => {
    recheck();
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") recheck();
    }, EVERY_MS);
    const onFocus = () => recheck();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("focus", onFocus);
    };
  }, [recheck]);

  const value = useMemo(() => ({ view, checking, recheck }), [view, checking, recheck]);
  return <GuardContext.Provider value={value}>{children}</GuardContext.Provider>;
}
