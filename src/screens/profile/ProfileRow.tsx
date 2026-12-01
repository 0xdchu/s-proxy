import type { ReactNode } from "react";
import { CopyIcon, ExclamationTriangleIcon, InfoCircledIcon } from "@radix-ui/react-icons";
import { api } from "../../api";
import { useHub } from "../../app/store";
import { fmt } from "../../i18n";
import type { CountryOption, ProfileCardView, TrafficView } from "../../types";
import { Button, CodeChip, Dot, SelectField, StepProgress, Tip, useConfirm, useToast } from "../../ui";
import { errorCopy, providerName, type ProfileT } from "./copy";

function StatusLine({ tone, pulse, children, title }: { tone: "neutral" | "success" | "danger" | "busy"; pulse?: boolean; children: ReactNode; title?: string }) {
  return (
    <div className="pf-stat-line" title={title || undefined}>
      <Dot tone={tone} pulse={pulse} />
      <span className="pf-stat-text">{children}</span>
    </div>
  );
}

function agoText(secs: number, t: ProfileT): string {
  if (secs < 5) return t.agoNow;
  if (secs < 60) return fmt(t.agoSeconds, { n: secs });
  if (secs < 3600) return fmt(t.agoMinutes, { n: Math.floor(secs / 60) });
  return fmt(t.agoHours, { n: Math.floor(secs / 3600) });
}

/** Evidence (not proof) that the browser reaches the tunnel: waiting / seen / silent. */
function TrafficLine({ traffic, t }: { traffic: TrafficView; t: ProfileT }) {
  if (traffic.level === "seen") {
    const count = traffic.connections === 1 ? t.connectionOne : fmt(t.connectionMany, { n: traffic.connections });
    const ago = traffic.lastSeenSecs === null ? t.agoNow : agoText(traffic.lastSeenSecs, t);
    return (
      <StatusLine tone="success" title={t.trafficTip}>
        {fmt(t.trafficSeen, { count, ago })}
      </StatusLine>
    );
  }
  if (traffic.level === "silent") {
    return (
      <p className="pf-note is-warn" title={t.trafficTip}>
        <ExclamationTriangleIcon aria-hidden="true" />
        <span>{fmt(t.trafficSilent, { secs: traffic.onForSecs })}</span>
      </p>
    );
  }
  return (
    <p className="pf-note" title={t.trafficTip}>
      <InfoCircledIcon aria-hidden="true" />
      <span>{t.trafficWaiting}</span>
    </p>
  );
}

