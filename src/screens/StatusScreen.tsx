import { FirewallBanner } from "../app/FirewallBanner";
import {
  CheckCircledIcon,
  CrossCircledIcon,
  ExclamationTriangleIcon,
  InfoCircledIcon,
  ReloadIcon,
} from "@radix-ui/react-icons";
import type { ReactNode } from "react";
import { api } from "../api";
import { useHub } from "../app/store";
import { fmt, useLocal, useT } from "../i18n";
import { Badge, Button, Card, CardHeader, Dot, SwitchRow, Tip, useToast, type Tone } from "../ui";
import { SlotInspector } from "./status/SlotInspector";
import { STATUS_STRINGS } from "./StatusScreen.strings";
import "./StatusScreen.css";

type FeatureId =
  | "killSwitchEnabled"
  | "dnsLeakProtection"
  | "ipv6LeakBlock"
  | "ispIpGuard"
  | "autoVerifyIp"
  | "localhostOnly";

type Verdict = "safe" | "unverified" | "partial" | "unsafe";

const VERDICT_TONE: Record<Verdict, Tone> = {
  safe: "success",
  unverified: "warning",
  partial: "warning",
  unsafe: "danger",
};

export function StatusScreen() {
  const t = useT();
  const sp = t.statusPage;
  const L = useLocal(STATUS_STRINGS);
  const { snapshot, busy, run } = useHub();
  const toast = useToast();
  const s = snapshot.settings;
  const surf = snapshot.surfsharkAdapter;
  const isSurfConnected = !!surf && surf.statusUp && !surf.ipv4.startsWith("169.254.") && surf.ipv4 !== "";
  const runningSlots = snapshot.slots.filter((slot) => slot.status === "running").length;
  const endpoint = `${s.allowLan ? "0.0.0.0" : "127.0.0.1"}:${s.basePort}+`;

  const features: Array<{ id: FeatureId; enabled: boolean; name: string; short: string; full: string; tech: string }> = [
    {
      id: "killSwitchEnabled",
      enabled: s.killSwitchEnabled,
      name: L.killSwitchName,
      short: L.killSwitchShort,
      full: sp.killSwitchDesc,
      tech: "IP_UNICAST_IF / IP_BOUND_IF",
    },
    {
      id: "dnsLeakProtection",
      enabled: s.dnsLeakProtection,
      name: L.dnsName,
      short: L.dnsShort,
      full: sp.dnsLeakDesc,
      tech: "RFC 1035 Tunnel DNS",
    },
    {
      id: "ipv6LeakBlock",
      enabled: s.ipv6LeakBlock,
      name: L.ipv6Name,
      short: L.ipv6Short,
      full: sp.ipv6BlockDesc,
      tech: "IPv4-Only Lock",
    },
    {
      id: "ispIpGuard",
      enabled: s.ispIpGuard,
      name: L.ispName,
      short: L.ispShort,
      full: sp.ispGuardDesc,
      tech: snapshot.hostIspIp ? `ISP: ${snapshot.hostIspIp}` : L.ispBadgeFallback,
    },
    {
      id: "autoVerifyIp",
      enabled: s.autoVerifyIp,
      name: L.autoName,
      short: L.autoShort,
      full: sp.autoVerifyDesc,
      tech: "Auto Probe",
    },
    {
      id: "localhostOnly",
      enabled: !s.allowLan,
      name: L.localName,
      short: L.localShort,
      full: sp.localhostOnlyDesc,
      tech: s.allowLan ? L.lanBadge : "127.0.0.1",
    },
  ];
  const off = features.filter((f) => !f.enabled);
  const allActive = off.length === 0;
  const resetBusy = busy.has("sec:resetAll");

  // Kill-switch and tunnel-only DNS are what makes a leak impossible: turning either off is "not safe", not just "partial".
  const coreOff = !s.killSwitchEnabled || !s.dnsLeakProtection;
  const level = snapshot.protection.level;
  // A slot that leaked, tripped its kill-switch or errored is a problem even when the overall level says "idle".
  const badSlots = snapshot.slots.filter(
    (slot) =>
      (slot.status === "running" && slot.egress?.leakStatus === "leak_blocked") ||
      slot.status === "kill_switch" ||
      slot.status === "error",
  );
  const badSlotList = badSlots.map((slot) => slot.name || L.unnamed).join(", ");
  const verdict: Verdict =
    coreOff || level === "unsafe" || badSlots.length > 0 ? "unsafe" : !allActive ? "partial" : level === "unverified" ? "unverified" : "safe";
  const offList = off.map((f) => f.name).join(", ");
  const verdictTitle = {
    safe: L.verdictSafeTitle,
    unverified: L.verdictUnverifiedTitle,
    partial: L.verdictPartialTitle,
    unsafe: L.verdictUnsafeTitle,
  }[verdict];
  const verdictReason = {
    safe: L.verdictSafeReason,
    unverified: snapshot.protection.reason === "profile_not_proven" ? L.verdictUnverifiedReasonProfile : L.verdictUnverifiedReason,
    partial: fmt(L.verdictPartialReason, { list: offList }),
    unsafe: coreOff
      ? fmt(L.verdictUnsafeReasonOff, { list: offList })
      : level !== "unsafe" && badSlots.length > 0
        ? fmt(L.verdictUnsafeReasonSlots, { list: badSlotList })
        : L.verdictUnsafeReasonLive,
  }[verdict];
  const verdictIcon: ReactNode =
    verdict === "safe" ? <CheckCircledIcon /> : verdict === "unsafe" ? <CrossCircledIcon /> : <ExclamationTriangleIcon />;

  async function toggle(id: FeatureId, checked: boolean): Promise<void> {
    // "Localhost only" is the inverse of the backend's allowLan flag.
    const feature = id === "localhostOnly" ? "allowLan" : id;
    const enabled = id === "localhostOnly" ? !checked : checked;
    const res = await run(`sec:${id}`, () => api.setSecurityToggle(feature, enabled), { errorPrefix: L.toggleError });
    if (res) toast(checked ? L.toggledOn : L.toggledOff, "success");
  }

  function restoreDefaults(): void {
    void run("sec:resetAll", () => api.setSecurityToggle("resetAll", true), {
      success: L.restored,
      errorPrefix: L.toggleError,
    });
  }

  function refresh(): void {
    void run("system:refresh", () => api.refreshSystemState(), { success: L.refreshed });
  }

  return (
    <div className="st-page">
      <FirewallBanner />
      <Card className={`st-verdict is-${verdict}`} role="status">
        <div className="st-verdict-icon" aria-hidden="true">
          {verdictIcon}
        </div>
        <div className="st-verdict-text">
          <h2 className="st-verdict-title">{verdictTitle}</h2>
          <p className="st-verdict-reason">{verdictReason}</p>
          {level === "unsafe" && snapshot.protection.reason ? (
            <p className="st-verdict-detail is-mono" title={L.verdictDetail}>
              {snapshot.protection.reason}
            </p>
          ) : null}
        </div>
        <div className="st-verdict-actions">
          <Badge tone={VERDICT_TONE[verdict]}>
            {features.length - off.length}/{features.length} {sp.stateOn}
          </Badge>
          <Button size="sm" variant="secondary" icon={<ReloadIcon />} loading={busy.has("system:refresh")} onClick={refresh}>
            {sp.refreshStatusBtn}
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={L.protectionsTitle}
          description={L.protectionsDesc}
          actions={
            allActive ? null : (
              <Button size="sm" variant="primary" loading={resetBusy} onClick={restoreDefaults}>
                {sp.resetDefaultsBtn}
              </Button>
            )
          }
        />
        <div className="st-body st-switches">
          {features.map((f) => (
            <SwitchRow
              key={f.id}
              checked={f.enabled}
              disabled={resetBusy || busy.has(`sec:${f.id}`)}
              onCheckedChange={(v) => void toggle(f.id, v)}
              label={
                <span className="st-feature-name">
                  {f.name}
                  <Badge tone={f.enabled ? "success" : "danger"}>{f.enabled ? sp.stateOn : sp.stateOff}</Badge>
                </span>
              }
              description={
                <span className="st-feature-desc">
                  {f.short}
                  <Badge mono title={f.tech}>
                    {f.tech}
                  </Badge>
                  <Tip content={f.full}>
                    <button type="button" className="st-info-btn" aria-label={`${L.more}: ${f.name}`}>
                      <InfoCircledIcon aria-hidden="true" />
                    </button>
                  </Tip>
                </span>
              }
            />
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title={L.systemTitle} />
        <dl className="st-body st-sys">
          <div className="st-sys-item">
            <dt>{sp.vpnAdapterCardTitle}</dt>
            <dd className="is-mono">
              <Dot tone={isSurfConnected ? "success" : "danger"} />
              {isSurfConnected ? surf?.ipv4 : t.header.disconnected}
            </dd>
            <dd className="st-sys-sub" title={surf?.description || L.adapterFallback}>
              {surf?.description || L.adapterFallback}
            </dd>
          </div>
          <div className="st-sys-item">
            <dt>{sp.ispGuardCardTitle}</dt>
            <dd className="is-mono">
              <Dot tone={snapshot.hostIspIp ? "success" : "warning"} />
              {snapshot.hostIspIp || L.detecting}
            </dd>
            <dd className="st-sys-sub">{s.ispIpGuard ? L.guardOn : L.guardOff}</dd>
          </div>
          <div className="st-sys-item">
            <dt>{sp.wireguardEngineCardTitle}</dt>
            <dd>
              <Dot tone={s.wireproxyReady && s.hasWgPrivateKey ? "success" : "warning"} />
              {s.wireproxyReady ? t.header.ready : t.header.missing}
            </dd>
            <dd className="st-sys-sub">{s.hasWgPrivateKey ? sp.keyConfigured : sp.keyNotSet}</dd>
          </div>
          <div className="st-sys-item">
            <dt>{sp.proxyHubCardTitle}</dt>
            <dd>
              <Dot tone={runningSlots > 0 ? "success" : "warning"} />
              {fmt(sp.activeSlotsCount, { running: runningSlots, total: snapshot.slots.length })}
            </dd>
            <dd className="st-sys-sub is-mono">{endpoint}</dd>
          </div>
        </dl>
      </Card>

      <SlotInspector />
    </div>
  );
}
