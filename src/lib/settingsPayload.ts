import type { SettingsUpdatePayload, SettingsView } from "../types";

/**
 * Build a full SettingsUpdatePayload from the current settings view, so a partial change
 * (language, provider switch, a toggle) never resets another field. Secrets are sent as
 * `null` = "keep what is stored" (the backend ignores masked/empty values).
 */
export function settingsPayloadFrom(
  s: SettingsView,
  over: Partial<SettingsUpdatePayload> = {}
): SettingsUpdatePayload {
  return {
    wgPrivateKey: null,
    wgAddress: s.wgAddress,
    wgDns: s.wgDns,
    gologinToken: null,
    browserProvider: s.browserProvider,
    adspowerApiBase: s.adspowerApiBase,
    adspowerApiKey: null,
    basePort: s.basePort,
    allowLan: s.allowLan,
    language: "en", // UI is English-only; this also migrates an old "vi" state file
    wireproxyPath: s.wireproxyPath,
    killSwitchEnabled: s.killSwitchEnabled,
    dnsLeakProtection: s.dnsLeakProtection,
    ipv6LeakBlock: s.ipv6LeakBlock,
    ispIpGuard: s.ispIpGuard,
    autoVerifyIp: s.autoVerifyIp,
    ...over,
  };
}
