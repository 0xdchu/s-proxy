import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { detectSystemTimezoneInfo } from "../lib/tz";
import type { VpnProvider } from "../types";

/** Selection state that more than one screen reads (catalog <-> quick-connect deck). Not backend state. */
export interface SharedUi {
  /** Timezone group the catalog filters by (defaults to the machine's own). */
  catalogTz: string;
  setCatalogTz: (v: string) => void;
  /** Provider the catalog is filtered to ("all" = no filter); the Providers screen presets it. */
  catalogProvider: "all" | VpnProvider;
  setCatalogProvider: (v: "all" | VpnProvider) => void;
  /** A "check all slot IPs" run is in flight (Hub and Status both offer it and both stay mounted). */
  checkAllBusy: boolean;
  setCheckAllBusy: (v: boolean) => void;
  /** Slot highlighted in the quick-connect deck ("" = none). */
  deckSlotId: string;
  setDeckSlotId: (v: string) => void;
  /** Location chosen in the deck for the next quick-connect ("" = auto). */
  deckLocationId: string;
  setDeckLocationId: (v: string) => void;
}

const Ctx = createContext<SharedUi | null>(null);

export function useSharedUi(): SharedUi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSharedUi must be used inside <SharedUiProvider>");
  return v;
}

export function SharedUiProvider({ children }: { children: ReactNode }) {
  const [catalogTz, setCatalogTz] = useState(() => detectSystemTimezoneInfo().tzGroup);
  const [catalogProvider, setCatalogProvider] = useState<"all" | VpnProvider>("all");
  const [checkAllBusy, setCheckAllBusy] = useState(false);
  const [deckSlotId, setDeckSlotId] = useState("");
  const [deckLocationId, setDeckLocationId] = useState("");
  const value = useMemo(
    () => ({ catalogTz, setCatalogTz, catalogProvider, setCatalogProvider, checkAllBusy, setCheckAllBusy, deckSlotId, setDeckSlotId, deckLocationId, setDeckLocationId }),
    [catalogTz, catalogProvider, checkAllBusy, deckSlotId, deckLocationId]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
