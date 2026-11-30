// Pure-data replacement for the old HTML helper renderGroupedLocationOptions (main.ts).
// Same grouping (by geo cluster label, first-seen order), same in-group order and same option labels.
import type { AppLanguage, SurfsharkLocation } from "../types";
import { getGeoClusterAndCoords } from "./geo";
import { getLocationTimezoneMeta } from "./tz";

export interface LocationSelectOption {
  value: string;
  label: string;
  location: SurfsharkLocation;
}

export interface LocationSelectGroup {
  label: string;
  options: LocationSelectOption[];
}

export function groupLocationsForSelect(
  locations: SurfsharkLocation[],
  lang: AppLanguage
): LocationSelectGroup[] {
  const groups = new Map<string, SurfsharkLocation[]>();
  for (const loc of locations) {
    const geo = getGeoClusterAndCoords(
      loc.countryCode,
      loc.location,
      loc.connectionName,
      loc.tzGroup,
      lang
    );
    const list = groups.get(geo.clusterLabel) || [];
    list.push(loc);
    groups.set(geo.clusterLabel, list);
  }
  const result: LocationSelectGroup[] = [];
  for (const [groupLabel, locs] of groups.entries()) {
    const options = locs.map((loc) => {
      const meta = getLocationTimezoneMeta(loc, lang);
      const geo = getGeoClusterAndCoords(
        loc.countryCode,
        loc.location,
        loc.connectionName,
        loc.tzGroup,
        lang
      );
      const typeSuffix = loc.locationType === "static" ? " • Static IP" : "";
      return {
        value: loc.id,
        label: `[${loc.countryCode}] ${loc.country} — ${loc.location} (${meta.tzBadge} • ${geo.shortBadge}${typeSuffix} • ${loc.load}% load)`,
        location: loc,
      };
    });
    result.push({ label: groupLabel, options });
  }
  return result;
}