export function ProfileRow({
  p,
  t,
  ready,
  countries,
  onSettled,
  onRemoved,
}: {
  p: ProfileCardView;
  t: ProfileT;
  /** setup.ready: turning a profile on needs the whole setup. */
  ready: boolean;
  countries: CountryOption[];
  /** Called after a start/stop so the screen can put keyboard focus back on the row. */
  onSettled: (id: string) => void;
  onRemoved: () => void;
}) {
  const { run, busy } = useHub();
  const confirm = useConfirm();
  const toast = useToast();

  const key = `pf:${p.id}`;
  const working = busy.has(key);
  const manual = p.provider === "manual";
  const name = providerName(p.provider, t);
  const lockedByState = p.state === "preparing" || p.state === "on";

  const command = async (fn: () => ReturnType<typeof api.startProfile>) => {
    if (working) return;
    await run(key, fn);
    onSettled(p.id);
  };
  const start = () => command(() => api.startProfile(p.id));
  const stop = () => command(() => api.stopProfile(p.id));

  const changeCountry = async (code: string) => {
    if (!code || working) return;
    await run(key, () => api.setProfileCountry(p.id, code));
  };

  const remove = async () => {
    if (working) return;
    const ok = await confirm({
      title: fmt(t.removeConfirmTitle, { name: p.name }),
      body: t.removeConfirmBody,
      confirmLabel: t.remove,
      cancelLabel: t.removeCancel,
      danger: true,
    });
    if (!ok) return;
    if (await run(key, () => api.removeManualProfile(p.id))) onRemoved();
  };

  const copyProxy = async () => {
    if (!p.proxyUri) return;
    try {
      await navigator.clipboard.writeText(p.proxyUri);
      toast(t.copied, "success");
    } catch {
      toast(t.copyFailed, "error");
    }
  };

  let sub: ReactNode = null;
  let status: ReactNode = null;
  let actions: ReactNode = null;

  if (p.state === "off") {
    status = <StatusLine tone="neutral">{t.stateOff}</StatusLine>;
    const why = !p.countryCode ? t.needCountryTip : !ready ? t.needSetupTip : "";
    actions = (
      <>
        <Tip content={why} wrapDisabled>
          <Button data-pf-action="" variant="primary" size="sm" className="pf-btn-main" loading={working} disabled={!!why} onClick={start}>
            {t.start}
          </Button>
        </Tip>
        {manual ? (
          <Tip content={t.removeTip}>
            <Button data-pf-action="" variant="ghost" size="sm" disabled={working} onClick={remove}>
              {t.remove}
            </Button>
          </Tip>
        ) : null}
      </>
    );
  } else if (p.state === "preparing") {
    const closing = p.step === "close_profile" || p.step === "stop_tunnel";
    if (closing) {
      status = (
        <StatusLine tone="busy" pulse>
          {t.closing}
        </StatusLine>
      );
      actions = (
        <Button data-pf-action="" size="sm" className="pf-btn-main" disabled>
          {t.cancel}
        </Button>
      );
    } else {
      const total = p.stepTotal > 0 ? p.stepTotal : 5;
      // Preflight has nothing to check in manual mode: do not say "Check Manual".
      const stepLabel = p.step ? (manual && p.step === "preflight" ? t.stepPrepare : fmt(t.steps[p.step], { name })) : "";
      status = (
        <>
          <StatusLine tone="busy" pulse>
            {fmt(t.stepLine, { i: p.stepIndex, n: total, step: stepLabel })}
          </StatusLine>
          <StepProgress current={p.stepIndex} total={total} label={t.progressLabel} />
        </>
      );
      actions = (
        <Button data-pf-action="" size="sm" className="pf-btn-main" loading={working} onClick={stop}>
          {t.cancel}
        </Button>
      );
    }
  } else if (p.state === "on") {
    const exit = p.exit;
    const country = countries.find((c) => c.code === p.countryCode)?.name ?? p.countryCode;
    // serverLabel already reads "Country - City": do not repeat the country name.
    const where = p.serverLabel || country;
    sub = (
      <span className="pf-sub">
        <CodeChip code={p.countryCode} />
        <span className="pf-trunc" title={where}>
          {where}
        </span>
      </span>
    );
    status = (
      <>
        <StatusLine tone="success">
          <span className="pf-state-on">{t.stateOn}</span>
          {exit ? (
            <>
              {" · "}
              <span className="pf-num">{exit.exitIp}</span>
              {" · "}
              <span className="pf-num">{exit.latencyMs} ms</span>
            </>
          ) : null}
        </StatusLine>
        {exit && !exit.ispKnown ? (
          <p className="pf-note is-warn">
            <ExclamationTriangleIcon aria-hidden="true" />
            <span>{t.ispUnknown}</span>
          </p>
        ) : null}
        {manual ? (
          p.proxyUri ? (
            <>
              <div className="pf-proxy">
                <code className="pf-proxy-uri" title={p.proxyUri}>
                  {p.proxyUri}
                </code>
                <Button size="sm" icon={<CopyIcon />} onClick={copyProxy}>
                  {t.copyProxy}
                </Button>
              </div>
              <p className="pf-hint">{fmt(t.pasteHint, { port: p.port })}</p>
            </>
          ) : null
        ) : !p.opened && !p.canOpenAuto ? (
          <p className="pf-note">
            <InfoCircledIcon aria-hidden="true" />
            <span>{t.openManually}</span>
          </p>
        ) : null}
        {p.traffic ? <TrafficLine traffic={p.traffic} t={t} /> : null}
      </>
    );
    actions = (
      <Button data-pf-action="" size="sm" className="pf-btn-main" loading={working} onClick={stop}>
        {t.stop}
      </Button>
    );
  } else {
    const copy = errorCopy(p, t);
    const detail = p.error?.detail ?? "";
    status = (
      <>
        <StatusLine tone="danger" title={detail}>
          <span className="pf-state-bad">{copy.message}</span>
        </StatusLine>
        {copy.hint ? <p className="pf-hint">{copy.hint}</p> : null}
      </>
    );
    actions = (
      <>
        <Tip content={ready ? "" : t.needSetupTip} wrapDisabled>
          <Button data-pf-action="" variant="primary" size="sm" className="pf-btn-main" loading={working} disabled={!ready} onClick={start}>
            {t.retry}
          </Button>
        </Tip>
        <Button data-pf-action="" variant="ghost" size="sm" disabled={working} onClick={stop}>
          {t.dismiss}
        </Button>
      </>
    );
  }

  // Unknown code (not in the current country list): keep it selectable so the row never looks empty.
  const known = countries.some((c) => c.code === p.countryCode);
  const options = [
    ...(p.countryCode && !known ? [{ value: p.countryCode, label: p.countryCode }] : []),
    ...countries.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` })),
  ];
  const picker = (
    <SelectField
      className="pf-select"
      aria-label={fmt(t.countryLabel, { name: p.name })}
      placeholder={t.countryPlaceholder}
      value={p.countryCode}
      onValueChange={changeCountry}
      options={options}
      disabled={lockedByState || working}
    />
  );

  return (
    <div className="pf-row" role="listitem" data-state={p.state} data-pf-row={p.id}>
      <div className="pf-name">
        <span className="pf-name-text" title={p.name}>
          {p.name}
        </span>
        {sub}
      </div>
      <div className="pf-picker">
        {lockedByState ? (
          <Tip content={t.countryLockedTip} wrapDisabled>
            {picker}
          </Tip>
        ) : (
          picker
        )}
      </div>
      <div className="pf-status" aria-live="polite">
        {status}
      </div>
      <div className="pf-actions">{actions}</div>
    </div>
  );
}
