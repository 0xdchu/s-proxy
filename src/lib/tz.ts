// Pure timezone helpers moved verbatim from the former main.ts (no HTML, no globals).
import type { AppLanguage, SurfsharkLocation } from "../types";

export const ORDERED_TZ_GROUPS = [
  "asia_utc7",
  "asia_utc8",
  "asia_utc9",
  "us_east",
  "us_central",
  "us_mountain",
  "us_west",
  "eu_west",
  "eu_central",
  "au_east",
  "custom",
] as const;

export function detectSystemTimezoneInfo(): {
  tzGroup: string;
  ianaTimezone: string;
  utcOffsetLabel: string;
} {
  let iana = "";
  try {
    iana = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    iana = "";
  }
  const offsetMinutes = -new Date().getTimezoneOffset();
  const offsetHours = Math.round(offsetMinutes / 60);
  const sign = offsetHours >= 0 ? "+" : "";
  const utcOffsetLabel = `UTC${sign}${offsetHours}`;
  const ianaLower = iana.toLowerCase();

  if (
    ianaLower.includes("ho_chi_minh") ||
    ianaLower.includes("saigon") ||
    ianaLower.includes("bangkok") ||
    ianaLower.includes("jakarta") ||
    ianaLower.includes("phnom_penh") ||
    ianaLower.includes("vientiane") ||
    ianaLower.includes("pontianak")
  ) {
    return { tzGroup: "asia_utc7", ianaTimezone: iana || "Asia/Ho_Chi_Minh", utcOffsetLabel };
  }
  if (
    ianaLower.includes("singapore") ||
    ianaLower.includes("hong_kong") ||
    ianaLower.includes("taipei") ||
    ianaLower.includes("kuala_lumpur") ||
    ianaLower.includes("manila") ||
    ianaLower.includes("makassar") ||
    ianaLower.includes("shanghai") ||
    ianaLower.includes("perth")
  ) {
    return { tzGroup: "asia_utc8", ianaTimezone: iana || "Asia/Singapore", utcOffsetLabel };
  }
  if (ianaLower.includes("tokyo") || ianaLower.includes("seoul") || ianaLower.includes("jayapura")) {
    return { tzGroup: "asia_utc9", ianaTimezone: iana || "Asia/Tokyo", utcOffsetLabel };
  }
  if (
    ianaLower.includes("sydney") ||
    ianaLower.includes("melbourne") ||
    ianaLower.includes("brisbane") ||
    ianaLower.includes("hobart") ||
    ianaLower.includes("canberra")
  ) {
    return { tzGroup: "au_east", ianaTimezone: iana || "Australia/Sydney", utcOffsetLabel };
  }
  if (
    ianaLower === "utc" ||
    ianaLower === "etc/utc" ||
    ianaLower === "etc/gmt" ||
    ianaLower.includes("europe/london") ||
    ianaLower.includes("europe/dublin") ||
    ianaLower.includes("europe/lisbon")
  ) {
    return { tzGroup: "eu_west", ianaTimezone: iana || "Europe/London", utcOffsetLabel };
  }
  if (ianaLower.startsWith("europe/")) {
    return { tzGroup: "eu_central", ianaTimezone: iana || "Europe/Berlin", utcOffsetLabel };
  }
  if (
    ianaLower.includes("america/new_york") ||
    ianaLower.includes("america/toronto") ||
    ianaLower.includes("america/montreal") ||
    ianaLower.includes("america/detroit") ||
    ianaLower.includes("america/indiana") ||
    ianaLower.includes("america/kentucky")
  ) {
    return { tzGroup: "us_east", ianaTimezone: iana || "America/New_York", utcOffsetLabel };
  }
  if (
    ianaLower.includes("america/chicago") ||
    ianaLower.includes("america/winnipeg") ||
    ianaLower.includes("america/mexico_city") ||
    ianaLower.includes("america/menominee")
  ) {
    return { tzGroup: "us_central", ianaTimezone: iana || "America/Chicago", utcOffsetLabel };
  }
  if (
    ianaLower.includes("america/denver") ||
    ianaLower.includes("america/phoenix") ||
    ianaLower.includes("america/edmonton") ||
    ianaLower.includes("america/boise")
  ) {
    return { tzGroup: "us_mountain", ianaTimezone: iana || "America/Denver", utcOffsetLabel };
  }
  if (
    ianaLower.includes("america/los_angeles") ||
    ianaLower.includes("america/vancouver") ||
    ianaLower.includes("america/tijuana")
  ) {
    return { tzGroup: "us_west", ianaTimezone: iana || "America/Los_Angeles", utcOffsetLabel };
  }

  switch (offsetHours) {
    case 7:
      return { tzGroup: "asia_utc7", ianaTimezone: iana || "Asia/Ho_Chi_Minh", utcOffsetLabel };
    case 8:
      return { tzGroup: "asia_utc8", ianaTimezone: iana || "Asia/Singapore", utcOffsetLabel };
    case 9:
      return { tzGroup: "asia_utc9", ianaTimezone: iana || "Asia/Tokyo", utcOffsetLabel };
    case 10:
    case 11:
      return { tzGroup: "au_east", ianaTimezone: iana || "Australia/Sydney", utcOffsetLabel };
    case 0:
      return { tzGroup: "eu_west", ianaTimezone: iana || "Europe/London", utcOffsetLabel };
    case 1:
    case 2:
      return { tzGroup: "eu_central", ianaTimezone: iana || "Europe/Berlin", utcOffsetLabel };
    case -5:
    case -4:
      return { tzGroup: "us_east", ianaTimezone: iana || "America/New_York", utcOffsetLabel };
    case -6:
      return { tzGroup: "us_central", ianaTimezone: iana || "America/Chicago", utcOffsetLabel };
    case -7:
      return { tzGroup: "us_mountain", ianaTimezone: iana || "America/Denver", utcOffsetLabel };
    case -8:
      return { tzGroup: "us_west", ianaTimezone: iana || "America/Los_Angeles", utcOffsetLabel };
    default:
      return { tzGroup: "asia_utc7", ianaTimezone: iana || "Asia/Ho_Chi_Minh", utcOffsetLabel };
  }
}

