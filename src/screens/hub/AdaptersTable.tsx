import { useHub } from "../../app/store";
import { useLocal, useT } from "../../i18n";
import type { AdapterKind } from "../../types";
import { Badge, Disclosure, type Tone } from "../../ui";
import { HUB_L } from "../HubScreen.strings";

const KIND_TONE: Record<AdapterKind, Tone> = { surfshark: "success", primary_isp: "danger", other_vpn: "neutral" };

/** Network adapters diagnostics, collapsed by default. */
export function AdaptersTable() {
  const { snapshot } = useHub();
  const t = useT();
  const L = useLocal(HUB_L);
  const kindLabel: Record<AdapterKind, string> = {
    surfshark: t.hub.kindSurfshark,
    primary_isp: t.hub.kindPrimaryIsp,
    other_vpn: t.hub.kindOtherVpn,
  };

  return (
    <Disclosure title={t.hub.adapterDiagnostics} description={t.hub.adapterDiagnosticsDesc}>
      <div className="hub-table-wrap">
        <table className="hub-table">
          <thead>
            <tr>
              <th>{t.hub.colAdapterName}</th>
              <th>{t.hub.colAdapterDesc}</th>
              <th>{t.hub.colAdapterIp}</th>
              <th>{t.hub.colAdapterStatus}</th>
              <th>{t.hub.colAdapterKind}</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.adapters.map((ad) => (
              <tr key={`${ad.ifIndex}:${ad.name}`}>
                <td>
                  <span className="hub-adapter-name">
                    <strong>{ad.name}</strong>
                    {ad.isDefaultRoute ? <Badge tone="success">{L.defaultRoute}</Badge> : null}
                  </span>
                </td>
                <td className="hub-muted">{ad.description}</td>
                <td className="is-mono">{ad.ipv4 || L.adapterNoData}</td>
                <td>
                  <Badge tone={ad.statusUp ? "success" : "neutral"}>{ad.statusUp ? L.up : L.down}</Badge>
                </td>
                <td>
                  <Badge tone={KIND_TONE[ad.kind] ?? "neutral"}>{kindLabel[ad.kind] ?? ad.kind}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Disclosure>
  );
}
