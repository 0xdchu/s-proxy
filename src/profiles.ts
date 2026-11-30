import { invoke } from "@tauri-apps/api/core";
import { confirmInApp } from "./dialog";
import type { I18nStrings } from "./strings";
import type {
  AppLanguage,
  BrowserProvider,
  FlowErrorKind,
  HubSnapshot,
  ProfileCardView,
} from "./types";

// "Profile" screen: pick a country per profile, press On. All logic stays in Rust;
// this module only renders HubSnapshot.profiles and invokes start/stop/set country.

export type AdvancedTab = "hub" | "status" | "catalog" | "providers" | "gologin" | "settings";

export interface ProfilesCtx {
  getSnapshot(): HubSnapshot | null;
  /** Store the snapshot and run the full render() (user actions). */
  applySnapshot(snap: HubSnapshot): void;
  /** Store the snapshot without re-rendering (polling ticks patch the DOM themselves). */
  setSnapshot(snap: HubSnapshot): void;
  render(): void;
  showToast(message: string): void;
  lang: AppLanguage;
  strings: I18nStrings;
  openUrl(url: string): void;
  refreshProfiles(): Promise<void>;
  isRefreshing(): boolean;
  installWireproxy(): Promise<void>;
  goAdvanced(tab: AdvancedTab): void;
  /** Switch the profile source (AdsPower / Manual); a backend refusal is toasted by main.ts. */
  switchProvider(provider: BrowserProvider): Promise<void>;
}

const SLOW_EVERY = 7;
let slowTicks = 0;
const POLL_MS = 700;
const KEY_PAGE_URL = "https://my.surfshark.com/vpn/manual-setup/main/wireguard";

let currentCtx: ProfilesCtx | null = null;
let pollTimer: number | undefined;
let tickBusy = false;
let patchDirty = false;
let lastKey = "";
let actionGen = 0;
let firstRefreshTried = false;
/** Profile ids with a command in flight (button shows a spinner and is disabled). */
const pending = new Set<string>();
/** Manual mode: inline "add profile" form. Its draft lives here so a full render keeps it. */
let adding = false;
let addBusy = false;
let switching = false;
let draftName = "";
let draftCountry = "";
/** Id of the form control that held focus when a full render started (put back after it). */
let refocusFormId: string | null = null;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k] ?? ""));
}

function providerName(provider: string, t: I18nStrings["profiles"]): string {
  if (provider === "manual") return t.providerManual;
  return provider === "adspower" ? "AdsPower" : "GoLogin";
}

function anyPreparing(snap: HubSnapshot): boolean {
  return snap.profiles.some((p) => p.state === "preparing");
}

/** Preparing needs fast polling; On needs a slow one so a tunnel that died turns the row red. */
function anyActive(snap: HubSnapshot): boolean {
  return snap.profiles.some((p) => p.state === "preparing" || p.state === "on");
}

function stateKey(snap: HubSnapshot): string {
  return JSON.stringify([
    snap.profiles,
    snap.protection,
    snap.setup,
    snap.countries.length,
    snap.browserProfiles.length,
  ]);
}

// ---- Rendering ----

function dot(kind: "ok" | "bad" | "warn" | "busy" | "idle"): string {
  return `<span class="pf-dot pf-dot-${kind}" aria-hidden="true"></span>`;
}

function renderProtection(snap: HubSnapshot, ctx: ProfilesCtx): string {
  const t = ctx.strings.profiles;
  const { level, reason, activeCount } = snap.protection;
  let text = t.pillIdle;
  let title = "";
  let kind: "ok" | "bad" | "warn" | "idle" = "idle";
  if (level === "protected") {
    text = fmt(activeCount === 1 ? t.pillProtectedOne : t.pillProtectedMany, { n: activeCount });
    kind = "ok";
  } else if (level === "unverified") {
    text = reason === "profile_not_proven" ? t.pillNotProven : t.pillUnverified;
    kind = "warn";
  } else if (level === "unsafe") {
    // Plain language for the owner; the backend's English sentence stays in the tooltip.
    const bad = snap.profiles.find((p) => p.state === "error" && p.error);
    const friendly = bad ? `${bad.name}: ${errorCopy(bad, ctx).message}` : reason;
    text = fmt(t.pillUnsafe, { reason: friendly });
    title = reason;
    kind = "bad";
  }
  return `<span id="pf-protection" class="pf-pill pf-pill-${level}" role="status" ${
    title ? `title="${escapeHtml(title)}"` : ""
  }>${dot(kind)}<span>${escapeHtml(text)}</span></span>`;
}

