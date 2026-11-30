import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api";
import { settingsPayloadFrom } from "../lib/settingsPayload";
import type { AppLanguage, HubSnapshot } from "../types";
import { useToast } from "../ui/Toast";

/**
 * The single source of truth is the HubSnapshot the Rust backend returns. No state library:
 * one reducer holds the latest snapshot; every command result replaces it.
 */
type State = { snapshot: HubSnapshot | null; busy: ReadonlySet<string> };
type Action =
  | { type: "snapshot"; snapshot: HubSnapshot }
  | { type: "busy"; key: string; on: boolean };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "snapshot":
      return { ...state, snapshot: action.snapshot };
    case "busy": {
      const next = new Set(state.busy);
      if (action.on) next.add(action.key);
      else next.delete(action.key);
      return { ...state, busy: next };
    }
  }
}

export interface RunOptions {
  /** Toast shown after success. */
  success?: string;
  /** Prefix for the error toast. */
  errorPrefix?: string;
}

export interface HubContextValue {
  /** Never null for children: the provider shows a splash until the first snapshot. */
  snapshot: HubSnapshot;
  lang: AppLanguage;
  /** Keys of in-flight `run()` calls, for spinners / disabling controls. */
  busy: ReadonlySet<string>;
  /**
   * Run a backend command: marks `key` busy, applies the returned snapshot, and turns a
   * failure into an error toast. Resolves to the new snapshot, or undefined on error.
   */
  run: (key: string, fn: () => Promise<HubSnapshot>, opts?: RunOptions) => Promise<HubSnapshot | undefined>;
  applySnapshot: (s: HubSnapshot) => void;
  setLanguage: (lang: AppLanguage) => Promise<void>;
}

const HubContext = createContext<HubContextValue | null>(null);

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error("useHub must be used inside <HubProvider>");
  return ctx;
}

const FAST_MS = 700; // some profile is starting
const SLOW_MS = 5000; // some profile is on: notice a tunnel that died

export function HubProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { snapshot: null, busy: new Set<string>() });
  const [loadError, setLoadError] = useState<string | null>(null);
  const toast = useToast();
  /** Bumped by every applied snapshot; a poll that started before it is stale and ignored. */
  const seq = useRef(0);

  const applySnapshot = useCallback((snapshot: HubSnapshot) => {
    seq.current += 1;
    dispatch({ type: "snapshot", snapshot });
  }, []);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      applySnapshot(await api.getHubSnapshot());
    } catch (err) {
      setLoadError(String(err));
    }
  }, [applySnapshot]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback<HubContextValue["run"]>(
    async (key, fn, opts) => {
      dispatch({ type: "busy", key, on: true });
      try {
        const snapshot = await fn();
        applySnapshot(snapshot);
        if (opts?.success) toast(opts.success, "success");
        return snapshot;
      } catch (err) {
        toast(`${opts?.errorPrefix ? `${opts.errorPrefix}: ` : ""}${String(err)}`, "error");
        return undefined;
      } finally {
        dispatch({ type: "busy", key, on: false });
      }
    },
    [applySnapshot, toast]
  );

  // One polling loop for the whole app (no per-screen timers to leak).
  const snapshot = state.snapshot;
  const pollMs = useMemo(() => {
    if (!snapshot) return 0;
    if (snapshot.profiles.some((p) => p.state === "preparing")) return FAST_MS;
    if (snapshot.profiles.some((p) => p.state === "on")) return SLOW_MS;
    return 0;
  }, [snapshot]);

  useEffect(() => {
    if (!pollMs) return;
    let cancelled = false;
    const id = window.setInterval(async () => {
      const startedAt = seq.current;
      try {
        const fresh = await api.getHubSnapshot();
        if (cancelled || seq.current !== startedAt) return; // a user action landed meanwhile
        dispatch({ type: "snapshot", snapshot: fresh });
      } catch {
        /* transient IPC failure: next tick retries */
      }
    }, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [pollMs]);

  const lang: AppLanguage = snapshot?.settings.language ?? "en";
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLanguage = useCallback(
    async (next: AppLanguage) => {
      const cur = state.snapshot;
      if (!cur || cur.settings.language === next) return;
      await run("language", () => api.saveSettings(settingsPayloadFrom(cur.settings, { language: next })));
    },
    [state.snapshot, run]
  );

  const value = useMemo<HubContextValue | null>(
    () =>
      snapshot
        ? { snapshot, lang, busy: state.busy, run, applySnapshot, setLanguage }
        : null,
    [snapshot, lang, state.busy, run, applySnapshot, setLanguage]
  );

  if (!value) {
    return (
      <div className="splash" role="status">
        {loadError ? (
          <>
            <p className="splash-error">{loadError}</p>
            <button type="button" className="ui-btn ui-btn-primary" onClick={() => void load()}>
              Retry
            </button>
          </>
        ) : (
          <p>Loading s-proxy…</p>
        )}
      </div>
    );
  }
  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}
