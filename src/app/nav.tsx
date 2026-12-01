import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/** Every screen is a top-level destination in the rail (no "Advanced" folder). */
export type Screen = "profiles" | "hub" | "status" | "catalog" | "providers" | "linker" | "settings";

export interface NavValue {
  screen: Screen;
  /** Go to a screen from anywhere (e.g. "import .conf" -> settings). */
  go: (s: Screen) => void;
}

const NavContext = createContext<NavValue | null>(null);

export function useNav(): NavValue {
  const v = useContext(NavContext);
  if (!v) throw new Error("useNav must be used inside <NavProvider>");
  return v;
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [screen, go] = useState<Screen>("profiles");
  const value = useMemo(() => ({ screen, go }), [screen]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}
