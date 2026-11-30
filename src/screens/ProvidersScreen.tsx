import { useRef, useState, type ChangeEvent } from "react";
import { ChevronRightIcon, ReloadIcon, TrashIcon, UploadIcon } from "@radix-ui/react-icons";
import { api } from "../api";
import { useNav } from "../app/nav";
import { useSharedUi } from "../app/shared-ui";
import { useHub } from "../app/store";
import { fmt, useLocal, useT } from "../i18n";
import { Badge, Button, Card, CodeChip, Dot, Field, IconButton, TextInput, useConfirm } from "../ui";
import type { ProviderView, SurfsharkLocation, VpnProvider } from "../types";
import { ProviderLogo } from "./providers/ProviderLogo";
import { PROVIDERS_STRINGS } from "./ProvidersScreen.strings";
import "./ProvidersScreen.css";

/** A masked value from the backend (contains the bullet) or an empty field means "unchanged": send null. */
function secretOrNull(value: string): string | null {
  const v = value.trim();
  return v && !v.includes("•") ? v : null;
}

const SUPPORTS_API_SYNC: Record<VpnProvider, boolean> = {
  surfshark: true,
  nordvpn: true,
  mullvad: true,
  protonvpn: false,
  custom: false,
};
const SUPPORTS_TOKEN: Record<VpnProvider, boolean> = {
  surfshark: false,
  nordvpn: true,
  mullvad: false,
  protonvpn: false,
  custom: false,
};

