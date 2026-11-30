import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { DownloadIcon, ExternalLinkIcon, UploadIcon } from "@radix-ui/react-icons";
import { api, openExternal } from "../api";
import { useHub } from "../app/store";
import { useLocal, useT } from "../i18n";
import { Badge, Button, Card, CardHeader, Field, Segmented, SwitchRow, TextInput, Tip, useToast } from "../ui";
import { settingsPayloadFrom } from "../lib/settingsPayload";
import type { AppLanguage, BrowserProvider } from "../types";
import { SETTINGS_STRINGS } from "./SettingsScreen.strings";
import "./SettingsScreen.css";

const SURFSHARK_KEY_URL = "https://my.surfshark.com/vpn/manual-setup/main/wireguard";

/** Fields the user edits in place. A key is present only once touched, so a polled snapshot never wipes an edit. */
interface Draft {
  wgAddress: string;
  wgDns: string;
  browserProvider: BrowserProvider;
  adspowerApiBase: string;
  basePort: string;
  allowLan: boolean;
  language: AppLanguage;
}

/** Secrets are never read back from the backend: empty (or a masked "•" value) means "keep what is stored". */
interface Secrets {
  wgKey: string;
  adspowerKey: string;
  gologinToken: string;
}
const NO_SECRETS: Secrets = { wgKey: "", adspowerKey: "", gologinToken: "" };

const secretOrNull = (v: string): string | null => {
  const x = v.trim();
  return x && !x.includes("•") ? x : null;
};

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="st-card">
      <CardHeader title={title} description={description} />
      <div className="st-body">{children}</div>
    </Card>
  );
}

