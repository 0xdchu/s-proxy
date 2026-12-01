import { useCallback, useEffect, useRef, useState } from "react";
import { PlusIcon, ReloadIcon } from "@radix-ui/react-icons";
import { api, openExternal } from "../api";
import { useHub } from "../app/store";
import { useNav } from "../app/nav";
import { FirewallBanner } from "../app/FirewallBanner";
import { fmt, useLocal, useT } from "../i18n";
import { settingsPayloadFrom } from "../lib/settingsPayload";
import type { BrowserProvider, HubSnapshot } from "../types";
import { Button, Card, EmptyState, Pill, Segmented, useToast, type Tone } from "../ui";
import { AddForm } from "./profile/AddForm";
import { Checklist } from "./profile/Checklist";
import { errorCopy, providerName, stripPlus, type ProfileT } from "./profile/copy";
import { ProfileRow } from "./profile/ProfileRow";
import { PROFILE_STRINGS } from "./ProfileScreen.strings";
import "./ProfileScreen.css";

const KEY_PAGE_URL = "https://my.surfshark.com/vpn/manual-setup/main/wireguard";

/** The browser link is tried once per app session, the first time this screen shows. */
let autoConnectTried = false;

/** One header indicator: is everything that is running proven to go through the tunnel? */
function ProtectionPill({ snapshot, t }: { snapshot: HubSnapshot; t: ProfileT }) {
  const { level, reason, activeCount } = snapshot.protection;
  let text = t.pillIdle;
  let title = "";
  let tone: Tone = "neutral";
  if (level === "protected") {
    text = fmt(activeCount === 1 ? t.pillProtectedOne : t.pillProtectedMany, { n: activeCount });
    tone = "success";
  } else if (level === "unverified") {
    text = reason === "profile_not_proven" ? t.pillNotProven : t.pillUnverified;
    tone = "warning";
  } else if (level === "unsafe") {
    // Plain language for the owner; the backend's English sentence stays in the tooltip.
    const bad = snapshot.profiles.find((p) => p.state === "error" && p.error);
    const friendly = bad ? `${bad.name}: ${errorCopy(bad, t).message}` : reason;
    text = fmt(t.pillUnsafe, { reason: friendly });
    title = reason;
    tone = "danger";
  }
  return (
    <Pill tone={tone} role="status" title={title || undefined}>
      {text}
    </Pill>
  );
}

