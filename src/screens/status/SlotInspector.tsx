import { ChevronRightIcon, ReloadIcon } from "@radix-ui/react-icons";
import { useRef, useState } from "react";
import { api } from "../../api";
import { useHub } from "../../app/store";
import { useSharedUi } from "../../app/shared-ui";
import { fmt, useLocal, useT } from "../../i18n";
import { formatBytes } from "../../lib/format";
import type { I18nStrings } from "../../strings";
import type { ProxySlotView } from "../../types";
import { Badge, Button, Card, CardHeader, EmptyState, Tip, useToast, type Tone } from "../../ui";
import { STATUS_STRINGS } from "../StatusScreen.strings";

function slotStatusBadge(status: ProxySlotView["status"], t: I18nStrings): { tone: Tone; label: string } {
  switch (status) {
    case "running":
      return { tone: "success", label: t.status.running };
    case "stopped":
      return { tone: "neutral", label: t.status.stopped };
    case "kill_switch":
      return { tone: "warning", label: t.status.killSwitch };
    case "error":
      return { tone: "danger", label: t.status.error };
  }
}

function leakBadge(slot: ProxySlotView, t: I18nStrings): { tone: Tone; label: string } {
  switch (slot.egress?.leakStatus) {
    case "safe":
      return { tone: "success", label: t.status.leakSafe };
    case "leak_blocked":
      return { tone: "danger", label: t.status.leakBlocked };
    case "error":
      return { tone: "warning", label: t.status.leakError };
    default:
      return { tone: "neutral", label: t.status.leakUnchecked };
  }
}

/** Master-detail: slot list on the left, egress/leak details of the picked slot on the right (stacked when narrow). */
export function SlotInspector() {
  const t = useT();
  const L = useLocal(STATUS_STRINGS);
  const { snapshot, busy, run } = useHub();
  const toast = useToast();
  const [pickedId, setPickedId] = useState("");

  const slots = snapshot.slots;
  const slot = slots.find((s) => s.id === pickedId) ?? slots[0];
  const { checkAllBusy: checkingAll, setCheckAllBusy: setCheckingAll } = useSharedUi();
  const checkAllRunning = useRef(false);

  async function checkSlot(slotId: string): Promise<void> {
    const res = await run(`slot:check:${slotId}`, () => api.checkSlotIp(slotId));
    const egress = res?.slots.find((s) => s.id === slotId)?.egress;
    if (!egress) return;
    if (egress.leakStatus === "safe") {
      toast(fmt(L.safeToast, { ip: egress.exitIp, country: egress.country, ms: egress.latencyMs }), "success");
    } else if (egress.leakStatus === "leak_blocked") {
      toast(fmt(L.leakToast, { msg: egress.errorMessage }), "error");
    }
  }

  async function checkAll(): Promise<void> {
    if (checkAllRunning.current || checkingAll) return;
    const running = slots.filter((s) => s.status === "running");
    if (running.length === 0) {
      toast(L.checkAllNone, "info");
      return;
    }
    checkAllRunning.current = true;
    setCheckingAll(true);
    toast(fmt(L.checkAllStart, { n: running.length }), "info");
    try {
      // Sequential on purpose: each check goes through its own tunnel and the provider API is rate-limited.
      for (const s of running) await checkSlot(s.id);
    } finally {
      checkAllRunning.current = false;
      setCheckingAll(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title={L.slotsTitle}
        description={L.slotsDesc}
        actions={
          <Button
            size="sm"
            variant="secondary"
            icon={<ReloadIcon />}
            loading={checkingAll}
            disabled={slots.length === 0 || checkingAll}
            onClick={() => void checkAll()}
          >
            {L.checkAll}
          </Button>
        }
      />
      <div className="st-body">
        {slots.length === 0 || !slot ? (
          <EmptyState>{L.slotsEmpty}</EmptyState>
        ) : (
          <div className="st-split">
            <ul className="st-slot-list" aria-label={L.slotListLabel}>
              {slots.map((s) => {
                const st = slotStatusBadge(s.status, t);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="st-slot-btn"
                      aria-current={s.id === slot.id ? "true" : undefined}
                      onClick={() => setPickedId(s.id)}
                    >
                      <span className="st-slot-name" title={s.name}>
                        {s.name || L.unnamed}
                      </span>
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <ChevronRightIcon className="st-slot-chevron" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <SlotDetail slot={slot} onCheck={() => void checkSlot(slot.id)} checking={busy.has(`slot:check:${slot.id}`)} />
          </div>
        )}
      </div>
    </Card>
  );
}

function SlotDetail({
  slot,
  onCheck,
  checking,
}: {
  slot: ProxySlotView;
  onCheck: () => void;
  checking: boolean;
}) {
  const t = useT();
  const L = useLocal(STATUS_STRINGS);
  const st = slotStatusBadge(slot.status, t);
  const leak = leakBadge(slot, t);
  const egress = slot.egress;
  const running = slot.status === "running";
  const checkedAt =
    egress && egress.checkedAtEpochS > 0
      ? new Date(egress.checkedAtEpochS * 1000).toLocaleString("en-US")
      : L.neverChecked;
  const place = egress ? [egress.city, egress.country].filter(Boolean).join(", ") : "";

  const fields: Array<[string, string, boolean]> = [
    [L.exitIp, egress?.exitIp || "-", true],
    [L.country, place || "-", false],
    [L.org, egress?.org || "-", false],
    [L.latency, egress ? `${egress.latencyMs} ms` : "-", true],
    [L.checkedAt, checkedAt, false],
    [L.endpoint, `${slot.listenHost}:${slot.port}`, true],
    [L.mode, slot.mode === "adapter_bridge" ? t.status.modeAdapterBridge : t.status.modeUserspaceWg, false],
    [L.adapter, slot.boundAdapterName ? `${slot.boundAdapterName} ${slot.boundAdapterIp}`.trim() : "-", true],
    [L.connections, String(slot.activeConnections), true],
    [L.traffic, formatBytes(slot.bytesTransferred), true],
  ];

  return (
    <div className="st-detail" aria-live="polite">
      <div className="st-detail-head">
        <div className="st-detail-id">
          <h3 className="st-detail-name" title={slot.name}>
            {slot.name || L.unnamed}
          </h3>
          <div className="st-badges">
            <Badge tone={st.tone}>{st.label}</Badge>
            <Badge tone={leak.tone}>{leak.label}</Badge>
          </div>
        </div>
        <Tip content={running ? null : L.needsRunning} wrapDisabled={!running}>
          <Button size="sm" variant="primary" loading={checking} disabled={!running} onClick={onCheck}>
            {t.hub.checkIp}
          </Button>
        </Tip>
      </div>
      {slot.statusDetail ? <p className="st-note">{slot.statusDetail}</p> : null}
      {egress?.errorMessage ? (
        <p className={`st-note ${egress.leakStatus === "safe" ? "" : "is-danger"}`}>
          {L.errorLabel}: {egress.errorMessage}
        </p>
      ) : null}
      <dl className="st-facts">
        {fields.map(([label, value, mono]) => (
          <div key={label} className="st-fact">
            <dt>{label}</dt>
            <dd className={mono ? "is-mono" : undefined} title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