function renderChecklist(snap: HubSnapshot, ctx: ProfilesCtx): string {
  const { setup } = snap;
  if (setup.ready) return "";
  const t = ctx.strings.profiles;
  const manual = setup.browser.provider === "manual";
  const name = providerName(setup.browser.provider, t);
  const refreshing = ctx.isRefreshing();

  const retryBtn = `<button type="button" class="btn btn-secondary btn-sm ${refreshing ? "pf-loading" : ""}" data-pf-action="refresh" ${
    refreshing ? 'disabled aria-busy="true"' : ""
  }>${escapeHtml(t.retry)}</button>`;

  // Manual mode has no browser link to check: only the Surfshark key and wireproxy rows.
  let adsRow = "";
  if (!manual) {
    if (setup.browser.state === "ok") {
      adsRow = checkRow("ok", fmt(t.setupAdsOk, { name }), "", setup.browser.message);
    } else if (setup.browser.state === "error") {
      const manualBtn = `<button type="button" class="btn btn-secondary btn-sm" data-pf-action="use-manual">${escapeHtml(
        t.useManual
      )}</button>`;
      const text = setup.browser.provider === "adspower" ? t.setupAdsBadPaid : t.setupAdsBad;
      adsRow = checkRow("bad", fmt(text, { name }), retryBtn + manualBtn, setup.browser.message);
    } else {
      adsRow = checkRow("warn", fmt(t.setupAdsChecking, { name }), "", "");
    }
  }

  const keyRow = setup.wgKey
    ? checkRow("ok", t.setupKeyOk, "")
    : checkRow(
        "bad",
        t.setupKeyMissing,
        `<button type="button" class="btn btn-secondary btn-sm" data-pf-action="open-key">${escapeHtml(t.openKeyPage)}</button>
         <button type="button" class="btn btn-secondary btn-sm" data-pf-action="import-conf">${escapeHtml(t.importConf)}</button>`
      );

  const wpRow = setup.wireproxy
    ? checkRow("ok", t.setupWpOk, "")
    : checkRow(
        "bad",
        t.setupWpMissing,
        `<button type="button" class="btn btn-primary btn-sm" data-pf-action="install-wp">${escapeHtml(t.installWp)}</button>`
      );

  return `
    <section class="surf-card pf-setup" aria-labelledby="pf-setup-title">
      <h2 class="section-title-sm" id="pf-setup-title">${escapeHtml(t.setupTitle)}</h2>
      <ul class="pf-checks">${adsRow}${keyRow}${wpRow}</ul>
    </section>`;
}

function checkRow(
  kind: "ok" | "bad" | "warn",
  text: string,
  actions: string,
  tooltip = ""
): string {
  return `<li class="pf-check">
    ${dot(kind)}
    <span class="pf-check-text" ${tooltip ? `title="${escapeHtml(tooltip)}"` : ""}>${escapeHtml(text)}</span>
    ${actions ? `<span class="pf-check-actions">${actions}</span>` : ""}
  </li>`;
}

function countryName(snap: HubSnapshot, code: string): string {
  return snap.countries.find((c) => c.code === code)?.name ?? code;
}

