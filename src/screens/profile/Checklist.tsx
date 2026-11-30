import type { ReactNode } from "react";
import { Button, Card, CardHeader, Dot, type Tone } from "../../ui";
import { fmt } from "../../i18n";
import type { SetupStatus } from "../../types";
import { providerName, type ProfileT } from "./copy";

function CheckRow({ tone, text, title, actions }: { tone: Tone; text: string; title?: string; actions?: ReactNode }) {
  return (
    <li className="pf-check">
      <Dot tone={tone} />
      <span className="pf-check-text" title={title || undefined}>
        {text}
      </span>
      {actions ? <span className="pf-check-actions">{actions}</span> : null}
    </li>
  );
}

/** First-run card: what is still missing before a profile can be turned on. */
export function Checklist({
  setup,
  t,
  refreshing,
  installing,
  onRefresh,
  onUseManual,
  onOpenKey,
  onImportConf,
  onInstall,
}: {
  setup: SetupStatus;
  t: ProfileT;
  refreshing: boolean;
  installing: boolean;
  onRefresh: () => void;
  onUseManual: () => void;
  onOpenKey: () => void;
  onImportConf: () => void;
  onInstall: () => void;
}) {
  const { browser } = setup;
  const manual = browser.provider === "manual";
  const name = providerName(browser.provider, t);

  let browserRow: ReactNode = null;
  // Manual mode has no browser link to check: only the key and wireproxy rows.
  if (!manual) {
    if (browser.state === "ok") {
      browserRow = <CheckRow tone="success" text={fmt(t.setupAdsOk, { name })} title={browser.message} />;
    } else if (browser.state === "error") {
      const text = browser.provider === "adspower" ? t.setupAdsBadPaid : t.setupAdsBad;
      browserRow = (
        <CheckRow
          tone="danger"
          text={fmt(text, { name })}
          title={browser.message}
          actions={
            <>
              <Button size="sm" loading={refreshing} onClick={onRefresh}>
                {t.retry}
              </Button>
              <Button size="sm" onClick={onUseManual}>
                {t.useManual}
              </Button>
            </>
          }
        />
      );
    } else {
      browserRow = <CheckRow tone="warning" text={fmt(t.setupAdsChecking, { name })} />;
    }
  }

  return (
    <Card className="pf-setup" aria-label={t.setupTitle}>
      <CardHeader title={t.setupTitle} />
      <ul className="pf-checks">
        {browserRow}
        {setup.wgKey ? (
          <CheckRow tone="success" text={t.setupKeyOk} />
        ) : (
          <CheckRow
            tone="danger"
            text={t.setupKeyMissing}
            actions={
              <>
                <Button size="sm" onClick={onOpenKey}>
                  {t.openKeyPage}
                </Button>
                <Button size="sm" onClick={onImportConf}>
                  {t.importConf}
                </Button>
              </>
            }
          />
        )}
        {setup.wireproxy ? (
          <CheckRow tone="success" text={t.setupWpOk} />
        ) : (
          <CheckRow
            tone="danger"
            text={t.setupWpMissing}
            actions={
              <Button size="sm" variant="primary" loading={installing} onClick={onInstall}>
                {t.installWp}
              </Button>
            }
          />
        )}
      </ul>
    </Card>
  );
}
