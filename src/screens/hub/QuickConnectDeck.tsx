import { useEffect, useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  LightningBoltIcon,
  LockClosedIcon,
  LockOpen1Icon,
  PersonIcon,
  PlusIcon,
  ReloadIcon,
  StopIcon,
} from "@radix-ui/react-icons";
import { api } from "../../api";
import { useHub } from "../../app/store";
import { useNav } from "../../app/nav";
import { useSharedUi } from "../../app/shared-ui";
import { fmt, useLocal, useT } from "../../i18n";
import { detectSystemTimezoneInfo } from "../../lib/tz";
import type { BrowserProvider, ProxySlotView } from "../../types";
import { Button, CodeChip, SelectField, useToast } from "../../ui";
import { DECK_STRINGS } from "./QuickConnectDeck.strings";
import "./QuickConnectDeck.css";

type FetchState = { status: "idle" | "loading" | "ok" | "error"; message: string };
const FETCH_IDLE: FetchState = { status: "idle", message: "" };

/** Right-hand quick-connect deck of the Proxy Hub: status, exit IP, profile/slot list, quick connect. */
export function QuickConnectDeck() {
  const { snapshot: snap, busy, run, applySnapshot } = useHub();
  const t = useT();
  const L = useLocal(DECK_STRINGS);
  const toast = useToast();
  const { goAdvanced } = useNav();
  const { catalogTz, deckSlotId, setDeckSlotId, deckLocationId } = useSharedUi();
  const [fetchState, setFetchState] = useState<FetchState>(FETCH_IDLE);

  const provider: BrowserProvider = snap.settings.browserProvider;
  const providerName = provider === "manual" ? t.profiles.providerManual : provider === "adspower" ? "AdsPower" : "GoLogin";

  // Profile ids belong to one provider: forget a previous fetch result when it changes.
  useEffect(() => {
    setFetchState(FETCH_IDLE);
  }, [provider]);

  // ---- derived view state (same rules as the former renderSurfsharkRightDeck) ----
  const surf = snap.surfsharkAdapter;
  const isSurfConnected = Boolean(surf && surf.statusUp && !surf.ipv4.startsWith("169.254.") && surf.ipv4 !== "");
  const runningSlots = snap.slots.filter((s) => s.status === "running");
  const activeSlot: ProxySlotView | undefined =
    snap.slots.find((s) => s.id === deckSlotId) ?? runningSlots[0] ?? snap.slots[0];
  const isConnected = runningSlots.length > 0 || isSurfConnected;
  const sysTz = detectSystemTimezoneInfo();

  // Best location of the chosen timezone group (lowest load) when nothing was picked explicitly.
  const fallbackLoc =
    snap.locations.find((l) => l.id === deckLocationId) ??
    snap.locations
      .filter((l) => (l.tzGroup || "custom") === (catalogTz === "all" ? sysTz.tzGroup : catalogTz))
      .sort((a, b) => a.load - b.load)[0] ??
    snap.locations[0];

  let countryText = L.hostCountry;
  let ipText = snap.hostIspIp || L.detecting;
  let locCode = "VN";
  let locTitle = L.noProxyTitle;
  let locSub = L.noProxySub;

  if (activeSlot) {
    const matched = snap.locations.find(
      (l) => l.id === activeSlot.locationId || l.connectionName === activeSlot.connectionName
    );
    locCode = activeSlot.countryCode || matched?.countryCode || "VP";
    locTitle = matched ? `${matched.country} • ${matched.location}` : activeSlot.locationLabel || activeSlot.name;
    locSub = `${activeSlot.listenHost}:${activeSlot.port} (${activeSlot.status === "running" ? L.slotActive : L.slotStopped})`;
    if (activeSlot.egress?.exitIp) {
      countryText = `${activeSlot.egress.city ? `${activeSlot.egress.city}, ` : ""}${activeSlot.egress.country}`;
      ipText = activeSlot.egress.exitIp;
    } else if (activeSlot.status === "running") {
      countryText = matched ? `${matched.location}, ${matched.country}` : activeSlot.name;
      ipText = `${activeSlot.listenHost}:${activeSlot.port}`;
    }
  } else if (isSurfConnected && surf) {
    countryText = L.surfsharkTunnel;
    ipText = surf.ipv4;
    locCode = "SS";
    locTitle = L.surfsharkAdapter;
    locSub = surf.name;
  }
  if (!activeSlot && fallbackLoc) {
    locCode = fallbackLoc.countryCode;
    locTitle = `${fallbackLoc.country} • ${fallbackLoc.location}`;
    locSub = fmt(L.locSub, { load: fallbackLoc.load });
  }

  const isActiveRunning = activeSlot?.status === "running";
  const quickBusy = busy.has("deck:quick") || Boolean(activeSlot && busy.has(`slot:toggle:${activeSlot.id}`));

  // ---- handlers ----
  const verifyIp = async (slotId: string) => {
    toast(L.checking, "info");
    const res = await run(`slot:check:${slotId}`, () => api.checkSlotIp(slotId));
    const egress = res?.slots.find((s) => s.id === slotId)?.egress;
    if (egress?.leakStatus === "safe") {
      toast(fmt(L.safe, { ip: egress.exitIp, country: egress.country, ms: egress.latencyMs }), "success");
    } else if (egress?.leakStatus === "leak_blocked") {
      toast(fmt(L.leak, { msg: egress.errorMessage }), "error");
    }
  };

  const toggleSlot = async (slotId: string, start: boolean) => {
    if (busy.has(`slot:toggle:${slotId}`)) return;
    // Pin the slot the user acted on, so the deck does not jump to another running slot.
    setDeckSlotId(slotId);
    const res = await run(`slot:toggle:${slotId}`, () => api.toggleSlot(slotId, start));
    if (res && start && res.settings.autoVerifyIp && res.slots.find((s) => s.id === slotId)?.status === "running") {
      await verifyIp(slotId);
    }
  };

  const copyUri = async (uri: string) => {
    try {
      await navigator.clipboard.writeText(uri);
      toast(`SOCKS5 ${t.hub.copied}`, "success");
    } catch {
      toast(L.copyFailed, "error");
    }
  };

  const connectProfile = async (profileId: string, slot: ProxySlotView | undefined) => {
    if (!slot) {
      goAdvanced("catalog");
      toast(L.needSlotToast, "info");
      return;
    }
    const key = `deck:profile:${profileId}`;
    if (busy.has(key)) return;
    setDeckSlotId(slot.id);
    toast(L.assigning, "info");
    let verify = false;
    await run(
      key,
      async () => {
        // Start the proxy first; a start failure throws and the profile is not re-pointed at a dead port.
        if (slot.status !== "running") {
          const started = await api.toggleSlot(slot.id, true);
          // Show the running slot even when the assign below fails.
          applySnapshot(started);
          verify = started.settings.autoVerifyIp && started.slots.find((s) => s.id === slot.id)?.status === "running";
        }
        return api.assignSlotToBrowserProfile(slot.id, profileId, "socks5");
      },
      { success: L.assigned }
    );
    if (verify) await verifyIp(slot.id);
  };

  const fetchProfiles = async () => {
    if (fetchState.status === "loading") return;
    setFetchState({ status: "loading", message: "" });
    try {
      applySnapshot(await api.fetchBrowserProfiles());
      setFetchState({ status: "ok", message: "" });
    } catch (err) {
      setFetchState({ status: "error", message: String(err) });
      // The backend recorded the failure in its link state: fetch it so nothing shows a stale "connected".
      try {
        applySnapshot(await api.getHubSnapshot());
      } catch {
        /* keep the error shown here */
      }
    }
  };

  const quickConnect = async () => {
    if (quickBusy) return;
    if (activeSlot) {
      setDeckSlotId(activeSlot.id);
      await toggleSlot(activeSlot.id, activeSlot.status !== "running");
      return;
    }
    const prevIds = new Set(snap.slots.map((s) => s.id));
    const payload = fallbackLoc
      ? {
          name: `${fallbackLoc.countryCode} • ${fallbackLoc.country} - ${fallbackLoc.location}`,
          port: null,
          mode: "userspace_wg" as const,
          locationId: fallbackLoc.id,
          adapterHint: null,
          autoStart: true,
        }
      : {
          name: "Surfshark Bridge",
          port: null,
          mode: "adapter_bridge" as const,
          locationId: null,
          adapterHint: null,
          autoStart: true,
        };
    const res = await run("deck:quick", () => api.createSlot(payload), { success: L.slotCreated });
    const created = res?.slots.find((s) => !prevIds.has(s.id));
    if (created) setDeckSlotId(created.id);
    if (created && res?.settings.autoVerifyIp && created.status === "running") await verifyIp(created.id);
  };

  // ---- list ----
  // Manual profiles are managed on the Profile screen: they cannot be assigned from here.
  const hasProfiles = provider !== "manual" && snap.browserProfiles.length > 0;
  const listTitle = hasProfiles
    ? fmt(L.listTitleProfiles, { provider: providerName, n: snap.browserProfiles.length })
    : fmt(L.listTitleSlots, { n: snap.slots.length || 3 });

  const fetchHint =
    fetchState.status === "error"
      ? fmt(L.fetchHintError, { provider: providerName })
      : fetchState.status === "loading"
        ? L.fetchHintLoading
        : L.fetchHintIdle;

  return (
    <section className={`qc-deck ${isConnected ? "is-connected" : "is-disconnected"}`} aria-label={L.ariaLabel}>
      <header className="qc-head">
        <div className="qc-status" role="status">
          <h2 className="qc-status-title">{isConnected ? L.connectedTitle : L.idleTitle}</h2>
          <p className="qc-status-sub">{isConnected ? L.connectedSub : L.idleSub}</p>
        </div>
        <div className="qc-emitter" title={isConnected ? L.signalOnline : L.signalStandby} aria-hidden="true">
          <span className="qc-ring qc-ring-1" />
          <span className="qc-ring qc-ring-2" />
          <span className="qc-ring qc-ring-3" />
          <span className="qc-ring qc-ring-4" />
          <span className="qc-core">{isConnected ? <LockClosedIcon /> : <LockOpen1Icon />}</span>
        </div>
      </header>

      <div className="qc-ip">
        <div className="qc-ip-col">
          <div className="qc-ip-val" title={countryText}>
            {countryText}
          </div>
          <div className="qc-ip-lbl">{L.yourLocation}</div>
        </div>
        <div className="qc-ip-col qc-ip-right">
          <div className="qc-ip-val is-mono" title={ipText}>
            {ipText}
          </div>
          <div className="qc-ip-lbl">{L.ipAddress}</div>
        </div>
      </div>

      <div className="qc-list-head">
        <h3 className="qc-list-title">{listTitle}</h3>
        {snap.slots.length > 1 && activeSlot ? (
          <SelectField
            size="sm"
            className="qc-slot-select"
            aria-label={L.slotSelectLabel}
            value={activeSlot.id}
            onValueChange={setDeckSlotId}
            options={snap.slots.map((s) => ({
              value: s.id,
              label: `:${s.port} • ${s.name} (${s.status === "running" ? L.slotOn : L.slotOff})`,
            }))}
          />
        ) : null}
      </div>

      <div className="qc-list">
        {hasProfiles ? (
          snap.browserProfiles.map((prof) => {
            const linkedSlot = snap.slots.find(
              (s) => s.linkedProfileId === prof.id || (prof.proxyHost === "127.0.0.1" && prof.proxyPort === s.port)
            );
            const target = linkedSlot ?? activeSlot;
            const synced = Boolean(
              target &&
                ((prof.proxyHost === "127.0.0.1" && prof.proxyPort === target.port) || target.linkedProfileId === prof.id)
            );
            const proxyText =
              prof.proxyHost && prof.proxyPort > 0
                ? `${prof.proxyMode.toUpperCase()}://${prof.proxyHost}:${prof.proxyPort}`
                : linkedSlot
                  ? `SOCKS5://127.0.0.1:${linkedSlot.port}`
                  : L.noProxyLinked;
            const title = target
              ? fmt(L.linkTitle, { port: target.port, name: prof.name })
              : L.linkNeedSlot;
            return (
              <div key={prof.id} className={`qc-row ${synced ? "is-synced" : ""}`}>
                <span className="qc-avatar" aria-hidden="true">
                  {synced ? <CheckIcon /> : <PersonIcon />}
                </span>
                <div className="qc-meta">
                  <div className="qc-name">
                    <span className="qc-name-text" title={prof.name}>
                      {prof.name}
                    </span>
                    {prof.os ? <span className="qc-tag">{prof.os}</span> : null}
                  </div>
                  <div className="qc-sub is-mono" title={proxyText}>
                    {proxyText}
                  </div>
                </div>
                <Button
                  size="sm"
                  className={`qc-btn ${synced ? "is-on" : ""}`}
                  title={title}
                  loading={busy.has(`deck:profile:${prof.id}`)}
                  icon={synced ? <CheckIcon /> : target ? <LightningBoltIcon /> : <PlusIcon />}
                  onClick={() => void connectProfile(prof.id, target)}
                >
                  {synced
                    ? fmt(L.connectedBtn, { port: target?.port ?? "" })
                    : target
                      ? fmt(L.connectBtn, { port: target.port })
                      : L.linkBtn}
                </Button>
              </div>
            );
          })
        ) : snap.slots.length > 0 ? (
          <>
            {snap.slots.map((slot) => {
              const running = slot.status === "running";
              return (
                <div key={slot.id} className={`qc-row ${slot.id === activeSlot?.id ? "is-synced" : ""}`}>
                  <button type="button" className="qc-pick" title={L.selectSlot} onClick={() => setDeckSlotId(slot.id)}>
                    <span className={`qc-avatar ${running ? "is-live" : ""}`} aria-hidden="true">
                      <GlobeIcon />
                    </span>
                    <span className="qc-meta">
                      <span className="qc-name">
                        <span className="qc-name-text" title={slot.name}>
                          {slot.name}
                        </span>
                      </span>
                      <span className="qc-sub is-mono">
                        127.0.0.1:{slot.port} • {slot.countryCode || "VPN"}
                      </span>
                    </span>
                  </button>
                  <div className="qc-actions">
                    <Button
                      size="sm"
                      className="qc-btn"
                      icon={<CopyIcon />}
                      title={fmt(L.copyTitle, { uri: slot.socks5Uri })}
                      onClick={() => void copyUri(slot.socks5Uri)}
                    >
                      {L.copy}
                    </Button>
                    <Button
                      size="sm"
                      className={`qc-btn ${running ? "is-on" : ""}`}
                      loading={busy.has(`slot:toggle:${slot.id}`)}
                      onClick={() => void toggleSlot(slot.id, !running)}
                    >
                      {running ? L.slotActiveBtn : L.slotConnect}
                    </Button>
                  </div>
                </div>
              );
            })}
            {provider !== "manual" ? (
              <div className="qc-row qc-row-hint">
                <span className="qc-avatar" aria-hidden="true">
                  <GlobeIcon />
                </span>
                <div className="qc-meta">
                  <div className="qc-name">
                    <span className="qc-name-text">{fmt(L.fetchTitle, { provider: providerName })}</span>
                  </div>
                  <div className="qc-sub qc-sub-wrap" title={fetchState.message || undefined}>
                    {fetchHint}
                  </div>
                </div>
                <Button
                  size="sm"
                  className="qc-btn"
                  icon={<ReloadIcon />}
                  loading={fetchState.status === "loading"}
                  onClick={() => void fetchProfiles()}
                >
                  {L.fetchBtn}
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          [1, 2, 3].map((n) => (
            <div key={n} className="qc-row">
              <span className="qc-avatar" aria-hidden="true">
                P{n}
              </span>
              <div className="qc-meta">
                <div className="qc-name">
                  <span className="qc-name-text">{fmt(L.placeholderName, { n })}</span>
                </div>
                <div className="qc-sub is-mono">127.0.0.1:{snap.settings.basePort + n - 1}</div>
              </div>
              <Button
                size="sm"
                className="qc-btn"
                icon={<PlusIcon />}
                onClick={() => {
                  goAdvanced("catalog");
                  toast(L.placeholderToast, "info");
                }}
              >
                {L.placeholderBtn}
              </Button>
            </div>
          ))
        )}
      </div>

      <footer className="qc-dock">
        <div className="qc-loc">
          <CodeChip code={locCode} />
          <div className="qc-loc-text">
            <div className="qc-loc-title" title={locTitle}>
              {locTitle}
            </div>
            <div className="qc-loc-sub is-mono" title={locSub}>
              {locSub}
            </div>
          </div>
          <Button variant="ghost" size="sm" className="qc-change" title={L.changeTitle} onClick={() => goAdvanced("catalog")}>
            {L.change}
          </Button>
        </div>
        <Button
          variant={isActiveRunning ? "danger" : "primary"}
          className="qc-quick"
          loading={quickBusy}
          icon={isActiveRunning ? <StopIcon /> : <LightningBoltIcon />}
          onClick={() => void quickConnect()}
        >
          {activeSlot
            ? fmt(isActiveRunning ? L.disconnect : L.quickConnectPort, { port: activeSlot.port })
            : L.quickConnect}
        </Button>
      </footer>
    </section>
  );
}