function renderCountrySelect(
  p: ProfileCardView,
  index: number,
  snap: HubSnapshot,
  ctx: ProfilesCtx,
  locked: boolean,
  lockedTip: boolean
): string {
  const t = ctx.strings.profiles;
  const id = `pf-country-${index}`;
  const known = snap.countries.some((c) => c.code === p.countryCode);
  const options = [
    `<option value="" ${p.countryCode ? "" : "selected"} disabled>${escapeHtml(t.countryPlaceholder)}</option>`,
    ...(p.countryCode && !known
      ? [`<option value="${escapeHtml(p.countryCode)}" selected>${escapeHtml(p.countryCode)}</option>`]
      : []),
    ...snap.countries.map(
      (c) =>
        `<option value="${escapeHtml(c.code)}" ${c.code === p.countryCode ? "selected" : ""}>${escapeHtml(
          `${c.name} (${c.code})`
        )}</option>`
    ),
  ].join("");
  const label = fmt(t.countryLabel, { name: p.name });
  return `
    <label class="pf-sr" for="${id}">${escapeHtml(label)}</label>
    <select id="${id}" class="select-input pf-select" data-pf-country data-pf-id="${escapeHtml(p.id)}" ${
      locked ? `disabled ${lockedTip ? `title="${escapeHtml(t.countryLockedTip)}"` : ""}` : ""
    }>${options}</select>`;
}

function errorCopy(
  p: ProfileCardView,
  ctx: ProfilesCtx
): { message: string; hint: string } {
  const kind = p.error?.kind ?? "internal";
  const key = (kind === "cancelled" ? "internal" : kind) as Exclude<FlowErrorKind, "cancelled">;
  const copy = ctx.strings.profiles.errors[key] ?? ctx.strings.profiles.errors.internal;
  const name = providerName(p.provider, ctx.strings.profiles);
  return { message: fmt(copy.message, { name }), hint: fmt(copy.hint, { name }) };
}