export function ProfileScreen() {
  const { snapshot, run, busy, applySnapshot } = useHub();
  const t = useT().profiles;
  const L = useLocal(PROFILE_STRINGS);
  const { go, screen } = useNav();
  const toast = useToast();

  const { setup, countries, profiles } = snapshot;
  const provider = setup.browser.provider;
  const manual = provider === "manual";
  const name = providerName(provider, t);

  // Add-profile form (manual mode): the draft lives here so it survives every re-render.
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftCountry, setDraftCountry] = useState("");
  const nameInput = useRef<HTMLInputElement | null>(null);
  const countryTrigger = useRef<HTMLButtonElement | null>(null);
  const addButton = useRef<HTMLButtonElement | null>(null);
  const addBusy = busy.has("pf:add");

  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  /** Row whose first enabled button gets keyboard focus after the next commit. */
  const [refocus, setRefocus] = useState<string | null>(null);

  const closeForm = useCallback(() => {
    setAdding(false);
    setDraftName("");
    setDraftCountry("");
  }, []);

  /** Re-read the profile list from the browser app; a failure is recorded by the backend (checklist shows it). */
  const refresh = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      applySnapshot(await api.fetchBrowserProfiles());
    } catch {
      // The backend stored the failure in its link state: re-read it so the checklist and the
      // Turn-on buttons stop showing a stale "connected".
      try {
        applySnapshot(await api.getHubSnapshot());
      } catch {
        /* transient IPC failure: the next action or poll retries */
      }
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [applySnapshot]);

  // First time the screen is SHOWN and the browser link was never tried: connect once. (The pane stays
  // mounted while hidden, so a provider switched elsewhere must not start a background fetch here.)
  useEffect(() => {
    if (autoConnectTried || screen !== "profiles") return;
    if (provider === "adspower" && setup.browser.state === "idle" && profiles.length === 0) {
      autoConnectTried = true;
      void refresh();
    }
  }, [screen, provider, setup.browser.state, profiles.length, refresh]);

  useEffect(() => {
    if (!refocus) return;
    document
      .querySelector<HTMLElement>(`[data-pf-row="${CSS.escape(refocus)}"] [data-pf-action]:not(:disabled)`)
      ?.focus();
    setRefocus(null);
  }, [refocus]);

  const switchSource = async (next: BrowserProvider) => {
    if (busy.has("pf:source") || snapshot.settings.browserProvider === next) return;
    const res = await run("pf:source", () =>
      api.saveSettings(settingsPayloadFrom(snapshot.settings, { browserProvider: next }))
    );
    if (res) {
      if (next === "manual") {
        // No API and no token: the list is local, a plain snapshot re-read is enough.
        try {
          applySnapshot(await api.getHubSnapshot());
        } catch {
          /* the saved snapshot is already applied */
        }
      } else if (next === "adspower") {
        void refresh();
      }
    }
    // Leaving manual mode must not leave a half-typed form behind (a refused switch keeps it).
    if ((res ?? snapshot).setup.browser.provider !== "manual") closeForm();
  };

  const openForm = () => {
    if (adding) (draftCountry ? nameInput : countryTrigger).current?.focus();
    else setAdding(true);
  };

  const cancelForm = () => {
    closeForm();
    addButton.current?.focus();
  };

  const submitAdd = async () => {
    const trimmed = draftName.trim();
    if (addBusy || !trimmed || !draftCountry) return;
    // A failure is toasted by run(); the form stays open with what was typed.
    if (await run("pf:add", () => api.addManualProfile(trimmed, draftCountry))) closeForm();
  };

  const openKeyPage = () => {
    openExternal(KEY_PAGE_URL).catch((err) => toast(String(err), "error"));
  };

  const emptyList = () => {
    if (manual) {
      return (
        <EmptyState
          action={
            adding ? undefined : (
              <Button variant="primary" icon={<PlusIcon />} onClick={openForm}>
                {stripPlus(t.addProfile)}
              </Button>
            )
          }
        >
          {t.emptyManual}
        </EmptyState>
      );
    }
    // The checklist above already explains why there is nothing to list.
    if (setup.browser.state !== "ok") return null;
    return (
      <EmptyState
        action={
          <Button icon={<ReloadIcon />} loading={refreshing} onClick={() => void refresh()}>
            {t.refresh}
          </Button>
        }
      >
        {fmt(t.emptyList, { name })}
      </EmptyState>
    );
  };

  return (
    <div className="pf-root">
      <header className="pf-header">
        <h1 className="pf-title">{t.title}</h1>
        <ProtectionPill snapshot={snapshot} t={t} />
      </header>

      <FirewallBanner />

      {!setup.ready ? (
        <Checklist
          setup={setup}
          t={t}
          refreshing={refreshing}
          installing={busy.has("pf:wireproxy")}
          onRefresh={() => void refresh()}
          onUseManual={() => void switchSource("manual")}
          onOpenKey={openKeyPage}
          onImportConf={() => go("settings")}
          onInstall={() => {
            if (busy.has("pf:wireproxy")) return;
            toast(L.installing, "info");
            void run("pf:wireproxy", () => api.installWireproxy(), {
              success: L.installedToast,
              errorPrefix: L.installError,
            });
          }}
        />
      ) : null}

      <div className="pf-toolbar">
        <Segmented<BrowserProvider>
          label={t.sourceLabel}
          value={provider}
          onChange={(v) => void switchSource(v)}
          options={[
            { value: "adspower", label: L.sourceAdsPower },
            { value: "manual", label: t.providerManual },
          ]}
        />
        {manual ? (
          <Button ref={addButton} variant="primary" size="sm" icon={<PlusIcon />} aria-expanded={adding} onClick={openForm}>
            {stripPlus(t.addProfile)}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" icon={<ReloadIcon />} loading={refreshing} onClick={() => void refresh()}>
            {refreshing ? t.refreshing : t.refresh}
          </Button>
        )}
      </div>

      {manual && adding ? (
        <AddForm
          t={t}
          countries={countries}
          existingNames={profiles.map((p) => p.name)}
          name={draftName}
          country={draftCountry}
          busy={addBusy}
          inputRef={nameInput}
          countryRef={countryTrigger}
          onName={setDraftName}
          onCountry={setDraftCountry}
          onSubmit={() => void submitAdd()}
          onCancel={cancelForm}
        />
      ) : null}

      {profiles.length === 0 ? (
        emptyList()
      ) : (
        <Card className="pf-list" role="list" aria-label={L.listLabel}>
          {profiles.map((p) => (
            <ProfileRow
              key={p.id}
              p={p}
              t={t}
              ready={setup.ready}
              countries={countries}
              onSettled={setRefocus}
              onRemoved={() => addButton.current?.focus()}
            />
          ))}
        </Card>
      )}

      <p className="pf-footnote">{manual ? t.footnoteManual : fmt(t.footnote, { name })}</p>
    </div>
  );
}
