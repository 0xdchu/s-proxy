import { LockClosedIcon, ReloadIcon } from "@radix-ui/react-icons";
import { useHub } from "../../app/store";
import { useNav } from "../../app/nav";
import { useLocal, useT, fmt } from "../../i18n";
import { Badge, Button, Card, CardHeader, Dot, Tip } from "../../ui";
import { HUB_L } from "../HubScreen.strings";
import { activeSecurityCount } from "./hubLib";
import type { HubActions } from "./useHubActions";

/** Surfshark adapter / host ISP IP / wireproxy / security summary. */
export function SummaryCard({ actions }: { actions: HubActions }) {
  const { snapshot, busy } = useHub();
  const { setAdvanced } = useNav();
  const t = useT();
  const L = useLocal(HUB_L);

  const surf = snapshot.surfsharkAdapter;
  const surfConnected = !!surf && surf.statusUp && surf.ipv4 !== "" && !surf.ipv4.startsWith("169.254.");
  const wireproxyReady = snapshot.settings.wireproxyReady;
  const securityCount = activeSecurityCount(snapshot.settings);
  const allOn = securityCount === 6;

  return (
    <Card className="hub-summary">
      <CardHeader
        title={L.summaryTitle}
        actions={
          <Button size="sm" variant="ghost" icon={<ReloadIcon />} loading={busy.has("hub:refresh")} onClick={() => void actions.refreshSystem()}>
            {L.refresh}
          </Button>
        }
      />
      <div className="hub-stats">
        <div className="hub-stat">
          <span className="hub-stat-label">{t.header.surfsharkAdapter}</span>
          <span className="hub-stat-value">
            <Dot tone={surfConnected ? "success" : "danger"} />
            <span className="hub-ellipsis" title={surfConnected ? `${t.header.connected} (${surf?.ipv4})` : t.header.disconnected}>
              {surfConnected ? (
                <>
                  {t.header.connected} (<span className="is-mono">{surf?.ipv4}</span>)
                </>
              ) : (
                t.header.disconnected
              )}
            </span>
          </span>
        </div>
        <div className="hub-stat">
          <span className="hub-stat-label">{t.header.ispIp}</span>
          <span className="hub-stat-value">
            <span className="is-mono hub-ellipsis" title={snapshot.hostIspIp ?? L.detecting}>
              {snapshot.hostIspIp || L.detecting}
            </span>
            {snapshot.protection.level === "protected" ? <Badge tone="success">{L.protectedBadge}</Badge> : null}
          </span>
        </div>
        <div className="hub-stat">
          <span className="hub-stat-label">{t.header.wireproxyCore}</span>
          <span className="hub-stat-value">
            <Dot tone={wireproxyReady ? "success" : "warning"} />
            <span>{wireproxyReady ? t.header.ready : t.header.missing}</span>
          </span>
        </div>
        <div className="hub-stat">
          <span className="hub-stat-label">{t.tabs.statusTab}</span>
          <span className="hub-stat-value">
            <Dot tone={allOn ? "success" : "warning"} />
            <Tip content={L.openStatusTip}>
              <Button size="sm" variant={allOn ? "secondary" : "danger"} icon={<LockClosedIcon />} onClick={() => setAdvanced("status")}>
                {fmt(L.securityOn, { n: securityCount })}
              </Button>
            </Tip>
          </span>
        </div>
      </div>
    </Card>
  );
}
