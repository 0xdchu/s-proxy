import { CopyIcon, PlayIcon, PlusIcon, ReloadIcon, StopIcon } from "@radix-ui/react-icons";
import { useState, useRef } from "react";
import { useHub } from "../app/store";
import { useSharedUi } from "../app/shared-ui";
import { useLocal, useT } from "../i18n";
import { Button, EmptyState } from "../ui";
import "./HubScreen.css";
import { HUB_L } from "./HubScreen.strings";
import { AddBridgeModal, AddMultiModal } from "./hub/AddSlotModals";
import { AdaptersTable } from "./hub/AdaptersTable";
import { QuickConnectDeck } from "./hub/QuickConnectDeck";
import { SlotCard } from "./hub/SlotCard";
import { SummaryCard } from "./hub/SummaryCard";
import { useHubActions } from "./hub/useHubActions";

/** Advanced > Proxy Hub: system summary, slot cards, adapter diagnostics (+ quick-connect deck on wide windows). */
export function HubScreen() {
  const { snapshot, busy } = useHub();
  const t = useT();
  const L = useLocal(HUB_L);
  const actions = useHubActions();
  const [dialog, setDialog] = useState<"bridge" | "multi" | null>(null);
  const { checkAllBusy: checkingAll, setCheckAllBusy: setCheckingAll } = useSharedUi();
  const hasSlots = snapshot.slots.length > 0;

  const checkAllRunning = useRef(false); // synchronous guard: state alone lags one render behind a fast double click
  const checkAll = async () => {
    if (checkAllRunning.current || checkingAll) return;
    checkAllRunning.current = true;
    setCheckingAll(true);
    try {
      await actions.checkAll();
    } finally {
      checkAllRunning.current = false;
      setCheckingAll(false);
    }
  };

  return (
    <div className="hub-layout">
      <div className="hub-main">
        <SummaryCard actions={actions} />

        <section className="hub-slots" aria-labelledby="hub-slots-title">
          <div className="hub-slots-head">
            <h2 id="hub-slots-title" className="hub-section-title">
              {t.hub.slotsTitle}
            </h2>
            <div className="hub-slots-add">
              <Button variant="primary" size="sm" icon={<PlusIcon />} onClick={() => setDialog("multi")}>
                {L.addMulti}
              </Button>
              <Button size="sm" icon={<PlusIcon />} onClick={() => setDialog("bridge")}>
                {L.addAdapter}
              </Button>
            </div>
          </div>

          {hasSlots ? (
            <div className="hub-bulk">
              <Button size="sm" variant="secondary" loading={busy.has("hub:start-all")} icon={<PlayIcon />} onClick={() => void actions.startAll()}>
                {L.startAll}
              </Button>
              <Button size="sm" variant="secondary" loading={busy.has("hub:stop-all")} icon={<StopIcon />} onClick={() => void actions.stopAll()}>
                {L.stopAll}
              </Button>
              <Button size="sm" variant="secondary" loading={checkingAll} icon={<ReloadIcon />} onClick={() => void checkAll()}>
                {L.checkAll}
              </Button>
              <Button size="sm" variant="secondary" icon={<CopyIcon />} onClick={() => void actions.copyAllSocks5()}>
                {L.copyAll}
              </Button>
            </div>
          ) : null}

          {hasSlots ? (
            <div className="hub-slot-list">
              {snapshot.slots.map((slot) => (
                <SlotCard key={slot.id} slot={slot} actions={actions} />
              ))}
            </div>
          ) : (
            <EmptyState>{t.hub.emptySlots}</EmptyState>
          )}
        </section>

        <AdaptersTable />
      </div>

      <aside className="hub-deck-slot">
        <QuickConnectDeck />
      </aside>

      {dialog === "bridge" ? <AddBridgeModal onClose={() => setDialog(null)} onCreate={actions.createSlot} /> : null}
      {dialog === "multi" ? <AddMultiModal onClose={() => setDialog(null)} onCreate={actions.createSlot} /> : null}
    </div>
  );
}
