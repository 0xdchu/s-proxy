import { useEffect, useRef, useState } from "react";
import { ReloadIcon } from "@radix-ui/react-icons";
import { api } from "../api";
import { useNav } from "../app/nav";
import { useHub } from "../app/store";
import { fmt, useLocal, useT } from "../i18n";
import { settingsPayloadFrom } from "../lib/settingsPayload";
import { Badge, Button, Card, CardHeader, Dot, EmptyState, Segmented, SelectField, useToast } from "../ui";
import type { BrowserProfileSummary, BrowserProvider, ProxySlotView } from "../types";
import { LINKER_STRINGS } from "./LinkerScreen.strings";
import "./LinkerScreen.css";

type ProxyMode = "socks5" | "http";
type FetchStatus = "idle" | "loading" | "ok" | "error";
/** Kept per provider: a switch shows the new provider's own state ("idle" until it has been fetched). */
interface FetchState {
  status: FetchStatus;
  message: string;
}
const IDLE: FetchState = { status: "idle", message: "" };

export function LinkerScreen() {
  const t = useT();
  const L = useLocal(LINKER_STRINGS);
  const { snapshot, busy, run, applySnapshot } = useHub();
  const { setTab, goAdvanced } = useNav();
  const toast = useToast();

  const provider = snapshot.settings.browserProvider;
  const isManual = provider === "manual";
  const profiles = snapshot.browserProfiles;
  const slots = snapshot.slots;

  const [fetchStates, setFetchStates] = useState<Partial<Record<BrowserProvider, FetchState>>>({});
  // Providers with a fetch in flight (a ref, so a stale closure cannot start a parallel one).
  const inflight = useRef(new Set<BrowserProvider>());
  // Selections are keyed by `${provider}:${profileId}`: profile ids belong to one provider.
  const [slotSel, setSlotSel] = useState<Record<string, string>>({});
  const [modeSel, setModeSel] = useState<Record<string, ProxyMode>>({});

  const label = (p: BrowserProvider) => (p === "manual" ? t.profiles.providerManual : p === "adspower" ? "AdsPower" : "GoLogin");
  const fetched: FetchState = fetchStates[provider] ?? IDLE;

  /** `p` is the provider to load for: right after a switch the closure's `provider` is still the old one. */
  const fetchProfiles = async (p: BrowserProvider = provider) => {
    if (inflight.current.has(p)) return;
    inflight.current.add(p);
    const record = (state: FetchState) => setFetchStates((m) => ({ ...m, [p]: state }));
    record({ status: "loading", message: "" });
    try {
      applySnapshot(await api.fetchBrowserProfiles());
      record({ status: "ok", message: "" });
    } catch (err) {
      record({ status: "error", message: String(err) });
      // The backend recorded the failure in its link state: refresh so nothing shows a stale "connected".
      try {
        applySnapshot(await api.getHubSnapshot());
      } catch {
        /* keep the error shown */
      }
    } finally {
      inflight.current.delete(p);
    }
  };

  // Entering the screen with an empty list and a usable connection loads the profiles once (as before).
  useEffect(() => {
    if (fetched.status === "idle" && profiles.length === 0 && (provider === "adspower" || snapshot.settings.hasGologinToken) && !isManual) {
      void fetchProfiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchProvider = async (next: BrowserProvider) => {
    if (next === provider) return;
    const res = await run("linker:provider", () => api.saveSettings(settingsPayloadFrom(snapshot.settings, { browserProvider: next })), {
      errorPrefix: "Error",
    });
    if (!res) return;
    if (next === "manual") {
      // No API and no token: the profile list is local, so a plain snapshot refresh is enough.
      try {
        applySnapshot(await api.getHubSnapshot());
      } catch {
        /* the saved snapshot is already applied */
      }
    } else if (next === "adspower" || res.settings.hasGologinToken) {
      void fetchProfiles(next);
    }
  };

  const assign = async (profileId: string, slotId: string, mode: ProxyMode) => {
    if (!slotId || !profileId) {
      toast(L.pickBoth, "error");
      return;
    }
    await run(`linker:assign:${profileId}`, () => api.assignSlotToBrowserProfile(slotId, profileId, mode), {
      success: L.assigned,
    });
  };

  const providerSwitch = (
    <Segmented<BrowserProvider>
      label={L.providerLabel}
      value={provider}
      onChange={(v) => void switchProvider(v)}
      options={[
        { value: "adspower", label: "AdsPower", disabled: busy.has("linker:provider") },
        { value: "gologin", label: "GoLogin", disabled: busy.has("linker:provider") },
        { value: "manual", label: t.profiles.providerManual, disabled: busy.has("linker:provider") },
      ]}
    />
  );

  // ---- manual mode: the backend refuses assign (a manual profile is its slot) ----
  if (isManual) {
    return (
      <div className="lk-screen">
        <Card className="lk-top">
          <CardHeader title={t.gologin.title} actions={providerSwitch} />
          <div className="lk-notice" role="status">
            <p>{L.manualNotice}</p>
            <Button size="sm" variant="secondary" onClick={() => setTab("profiles")}>
              {L.goProfiles}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // ---- connection status line ----
  const isLoading = fetched.status === "loading";
  const isConnected = fetched.status === "ok" || (fetched.status === "idle" && profiles.length > 0);
  const isError = fetched.status === "error";
  const statusText = isLoading
    ? fmt(t.gologin.statusConnecting, { provider: label(provider) })
    : isConnected
      ? fmt(t.gologin.statusConnected, { provider: label(provider), n: profiles.length })
      : isError
        ? fmt(t.gologin.statusFailed, { provider: label(provider) })
        : t.gologin.statusIdle;
  const statusTone = isLoading ? "busy" : isConnected ? "success" : isError ? "danger" : "neutral";

  const keyOf = (id: string) => `${provider}:${id}`;
  // A remembered slot id may have been deleted since: only trust it while it still exists.
  const slotIdFor = (profId: string): string => {
    const picked = slotSel[keyOf(profId)];
    if (picked && slots.some((s) => s.id === picked)) return picked;
    return slots.find((s) => s.linkedProfileId === profId)?.id ?? slots[0]?.id ?? "";
  };

  return (
    <div className="lk-screen">
      <Card className="lk-top">
        <CardHeader
          title={t.gologin.title}
          actions={
            <Button
              variant="primary"
              icon={<ReloadIcon />}
              loading={isLoading}
              onClick={() => void fetchProfiles()}
            >
              {isConnected || isError ? t.gologin.retryBtn : t.gologin.connectBtn}
            </Button>
          }
        />
        <div className="lk-top-body">
          {providerSwitch}
          <div className="lk-status" role="status">
            <Dot tone={statusTone} pulse={isLoading} />
            <span>{statusText}</span>
          </div>
          {isError && fetched.message ? (
            <p className="lk-status-detail" title={fetched.message}>
              {fetched.message}
            </p>
          ) : null}
        </div>
      </Card>

      {profiles.length === 0 && !isLoading ? (
        <Card className="lk-steps">
          <h3 className="lk-steps-title">{t.gologin.stepsTitle}</h3>
          <ol className="lk-steps-list">
            <li>{provider === "adspower" ? t.gologin.stepAds1 : t.gologin.stepGologin1}</li>
            <li>{t.gologin.step2}</li>
            <li>{t.gologin.step3}</li>
          </ol>
        </Card>
      ) : null}

      {slots.length === 0 && profiles.length > 0 ? (
        <EmptyState
          action={
            <Button size="sm" variant="secondary" onClick={() => goAdvanced("hub")}>
              {L.goHub}
            </Button>
          }
        >
          {t.gologin.noSlots}
        </EmptyState>
      ) : null}

      {profiles.length > 0 ? (
        <ul className="lk-list" aria-label={t.gologin.title}>
          {profiles.map((prof) => (
            <ProfileRow
              key={prof.id}
              prof={prof}
              slots={slots}
              slotId={slotIdFor(prof.id)}
              mode={modeSel[keyOf(prof.id)] ?? "socks5"}
              onSlot={(v) => setSlotSel((m) => ({ ...m, [keyOf(prof.id)]: v }))}
              onMode={(v) => setModeSel((m) => ({ ...m, [keyOf(prof.id)]: v }))}
              onAssign={(slotId, mode) => void assign(prof.id, slotId, mode)}
              assigning={busy.has(`linker:assign:${prof.id}`)}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ProfileRow({
  prof,
  slots,
  slotId,
  mode,
  onSlot,
  onMode,
  onAssign,
  assigning,
}: {
  prof: BrowserProfileSummary;
  slots: ProxySlotView[];
  slotId: string;
  mode: ProxyMode;
  onSlot: (v: string) => void;
  onMode: (v: ProxyMode) => void;
  onAssign: (slotId: string, mode: ProxyMode) => void;
  assigning: boolean;
}) {
  const t = useT();
  const L = useLocal(LINKER_STRINGS);
  const linked = slots.find((s) => s.linkedProfileId === prof.id);
  const hasProxy = prof.proxyHost && prof.proxyPort > 0;

  const current = linked
    ? `${t.gologin.linkedTo}: ${linked.name} (127.0.0.1:${linked.port})`
    : hasProxy
      ? `${prof.proxyMode}://${prof.proxyHost}:${prof.proxyPort}`
      : prof.proxyMode === "unknown"
        ? t.settings.unknownProxy
        : t.gologin.directNoProxy;
  const currentIsMono = Boolean(linked || hasProxy);

  return (
    <li className="lk-row">
      <div className="lk-info">
        <div className="lk-name-line">
          <span className="lk-name" title={prof.name}>
            {prof.name}
          </span>
          {prof.os ? <Badge>{prof.os}</Badge> : null}
        </div>
        <span className="lk-id" title={prof.id}>
          {prof.id}
        </span>
        <span className={`lk-current ${currentIsMono ? "is-mono" : ""}`} title={current}>
          <span className="lk-current-label">{t.gologin.colCurrentProxy}:</span> {current}
        </span>
      </div>
      <div className="lk-controls">
        <div className="lk-slot">
          <SelectField
            size="sm"
            aria-label={`${L.slotLabel}: ${prof.name}`}
            value={slotId}
            onValueChange={onSlot}
            placeholder={t.gologin.selectSlotPrompt}
            options={slots.map((s) => ({ value: s.id, label: `${s.name} (127.0.0.1:${s.port})` }))}
          />
        </div>
        <Segmented<ProxyMode>
          size="sm"
          label={`${L.modeLabel}: ${prof.name}`}
          value={mode}
          onChange={onMode}
          options={[
            { value: "socks5", label: t.gologin.proxyModeSocks5 },
            { value: "http", label: t.gologin.proxyModeHttp },
          ]}
        />
        <Button size="sm" variant="primary" loading={assigning} disabled={!slotId} onClick={() => onAssign(slotId, mode)}>
          {t.gologin.assignBtn}
        </Button>
      </div>
    </li>
  );
}
