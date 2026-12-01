// The ONLY place that talks to the Rust backend. Every command returns the new HubSnapshot,
// so the UI never keeps a second source of truth. Names/args mirror src-tauri/src/lib.rs.
import { invoke } from "@tauri-apps/api/core";
import { openUrl as tauriOpenUrl } from "@tauri-apps/plugin-opener";
import type {
  CreateSlotPayload,
  FirewallGuardView,
  HubSnapshot,
  SaveProviderPayload,
  SettingsUpdatePayload,
  VpnProvider,
} from "./types";

const call = (cmd: string, args?: Record<string, unknown>) => invoke<HubSnapshot>(cmd, args);

export const api = {
  getHubSnapshot: () => call("get_hub_snapshot"),
  refreshSystemState: () => call("refresh_system_state"),

  // settings & security
  saveSettings: (payload: SettingsUpdatePayload) => call("save_settings", { payload }),
  setSecurityToggle: (feature: string, enabled: boolean) => call("set_security_toggle", { feature, enabled }),
  importWgConf: (rawConf: string) => call("import_wg_conf", { rawConf }),
  installWireproxy: () => call("install_wireproxy"),

  // VPN providers & catalog
  saveProviderConfig: (payload: SaveProviderPayload) => call("save_provider_config", { payload }),
  syncProviderCatalog: (provider: VpnProvider) => call("sync_provider_catalog", { provider }),
  importProviderConf: (provider: VpnProvider, rawConf: string, label: string) =>
    call("import_provider_conf", { provider, rawConf, label }),
  deleteCustomServer: (provider: VpnProvider, locationId: string) =>
    call("delete_custom_server", { provider, locationId }),

  // slots (Advanced)
  createSlot: (payload: CreateSlotPayload) => call("create_slot", { payload }),
  switchSlotLocation: (slotId: string, locationId: string) => call("switch_slot_location", { slotId, locationId }),
  toggleSlot: (slotId: string, start: boolean) => call("toggle_slot", { slotId, start }),
  startAllSlots: () => call("start_all_slots"),
  stopAllSlots: () => call("stop_all_slots"),
  deleteSlot: (slotId: string) => call("delete_slot", { slotId }),
  checkSlotIp: (slotId: string) => call("check_slot_ip", { slotId }),

  // antidetect-browser profiles
  fetchBrowserProfiles: () => call("fetch_browser_profiles"),
  assignSlotToBrowserProfile: (slotId: string, profileId: string, proxyMode: string) =>
    call("assign_slot_to_browser_profile", { slotId, profileId, proxyMode }),
  setProfileCountry: (profileId: string, countryCode: string) =>
    call("set_profile_country", { profileId, countryCode }),
  addManualProfile: (name: string, countryCode: string) => call("add_manual_profile", { name, countryCode }),
  removeManualProfile: (profileId: string) => call("remove_manual_profile", { profileId }),
  startProfile: (profileId: string) => call("start_profile", { profileId }),
  stopProfile: (profileId: string) => call("stop_profile", { profileId }),
};

export type Api = typeof api;

/** Read-only check of the LuLu hard block (docs/firewall-lulu.md). Not part of HubSnapshot. */
export const firewallGuardStatus = () => invoke<FirewallGuardView>("firewall_guard_status");

/** Open a URL in the system browser (never inside the app webview). */
export const openExternal = (url: string): Promise<void> => tauriOpenUrl(url);
