// Pure geo / Impossible Travel helpers moved verbatim from the former main.ts (no HTML, no globals).
import type { AppLanguage, ProxySlotView, SurfsharkLocation } from "../types";

export interface GeoClusterMeta {
  clusterId: string;
  clusterLabel: string;
  shortBadge: string;
  safeNeighborsNote: string;
  lat: number;
  lon: number;
}

export function getGeoClusterAndCoords(
  countryCode: string,
  location: string,
  connectionName: string,
  tzGroup: string = "",
  lang: AppLanguage = "en"
): GeoClusterMeta {
  const cc = (countryCode || "").trim().toUpperCase();
  const city = (location || "").trim().toLowerCase();
  const conn = (connectionName || "").trim().toLowerCase();

  // 1. UTC+7 (Southeast Asia)
  if (cc === "VN") {
    const isHanoi = city.includes("ha noi") || city.includes("hanoi") || conn.includes("han");
    return {
      clusterId: "sea_indochina",
      clusterLabel: "🇻🇳🇰🇭🇹🇭 Indochina Cluster: Vietnam ↔ Cambodia ↔ Thailand (Safe Hop < 750 km)",
      shortBadge: "🟢 Indochina (VN/KH/TH)",
      safeNeighborsNote: "Safe hop: VN ↔ Phnom Penh (~210 km) / Bangkok (~740 km). Avoid Jakarta (~1,890 km)",
      lat: isHanoi ? 21.0285 : 10.8231,
      lon: isHanoi ? 105.8542 : 106.6297,
    };
  }
  if (cc === "KH") {
    return {
      clusterId: "sea_indochina",
      clusterLabel: "🇻🇳🇰🇭🇹🇭 Indochina Cluster: Vietnam ↔ Cambodia ↔ Thailand (Safe Hop < 750 km)",
      shortBadge: "🟢 Indochina (VN/KH/TH)",
      safeNeighborsNote: "Safe hop: Phnom Penh ↔ HCMC (~210 km) / Bangkok (~530 km). Avoid Jakarta (~1,980 km)",
      lat: 11.5564,
      lon: 104.9282,
    };
  }
  if (cc === "TH") {
    return {
      clusterId: "sea_indochina",
      clusterLabel: "🇻🇳🇰🇭🇹🇭 Indochina Cluster: Vietnam ↔ Cambodia ↔ Thailand (Safe Hop < 750 km)",
      shortBadge: "🟢 Indochina (VN/KH/TH)",
      safeNeighborsNote: "Safe hop: Bangkok ↔ Phnom Penh (~530 km) / HCMC (~740 km). Avoid Jakarta (~2,320 km)",
      lat: 13.7563,
      lon: 100.5018,
    };
  }
  if (cc === "ID") {
    return {
      clusterId: "sea_jakarta",
      clusterLabel: "🇮🇩 Indonesia Cluster: Jakarta (~1,890 km from VN — Switch within ID only)",
      shortBadge: "⚠️ Isolated (Switch within ID)",
      safeNeighborsNote: "~1,890 km across sea from VN: only failover to another Jakarta node",
      lat: -6.2088,
      lon: 106.8456,
    };
  }

  // 2. UTC+8 (APAC) — Strictly separate SG+MY vs HK+TW vs PH vs Perth!
  if (cc === "SG") {
    return {
      clusterId: "apac_sg_my",
      clusterLabel: "🇸🇬🇲🇾 Malacca Strait Cluster: Singapore ↔ Malaysia (~315 km — Border Neighbor)",
      shortBadge: "🟢 SG ↔ MY Cluster (~315 km)",
      safeNeighborsNote: "Safe hop: Singapore ↔ Malaysia (~315 km). Impossible travel if jumping to Manila/HK/Taipei/Perth",
      lat: 1.3521,
      lon: 103.8198,
    };
  }
  if (cc === "MY") {
    return {
      clusterId: "apac_sg_my",
      clusterLabel: "🇸🇬🇲🇾 Malacca Strait Cluster: Singapore ↔ Malaysia (~315 km — Border Neighbor)",
      shortBadge: "🟢 SG ↔ MY Cluster (~315 km)",
      safeNeighborsNote: "Safe hop: Malaysia ↔ Singapore (~315 km). Impossible travel if jumping to Manila/HK/Taipei/Perth",
      lat: 3.139,
      lon: 101.6869,
    };
  }
  if (cc === "HK") {
    return {
      clusterId: "apac_hk_tw",
      clusterLabel: "🇭🇰🇹🇼 East Asia (UTC+8) Cluster: Hong Kong ↔ Taiwan (~810 km — ~2,585 km from SG)",
      shortBadge: "🟢 HK ↔ TW Cluster (~810 km)",
      safeNeighborsNote: "Safe hop: Hong Kong ↔ Taipei (~810 km). Avoid jumping to Singapore/Malaysia (~2,585 km)",
      lat: 22.3193,
      lon: 114.1694,
    };
  }
  if (cc === "TW") {
    return {
      clusterId: "apac_hk_tw",
      clusterLabel: "🇭🇰🇹🇼 East Asia (UTC+8) Cluster: Hong Kong ↔ Taiwan (~810 km — ~3,245 km from SG)",
      shortBadge: "🟢 HK ↔ TW Cluster (~810 km)",
      safeNeighborsNote: "Safe hop: Taipei ↔ Hong Kong (~810 km). Impossible travel from Singapore (~3,245 km)",
      lat: 25.033,
      lon: 121.5654,
    };
  }
  if (cc === "PH") {
    return {
      clusterId: "apac_ph",
      clusterLabel: "🇵🇭 Philippines Cluster: Manila (~2,390 km from SG — Switch within PH only)",
      shortBadge: "⚠️ Manila Island (PH only)",
      safeNeighborsNote: "Manila is ~2,390 km from Singapore: failover within Manila nodes only",
      lat: 14.5995,
      lon: 120.9842,
    };
  }
  if (cc === "AU" && (city.includes("perth") || conn.startsWith("au-per") || tzGroup === "asia_utc8")) {
    return {
      clusterId: "apac_perth",
      clusterLabel: "🇦🇺 Western Australia: Perth (~3,910 km from SG — Switch within Perth only)",
      shortBadge: "⚠️ Perth WA (~3,910 km from SG)",
      safeNeighborsNote: "Perth is ~3,910 km from Singapore: never hop between Perth and SG/MY/HK/TW/PH",
      lat: -31.9505,
      lon: 115.8605,
    };
  }

  // 3. UTC+9 (Japan / Korea)
  if (cc === "JP") {
    const isOsaka = city.includes("osaka") || conn.includes("osa");
    return {
      clusterId: "ea_japan",
      clusterLabel: "🇯🇵 Japan Domestic Cluster: Tokyo ↔ Osaka (~400 km)",
      shortBadge: "🟢 Japan Domestic",
      safeNeighborsNote: "Safe hop: Tokyo ↔ Osaka (~400 km). Seoul is ~1,150 km across sea",
      lat: isOsaka ? 34.6937 : 35.6762,
      lon: isOsaka ? 135.5023 : 139.6503,
    };
  }
  if (cc === "KR") {
    return {
      clusterId: "ea_korea",
      clusterLabel: "🇰🇷 South Korea Cluster: Seoul (~1,150 km from Tokyo — Switch within KR only)",
      shortBadge: "🟢 Seoul (KR only)",
      safeNeighborsNote: "Safe hop within Seoul nodes. Avoid jumping to Tokyo (~1,150 km)",
      lat: 37.5665,
      lon: 126.978,
    };
  }

  // 4. US & Canada East (UTC-5)
  if (tzGroup === "us_east") {
    if (city.includes("miami") || city.includes("orlando") || city.includes("tampa") || conn.startsWith("us-mia")) {
      return {
        clusterId: "use_florida",
        clusterLabel: "🇺🇸 Florida Cluster: Miami / Orlando (~1,750 km from NY)",
        shortBadge: "🟢 Florida (Miami)",
        safeNeighborsNote: "Switch within Florida only (~1,750 km from New York)",
        lat: city.includes("orlando") || city.includes("tampa") ? 28.5383 : 25.7617,
        lon: city.includes("orlando") || city.includes("tampa") ? -81.3792 : -80.1918,
      };
    }
    if (city.includes("atlanta") || city.includes("charlotte") || conn.startsWith("us-atl") || conn.startsWith("us-clt")) {
      return {
        clusterId: "use_southeast",
        clusterLabel: "🇺🇸 US Southeast Cluster: Atlanta ↔ Charlotte (~365 km)",
        shortBadge: "🟢 Atlanta ↔ Charlotte",
        safeNeighborsNote: "Safe hop: Atlanta ↔ Charlotte (~365 km). ~1,200 km from New York",
        lat: city.includes("charlotte") || conn.startsWith("us-clt") ? 35.2271 : 33.749,
        lon: city.includes("charlotte") || conn.startsWith("us-clt") ? -80.8431 : -84.388,
      };
    }
    let lat = 40.7128;
    let lon = -74.006;
    if (city.includes("boston") || conn.startsWith("us-bos")) {
      lat = 42.3601;
      lon = -71.0589;
    } else if (city.includes("ashburn") || city.includes("washington") || conn.startsWith("us-ash")) {
      lat = 39.0438;
      lon = -77.4874;
    } else if (city.includes("latham") || conn.startsWith("us-ltm")) {
      lat = 42.747;
      lon = -73.759;
    } else if (city.includes("buffalo") || conn.startsWith("us-buf")) {
      lat = 42.8864;
      lon = -78.8784;
    } else if (city.includes("toronto") || conn.startsWith("ca-tor")) {
      lat = 43.6532;
      lon = -79.3832;
    } else if (city.includes("montreal") || conn.startsWith("ca-mon")) {
      lat = 45.5017;
      lon = -73.5673;
    } else if (city.includes("detroit") || conn.startsWith("us-dtw")) {
      lat = 42.3314;
      lon = -83.0458;
    }
    return {
      clusterId: "use_northeast",
      clusterLabel: "🇺🇸🇨🇦 Northeast Corridor: NY ↔ Boston ↔ Ashburn ↔ Buffalo ↔ Toronto (< 550 km)",
      shortBadge: "🟢 Northeast (NY/BOS/ASH/TOR)",
      safeNeighborsNote: "Safe hop within NY / Boston / Ashburn / Toronto corridor. Avoid Miami (~1,750 km)",
      lat,
      lon,
    };
  }

  // 5. US Central (UTC-6)
  if (tzGroup === "us_central") {
    if (city.includes("dallas") || city.includes("houston") || city.includes("austin") || conn.startsWith("us-dal") || conn.startsWith("us-hou")) {
      return {
        clusterId: "usc_texas",
        clusterLabel: "🇺🇸 Texas Cluster: Dallas ↔ Houston (~360 km)",
        shortBadge: "🟢 Texas (Dallas ↔ Houston)",
        safeNeighborsNote: "Safe hop: Dallas ↔ Houston (~360 km). Avoid Chicago (~1,290 km)",
        lat: city.includes("houston") || conn.startsWith("us-hou") ? 29.7604 : 32.7767,
        lon: city.includes("houston") || conn.startsWith("us-hou") ? -95.3698 : -96.797,
      };
    }
    let lat = 41.8781;
    let lon = -87.6298;
    if (city.includes("st. louis") || city.includes("saint louis") || conn.startsWith("us-stl")) {
      lat = 38.627;
      lon = -90.1994;
    } else if (city.includes("kansas") || conn.startsWith("us-kan")) {
      lat = 39.0997;
      lon = -94.5786;
    } else if (city.includes("omaha") || conn.startsWith("us-oma")) {
      lat = 41.2565;
      lon = -95.9345;
    } else if (city.includes("nashville") || conn.startsWith("us-bna")) {
      lat = 36.1627;
      lon = -86.7816;
    }
    return {
      clusterId: "usc_midwest",
      clusterLabel: "🇺🇸 Midwest Cluster: Chicago ↔ St. Louis ↔ Kansas ↔ Omaha (< 650 km)",
      shortBadge: "🟢 Midwest (CHI/STL/KAN)",
      safeNeighborsNote: "Safe hop within Midwest (< 650 km). ~1,290 km from Texas",
      lat,
      lon,
    };
  }

  // 6. US Mountain (UTC-7)
  if (tzGroup === "us_mountain") {
    if (city.includes("phoenix") || conn.startsWith("us-phx")) {
      return {
        clusterId: "usm_phoenix",
        clusterLabel: "🇺🇸 Southwest Cluster: Phoenix (~940 km from Denver)",
        shortBadge: "🟢 Arizona (Phoenix)",
        safeNeighborsNote: "~940 km from Denver: prefer switching within Phoenix",
        lat: 33.4484,
        lon: -112.074,
      };
    }
    return {
      clusterId: "usm_rockies",
      clusterLabel: "🇺🇸 Rockies Cluster: Denver ↔ Salt Lake City (~595 km)",
      shortBadge: "🟢 Denver ↔ Salt Lake",
      safeNeighborsNote: "Safe hop: Denver ↔ Salt Lake City (~595 km)",
      lat: city.includes("salt lake") || conn.startsWith("us-slc") ? 40.7608 : 39.7392,
      lon: city.includes("salt lake") || conn.startsWith("us-slc") ? -111.891 : -104.9903,
    };
  }

  // 7. US & Canada West (UTC-8)
  if (tzGroup === "us_west") {
    if (city.includes("seattle") || city.includes("vancouver") || city.includes("bend") || conn.startsWith("us-sea") || conn.startsWith("ca-van") || conn.startsWith("us-bdn")) {
      return {
        clusterId: "usw_pnw",
        clusterLabel: "🇺🇸🇨🇦 Pacific Northwest: Seattle ↔ Vancouver ↔ Bend (< 420 km)",
        shortBadge: "🟢 Seattle ↔ Vancouver",
        safeNeighborsNote: "Safe hop: Seattle ↔ Vancouver (~190 km). Avoid Los Angeles (~1,540 km)",
        lat: city.includes("vancouver") || conn.startsWith("ca-van") ? 49.2827 : city.includes("bend") || conn.startsWith("us-bdn") ? 44.0582 : 47.6062,
        lon: city.includes("vancouver") || conn.startsWith("ca-van") ? -123.1207 : city.includes("bend") || conn.startsWith("us-bdn") ? -121.3153 : -122.3321,
      };
    }
    let lat = 34.0522;
    let lon = -118.2437;
    if (city.includes("las vegas") || conn.startsWith("us-las")) {
      lat = 36.1699;
      lon = -115.1398;
    } else if (city.includes("san jose") || city.includes("san francisco") || conn.startsWith("us-sjc") || conn.startsWith("us-sfo")) {
      lat = 37.3382;
      lon = -121.8863;
    }
    return {
      clusterId: "usw_cal_nv",
      clusterLabel: "🇺🇸 California & Nevada: LA ↔ Las Vegas ↔ San Jose/SF (< 550 km)",
      shortBadge: "🟢 LA ↔ Vegas ↔ San Jose",
      safeNeighborsNote: "Safe hop: LA ↔ Las Vegas (~365 km) / San Jose (~500 km). Avoid Seattle (~1,540 km)",
      lat,
      lon,
    };
  }

  // 8. UK & Ireland (UTC+0)
  if (tzGroup === "eu_west") {
    let lat = 51.5074;
    let lon = -0.1278;
    if (city.includes("manchester") || conn.startsWith("uk-man")) {
      lat = 53.4808;
      lon = -2.2426;
    } else if (city.includes("glasgow") || conn.startsWith("uk-gla")) {
      lat = 55.8642;
      lon = -4.2518;
    } else if (cc === "IE" || city.includes("dublin") || conn.startsWith("ie-dub")) {
      lat = 53.3498;
      lon = -6.2603;
    }
    return {
      clusterId: "euw_uk_ie",
      clusterLabel: "🇬🇧🇮🇪 UK & Ireland Cluster: London ↔ Manchester ↔ Glasgow ↔ Dublin (< 555 km)",
      shortBadge: "🟢 UK ↔ Ireland (< 555 km)",
      safeNeighborsNote: "Safe hop across London, Manchester (~260 km), Dublin (~460 km), Glasgow (~555 km)",
      lat,
      lon,
    };
  }

  // 9. Central Europe (UTC+1)
  if (tzGroup === "eu_central") {
    if (cc === "ES" || city.includes("madrid")) {
      return {
        clusterId: "euc_iberia",
        clusterLabel: "🇪🇸 Iberia Cluster: Madrid (~1,445 km from Frankfurt)",
        shortBadge: "⚠️ Madrid (~1,445 km from DE)",
        safeNeighborsNote: "Madrid is ~1,445 km from Frankfurt: switch within Spain only",
        lat: 40.4168,
        lon: -3.7038,
      };
    }
    if (cc === "SE" || city.includes("stockholm")) {
      return {
        clusterId: "euc_nordic",
        clusterLabel: "🇸🇪 Nordic Cluster: Stockholm (~1,185 km from Frankfurt)",
        shortBadge: "⚠️ Nordic (Stockholm)",
        safeNeighborsNote: "Stockholm is > 1,100 km from Central Europe: switch within Sweden only",
        lat: 59.3293,
        lon: 18.0686,
      };
    }
    let lat = 50.1109;
    let lon = 8.6821;
    if (city.includes("berlin") || conn.startsWith("de-ber")) {
      lat = 52.52;
      lon = 13.405;
    } else if (cc === "NL" || city.includes("amsterdam")) {
      lat = 52.3676;
      lon = 4.9041;
    } else if (cc === "BE" || city.includes("brussels")) {
      lat = 50.8503;
      lon = 4.3517;
    } else if (cc === "FR" || city.includes("paris")) {
      lat = 48.8566;
      lon = 2.3522;
    } else if (cc === "CH" || city.includes("zurich")) {
      lat = 47.3769;
      lon = 8.5417;
    } else if (cc === "AT" || city.includes("vienna")) {
      lat = 48.2082;
      lon = 16.3738;
    } else if (cc === "IT" || city.includes("milan")) {
      lat = 45.4642;
      lon = 9.19;
    }
    return {
      clusterId: "euc_core",
      clusterLabel: "🇩🇪🇳🇱🇧🇪🇫🇷🇨🇭🇮🇹 Central Europe Core: Frankfurt ↔ Amsterdam ↔ Brussels ↔ Paris ↔ Zurich ↔ Milan (< 520 km)",
      shortBadge: "🟢 EU Core (DE/NL/FR/CH)",
      safeNeighborsNote: "Safe hop across Frankfurt, Amsterdam (~360 km), Zurich (~305 km), Paris (~475 km). Avoid Madrid (~1,445 km)",
      lat,
      lon,
    };
  }

  // 10. Australia East (UTC+10)
  if (tzGroup === "au_east") {
    let lat = -33.8688;
    let lon = 151.2093;
    if (city.includes("melbourne") || conn.startsWith("au-mel")) {
      lat = -37.8136;
      lon = 144.9631;
    } else if (city.includes("brisbane") || conn.startsWith("au-bne")) {
      lat = -27.4698;
      lon = 153.0251;
    }
    return {
      clusterId: "aue_east",
      clusterLabel: "🇦🇺 Australia East Coast: Sydney ↔ Melbourne / Brisbane (~710 km)",
      shortBadge: "🟢 AU East (SYD/MEL/BNE)",
      safeNeighborsNote: "Safe hop: Sydney ↔ Melbourne (~710 km) or Sydney ↔ Brisbane (~730 km)",
      lat,
      lon,
    };
  }

  return {
    clusterId: "custom_cluster",
    clusterLabel: "⚙ Custom Imported Servers (.conf)",
    shortBadge: "⚙ Custom",
    safeNeighborsNote: "Custom imported server (.conf)",
    lat: 0,
    lon: 0,
  };
}

