import { useCallback, useMemo, useState, type ReactNode } from "react";
import { CounterClockwiseClockIcon, InfoCircledIcon, MagnifyingGlassIcon, StarFilledIcon } from "@radix-ui/react-icons";
import { api } from "../api";
import { useHub } from "../app/store";
import { useNav } from "../app/nav";
import { useSharedUi } from "../app/shared-ui";
import { fmt, useLocal, useT } from "../i18n";
import { calculateGeoDistanceKm, getGeoClusterAndCoords, type GeoClusterMeta } from "../lib/geo";
import { detectSystemTimezoneInfo, getLocationTimezoneMeta, getTimezoneGroupInfo, ORDERED_TZ_GROUPS } from "../lib/tz";
import type { SurfsharkLocation, VpnProvider } from "../types";
import { Badge, Card, CardHeader, EmptyState, Field, Segmented, SelectField, TextInput, Tip, useConfirm, useToast } from "../ui";
import { LocationRow } from "./catalog/LocationRow";
import { CATALOG_STRINGS } from "./CatalogScreen.strings";
import "./CatalogScreen.css";

type TypeFilter = "all" | "generic" | "static";

/** Library labels start with an emoji / flag run ("🇻🇳 UTC+7 ..."): flags do not render on Windows, drop them. */
const plain = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");