function renderRow(p: ProfileCardView, index: number, snap: HubSnapshot, ctx: ProfilesCtx): string {
  const t = ctx.strings.profiles;
  const busy = pending.has(p.id);
  const locked = p.state === "preparing" || p.state === "on" || busy;
  const lockedTip = p.state === "preparing" || p.state === "on";
  const name = providerName(p.provider, t);
  const manual = p.provider === "manual";
  const idAttr = `data-pf-id="${escapeHtml(p.id)}"`;

  let sub = "";
  let status = "";
  let actions = "";

  const btn = (action: string, label: string, cls: string, disabled = false, title = ""): string => {
    const loading = busy && (action === "start" || action === "stop");
    const lockedByBusy = busy && action === "remove";
    return `<button type="button" class="btn ${cls} pf-btn ${loading ? "pf-loading" : ""}" data-pf-action="${action}" ${idAttr} ${
      disabled || loading || lockedByBusy ? "disabled" : ""
    } ${loading ? 'aria-busy="true"' : ""} ${title ? `title="${escapeHtml(title)}"` : ""}>${escapeHtml(label)}</button>`;
  };

  if (p.state === "off") {
    sub = escapeHtml(t.stateOff);
    const noCountry = !p.countryCode;
    const notReady = !snap.setup.ready;
    const why = noCountry ? t.needCountryTip : notReady ? t.needSetupTip : "";
    actions = btn("start", t.start, "btn-primary", noCountry || notReady, why);
    if (manual) actions += btn("remove", t.remove, "pf-btn-quiet", false, t.removeTip);
  } else if (p.state === "preparing") {
    const closing = p.step === "close_profile" || p.step === "stop_tunnel";
    if (closing) {
      sub = escapeHtml(t.closing);
      actions = btn("stop", t.cancel, "btn-secondary", true);
    } else {
      const total = p.stepTotal > 0 ? p.stepTotal : 5;
      // The Preflight step has nothing to check in manual mode: do not say "Check Manual".
      const stepLabel = p.step
        ? manual && p.step === "preflight"
          ? t.stepPrepare
          : fmt(t.steps[p.step], { name })
        : "";
      sub = escapeHtml(fmt(t.stepLine, { i: p.stepIndex, n: total, step: stepLabel }));
      const segs = Array.from(
        { length: total },
        (_v, i) => `<span class="pf-seg ${i < p.stepIndex ? "pf-seg-on" : ""}"></span>`
      ).join("");
      sub += `<span class="pf-progress" role="progressbar" aria-label="${escapeHtml(t.progressLabel)}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${p.stepIndex}">${segs}</span>`;
      actions = btn("stop", t.cancel, "btn-secondary");
    }
  } else if (p.state === "on") {
    const exit = p.exit;
    if (exit) {
      status = `<span class="pf-status-line">${dot("ok")}<span>${escapeHtml(t.stateOn)} · <span class="pf-num">${escapeHtml(
        exit.exitIp
      )}</span> · <span class="pf-num">${exit.latencyMs} ms</span></span></span>`;
      if (!exit.ispKnown) status += `<span class="pf-note pf-note-warn">${escapeHtml(t.ispUnknown)}</span>`;
    } else {
      status = `<span class="pf-status-line">${dot("ok")}<span>${escapeHtml(t.stateOn)}</span></span>`;
    }
    if (manual) {
      // The owner pastes this into the antidetect browser by hand.
      if (p.proxyUri) {
        status += `<span class="pf-proxy">
          <code class="pf-proxy-uri">${escapeHtml(p.proxyUri)}</code>
          <button type="button" class="btn btn-secondary btn-sm pf-btn" data-pf-action="copy-proxy" ${idAttr}>${escapeHtml(
            t.copyProxy
          )}</button>
        </span>
        <span class="pf-paste-hint">${escapeHtml(fmt(t.pasteHint, { port: p.port }))}</span>`;
      }
    } else if (!p.opened && !p.canOpenAuto) {
      status += `<span class="pf-note pf-note-info">${escapeHtml(t.openManually)}</span>`;
    }
    const cname = countryName(snap, p.countryCode);
    sub = `<span class="pf-chip">${escapeHtml(p.countryCode)}</span> ${escapeHtml(
      // serverLabel already reads "Country - City": do not repeat the country name.
      p.serverLabel || cname
    )}`;
    actions = btn("stop", t.stop, "btn-secondary");
  } else {
    const copy = errorCopy(p, ctx);
    const detail = p.error?.detail ?? "";
    status = `<span class="pf-status-line" ${detail ? `title="${escapeHtml(detail)}"` : ""}>${dot("bad")}<span>${escapeHtml(
      copy.message
    )}</span></span>`;
    sub = escapeHtml(copy.hint);
    const retryBlocked = !snap.setup.ready;
    actions = `${btn("start", t.retry, "btn-primary", retryBlocked, retryBlocked ? t.needSetupTip : "")}${btn(
      "stop",
      t.dismiss,
      "pf-btn-quiet"
    )}`;
  }

  return `
    <div class="pf-row" role="listitem" data-state="${p.state}" data-pf-row="${escapeHtml(p.id)}">
      <div class="pf-name">
        <span class="pf-name-text" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
        <span class="pf-sub" aria-live="polite">${sub}</span>
      </div>
      <div class="pf-picker">${renderCountrySelect(p, index, snap, ctx, locked, lockedTip)}</div>
      <div class="pf-status">${status}</div>
      <div class="pf-actions">${actions}</div>
    </div>`;
}

function renderRows(snap: HubSnapshot, ctx: ProfilesCtx): string {
  const t = ctx.strings.profiles;
  if (snap.profiles.length === 0) {
    if (snap.setup.browser.provider === "manual") {
      return `<div class="pf-empty">
        <p>${escapeHtml(t.emptyManual)}</p>
        ${
          adding
            ? ""
            : `<button type="button" class="btn btn-primary" data-pf-action="add-open">${escapeHtml(t.addProfile)}</button>`
        }
      </div>`;
    }
    if (snap.setup.browser.state !== "ok") return "";
    const name = providerName(snap.setup.browser.provider, t);
    const refreshing = ctx.isRefreshing();
    return `<div class="pf-empty">
      <p>${escapeHtml(fmt(t.emptyList, { name }))}</p>
      <button type="button" class="btn btn-secondary ${refreshing ? "pf-loading" : ""}" data-pf-action="refresh" ${
        refreshing ? 'disabled aria-busy="true"' : ""
      }>${escapeHtml(t.refresh)}</button>
    </div>`;
  }
  return snap.profiles.map((p, i) => renderRow(p, i, snap, ctx)).join("");
}