export function ProvidersScreen() {
  const t = useT();
  const L = useLocal(PROVIDERS_STRINGS);
  const { snapshot } = useHub();
  const [selected, setSelected] = useState<VpnProvider>("surfshark");
  const active = snapshot.providers.find((p) => p.provider === selected) ?? snapshot.providers[0];

  return (
    <div className="pv-screen">
      <header className="pv-head">
        <h2 className="pv-title">{t.providersPage.title}</h2>
        <p className="pv-subtitle">{t.providersPage.subtitle}</p>
      </header>

      <div className="pv-layout">
        <ul className="pv-list" aria-label={L.listLabel}>
          {snapshot.providers.map((p) => {
            const isActive = active?.provider === p.provider;
            return (
              <li key={p.provider}>
                <button
                  type="button"
                  className="pv-item"
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => setSelected(p.provider)}
                >
                  <ProviderLogo provider={p.provider} size={28} />
                  <span className="pv-item-text">
                    <span className="pv-item-name" title={p.displayName}>
                      {p.displayName}
                    </span>
                    <span className="pv-item-sub">
                      <Dot tone={p.hasPrivateKey ? "success" : "warning"} />
                      <span>{p.hasPrivateKey ? L.ready : L.notReady}</span>
                      <span className="pv-item-count">{fmt(t.providersPage.serversAvailable, { count: p.serverCount })}</span>
                    </span>
                  </span>
                  <ChevronRightIcon className="pv-item-chevron" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>

        {active ? <ProviderPanel key={active.provider} p={active} /> : null}
      </div>
    </div>
  );
}

function descFor(p: VpnProvider, t: ReturnType<typeof useT>): string {
  switch (p) {
    case "surfshark":
      return t.providersPage.surfsharkDesc;
    case "nordvpn":
      return t.providersPage.nordvpnDesc;
    case "mullvad":
      return t.providersPage.mullvadDesc;
    case "protonvpn":
      return t.providersPage.protonvpnDesc;
    default:
      return t.providersPage.customDesc;
  }
}

function ProviderPanel({ p }: { p: ProviderView }) {
  const t = useT();
  const L = useLocal(PROVIDERS_STRINGS);
  const { snapshot, busy, run } = useHub();
  const { goAdvanced } = useNav();
  const { setCatalogProvider } = useSharedUi();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);

  const [key, setKey] = useState("");
  const [token, setToken] = useState("");
  // null = follow the backend value (so a saved change shows up without an effect)
  const [addr, setAddr] = useState<string | null>(null);
  const [dns, setDns] = useState<string | null>(null);

  const saveKey = `provider:save:${p.provider}`;
  const syncKey = `provider:sync:${p.provider}`;
  const importKey = `provider:import:${p.provider}`;
  const anyBusy = busy.has(saveKey) || busy.has(syncKey) || busy.has(importKey);

  const supportsToken = SUPPORTS_TOKEN[p.provider];
  const customServers: SurfsharkLocation[] = snapshot.locations.filter(
    (l) => l.provider === p.provider && l.region === "Custom"
  );

  const save = async () => {
    const ok = await run(
      saveKey,
      () =>
        api.saveProviderConfig({
          provider: p.provider,
          privateKey: secretOrNull(key),
          address: (addr ?? p.address).trim() || p.address || "10.14.0.2/16",
          dns: (dns ?? p.dns).trim() || p.dns || "1.1.1.1",
          apiToken: secretOrNull(token),
        }),
      { success: t.providersPage.savedToast, errorPrefix: "Provider" }
    );
    if (ok) {
      setKey("");
      setToken("");
      setAddr(null);
      setDns(null);
    }
  };

  const sync = async () => {
    const pending = secretOrNull(token);
    const ok = await run(
      syncKey,
      async () => {
        // A freshly typed token is stored first so the sync can use it (same order as before).
        if (pending) {
          await api.saveProviderConfig({
            provider: p.provider,
            privateKey: null,
            address: p.address,
            dns: p.dns,
            apiToken: pending,
          });
          setToken(""); // stored: do not keep the secret on screen if the sync below fails
        }
        return api.syncProviderCatalog(p.provider);
      },
      { success: t.providersPage.syncedToast, errorPrefix: "Sync" }
    );
    if (ok) setToken("");
  };

  const importFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow picking the same file again
    if (files.length === 0) return;
    await run(
      importKey,
      async () => {
        let latest = null;
        for (const file of files) {
          const rawConf = await file.text();
          const label = file.name.replace(/\.conf$/i, "").replace(/\.txt$/i, "");
          latest = await api.importProviderConf(p.provider, rawConf, label);
        }
        return latest!;
      },
      { success: t.providersPage.importedToast, errorPrefix: "Import" }
    );
  };

  const removeServer = async (loc: SurfsharkLocation) => {
    const name = `${loc.country} - ${loc.location}`;
    const yes = await confirm({
      title: L.deleteTitle,
      body: fmt(L.deleteBody, { name }),
      confirmLabel: L.deleteConfirm,
      cancelLabel: L.cancel,
      danger: true,
    });
    if (!yes) return;
    await run(`provider:del:${loc.id}`, () => api.deleteCustomServer(loc.provider, loc.id), { errorPrefix: "Delete" });
  };

  return (
    <Card className="pv-panel">
      <div className="pv-panel-head">
        <ProviderLogo provider={p.provider} size={40} />
        <div className="pv-panel-name">
          <h3 className="pv-panel-title">{p.displayName}</h3>
          <div className="pv-badges">
            <Badge tone={p.hasPrivateKey ? "success" : "warning"}>
              {p.hasPrivateKey ? t.providersPage.statusReady : t.providersPage.statusMissingKey}
            </Badge>
            <Badge mono>{fmt(t.providersPage.serversAvailable, { count: p.serverCount })}</Badge>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={() => {
            setCatalogProvider(p.provider);
            goAdvanced("catalog");
          }}>
          {t.providersPage.browseServersBtn}
        </Button>
      </div>

      <p className="pv-desc">{descFor(p.provider, t)}</p>

      <form
        className="pv-form"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {supportsToken ? (
          <Field label={t.providersPage.apiTokenLabel} hint={p.hasApiToken ? L.tokenSavedHint : undefined}>
            {(id, describedBy) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="password"
                mono
                autoComplete="off"
                spellCheck={false}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={p.hasApiToken ? p.apiTokenMasked : t.providersPage.apiTokenPlaceholder}
              />
            )}
          </Field>
        ) : null}

        <Field label={t.providersPage.privateKeyLabel} hint={p.hasPrivateKey ? L.keySavedHint : undefined}>
          {(id, describedBy) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="password"
              mono
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={p.hasPrivateKey ? p.privateKeyMasked : t.providersPage.privateKeyPlaceholder}
            />
          )}
        </Field>

        <div className="pv-grid">
          <Field label={t.providersPage.addressLabel}>
            {(id) => (
              <TextInput id={id} mono spellCheck={false} value={addr ?? p.address} onChange={(e) => setAddr(e.target.value)} />
            )}
          </Field>
          <Field label={t.providersPage.dnsLabel}>
            {(id) => (
              <TextInput id={id} mono spellCheck={false} value={dns ?? p.dns} onChange={(e) => setDns(e.target.value)} />
            )}
          </Field>
        </div>

        <div className="pv-actions">
          <Button type="submit" variant="primary" loading={busy.has(saveKey)} disabled={anyBusy}>
            {t.providersPage.saveProviderBtn}
          </Button>
          {SUPPORTS_API_SYNC[p.provider] ? (
            <Button
              variant="secondary"
              icon={<ReloadIcon />}
              loading={busy.has(syncKey)}
              disabled={anyBusy}
              onClick={() => void sync()}
            >
              {L.syncBtn}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            icon={<UploadIcon />}
            loading={busy.has(importKey)}
            disabled={anyBusy}
            onClick={() => fileRef.current?.click()}
          >
            {t.providersPage.importConfFilesBtn}
          </Button>
          <input ref={fileRef} type="file" accept=".conf,.txt" multiple hidden onChange={(e) => void importFiles(e)} />
        </div>
      </form>

      <section className="pv-custom" aria-label={L.customTitle}>
        <h4 className="pv-custom-title">{L.customTitle}</h4>
        {customServers.length === 0 ? (
          <p className="pv-custom-empty">{L.customEmpty}</p>
        ) : (
          <ul className="pv-custom-list">
            {customServers.map((loc) => (
              <li key={loc.id} className="pv-custom-row">
                <CodeChip code={(loc.countryCode || "UN").toUpperCase()} />
                <span className="pv-custom-text">
                  <span className="pv-custom-name" title={`${loc.country} - ${loc.location}`}>
                    {loc.country} · {loc.location}
                  </span>
                  <span className="pv-custom-conn" title={loc.connectionName}>
                    {loc.connectionName}
                  </span>
                </span>
                <IconButton
                  label={L.deleteServer}
                  variant="danger-ghost"
                  icon={<TrashIcon />}
                  loading={busy.has(`provider:del:${loc.id}`)}
                  onClick={() => void removeServer(loc)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}
