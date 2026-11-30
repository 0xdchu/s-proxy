import { CopyIcon, PlayIcon, ReloadIcon, StopIcon, TrashIcon } from "@radix-ui/react-icons";
import { useState } from "react";
import { useHub } from "../../app/store";
import { fmt, useLocal, useT } from "../../i18n";
import { formatBytes } from "../../lib/format";
import { getGeoClusterAndCoords } from "../../lib/geo";
import { getTimezoneGroupInfo } from "../../lib/tz";
import type { ProxySlotView } from "../../types";
import { Badge, Button, Field, SelectField, Tip, type Tone } from "../../ui";
import type { SelectGroup } from "../../ui/SelectField";
import { HUB_L } from "../HubScreen.strings";
import { failoverGroups, stripEmoji } from "./hubLib";
import type { HubActions } from "./useHubActions";

const STATUS_TONE: Record<ProxySlotView["status"], Tone> = {
  running: "success",
  stopped: "neutral",
  kill_switch: "danger",
  error: "danger",
};

export function SlotCard({ slot, actions }: { slot: ProxySlotView; actions: HubActions }) {
  const { snapshot, lang, busy } = useHub();
  const t = useT();
  const L = useLocal(HUB_L);
  /** Profile picked in this card; null = nothing picked yet (falls back to the linked one). */
  const [picked, setPicked] = useState<string | null>(null);
  /** True from the Delete click until the confirm is answered and the command settles. */
  const [deleting, setDeleting] = useState(false);

  const isRunning = slot.status === "running";
  const isWg = slot.mode === "userspace_wg";

  // ---- header badges
  const statusLabel = {
    running: t.status.running,
    stopped: t.status.stopped,
    kill_switch: t.status.killSwitch,
    error: t.status.error,
  }[slot.status];
  const egress = slot.egress;
  const leakTone: Tone = !egress
    ? "neutral"
    : egress.leakStatus === "safe"
      ? "success"
      : egress.leakStatus === "leak_blocked"
        ? "danger"
        : egress.leakStatus === "error"
          ? "warning"
          : "neutral";
  const leakLabel = !egress
    ? t.status.leakUnchecked
    : egress.leakStatus === "safe"
      ? t.status.leakSafe
      : egress.leakStatus === "leak_blocked"
        ? t.status.leakBlocked
        : egress.leakStatus === "error"
          ? t.status.leakError
          : t.status.leakUnchecked;

  // ---- meta line
  const modeLabel = slot.mode === "adapter_bridge" ? t.status.modeAdapterBridge : t.status.modeUserspaceWg;
  const connLabel = slot.connectionName || slot.boundAdapterName || slot.adapterHint || "auto";
  const metaText = `${slot.listenHost}:${slot.port} · ${modeLabel} · ${connLabel}`;

  // ---- server row (same-timezone alternatives + Impossible Travel grouping)
  const { alternatives, currentLoc, groups } = failoverGroups(slot, snapshot.locations, lang);
  const selectedId = alternatives.find((a) => a.id === slot.locationId || a.connectionName === slot.connectionName)?.id ?? "";
  const optionFor = (e: (typeof groups.sameCity)[number]) => {
    const alt = e.loc;
    const isCurrent = alt.id === slot.locationId || alt.connectionName === slot.connectionName;
    const dist =
      e.riskLevel === "nearby_safe"
        ? fmt(L.optNearby, { km: e.distanceKm })
        : e.riskLevel === "impossible_travel"
          ? fmt(L.optFar, { km: e.distanceKm })
          : isCurrent
            ? L.optCurrent
            : L.optSameCity;
    const tag = alt.locationType === "static" ? ` (${L.optStatic})` : "";
    return {
      value: alt.id,
      label: `[${alt.countryCode}] ${alt.location}${tag} (${dist} • ${fmt(L.optLoad, { n: alt.load })})`,
    };
  };
  const serverGroups: SelectGroup[] = [
    { label: L.groupSameCity, options: groups.sameCity.map(optionFor) },
    { label: L.groupNearby, options: groups.nearby.map(optionFor) },
    { label: L.groupFar, options: groups.far.map(optionFor) },
  ].filter((g) => g.options.length > 0);

  const tzInfo = isWg && slot.tzGroup ? getTimezoneGroupInfo(slot.tzGroup, slot.utcOffset, slot.ianaTimezone, lang) : null;
  const geo = tzInfo
    ? getGeoClusterAndCoords(
        currentLoc?.countryCode || slot.countryCode,
        currentLoc?.location || slot.locationLabel,
        currentLoc?.connectionName || slot.connectionName,
        slot.tzGroup,
        lang
      )
    : null;

  // ---- result line
  const resultParts: { text: string; mono?: boolean }[] = [];
  if (egress) {
    resultParts.push({ text: egress.exitIp, mono: true });
    resultParts.push({ text: `${egress.latencyMs}ms` });
    resultParts.push({ text: `${egress.city ? `${egress.city}, ` : ""}${egress.country}` });
  } else {
    resultParts.push({ text: t.status.leakUnchecked });
  }
  if (isRunning) resultParts.push({ text: `${slot.activeConnections} conn · ${formatBytes(slot.bytesTransferred)}`, mono: true });
  const resultText = resultParts.map((p) => p.text).join(" · ");

  // ---- browser-profile link
  const showLink = snapshot.settings.browserProvider !== "manual" && snapshot.browserProfiles.length > 0;
  const profileId = picked ?? slot.linkedProfileId;

  const toggling = busy.has(`slot:toggle:${slot.id}`);
  const checking = busy.has(`slot:check:${slot.id}`);
  const switching = busy.has(`slot:switch:${slot.id}`);
  const deleteBusy = deleting || busy.has(`slot:delete:${slot.id}`);

  const onDelete = async () => {
    if (deleteBusy) return;
    setDeleting(true);
    try {
      await actions.deleteSlot(slot.id);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="ui-card hub-slot" data-slot-id={slot.id}>
      <header className="hub-slot-head">
        <span className="hub-code" title={slot.mode === "adapter_bridge" ? L.modeAdapterTitle : L.modeMultiTitle}>
          {slot.mode === "adapter_bridge" ? "ADP" : slot.countryCode || "WG"}
        </span>
        <h3 className="hub-slot-name" title={slot.name}>
          {slot.name}
        </h3>
        <div className="hub-slot-badges">
          <Badge tone={STATUS_TONE[slot.status]}>{statusLabel}</Badge>
          <Badge tone={leakTone}>{leakLabel}</Badge>
        </div>
      </header>

      <p className="hub-slot-meta is-mono" title={metaText}>
        {metaText}
      </p>

      {isWg && alternatives.length > 1 ? (
        <div className="hub-slot-server">
          <Field label={<span title={L.serverTip}>{t.hub.serverLabel}</span>}>
            {(id) => (
              <SelectField
                id={id}
                size="sm"
                value={selectedId}
                groups={serverGroups}
                disabled={switching}
                onValueChange={(v) => {
                  if (v && v !== selectedId) void actions.switchLocation(slot.id, v);
                }}
              />
            )}
          </Field>
          {tzInfo ? <TzTags tzBadge={tzInfo.tzBadge} tzTitle={stripEmoji(tzInfo.groupLabel)} geoBadge={geo ? stripEmoji(geo.shortBadge) : ""} geoTitle={geo ? stripEmoji(geo.safeNeighborsNote) : ""} /> : null}
        </div>
      ) : tzInfo ? (
        <div className="hub-slot-server">
          <TzTags tzBadge={tzInfo.tzBadge} tzTitle={stripEmoji(tzInfo.groupLabel)} geoBadge={geo ? stripEmoji(geo.shortBadge) : ""} geoTitle={geo ? stripEmoji(geo.safeNeighborsNote) : ""} />
        </div>
      ) : null}

      <p className="hub-slot-result" title={resultText}>
        {resultParts.map((p, i) => (
          <span key={i}>
            {i > 0 ? " · " : ""}
            {p.mono ? <span className="is-mono">{p.text}</span> : p.text}
          </span>
        ))}
      </p>

      {showLink ? (
        <div className="hub-slot-link">
          <SelectField
            size="sm"
            aria-label={t.hub.colGoLogin}
            value={profileId}
            placeholder={t.hub.selectProfilePrompt}
            options={snapshot.browserProfiles.map((p) => ({ value: p.id, label: `${p.name} (${p.os})` }))}
            onValueChange={setPicked}
          />
          <Button
            size="sm"
            loading={busy.has(`slot:assign:${slot.id}`)}
            onClick={() => void actions.assignProfile(slot.id, profileId)}
          >
            {t.hub.sync}
          </Button>
        </div>
      ) : null}

      <div className="hub-slot-actions">
        <div className="hub-slot-actions-main">
          {isRunning ? (
            <Button size="sm" icon={<StopIcon />} loading={toggling} onClick={() => void actions.toggleSlot(slot.id, false)}>
              {t.hub.stop}
            </Button>
          ) : (
            <Button size="sm" variant="primary" icon={<PlayIcon />} loading={toggling} onClick={() => void actions.toggleSlot(slot.id, true)}>
              {t.hub.start}
            </Button>
          )}
          <Tip content={isRunning ? null : L.checkNeedsRunning} wrapDisabled>
            <Button size="sm" icon={<ReloadIcon />} disabled={!isRunning} loading={checking} onClick={() => void actions.checkIp(slot.id)}>
              {t.hub.checkIp}
            </Button>
          </Tip>
          <Button size="sm" icon={<CopyIcon />} onClick={() => void actions.copyText(slot.socks5Uri, `SOCKS5 ${t.hub.copied}`)}>
            {t.hub.copySocks5}
          </Button>
          <Button size="sm" icon={<CopyIcon />} onClick={() => void actions.copyText(slot.httpUri, `HTTP ${t.hub.copied}`)}>
            {t.hub.copyHttp}
          </Button>
        </div>
        <div className="hub-slot-actions-end">
          <Button size="sm" variant="danger-ghost" icon={<TrashIcon />} loading={deleteBusy} onClick={() => void onDelete()}>
            {t.hub.delete}
          </Button>
        </div>
      </div>
    </article>
  );
}

function TzTags({ tzBadge, tzTitle, geoBadge, geoTitle }: { tzBadge: string; tzTitle: string; geoBadge: string; geoTitle: string }) {
  return (
    <div className="hub-slot-tags">
      <Badge mono title={tzTitle}>
        {tzBadge}
      </Badge>
      {geoBadge ? (
        <Badge tone="success" title={geoTitle}>
          {geoBadge}
        </Badge>
      ) : null}
    </div>
  );
}
