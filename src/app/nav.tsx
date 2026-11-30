import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type AdvancedTab = "hub" | "status" | "catalog" | "providers" | "linker" | "settings";
export type PrimaryTab = "profiles" | "advanced";

export interface NavValue {
  tab: PrimaryTab;
  advanced: AdvancedTab;
  setTab: (t: PrimaryTab) => void;
  setAdvanced: (t: AdvancedTab) => void;
  /** Jump to an Advanced sub-screen from anywhere (e.g. "import .conf" -> settings). */
  goAdvanced: (t: AdvancedTab) => void;
}

const NavContext = createContext<NavValue | null>(null);

export function useNav(): NavValue {
  const v = useContext(NavContext);
  if (!v) throw new Error("useNav must be used inside <NavProvider>");
  return v;
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<PrimaryTab>("profiles");
  const [advanced, setAdvanced] = useState<AdvancedTab>("hub");
  const goAdvanced = useCallback((t: AdvancedTab) => {
    setAdvanced(t);
    setTab("advanced");
  }, []);
  const value = useMemo(
    () => ({ tab, advanced, setTab, setAdvanced, goAdvanced }),
    [tab, advanced, goAdvanced]
  );
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}