function renderSourceSwitch(snap: HubSnapshot, ctx: ProfilesCtx): string {
  const t = ctx.strings.profiles;
  const current = snap.setup.browser.provider;
  const options: { value: BrowserProvider; label: string }[] = [
    { value: "adspower", label: "AdsPower" },
    { value: "manual", label: t.providerManual },
  ];
  const buttons = options
    .map(
      (o) =>
        `<button type="button" class="pf-src ${current === o.value ? "pf-src-on" : ""}" data-pf-action="switch-provider" data-pf-provider="${o.value}" aria-pressed="${
          current === o.value
        }">${escapeHtml(o.label)}</button>`
    )
    .join("");
  return `<div class="pf-src-ctl" role="group" aria-label="${escapeHtml(t.sourceLabel)}">${buttons}</div>`;
}

function addFormValid(): boolean {
  return draftName.trim().length > 0 && draftCountry !== "";
}

/** Inline "add profile" form (manual mode). Sits outside #pf-rows so polling never touches it. */
function renderAddForm(snap: HubSnapshot, ctx: ProfilesCtx): string {
  const t = ctx.strings.profiles;
  const options = [
    `<option value="" ${draftCountry ? "" : "selected"} disabled>${escapeHtml(t.countryPlaceholder)}</option>`,
    ...snap.countries.map(
      (c) =>
        `<option value="${escapeHtml(c.code)}" ${c.code === draftCountry ? "selected" : ""}>${escapeHtml(
          `${c.name} (${c.code})`
        )}</option>`
    ),
  ].join("");
  const disabled = addBusy || !addFormValid();
  return `
    <form id="pf-add-form" class="surf-card pf-add" novalidate>
      <label class="pf-sr" for="pf-add-name">${escapeHtml(t.addNameLabel)}</label>
      <input id="pf-add-name" class="text-input pf-add-name" type="text" maxlength="60" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(
        t.addNamePlaceholder
      )}" value="${escapeHtml(draftName)}" />
      <label class="pf-sr" for="pf-add-country">${escapeHtml(t.countryPlaceholder)}</label>
      <select id="pf-add-country" class="select-input pf-add-country">${options}</select>
      <div class="pf-add-actions">
        <button type="submit" id="pf-add-submit" class="btn btn-primary btn-sm pf-btn ${addBusy ? "pf-loading" : ""}" ${
          disabled ? "disabled" : ""
        } ${addBusy ? 'aria-busy="true"' : ""}>${escapeHtml(t.addSubmit)}</button>
        <button type="button" id="pf-add-cancel" class="btn btn-sm pf-btn-quiet" data-pf-action="add-cancel">${escapeHtml(
          t.addCancel
        )}</button>
      </div>
    </form>`;
}

