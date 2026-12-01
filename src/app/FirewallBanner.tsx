import { useState } from "react";
import { ExclamationTriangleIcon, InfoCircledIcon } from "@radix-ui/react-icons";
import { openExternal } from "../api";
import type { FirewallGuardView, GuardProblem } from "../types";
import { Button, Card, Dot, useToast } from "../ui";
import { useT } from "../i18n";
import { useFirewallGuard } from "./firewallGuard";
import "./firewall.css";

export const FIREWALL_GUIDE_URL = "https://github.com/0xdchu/s-proxy/blob/main/docs/firewall-lulu.md";
const DISMISS_KEY = "sproxy.firewall.notInstalled.dismissed";

function dismissedBefore(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * State of the LuLu hard block (macOS). A problem is never dismissible: it means a wrong proxy
 * setting could leak. "Active" only says the configuration looks right, never "protected".
 */
export function FirewallBanner() {
  const t = useT().firewall;
  const { view, checking, optedIn, recheck } = useFirewallGuard();
  const toast = useToast();
  const [hidden, setHidden] = useState(dismissedBefore);

  if (!view) return null;

  const guide = () => openExternal(FIREWALL_GUIDE_URL).catch((err) => toast(String(err), "error"));
  const again = (
    <Button size="sm" variant="secondary" loading={checking} onClick={() => recheck(true)}>
      {checking ? t.checking : t.checkAgain}
    </Button>
  );

  // A quiet hint for someone who never used the block; a problem for someone who did (a block rule was
  // seen here before) and whose LuLu, rule or AdsPower folder has now disappeared.
  const lostWhenRelied: Partial<Record<FirewallGuardView["level"], GuardProblem>> = {
    not_configured: "block_rule_missing",
    not_installed: "lulu_missing",
    not_applicable: "kernel_folder_missing",
  };
  const lost = optedIn ? lostWhenRelied[view.level] : undefined;
  const problems: readonly GuardProblem[] = lost ? [lost] : view.problems;
  const isProblem = view.level === "problem" || lost !== undefined;

  if (view.level === "not_applicable" && !isProblem) return null;

  if (isProblem) {
    return (
      <Card className="fw-banner is-problem" role="alert">
        <ExclamationTriangleIcon className="fw-icon" aria-hidden="true" width={20} height={20} />
        <div className="fw-body">
          <h2 className="fw-title">{t.problemTitle}</h2>
          <p className="fw-text">{t.problemIntro}</p>
          <ul className="fw-list">
            {problems.map((p) => (
              <li key={p}>{t.problems[p]}</li>
            ))}
          </ul>
          <div className="fw-actions">
            <Button size="sm" variant="primary" onClick={() => void guide()}>
              {t.howToFix}
            </Button>
            {again}
          </div>
        </div>
      </Card>
    );
  }

  if (view.level === "unknown") {
    return (
      <div className="fw-line is-unknown" role="status">
        <InfoCircledIcon aria-hidden="true" />
        <span className="fw-msg">{t.unknown}</span>
        {again}
      </div>
    );
  }

  if (view.level === "not_installed" || view.level === "not_configured") {
    if (hidden) return null;
    return (
      <div className="fw-line" role="status">
        <InfoCircledIcon aria-hidden="true" />
        <span className="fw-msg">{view.level === "not_installed" ? t.notInstalled : t.notConfigured}</span>
        <Button size="sm" variant="secondary" onClick={() => void guide()}>
          {t.learnMore}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            try {
              window.localStorage.setItem(DISMISS_KEY, "1");
            } catch {
              /* private window: just hide for this session */
            }
            setHidden(true);
          }}
        >
          {t.dismiss}
        </Button>
      </div>
    );
  }

  // active: one quiet line
  return (
    <div className="fw-line is-active" role="status">
      <Dot tone="success" />
      <span className="fw-msg">{t.active}</span>
    </div>
  );
}
