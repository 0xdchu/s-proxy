// Pure helpers for the Hub screen (display-only; the safety logic lives in src/lib/geo).
import { evaluateSlotFailoverCandidate, type FailoverEvaluation } from "../../lib/geo";
import type { AppLanguage, ProxySlotView, SettingsView, SurfsharkLocation } from "../../types";

/** Windows does not render emoji flags/dots: drop them from the (verbatim) lib labels. */
export function stripEmoji(s: string): string {
  return s
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\(\s+/g, "(")
    .trim();
}

export function findCurrentLocation(
  slot: ProxySlotView,
  locations: SurfsharkLocation[]
): SurfsharkLocation | undefined {
  return locations.find((l) => l.id === slot.locationId || l.connectionName === slot.connectionName);
}

export interface FailoverGroups {
  sameCity: FailoverEvaluation[];
  nearby: FailoverEvaluation[];
  far: FailoverEvaluation[];
}

/** Same-timezone alternatives of a userspace_wg slot, ranked by distance then load. */
export function failoverGroups(
  slot: ProxySlotView,
  locations: SurfsharkLocation[],
  lang: AppLanguage
): { alternatives: SurfsharkLocation[]; currentLoc: SurfsharkLocation | undefined; groups: FailoverGroups } {
  const alternatives =
    slot.mode === "userspace_wg" && slot.tzGroup
      ? locations.filter((l) => l.tzGroup === slot.tzGroup && l.provider === slot.provider)
      : [];
  const currentLoc = slot.mode === "userspace_wg" ? findCurrentLocation(slot, locations) : undefined;
  const evaluated = alternatives
    .map((alt) => evaluateSlotFailoverCandidate(currentLoc, slot, alt, lang))
    .sort((a, b) => a.distanceKm - b.distanceKm || a.loc.load - b.loc.load);
  return {
    alternatives,
    currentLoc,
    groups: {
      sameCity: evaluated.filter((e) => e.riskLevel === "same_city"),
      nearby: evaluated.filter((e) => e.riskLevel === "nearby_safe"),
      far: evaluated.filter((e) => e.riskLevel === "impossible_travel"),
    },
  };
}

/** How many of the 6 protection layers are on (localhost-only counts as on when allowLan is off). */
export function activeSecurityCount(s: SettingsView): number {
  return [s.killSwitchEnabled, s.dnsLeakProtection, s.ipv6LeakBlock, s.ispIpGuard, s.autoVerifyIp, !s.allowLan].filter(
    Boolean
  ).length;
}

export function parsePort(raw: string): number | null {
  const n = raw ? parseInt(raw, 10) : NaN;
  return n && !isNaN(n) ? n : null;
}