export function calculateGeoDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if ((lat1 === 0 && lon1 === 0) || (lat2 === 0 && lon2 === 0)) return 0;
  if (Math.abs(lat1 - lat2) < 0.01 && Math.abs(lon1 - lon2) < 0.01) return 0;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export type TravelRiskLevel = "same_city" | "nearby_safe" | "impossible_travel";

export interface FailoverEvaluation {
  loc: SurfsharkLocation;
  distanceKm: number;
  sameCluster: boolean;
  riskLevel: TravelRiskLevel;
}

export function evaluateSlotFailoverCandidate(
  currentLoc: SurfsharkLocation | undefined,
  slot: ProxySlotView,
  candidate: SurfsharkLocation,
  lang: AppLanguage = "en"
): FailoverEvaluation {
  const curGeo = currentLoc
    ? getGeoClusterAndCoords(
        currentLoc.countryCode,
        currentLoc.location,
        currentLoc.connectionName,
        currentLoc.tzGroup,
        lang
      )
    : getGeoClusterAndCoords(
        slot.countryCode,
        slot.locationLabel,
        slot.connectionName,
        slot.tzGroup,
        lang
      );
  const candGeo = getGeoClusterAndCoords(
    candidate.countryCode,
    candidate.location,
    candidate.connectionName,
    candidate.tzGroup,
    lang
  );
  const distanceKm = calculateGeoDistanceKm(curGeo.lat, curGeo.lon, candGeo.lat, candGeo.lon);
  const sameCluster = curGeo.clusterId === candGeo.clusterId;

  let riskLevel: TravelRiskLevel = "impossible_travel";
  if (distanceKm <= 60) {
    riskLevel = "same_city";
  } else if (sameCluster && distanceKm <= 850) {
    riskLevel = "nearby_safe";
  } else {
    riskLevel = "impossible_travel";
  }

  return {
    loc: candidate,
    distanceKm,
    sameCluster,
    riskLevel,
  };
}
