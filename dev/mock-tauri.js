// Fake Tauri backend for visual QA in a plain browser. NOT shipped (dev/ is outside the bundle).
// Scenarios (query string): provider=adspower|manual|gologin  fail=1 (AdsPower unreachable)
//   empty=1 (no profiles)  setup=0 (missing key + wireproxy)   e.g. /?provider=manual&lang=vi
(function () {
  const q = new URLSearchParams(location.search);
  const LANG = "en"; // the UI is English-only; ?lang= is ignored
  let provider = q.get("provider") || "adspower";
  const FAIL = q.get("fail") === "1";
  const SETUP_OK = q.get("setup") !== "0";
  const log = (window.__log = []);
  // CSP violations are not in the browser tool's console capture: record them here (read window.__csp).
  const csp = (window.__csp = []);
  document.addEventListener("securitypolicyviolation", (e) => csp.push(`${e.violatedDirective} blocked ${e.blockedURI || "inline"} ${(e.sample || "").slice(0, 60)}`));

  const countries = [["US","United States"],["MY","Malaysia"],["CA","Canada"],["DE","Germany"],["GB","United Kingdom"],["ID","Indonesia"],["JP","Japan"],["SG","Singapore"],["VN","Vietnam"],["AU","Australia"],["FR","France"],["NL","Netherlands"]];
  const cname = Object.fromEntries(countries);
  const KEY = "A".repeat(43) + "=";
  const L = (id, cc, city, load, tz, iana, type) => ({ id, provider: "surfshark", country: cname[cc], countryCode: cc, location: city, region: "", load, connectionName: `${id}.prod.surfshark.com`, pubKey: KEY, locationType: type || "generic", tzGroup: tz, utcOffset: tz.toUpperCase(), ianaTimezone: iana });
  const locations = [
    L("us-atl","US","Atlanta",15,"us_east","America/New_York"), L("us-clt","US","Charlotte",20,"us_east","America/New_York"), L("us-nyc","US","New York",30,"us_east","America/New_York"),
    L("us-chi","US","Chicago",25,"us_central","America/Chicago"), L("us-lax","US","Los Angeles",35,"us_west","America/Los_Angeles"),
    L("my-kul","MY","Kuala Lumpur",10,"asia_utc8","Asia/Kuala_Lumpur"), L("sg-sin","SG","Singapore",18,"asia_utc8","Asia/Singapore"),
    L("vn-sgn","VN","Ho Chi Minh",12,"asia_utc7","Asia/Ho_Chi_Minh"), L("vn-han","VN","Hanoi",14,"asia_utc7","Asia/Ho_Chi_Minh"), L("id-jkt","ID","Jakarta",22,"asia_utc7","Asia/Jakarta"),
    L("jp-tyo","JP","Tokyo",28,"asia_utc9","Asia/Tokyo"), L("ca-mtr","CA","Montreal",16,"us_east","America/Toronto"), L("ca-tor","CA","Toronto",19,"us_east","America/Toronto"),
    L("de-fra","DE","Frankfurt",21,"eu_central","Europe/Berlin"), L("de-ber","DE","Berlin",24,"eu_central","Europe/Berlin"), L("gb-lon","GB","London",27,"eu_west","Europe/London"),
    L("fr-par","FR","Paris",26,"eu_central","Europe/Paris"), L("nl-ams","NL","Amsterdam",17,"eu_central","Europe/Amsterdam"), L("au-syd","AU","Sydney",31,"au_east","Australia/Sydney"),
    L("us-nyc-st","US","New York (static)",5,"us_east","America/New_York","static"),
  ];
  const mkSlot = (id, port, name, mode, locId, status) => {
    const loc = locations.find((l) => l.id === locId);
    return { id, name, port, listenHost: "127.0.0.1", socks5Uri: `socks5://127.0.0.1:${port}`, httpUri: `http://127.0.0.1:${port}`, mode, provider: "surfshark",
      locationId: locId || "", countryCode: loc ? loc.countryCode : "VPN", locationLabel: loc ? `${loc.country} - ${loc.location}` : "Active Surfshark Adapter",
      connectionName: loc ? loc.connectionName : "", tzGroup: loc ? loc.tzGroup : "", utcOffset: loc ? loc.utcOffset : "", ianaTimezone: loc ? loc.ianaTimezone : "",
      adapterHint: "", boundAdapterName: "", boundAdapterIp: "", status, statusDetail: "", activeConnections: status === "running" ? 3 : 0, bytesTransferred: status === "running" ? 1234567 : 0,
      egress: status === "running" ? { exitIp: "84.17.46.12", country: "MY", city: "KL", org: "Surfshark", latencyMs: 62, leakStatus: "safe", checkedAtEpochS: 1, errorMessage: "" } : null,
      linkedProfileId: "", linkedProfileName: "", autoStart: false };
  };
  let slots = [mkSlot("slot-10803",10803,"GoLogin PP","userspace_wg","us-atl","stopped"), mkSlot("slot-10801",10801,"MY • Malaysia - Kuala Lumpur","userspace_wg","my-kul","running"), mkSlot("slot-10800",10800,"Surfshark App Bridge","adapter_bridge","","stopped")];
  let ads = q.get("empty") === "1" ? [] : [{ id: "k1", name: "Shop US 01", cc: "US", state: "off", port: 10803 }, { id: "k2", name: "Shop MY 02", cc: "MY", state: "off", port: 10801 }, { id: "k3", name: "Shop DE 03", cc: "", state: "off", port: 10804 }];
  let manual = q.get("empty") === "1" ? [] : [{ id: "m1", name: "Shop CA", cc: "CA", state: "off", port: 10802 }];
  let settings = { hasWgPrivateKey: SETUP_OK, wgPrivateKeyMasked: SETUP_OK ? "ab12••••••••9z0=" : "", wgAddress: "10.14.0.2/16", wgDns: "162.252.172.57", hasGologinToken: false, gologinTokenMasked: "", browserProvider: provider,
    adspowerApiBase: "http://127.0.0.1:50325", hasAdspowerApiKey: false, adspowerApiKeyMasked: "", basePort: 10800, allowLan: false, language: LANG, wireproxyPath: "", wireproxyReady: SETUP_OK,
    killSwitchEnabled: true, dnsLeakProtection: true, ipv6LeakBlock: true, ispIpGuard: true, autoVerifyIp: true };
  const providers = ["surfshark","nordvpn","mullvad","protonvpn","custom"].map((p, i) => ({ provider: p, displayName: ["Surfshark","NordVPN","Mullvad","Proton VPN","Custom WireGuard"][i], hasPrivateKey: i === 0, privateKeyMasked: i === 0 ? "ab12••••••••9z0=" : "", address: "10.14.0.2/16", dns: "162.252.172.57", hasApiToken: false, apiTokenMasked: "", serverCount: i === 0 ? locations.length : 0, isReady: i === 0 }));
  const adapters = [{ name: "en0", description: "Wi-Fi", ifIndex: 4, ipv4: "192.168.1.20", statusUp: true, isDefaultRoute: true, kind: "primary_isp" }, { name: "utun4", description: "Surfshark", ifIndex: 14, ipv4: "10.8.8.2", statusUp: true, isDefaultRoute: false, kind: "surfshark" }];

  const STEPS = provider === "adspower" ? ["preflight","tunnel","verify_ip","assign_proxy","open_profile"] : ["preflight","tunnel","verify_ip","assign_proxy"];
  const list = () => (provider === "manual" ? manual : provider === "adspower" ? (FAIL ? [] : ads) : []);
  const card = (p) => { const si = p.state === "preparing" ? Math.max(1, STEPS.indexOf(p.step) + 1) : 0;
    return { provider, id: p.id, name: p.name, countryCode: p.cc, serverLabel: p.cc ? `${cname[p.cc]} - City` : "", proxyUri: p.cc ? `socks5://127.0.0.1:${p.port}` : "", port: p.port, state: p.state, step: p.state === "preparing" ? p.step : null,
      stepIndex: si, stepTotal: p.state === "preparing" ? STEPS.length : 0, exit: p.state === "on" ? { exitIp: "84.17.46.12", country: p.cc, city: "City", latencyMs: 41, ispKnown: true } : null, error: p.error || null,
      canOpenAuto: provider === "adspower", opened: provider === "adspower" && p.state === "on", traffic: provider !== "adspower" && p.state === "on" ? traffic(p) : null }; };
  // ?traffic=seen (default: waiting 6 s, then seen) | silent (never, flips to silent after 10 s) | waiting (never leaves waiting)
  const TRAFFIC = q.get("traffic") || "seen";
  const traffic = (p) => { const s = Math.floor((Date.now() - (p.onAt || Date.now())) / 1000);
    if (TRAFFIC === "waiting" || (TRAFFIC === "silent" && s < 10)) return { level: "waiting", connections: 0, onForSecs: s };
    if (TRAFFIC === "silent") return { level: "silent", connections: 0, onForSecs: s };
    return s < 6 ? { level: "waiting", connections: 0, onForSecs: s } : { level: "seen", connections: 3 + Math.floor(s / 4), onForSecs: s }; };
  const snap = () => { const Ls = list(); const on = Ls.filter((p) => p.state === "on").length;
    const browser = provider === "manual" ? { provider, state: "ok", message: "" } : FAIL ? { provider, state: "error", message: "Cannot reach AdsPower Local API (AdsPower only offers it on paid plans)" } : { provider, state: "ok", message: "" };
    return { hostIspIp: "14.187.231.221", surfsharkAdapter: adapters[1], adapters, slots, locationsCount: locations.length, locations, providers,
      browserProfiles: Ls.map((p) => ({ id: p.id, name: p.name, os: "", proxyMode: "socks5", proxyHost: "127.0.0.1", proxyPort: p.port })), settings: { ...settings, browserProvider: provider },
      profiles: Ls.map(card), countries: countries.map(([code, name]) => ({ code, name, serverCount: 3, bestLoad: 10 })),
      setup: { browser, wgKey: SETUP_OK, wireproxy: SETUP_OK, ready: browser.state === "ok" && SETUP_OK },
      protection: on ? { level: provider === "manual" ? "unverified" : "protected", reason: provider === "manual" ? "profile_not_proven" : "", activeCount: on } : { level: "idle", reason: "", activeCount: 0 } }; };

  window.__TAURI_INTERNALS__ = {
    transformCallback() { return 1; }, unregisterCallback() {},
    async invoke(cmd, a) {
      log.push(cmd + (a ? " " + JSON.stringify(a) : ""));
      await new Promise((r) => setTimeout(r, 120));
      if (cmd === "firewall_guard_status") {
        const g = q.get("guard") || "active";
        const kernelDir = "/Users/me/Library/Application Support/adspower_global/cwd_global";
        const views = {
          active: { level: "active", problems: [], kernelDir },
          problem: { level: "problem", problems: ["filter_not_enabled", "allow_rule_overrides"], kernelDir },
          problem1: { level: "problem", problems: ["extension_not_running"], kernelDir },
          not_configured: { level: "not_configured", problems: [], kernelDir },
          unknown: { level: "unknown", problems: [], kernelDir: "" },
          not_installed: { level: "not_installed", problems: [], kernelDir: "" },
          na: { level: "not_applicable", problems: [], kernelDir: "" },
          problem_overrides: { level: "problem", problems: ["allow_rule_overrides"], kernelDir },
        };
        return views[g] || views.active;
      }
      const Ls = list();
      switch (cmd) {
        case "fetch_browser_profiles": if (provider === "adspower" && FAIL) throw "Cannot reach AdsPower Local API at http://127.0.0.1:50325. Open the AdsPower app and make sure the Local API is enabled (AdsPower only offers it on paid plans)."; break;
        case "save_settings": provider = a.payload.browserProvider; settings = { ...settings, language: a.payload.language, allowLan: a.payload.allowLan, killSwitchEnabled: a.payload.killSwitchEnabled, dnsLeakProtection: a.payload.dnsLeakProtection, ipv6LeakBlock: a.payload.ipv6LeakBlock, ispIpGuard: a.payload.ispIpGuard, autoVerifyIp: a.payload.autoVerifyIp, basePort: a.payload.basePort, wgAddress: a.payload.wgAddress, wgDns: a.payload.wgDns }; break;
        case "set_security_toggle": { const k = { killSwitch: "killSwitchEnabled", dnsLeak: "dnsLeakProtection", ipv6Leak: "ipv6LeakBlock", ispGuard: "ispIpGuard" }[a.feature]; if (k) settings[k] = a.enabled; if (a.feature === "resetAll") ["killSwitchEnabled","dnsLeakProtection","ipv6LeakBlock","ispIpGuard"].forEach((x) => (settings[x] = true)); break; }
        case "set_profile_country": { const p = Ls.find((x) => x.id === a.profileId); if (p) p.cc = a.countryCode; break; }
        case "add_manual_profile": { if (!a.name.trim()) throw "Enter a profile name"; manual.push({ id: "m" + (manual.length + 1), name: a.name.trim(), cc: a.countryCode, state: "off", port: 10810 + manual.length }); break; }
        case "remove_manual_profile": manual = manual.filter((x) => x.id !== a.profileId); break;
        case "start_profile": { const p = Ls.find((x) => x.id === a.profileId); if (p) { p.state = "preparing"; let i = 0; p.step = STEPS[0]; const t = setInterval(() => { i++; if (i >= STEPS.length) { clearInterval(t); p.state = "on"; p.step = null; p.onAt = Date.now(); } else p.step = STEPS[i]; }, 800); } break; }
        case "stop_profile": { const p = Ls.find((x) => x.id === a.profileId); if (p) { p.state = "off"; p.step = null; p.error = null; } break; }
        case "toggle_slot": { const s = slots.find((x) => x.id === a.slotId); if (s) { s.status = a.start ? "running" : "stopped"; } break; }
        case "start_all_slots": slots.forEach((s) => (s.status = "running")); break;
        case "stop_all_slots": slots.forEach((s) => (s.status = "stopped")); break;
        case "delete_slot": slots = slots.filter((s) => s.id !== a.slotId); break;
        case "create_slot": { const loc = locations.find((l) => l.id === a.payload.locationId); const port = 10800 + slots.length + 1; slots.push(mkSlot("slot-" + port, port, a.payload.name || (loc ? `${loc.countryCode} • ${loc.location}` : "Bridge"), a.payload.mode, a.payload.locationId || "", "stopped")); break; }
        case "switch_slot_location": { const s = slots.find((x) => x.id === a.slotId); const loc = locations.find((l) => l.id === a.locationId); if (s && loc) Object.assign(s, { locationId: loc.id, countryCode: loc.countryCode, locationLabel: `${loc.country} - ${loc.location}`, connectionName: loc.connectionName, tzGroup: loc.tzGroup, utcOffset: loc.utcOffset, ianaTimezone: loc.ianaTimezone }); break; }
        case "check_slot_ip": { const s = slots.find((x) => x.id === a.slotId); if (s) s.egress = { exitIp: "84.17.46.12", country: s.countryCode, city: "City", org: "Surfshark", latencyMs: 55, leakStatus: "safe", checkedAtEpochS: 2, errorMessage: "" }; break; }
        default: break;
      }
      return snap();
    },
  };
})();