export function SettingsScreen() {
  const t = useT();
  const L = useLocal(SETTINGS_STRINGS);
  const { snapshot, busy, run } = useHub();
  const toast = useToast();
  const s = snapshot.settings;

  const [draft, setDraft] = useState<Partial<Draft>>({});
  const [secrets, setSecrets] = useState<Secrets>(NO_SECRETS);
  const [conf, setConf] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const setSecret = (p: Partial<Secrets>) => setSecrets((x) => ({ ...x, ...p }));

  // The language can also change from the rail: drop a stale edit so the form follows the app.
  useEffect(() => {
    setDraft(({ language: _drop, ...rest }) => rest);
  }, [s.language]);

  const cur: Draft = {
    wgAddress: s.wgAddress,
    wgDns: s.wgDns,
    browserProvider: s.browserProvider,
    adspowerApiBase: s.adspowerApiBase,
    basePort: String(s.basePort),
    allowLan: s.allowLan,
    language: s.language,
    ...draft,
  };

  // Empty text falls back to the stored value (same as the old form), so it never counts as a change.
  const changedText = (now: string, stored: string) => now.trim() !== "" && now.trim() !== stored;
  const portNum = parseInt(cur.basePort, 10);
  const dirty =
    secretOrNull(secrets.wgKey) !== null ||
    secretOrNull(secrets.adspowerKey) !== null ||
    secretOrNull(secrets.gologinToken) !== null ||
    changedText(cur.wgAddress, s.wgAddress) ||
    changedText(cur.wgDns, s.wgDns) ||
    changedText(cur.adspowerApiBase, s.adspowerApiBase) ||
    cur.browserProvider !== s.browserProvider ||
    cur.allowLan !== s.allowLan ||
    cur.language !== s.language ||
    (!Number.isNaN(portNum) && portNum !== s.basePort);

  const saving = busy.has("settings:save");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dirty || saving) return;
    const payload = settingsPayloadFrom(s, {
      wgPrivateKey: secretOrNull(secrets.wgKey),
      wgAddress: cur.wgAddress.trim() || s.wgAddress,
      wgDns: cur.wgDns.trim() || s.wgDns,
      gologinToken: secretOrNull(secrets.gologinToken),
      browserProvider: cur.browserProvider,
      adspowerApiBase: cur.adspowerApiBase.trim() || s.adspowerApiBase,
      adspowerApiKey: secretOrNull(secrets.adspowerKey),
      basePort: Number.isNaN(portNum) ? s.basePort : portNum,
      allowLan: cur.allowLan,
      language: cur.language,
    });
    // On failure `run` shows the backend's message as an error toast and the form keeps its values.
    const res = await run("settings:save", () => api.saveSettings(payload), {
      success: t.settings.savedSuccess,
      errorPrefix: "Settings Error",
    });
    if (res) {
      setDraft({});
      setSecrets(NO_SECRETS);
    }
  };

  const importConf = async (raw: string) => {
    if (!raw.trim()) {
      toast(L.importEmpty, "info");
      return;
    }
    const res = await run("settings:import", () => api.importWgConf(raw), {
      success: L.importDone,
      errorPrefix: "Import Error",
    });
    if (res) {
      setConf(""); // the pasted text holds a private key: do not leave it on screen
      // The import rewrote address/DNS: an older edit of them must not overwrite it on the next save.
      setDraft(({ wgAddress: _a, wgDns: _d, ...rest }) => rest);
      setSecrets((x) => ({ ...x, wgKey: "" }));
    }
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    let content: string;
    try {
      content = await file.text();
    } catch {
      toast(L.importUploadFailed, "error");
      return;
    }
    setConf(content);
    await importConf(content);
  };

  const installWireproxy = () =>
    run("settings:wireproxy", () => api.installWireproxy(), { success: L.wireproxyDone, errorPrefix: "Install Error" });

  const openKeyPage = async () => {
    try {
      await openExternal(SURFSHARK_KEY_URL);
    } catch (err) {
      toast(`${L.openLinkFailed}: ${String(err)}`, "error");
    }
  };

  const importing = busy.has("settings:import");
  const installing = busy.has("settings:wireproxy");

  return (
    <form className="st" onSubmit={(e) => void onSubmit(e)} noValidate>
      <header className="st-head">
        <h2 className="st-title">{t.settings.title}</h2>
        <p className="st-sub">{t.settings.subtitle}</p>
      </header>

      <Section title={L.vpnTitle} description={L.vpnDesc}>
        <Field
          label={t.settings.wgPrivateKey}
          hint={
            <>
              {t.settings.wgPrivateKeyHint}
              <Button
                size="sm"
                variant="ghost"
                className="st-link"
                icon={<ExternalLinkIcon />}
                onClick={() => void openKeyPage()}
              >
                {t.settings.openSurfsharkKeyPage}
              </Button>
            </>
          }
        >
          {(id, describedBy) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="password"
              mono
              autoComplete="off"
              spellCheck={false}
              value={secrets.wgKey}
              onChange={(e) => setSecret({ wgKey: e.target.value })}
              placeholder={s.hasWgPrivateKey ? s.wgPrivateKeyMasked : t.settings.wgPrivateKeyPlaceholder}
            />
          )}
        </Field>

        <div className="st-row">
          <Field label={t.settings.wgAddress} hint={L.wgAddressHint}>
            {(id, describedBy) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                mono
                spellCheck={false}
                value={cur.wgAddress}
                onChange={(e) => patch({ wgAddress: e.target.value })}
                placeholder="10.14.0.2/16"
              />
            )}
          </Field>
          <Field label={t.settings.wgDns} hint={L.wgDnsHint}>
            {(id, describedBy) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                mono
                spellCheck={false}
                value={cur.wgDns}
                onChange={(e) => patch({ wgDns: e.target.value })}
                placeholder="162.252.172.57"
              />
            )}
          </Field>
        </div>

        <div className="st-import">
          <div className="st-import-head">
            <h3 className="st-subtitle">{L.importTitle}</h3>
            <p className="ui-hint">{t.settings.importConfDesc}</p>
          </div>
          <textarea
            className="st-conf ui-input is-mono"
            rows={4}
            spellCheck={false}
            autoComplete="off"
            aria-label={t.settings.importConfSection}
            value={conf}
            onChange={(e) => setConf(e.target.value)}
            placeholder={t.settings.importConfPlaceholder}
          />
          <div className="st-actions">
            <Button
              variant="secondary"
              icon={<DownloadIcon />}
              loading={importing}
              onClick={() => void importConf(conf)}
            >
              {t.settings.importConfBtn}
            </Button>
            <Button variant="ghost" icon={<UploadIcon />} disabled={importing} onClick={() => fileRef.current?.click()}>
              {t.settings.uploadConfBtn}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".conf,.txt"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // allow picking the same file again
                void onPickFile(file);
              }}
            />
          </div>
        </div>
      </Section>

      <Section title={L.browserTitle} description={L.browserDesc}>
        <Field label={L.providerLabel}>
          {() => (
            <div>
              <Segmented<BrowserProvider>
                label={L.providerLabel}
                value={cur.browserProvider}
                onChange={(v) => patch({ browserProvider: v })}
                options={[
                  { value: "adspower", label: "AdsPower" },
                  { value: "gologin", label: "GoLogin" },
                  { value: "manual", label: t.profiles.providerManual },
                ]}
              />
            </div>
          )}
        </Field>

        {cur.browserProvider === "adspower" && (
          <div className="st-row">
            <Field label={t.settings.adspowerApiBase} hint={t.settings.adspowerHint}>
              {(id, describedBy) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  mono
                  spellCheck={false}
                  value={cur.adspowerApiBase}
                  onChange={(e) => patch({ adspowerApiBase: e.target.value })}
                  placeholder="http://127.0.0.1:50325"
                />
              )}
            </Field>
            <Field label={t.settings.adspowerApiKey} hint={L.adspowerKeyHint}>
              {(id, describedBy) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="password"
                  mono
                  autoComplete="off"
                  spellCheck={false}
                  value={secrets.adspowerKey}
                  onChange={(e) => setSecret({ adspowerKey: e.target.value })}
                  placeholder={s.hasAdspowerApiKey ? s.adspowerApiKeyMasked : t.settings.adspowerApiKeyPlaceholder}
                />
              )}
            </Field>
          </div>
        )}

        {cur.browserProvider === "gologin" && (
          <Field label={t.settings.gologinToken} hint={t.settings.gologinTokenHint}>
            {(id, describedBy) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="password"
                mono
                autoComplete="off"
                spellCheck={false}
                value={secrets.gologinToken}
                onChange={(e) => setSecret({ gologinToken: e.target.value })}
                placeholder={s.hasGologinToken ? s.gologinTokenMasked : t.settings.gologinTokenPlaceholder}
              />
            )}
          </Field>
        )}

        {cur.browserProvider === "manual" && <p className="st-note">{L.manualNote}</p>}
      </Section>

      <Section title={L.networkTitle} description={L.networkDesc}>
        <Field label={t.settings.basePort} hint={L.basePortHint}>
          {(id, describedBy) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              className="st-port"
              type="number"
              inputMode="numeric"
              min={1024}
              max={65000}
              value={cur.basePort}
              onChange={(e) => patch({ basePort: e.target.value })}
            />
          )}
        </Field>
        <SwitchRow
          checked={cur.allowLan}
          onCheckedChange={(v) => patch({ allowLan: v })}
          label={t.settings.allowLan}
          description={t.settings.allowLanDesc}
        />
      </Section>

      <Section title={L.languageTitle} description={L.languageDesc}>
        <Field label={t.settings.language}>
          {() => (
            <div>
              <Segmented<AppLanguage>
                label={t.settings.language}
                value={cur.language}
                onChange={(v) => patch({ language: v })}
                options={[
                  { value: "en", label: "English (EN)" },
                  { value: "vi", label: "Tiếng Việt (VI)" },
                ]}
              />
            </div>
          )}
        </Field>
      </Section>

      <Section title={L.wireproxyTitle} description={L.wireproxyDesc}>
        <div className="st-wireproxy">
          <Badge tone={s.wireproxyReady ? "success" : "danger"}>
            {s.wireproxyReady ? t.settings.wireproxyReady : t.settings.wireproxyMissing}
          </Badge>
          <span className="st-path is-mono" title={s.wireproxyPath || L.wireproxyAuto}>
            {s.wireproxyPath || L.wireproxyAuto}
          </span>
          <Button variant="secondary" icon={<DownloadIcon />} loading={installing} onClick={() => void installWireproxy()}>
            {installing ? t.settings.installing : t.settings.installWireproxy}
          </Button>
        </div>
      </Section>

      <div className="st-savebar">
        <span className="st-state" role="status">
          {dirty ? <Badge tone="warning">{L.unsaved}</Badge> : <span className="st-saved">{L.allSaved}</span>}
        </span>
        <Tip content={dirty ? null : L.nothingToSave} wrapDisabled>
          <Button type="submit" variant="primary" disabled={!dirty} loading={saving}>
            {saving ? t.settings.saving : t.settings.saveBtn}
          </Button>
        </Tip>
      </div>
    </form>
  );
}