export function renderProfilesTab(snap: HubSnapshot, ctx: ProfilesCtx): string {
  const t = ctx.strings.profiles;
  const refreshing = ctx.isRefreshing();
  const manual = snap.setup.browser.provider === "manual";
  const name = providerName(snap.setup.browser.provider, t);
  // A full render replaces the form: remember which control had focus so it can be put back.
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.id.startsWith("pf-add-") && active.closest("#pf-add-form")) {
    refocusFormId = active.id;
  }
  const toolbarAction = manual
    ? `<button type="button" class="btn btn-primary btn-sm" data-pf-action="add-open" aria-expanded="${adding}">${escapeHtml(
        t.addProfile
      )}</button>`
    : `<button type="button" class="btn btn-sm pf-btn-quiet ${refreshing ? "pf-loading" : ""}" data-pf-action="refresh" ${
        refreshing ? 'disabled aria-busy="true"' : ""
      }>${escapeHtml(refreshing ? t.refreshing : t.refresh)}</button>`;
  return `
    <section class="pf-root" id="pf-root">
      <header class="pf-header">
        <h1 class="section-title pf-title">${escapeHtml(t.title)}</h1>
        ${renderProtection(snap, ctx)}
      </header>
      ${renderChecklist(snap, ctx)}
      <div class="pf-toolbar">
        ${renderSourceSwitch(snap, ctx)}
        ${toolbarAction}
      </div>
      ${manual && adding ? renderAddForm(snap, ctx) : ""}
      <div id="pf-rows" class="surf-card pf-list" role="list">${renderRows(snap, ctx)}</div>
      <p class="pf-footnote">${escapeHtml(manual ? t.footnoteManual : fmt(t.footnote, { name }))}</p>
    </section>`;
}

// ---- Events ----

async function runProfileCommand(
  ctx: ProfilesCtx,
  command: "start_profile" | "stop_profile" | "remove_manual_profile",
  profileId: string
): Promise<void> {
  if (pending.has(profileId)) return;
  actionGen++;
  pending.add(profileId);
  ctx.render();
  try {
    const res = await invoke<HubSnapshot>(command, { profileId });
    pending.delete(profileId);
    ctx.applySnapshot(res);
  } catch (err) {
    pending.delete(profileId);
    ctx.showToast(String(err));
    ctx.render();
  }
  if (command === "remove_manual_profile") {
    // The row is gone: keep keyboard focus somewhere sensible.
    document.querySelector<HTMLElement>('[data-pf-action="add-open"]')?.focus();
  } else {
    refocusRow(profileId);
  }
}

async function removeManual(ctx: ProfilesCtx, profileId: string): Promise<void> {
  const t = ctx.strings.profiles;
  const snap = ctx.getSnapshot();
  const name = snap?.profiles.find((p) => p.id === profileId)?.name ?? profileId;
  const ok = await confirmInApp({
    title: fmt(t.removeConfirmTitle, { name }),
    body: t.removeConfirmBody,
    confirmLabel: t.remove,
    cancelLabel: t.removeCancel,
    danger: true,
  });
  if (ok) await runProfileCommand(ctx, "remove_manual_profile", profileId);
}

/** A full render drops keyboard focus: put it back on the row's first enabled button. */
function refocusRow(profileId: string): void {
  document
    .querySelector<HTMLElement>(`.pf-row[data-pf-row="${CSS.escape(profileId)}"] button[data-pf-action]:not([disabled])`)
    ?.focus();
}

async function changeCountry(ctx: ProfilesCtx, profileId: string, countryCode: string): Promise<void> {
  if (!countryCode || pending.has(profileId)) return;
  actionGen++;
  pending.add(profileId);
  ctx.render();
  try {
    const res = await invoke<HubSnapshot>("set_profile_country", { profileId, countryCode });
    pending.delete(profileId);
    ctx.applySnapshot(res);
  } catch (err) {
    pending.delete(profileId);
    ctx.showToast(String(err));
    ctx.render();
  }
}

async function switchSource(ctx: ProfilesCtx, provider: BrowserProvider): Promise<void> {
  if (switching) return;
  switching = true;
  actionGen++;
  try {
    await ctx.switchProvider(provider);
  } finally {
    switching = false;
  }
  // Leaving manual mode (or a refused switch) must not leave a half-typed form behind.
  if (ctx.getSnapshot()?.setup.browser.provider !== "manual") {
    adding = false;
    draftName = "";
    draftCountry = "";
  }
}

async function copyProxy(ctx: ProfilesCtx, profileId: string): Promise<void> {
  const uri = ctx.getSnapshot()?.profiles.find((p) => p.id === profileId)?.proxyUri;
  if (!uri) return;
  const t = ctx.strings.profiles;
  try {
    await navigator.clipboard.writeText(uri);
    ctx.showToast(t.copied);
  } catch {
    ctx.showToast(t.copyFailed);
  }
}

