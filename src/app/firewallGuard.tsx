import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { firewallGuardStatus } from "../api";
import type { FirewallGuardView } from "../types";

interface GuardValue {
  /** null until the first answer arrives. */
  view: FirewallGuardView | null;
  /** True only while a check the user asked for runs (background checks never flip UI labels). */
  checking: boolean;
  /** The guard reported "active" or "problem" at least once here: a block rule existed, so the user relies on the hard block. */
  optedIn: boolean;
  recheck: (manual?: boolean) => void;
}

const GuardContext = createContext<GuardValue | null>(null);

const EVERY_MS = 15_000;
const OPTED_IN_KEY = "sproxy.firewall.optedIn";
const UNKNOWN: FirewallGuardView = { level: "unknown", problems: [], kernelDir: "" };

function readOptedIn(): boolean {
  try {
    return window.localStorage.getItem(OPTED_IN_KEY) === "1";
  } catch {
    return false;
  }
}

export function useFirewallGuard(): GuardValue {
  const v = useContext(GuardContext);
  if (!v) throw new Error("useFirewallGuard must be used inside <FirewallGuardProvider>");
  return v;
}

/**
 * One read-only check shared by every screen: on start, every 15 s while the window is visible,
 * and when it regains focus. A failed call is shown as "unknown", never as "active". Once a block
 * rule has been seen we remember it (localStorage), so LuLu, the rule or the AdsPower folder later
 * vanishing is shown as a problem instead of a quiet, dismissible hint. (Clearing the browser
 * storage forgets this; the state is not kept in state.json on purpose.)
 */
export function FirewallGuardProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<FirewallGuardView | null>(null);
  const [checking, setChecking] = useState(false);
  const [optedIn, setOptedIn] = useState(readOptedIn);
  const inFlight = useRef(false); // never overlap checks

  const recheck = useCallback((manual = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (manual) setChecking(true);
    firewallGuardStatus()
      .then((v) => {
        setView(v);
        // "problem" only exists when a covering block rule was found, so it also proves the user set it up.
        if (v.level === "active" || v.level === "problem") {
          try {
            window.localStorage.setItem(OPTED_IN_KEY, "1");
          } catch {
            /* private window: remembered for this session only */
          }
          setOptedIn(true);
        }
      })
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

  const value = useMemo(() => ({ view, checking, optedIn, recheck }), [view, checking, optedIn, recheck]);
  return <GuardContext.Provider value={value}>{children}</GuardContext.Provider>;
}