export function getTimezoneGroupInfo(
  tzGroup: string,
  utcOffset = "",
  ianaTimezone = "",
  lang: AppLanguage = "en"
): {
  shortPill: string;
  tzBadge: string;
  groupLabel: string;
} {
  const isVi = lang === "vi";
  switch (tzGroup) {
    case "asia_utc7":
      return {
        shortPill: "🇻🇳 UTC+7 (SEA)",
        tzBadge: "UTC+7 • Asia/Ho_Chi_Minh",
        groupLabel: isVi
          ? "🇻🇳 UTC+7 (Asia/Ho_Chi_Minh) — Đông Nam Á (Việt Nam, Thái Lan, Indonesia, Campuchia)"
          : "🇻🇳 UTC+7 (Asia/Ho_Chi_Minh) — Southeast Asia (Vietnam, Thailand, Indonesia, Cambodia)",
      };
    case "asia_utc8":
      return {
        shortPill: "🇸🇬 UTC+8 (APAC)",
        tzBadge: "UTC+8 • Asia/Singapore",
        groupLabel: isVi
          ? "🇸🇬 UTC+8 (Asia/Singapore) — Hub Cáp Biển Châu Á & Tây Úc (Singapore, HK, Đài Loan, Malaysia, Perth)"
          : "🇸🇬 UTC+8 (Asia/Singapore) — APAC Cable Hubs & WA (Singapore, HK, Taiwan, Malaysia, Perth)",
      };
    case "asia_utc9":
      return {
        shortPill: "🇯🇵 UTC+9 (JP/KR)",
        tzBadge: "UTC+9 • Asia/Tokyo",
        groupLabel: isVi
          ? "🇯🇵 UTC+9 (Asia/Tokyo) — Đông Á Băng Thông Lớn (Nhật Bản, Hàn Quốc)"
          : "🇯🇵 UTC+9 (Asia/Tokyo) — East Asia High-Speed Backbone (Japan, South Korea)",
      };
    case "us_east":
      return {
        shortPill: "🇺🇸 UTC-5 (US East)",
        tzBadge: "UTC-5 • America/New_York",
        groupLabel: isVi
          ? "🇺🇸 UTC-5 (America/New_York) — Hoa Kỳ & Canada Bờ Đông (NY, Miami, Atlanta, Ashburn, Boston, Toronto)"
          : "🇺🇸 UTC-5 (America/New_York) — US & Canada East Coast (NY, Miami, Atlanta, Ashburn, Boston, Toronto)",
      };
    case "us_central":
      return {
        shortPill: "🇺🇸 UTC-6 (US Central)",
        tzBadge: "UTC-6 • America/Chicago",
        groupLabel: isVi
          ? "🇺🇸 UTC-6 (America/Chicago) — Hoa Kỳ Miền Trung (Dallas, Houston, Chicago, Nashville, Omaha, Kansas)"
          : "🇺🇸 UTC-6 (America/Chicago) — US Central (Dallas, Houston, Chicago, Nashville, Omaha, Kansas)",
      };
    case "us_mountain":
      return {
        shortPill: "🇺🇸 UTC-7 (US Mountain)",
        tzBadge: "UTC-7 • America/Denver",
        groupLabel: isVi
          ? "🇺🇸 UTC-7 (America/Denver) — Hoa Kỳ Miền Núi (Denver, Salt Lake City, Phoenix)"
          : "🇺🇸 UTC-7 (America/Denver) — US Mountain (Denver, Salt Lake City, Phoenix)",
      };
    case "us_west":
      return {
        shortPill: "🇺🇸 UTC-8 (US West)",
        tzBadge: "UTC-8 • America/Los_Angeles",
        groupLabel: isVi
          ? "🇺🇸 UTC-8 (America/Los_Angeles) — Hoa Kỳ & Canada Bờ Tây (LA, Seattle, San Jose, SF, Las Vegas, Vancouver)"
          : "🇺🇸 UTC-8 (America/Los_Angeles) — US & Canada West Coast (LA, Seattle, San Jose, SF, Las Vegas, Vancouver)",
      };
    case "eu_west":
      return {
        shortPill: "🇬🇧 UTC+0 (UK/IE)",
        tzBadge: "UTC+0 • Europe/London",
        groupLabel: isVi
          ? "🇬🇧 UTC+0 (Europe/London) — Anh Quốc & Ireland (London, Manchester, Glasgow, Dublin)"
          : "🇬🇧 UTC+0 (Europe/London) — UK & Ireland (London, Manchester, Glasgow, Dublin)",
      };
    case "eu_central":
      return {
        shortPill: "🇩🇪 UTC+1 (EU Central)",
        tzBadge: "UTC+1 • Europe/Berlin",
        groupLabel: isVi
          ? "🇩🇪 UTC+1 (Europe/Berlin) — Trung Âu (Frankfurt, Amsterdam, Paris, Zurich, Milan, Madrid)"
          : "🇩🇪 UTC+1 (Europe/Berlin) — Central Europe (Frankfurt, Amsterdam, Paris, Zurich, Milan, Madrid)",
      };
    case "au_east":
      return {
        shortPill: "🇦🇺 UTC+10 (AU East)",
        tzBadge: "UTC+10 • Australia/Sydney",
        groupLabel: isVi
          ? "🇦🇺 UTC+10 (Australia/Sydney) — Đông Úc (Sydney, Melbourne, Brisbane)"
          : "🇦🇺 UTC+10 (Australia/Sydney) — Australia East (Sydney, Melbourne, Brisbane)",
      };
    default:
      return {
        shortPill: "⚙ Custom",
        tzBadge: utcOffset && ianaTimezone ? `${utcOffset} • ${ianaTimezone}` : isVi ? "Tùy chỉnh" : "Custom",
        groupLabel: isVi ? "⚙ Máy chủ Tùy chỉnh (.conf)" : "⚙ Custom Imported Servers (.conf)",
      };
  }
}

export function getLocationTimezoneMeta(loc: SurfsharkLocation, lang: AppLanguage): {
  tzGroup: string;
  shortPill: string;
  tzBadge: string;
  groupLabel: string;
} {
  const tzGroup = loc.tzGroup || "custom";
  const info = getTimezoneGroupInfo(tzGroup, loc.utcOffset, loc.ianaTimezone, lang);
  return {
    tzGroup,
    ...info,
  };
}