/** Keep the submit button in step with the draft without re-rendering the form. */
function syncAddForm(): void {
  const btn = document.getElementById("pf-add-submit") as HTMLButtonElement | null;
  if (!btn) return;
  btn.disabled = addBusy || !addFormValid();
  btn.classList.toggle("pf-loading", addBusy);
  if (addBusy) btn.setAttribute("aria-busy", "true");
  else btn.removeAttribute("aria-busy");
}

function closeAddForm(ctx: ProfilesCtx): void {
  adding = false;
  draftName = "";
  draftCountry = "";
  ctx.render();
  document.querySelector<HTMLElement>('[data-pf-action="add-open"]')?.focus();
}

async function submitAdd(ctx: ProfilesCtx): Promise<void> {
  const name = draftName.trim();
  if (addBusy || !name || !draftCountry) return;
  addBusy = true;
  actionGen++;
  syncAddForm();
  try {
    const res = await invoke<HubSnapshot>("add_manual_profile", { name, countryCode: draftCountry });
    addBusy = false;
    adding = false;
    draftName = "";
    draftCountry = "";
    ctx.applySnapshot(res);
  } catch (err) {
    // Keep the form open with what was typed so the owner can fix it.
    addBusy = false;
    syncAddForm();
    ctx.showToast(String(err));
  }
}

export function attachProfilesEvents(ctx: ProfilesCtx): void {
  currentCtx = ctx;
  const root = document.getElementById("pf-root");
  const snap = ctx.getSnapshot();
  if (!root || !snap) return;
  lastKey = stateKey(snap);

  root.addEventListener("click", (ev) => {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-pf-action]");
    if (!target || target.disabled) return;
    const action = target.dataset.pfAction;
    const id = target.dataset.pfId ?? "";
    switch (action) {
      case "start":
        void runProfileCommand(ctx, "start_profile", id);
        break;
      case "stop":
        void runProfileCommand(ctx, "stop_profile", id);
        break;
      case "refresh":
        void ctx.refreshProfiles();
        break;
      case "open-key":
        ctx.openUrl(KEY_PAGE_URL);
        break;
      case "import-conf":
        ctx.goAdvanced("settings");
        break;
      case "install-wp":
        void ctx.installWireproxy();
        break;
      case "use-manual":
        void switchSource(ctx, "manual");
        break;
      case "switch-provider":
        void switchSource(ctx, (target.dataset.pfProvider ?? "adspower") as BrowserProvider);
        break;
      case "copy-proxy":
        void copyProxy(ctx, id);
        break;
      case "remove":
        void removeManual(ctx, id);
        break;
      case "add-open":
        if (adding) {
          document.getElementById("pf-add-name")?.focus();
        } else {
          adding = true;
          refocusFormId = "pf-add-name";
          ctx.render();
        }
        break;
      case "add-cancel":
        closeAddForm(ctx);
        break;
    }
  });

  root.addEventListener("input", (ev) => {
    const el = ev.target as HTMLElement | null;
    if (el?.id !== "pf-add-name") return;
    draftName = (el as HTMLInputElement).value;
    syncAddForm();
  });

  root.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if ((ev.target as HTMLElement | null)?.id === "pf-add-form") void submitAdd(ctx);
  });

  root.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && (ev.target as HTMLElement | null)?.closest("#pf-add-form")) {
      ev.preventDefault();
      closeAddForm(ctx);
    }
  });

  root.addEventListener("change", (ev) => {
    const sel = ev.target as HTMLSelectElement | null;
    if (sel?.id === "pf-add-country") {
      draftCountry = sel.value;
      syncAddForm();
      return;
    }
    if (!sel || !sel.matches("select[data-pf-country]")) return;
    void changeCountry(ctx, sel.dataset.pfId ?? "", sel.value);
  });

  if (refocusFormId) {
    const el = document.getElementById(refocusFormId);
    refocusFormId = null;
    if (el instanceof HTMLElement && !(el as HTMLButtonElement).disabled) {
      el.focus();
      if (el instanceof HTMLInputElement) el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  // First time the screen shows and the browser link was never tried: connect once.
  if (!firstRefreshTried && snap.setup.browser.state === "idle" && snap.profiles.length === 0) {
    firstRefreshTried = true;
    void ctx.refreshProfiles();
  }

  if (anyActive(snap)) ensurePolling();
}

// ---- Polling (quiet: patches only #pf-rows and #pf-protection) ----

function ensurePolling(): void {
  if (pollTimer !== undefined) return;
  pollTimer = window.setInterval(() => void tick(), POLL_MS);
}

export function stopProfilesPolling(): void {
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer);
    pollTimer = undefined;
  }
  patchDirty = false;
}