export function CatalogScreen() {
  const t = useT();
  const L = useLocal(CATALOG_STRINGS);
  const toast = useToast();
  const confirm = useConfirm();
  const { snapshot, lang, busy, run } = useHub();
  const { setAdvanced } = useNav();
  const { catalogTz, setCatalogTz, catalogProvider: providerFilter, setCatalogProvider: setProviderFilter } = useSharedUi();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [clusterFilter, setClusterFilter] = useState("all");

  const { locations, providers } = snapshot;
  const sysTz = useMemo(() => detectSystemTimezoneInfo().tzGroup, []);

  // Geo cluster of every server, computed once per catalog/language.
  const geoById = useMemo(() => {
    const m = new Map<string, GeoClusterMeta>();
    for (const loc of locations) {
      m.set(loc.id, getGeoClusterAndCoords(loc.countryCode, loc.location, loc.connectionName, loc.tzGroup, lang));
    }
    return m;
  }, [locations, lang]);

  // Timezone groups available for the active provider filter.
  const { tzCounts, totalForProvider } = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const loc of locations) {
      if (providerFilter !== "all" && loc.provider !== providerFilter) continue;
      const g = loc.tzGroup || "custom";
      counts.set(g, (counts.get(g) || 0) + 1);
      total += 1;
    }
    return { tzCounts: counts, totalForProvider: total };
  }, [locations, providerFilter]);

  // The host machine's group first, then the rest in the fixed order.
  const orderedTzGroups = useMemo(() => {
    const available = ORDERED_TZ_GROUPS.filter((g) => (tzCounts.get(g) || 0) > 0 || g === sysTz);
    return [...available.filter((g) => g === sysTz), ...available.filter((g) => g !== sysTz)];
  }, [tzCounts, sysTz]);

  const effectiveTz =
    catalogTz === "all" || tzCounts.has(catalogTz) || catalogTz === sysTz
      ? catalogTz
      : tzCounts.has(sysTz)
        ? sysTz
        : orderedTzGroups[0] || "all";

  const tzPool = useMemo(
    () =>
      locations.filter((loc) => {
        if (providerFilter !== "all" && loc.provider !== providerFilter) return false;
        if (effectiveTz !== "all" && (loc.tzGroup || "custom") !== effectiveTz) return false;
        return true;
      }),
    [locations, providerFilter, effectiveTz]
  );

  // Geo clusters inside the selected timezone (Impossible Travel guard).
  const clusterMap = useMemo(() => {
    const m = new Map<string, { meta: GeoClusterMeta; count: number }>();
    for (const loc of tzPool) {
      const geo = geoById.get(loc.id)!;
      const e = m.get(geo.clusterId);
      if (e) e.count += 1;
      else m.set(geo.clusterId, { meta: geo, count: 1 });
    }
    return m;
  }, [tzPool, geoById]);

  const effectiveCluster = clusterFilter !== "all" && clusterMap.has(clusterFilter) ? clusterFilter : "all";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tzPool.filter((loc) => {
      if (typeFilter !== "all" && loc.locationType !== typeFilter) return false;
      if (effectiveCluster !== "all" && geoById.get(loc.id)!.clusterId !== effectiveCluster) return false;
      if (!q) return true;
      return (
        loc.country.toLowerCase().includes(q) ||
        loc.location.toLowerCase().includes(q) ||
        loc.connectionName.toLowerCase().includes(q) ||
        loc.countryCode.toLowerCase().includes(q) ||
        (loc.ianaTimezone || "").toLowerCase().includes(q) ||
        (loc.utcOffset || "").toLowerCase().includes(q)
      );
    });
  }, [tzPool, typeFilter, effectiveCluster, query, geoById]);

  // Recommended: lowest load, plus a safe same-cluster failover within 850 km.
  const { primaryRec, backupRec } = useMemo(() => {
    let primary: SurfsharkLocation | null = null;
    let backup: SurfsharkLocation | null = null;
    if (filtered.length > 0) {
      const sorted = [...filtered].sort((a, b) => a.load - b.load);
      primary =
        effectiveTz === "asia_utc7"
          ? sorted.find((l) => l.countryCode.toUpperCase() === "VN" && l.load <= 35) || sorted[0]
          : sorted[0];
      if (primary) {
        const pg = geoById.get(primary.id)!;
        backup =
          sorted.find((l) => {
            if (l.id === primary!.id) return false;
            const cg = geoById.get(l.id)!;
            return cg.clusterId === pg.clusterId && calculateGeoDistanceKm(pg.lat, pg.lon, cg.lat, cg.lon) <= 850;
          }) || null;
      }
    }
    return { primaryRec: primary, backupRec: backup };
  }, [filtered, effectiveTz, geoById]);

  const groups = useMemo(() => {
    const m = new Map<string, { meta: GeoClusterMeta; locs: SurfsharkLocation[] }>();
    for (const loc of filtered) {
      const geo = geoById.get(loc.id)!;
      const e = m.get(geo.clusterId);
      if (e) e.locs.push(loc);
      else m.set(geo.clusterId, { meta: geo, locs: [loc] });
    }
    return Array.from(m.entries());
  }, [filtered, geoById]);

  const tzBadgeById = useMemo(() => {
    const m = new Map<string, string>();
    for (const loc of locations) m.set(loc.id, getLocationTimezoneMeta(loc, lang).tzBadge);
    return m;
  }, [locations, lang]);

  const tzGroupOptions = useMemo(
    () => [
      ...orderedTzGroups.map((g) => {
        const name = plain(getTimezoneGroupInfo(g, "", "", lang).shortPill);
        const sys = g === sysTz ? ` (${L.systemTz})` : "";
        return {
          value: g,
          label: `${name}${sys} · ${fmt(L.serversCount, { count: tzCounts.get(g) || 0 })}`,
        };
      }),
      { value: "all", label: `${L.allTimezones} · ${fmt(L.serversCount, { count: totalForProvider })}` },
    ],
    [orderedTzGroups, sysTz, tzCounts, totalForProvider, lang, L]
  );

  const providerOptions = useMemo(
    () => [
      { value: "all", label: `${L.allProviders} (${locations.length})` },
      ...providers.map((p) => ({ value: p.provider, label: `${p.displayName} (${p.serverCount})` })),
    ],
    [providers, locations.length, L]
  );

  const clusterOptions = useMemo(
    () => [
      { value: "all", label: fmt(L.allClusters, { count: clusterMap.size }) },
      ...Array.from(clusterMap.entries()).map(([id, e]) => ({
        value: id,
        label: `${plain(e.meta.clusterLabel)} (${fmt(L.clusterCount, { count: e.count })})`,
      })),
    ],
    [clusterMap, L]
  );

  const activeTzLabel =
    effectiveTz === "all"
      ? `${L.subtitleAll} (${fmt(L.serversCount, { count: totalForProvider })})`
      : plain(getTimezoneGroupInfo(effectiveTz, "", "", lang).groupLabel);

  const checkAfterCreate = useCallback(
    async (slotId: string) => {
      toast(L.checking, "info");
      const res = await run("slot:check:" + slotId, () => api.checkSlotIp(slotId));
      const egress = res?.slots.find((s) => s.id === slotId)?.egress;
      if (!egress) return;
      if (egress.leakStatus === "safe") {
        toast(fmt(L.safe, { ip: egress.exitIp, country: egress.country, ms: egress.latencyMs }), "success");
      } else if (egress.leakStatus === "leak_blocked") {
        toast(fmt(L.leak, { msg: egress.errorMessage }), "error");
      }
    },
    [L, run, toast]
  );

  // Create + start a slot for this server, then jump to the Hub (where the slot appears).
  const onCreate = useCallback(
    async (loc: SurfsharkLocation) => {
      const prevIds = new Set(snapshot.slots.map((s) => s.id));
      const res = await run(
        "catalog:create:" + loc.id,
        () =>
          api.createSlot({
            name: `${loc.countryCode} • ${loc.country} - ${loc.location}`,
            port: null,
            mode: "userspace_wg",
            locationId: loc.id,
            adapterHint: null,
            autoStart: true,
          }),
        { success: L.createdOk, errorPrefix: L.createErr }
      );
      if (!res) return;
      setAdvanced("hub");
      if (res.settings.autoVerifyIp) {
        const created = res.slots.find((s) => !prevIds.has(s.id) && s.status === "running");
        if (created) void checkAfterCreate(created.id);
      }
    },
    [snapshot.slots, run, L, setAdvanced, checkAfterCreate]
  );

  const onDelete = useCallback(
    async (loc: SurfsharkLocation) => {
      const yes = await confirm({
        title: fmt(L.deleteTitle, { name: `${loc.country} - ${loc.location}` }),
        body: L.deleteBody,
        confirmLabel: L.deleteConfirm,
        cancelLabel: L.cancel,
        danger: true,
      });
      if (!yes) return;
      await run("catalog:delete:" + loc.id, () => api.deleteCustomServer(loc.provider, loc.id), {
        errorPrefix: L.deleteErr,
      });
    },
    [run, L, confirm]
  );

  const rowLabels = useMemo(
    () => ({
      staticBadge: L.staticBadge,
      load: L.load,
      create: L.create,
      createTip: L.createTip,
      deleteServer: L.deleteServer,
    }),
    [L]
  );

  const renderRow = (loc: SurfsharkLocation, extra?: { note?: ReactNode; primary?: boolean }) => (
    <LocationRow
      key={loc.id}
      loc={loc}
      tzBadge={tzBadgeById.get(loc.id) ?? ""}
      note={extra?.note}
      primary={extra?.primary}
      creating={busy.has("catalog:create:" + loc.id)}
      labels={rowLabels}
      onCreate={onCreate}
      onDelete={onDelete}
    />
  );

  return (
    <div className="cat">
      <header className="cat-head">
        <h2 className="cat-title">{L.title}</h2>
        <p className="cat-subtitle" title={activeTzLabel}>
          {activeTzLabel}
        </p>
      </header>

      <Card className="cat-filters">
        <div className="cat-filters-top">
          <div className="cat-search">
            <MagnifyingGlassIcon className="cat-search-icon" aria-hidden="true" />
            <TextInput
              type="search"
              aria-label={L.searchLabel}
              placeholder={t.catalog.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Segmented<TypeFilter>
            label={L.fieldType}
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: "all", label: t.catalog.filterAll },
              { value: "generic", label: t.catalog.genericType },
              { value: "static", label: t.catalog.filterStatic },
            ]}
          />
        </div>
        <div className="cat-filters-selects">
          <Field label={L.fieldTimezone}>
            {(id) => (
              <SelectField
                id={id}
                value={effectiveTz}
                onValueChange={(v) => {
                  setCatalogTz(v);
                  setClusterFilter("all");
                }}
                options={tzGroupOptions}
              />
            )}
          </Field>
          <Field label={L.fieldProvider}>
            {(id) => (
              <SelectField
                id={id}
                value={providerFilter}
                onValueChange={(v) => setProviderFilter(v as "all" | VpnProvider)}
                options={providerOptions}
              />
            )}
          </Field>
          {clusterMap.size > 1 ? (
            <Tip content={L.clusterTip} side="bottom">
              <div className="cat-cluster">
                <Field label={L.fieldCluster}>
                  {(id) => (
                    <SelectField id={id} value={effectiveCluster} onValueChange={setClusterFilter} options={clusterOptions} />
                  )}
                </Field>
              </div>
            </Tip>
          ) : null}
        </div>
      </Card>

      {primaryRec ? (
        <Card className="cat-reco">
          <CardHeader
            title={t.catalog.recommendedTitle}
            actions={
              <Badge tone="success" mono>
                {backupRec ? L.topPicks2 : L.topPicks1}
              </Badge>
            }
          />
          <ul className="cat-list">
            {renderRow(primaryRec, {
              primary: true,
              note: (
                <>
                  <StarFilledIcon aria-hidden="true" /> {L.primaryNote}
                </>
              ),
            })}
            {backupRec
              ? renderRow(backupRec, {
                  note: (
                    <>
                      <CounterClockwiseClockIcon aria-hidden="true" /> {L.backupNote}
                    </>
                  ),
                })
              : null}
          </ul>
        </Card>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState>{t.catalog.noServersMatch}</EmptyState>
        </Card>
      ) : (
        groups.map(([clusterId, group]) => (
          <section key={clusterId} className="cat-group">
            <div className="cat-group-head">
              <h3 className="cat-group-title" title={plain(group.meta.clusterLabel)}>
                {plain(group.meta.clusterLabel)}
              </h3>
              <Badge tone="success" mono>
                {fmt(L.serversCount, { count: group.locs.length })}
              </Badge>
            </div>
            <p className="cat-group-note">
              <InfoCircledIcon aria-hidden="true" />
              <span>{group.meta.safeNeighborsNote}</span>
            </p>
            <Card>
              <ul className="cat-list">{group.locs.map((loc) => renderRow(loc))}</ul>
            </Card>
          </section>
        ))
      )}
    </div>
  );
}