function focusSelector(el: Element | null, rows: HTMLElement): string | null {
  if (!(el instanceof HTMLElement) || !rows.contains(el)) return null;
  const action = el.dataset.pfAction;
  const id = el.dataset.pfId;
  if (action && id !== undefined) {
    return `[data-pf-action="${CSS.escape(action)}"][data-pf-id="${CSS.escape(id)}"]`;
  }
  return null;
}

/** Replace changed rows except the one holding `keep`. False if something had to be skipped. */
function patchRowsExcept(rows: HTMLElement, html: string, keep: Element): boolean {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const next = Array.from(tpl.content.querySelectorAll<HTMLElement>(".pf-row[data-pf-row]"));
  const cur = Array.from(rows.querySelectorAll<HTMLElement>(".pf-row[data-pf-row]"));
  const sameShape = next.length === cur.length && next.every((n, i) => n.dataset.pfRow === cur[i].dataset.pfRow);
  if (!sameShape) return false;
  let skipped = false;
  next.forEach((n, i) => {
    if (cur[i].outerHTML === n.outerHTML) return;
    if (cur[i].contains(keep)) {
      skipped = true;
      return;
    }
    cur[i].replaceWith(n);
  });
  return !skipped;
}

async function tick(): Promise<void> {
  if (tickBusy) return;
  const ctx = currentCtx;
  const rows = document.getElementById("pf-rows");
  if (!ctx || !rows) {
    stopProfilesPolling();
    return;
  }
  // Only "on" rows left: check every ~5 s instead of every tick.
  const current = ctx.getSnapshot();
  if (current && !anyPreparing(current) && !patchDirty) {
    slowTicks = (slowTicks + 1) % SLOW_EVERY;
    if (slowTicks !== 0) return;
  }
  tickBusy = true;
  const gen = actionGen;
  try {
    const snap = await invoke<HubSnapshot>("get_hub_snapshot");
    // A user action finished meanwhile: its snapshot is newer than this one.
    if (gen !== actionGen || document.getElementById("pf-rows") !== rows) return;
    ctx.setSnapshot(snap);

    const key = stateKey(snap);
    if (key !== lastKey || patchDirty) {
      const pill = document.getElementById("pf-protection");
      if (pill && key !== lastKey) pill.outerHTML = renderProtection(snap, ctx);

      const active = document.activeElement;
      if (active instanceof HTMLSelectElement && rows.contains(active)) {
        // An open picker would be closed by a re-render: patch every OTHER row now and the
        // focused row on a later tick, so one focused picker does not freeze the whole list.
        const complete = patchRowsExcept(rows, renderRows(snap, ctx), active);
        patchDirty = !complete;
        if (complete) lastKey = key;
      } else {
        const refocus = focusSelector(active, rows);
        rows.innerHTML = renderRows(snap, ctx);
        if (refocus) rows.querySelector<HTMLElement>(refocus)?.focus();
        patchDirty = false;
        lastKey = key;
      }
    }
    if (!anyActive(snap) && !patchDirty) stopProfilesPolling();
  } catch {
    // transient IPC failure: keep polling, the next tick retries
  } finally {
    tickBusy = false;
  }
}
