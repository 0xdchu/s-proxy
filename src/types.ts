/** The IPC contract (Rust enum) still knows "vi"; the UI ships English only (owner decision 2026-11-30). */
export type AppLanguage = "vi" | "en";
/** Languages the UI has a dictionary for. Add "vi" here (and its strings) when it is needed again. */
export type UiLanguage = "en";
export type SlotMode = "adapter_bridge" | "userspace_wg";
export type SlotRuntimeStatus = "stopped" | "running" | "kill_switch" | "error";
export type LeakStatus = "unchecked" | "safe" | "leak_blocked" | "error";
export type AdapterKind = "surfshark" | "other_vpn" | "primary_isp";
export type LocationType = "generic" | "static";
export type VpnProvider = "surfshark" | "nordvpn" | "mullvad" | "protonvpn" | "custom";

export interface ProviderView {
  provider: VpnProvider;
  displayName: string;
  hasPrivateKey: boolean;
  privateKeyMasked: string;
  address: string;
  dns: string;
  hasApiToken: boolean;
  apiTokenMasked: string;
  serverCount: number;
  isReady: boolean;
}

export interface SaveProviderPayload {
  provider: VpnProvider;
  privateKey: string | null;
  address: string;
  dns: string;
  apiToken: string | null;
}

export interface EgressCheckResult {
  exitIp: string;
  country: string;
  city: string;
  org: string;
  latencyMs: number;
  leakStatus: LeakStatus;
  checkedAtEpochS: number;
  errorMessage: string;
}

export interface DetectedAdapter {
  name: string;
  description: string;
  ifIndex: number;
  ipv4: string;
  statusUp: boolean;
  isDefaultRoute: boolean;
  kind: AdapterKind;
}

export interface SurfsharkLocation {
  id: string;
  provider: VpnProvider;
  country: string;
  countryCode: string;
  location: string;
  region: string;
  load: number;
  connectionName: string;
  pubKey: string;
  locationType: LocationType;
  tzGroup: string;
  utcOffset: string;
  ianaTimezone: string;
}

export type BrowserProvider = "gologin" | "adspower" | "manual";

export interface BrowserProfileSummary {
  id: string;
  name: string;
  os: string;
  proxyMode: string;
  proxyHost: string;
  proxyPort: number;
}

export interface SettingsView {
  hasWgPrivateKey: boolean;
  wgPrivateKeyMasked: string;
  wgAddress: string;
  wgDns: string;
  hasGologinToken: boolean;
  gologinTokenMasked: string;
  browserProvider: BrowserProvider;
  adspowerApiBase: string;
  hasAdspowerApiKey: boolean;
  adspowerApiKeyMasked: string;
  basePort: number;
  allowLan: boolean;
  language: AppLanguage;
  wireproxyPath: string;
  wireproxyReady: boolean;
  killSwitchEnabled: boolean;
  dnsLeakProtection: boolean;
  ipv6LeakBlock: boolean;
  ispIpGuard: boolean;
  autoVerifyIp: boolean;
}

export interface SettingsUpdatePayload {
  wgPrivateKey: string | null;
  wgAddress: string;
  wgDns: string;
  gologinToken: string | null;
  browserProvider: BrowserProvider;
  adspowerApiBase: string;
  adspowerApiKey: string | null;
  basePort: number;
  allowLan: boolean;
  language: AppLanguage;
  wireproxyPath: string;
  killSwitchEnabled: boolean;
  dnsLeakProtection: boolean;
  ipv6LeakBlock: boolean;
  ispIpGuard: boolean;
  autoVerifyIp: boolean;
}

export interface ProxySlotView {
  id: string;
  name: string;
  port: number;
  listenHost: string;
  socks5Uri: string;
  httpUri: string;
  mode: SlotMode;
  provider: VpnProvider;
  locationId: string;
  countryCode: string;
  locationLabel: string;
  connectionName: string;
  tzGroup: string;
  utcOffset: string;
  ianaTimezone: string;
  adapterHint: string;
  boundAdapterName: string;
  boundAdapterIp: string;
  status: SlotRuntimeStatus;
  statusDetail: string;
  activeConnections: number;
  bytesTransferred: number;
  egress: EgressCheckResult | null;
  linkedProfileId: string;
  linkedProfileName: string;
  autoStart: boolean;
}

// ---- Profile-first flow (mirrors src-tauri/src/profile_flow.rs + profile_runtime.rs) ----

export type RunState = "off" | "preparing" | "on" | "error";
export type FlowStep =
  | "preflight"
  | "tunnel"
  | "verify_ip"
  | "assign_proxy"
  | "open_profile"
  | "close_profile"
  | "stop_tunnel";
export type FlowErrorKind =
  | "no_country"
  | "provider_unreachable"
  | "tunnel_failed"
  | "ip_leak"
  | "ip_unverifiable"
  | "assign_failed"
  | "open_failed"
  | "close_failed"
  | "busy"
  | "cancelled"
  | "proxy_not_used"
  | "internal";
export type LinkState = "idle" | "ok" | "error";
export type ProtectionLevel = "protected" | "unverified" | "unsafe" | "idle";

export interface FlowError {
  step: FlowStep;
  kind: FlowErrorKind;
  /** Technical detail in English; show only as a tooltip. */
  detail: string;
}

export interface EgressInfo {
  exitIp: string;
  country: string;
  city: string;
  latencyMs: number;
  /** false when the host ISP IP could not be measured. */
  ispKnown: boolean;
}

export interface ProfileCardView {
  provider: BrowserProvider;
  id: string;
  name: string;
  /** Upper-case ISO code of the chosen country, "" when none chosen yet. */
  countryCode: string;
  serverLabel: string;
  /** e.g. "socks5://127.0.0.1:10801"; "" until the profile has a slot. */
  proxyUri: string;
  port: number;
  state: RunState;
  step: FlowStep | null;
  /** 1-based; 0 when there is no step. */
  stepIndex: number;
  stepTotal: number;
  exit: EgressInfo | null;
  error: FlowError | null;
  canOpenAuto: boolean;
  opened: boolean;
  /** Evidence the browser talks to this tunnel. Only for an On profile s-proxy cannot open (Manual, GoLogin). */
  traffic: TrafficView | null;
}

export type TrafficLevel = "waiting" | "seen" | "silent";

export interface TrafficView {
  level: TrafficLevel;
  /** Connections accepted on this proxy port since the profile was turned on (s-proxy's own checks
   * excluded). Any local program counts: a hint, not proof about the browser. */
  connections: number;
  onForSecs: number;
}

export interface CountryOption {
  code: string;
  name: string;
  serverCount: number;
  bestLoad: number;
}

export interface BrowserLinkView {
  provider: BrowserProvider;
  state: LinkState;
  message: string;
}

export interface SetupStatus {
  browser: BrowserLinkView;
  wgKey: boolean;
  wireproxy: boolean;
  ready: boolean;
}

export interface ProtectionView {
  level: ProtectionLevel;
  /** "isp_ip_unknown" for unverified; a technical sentence for unsafe. */
  reason: string;
  activeCount: number;
}

export interface HubSnapshot {
  hostIspIp: string | null;
  surfsharkAdapter: DetectedAdapter | null;
  adapters: DetectedAdapter[];
  slots: ProxySlotView[];
  locationsCount: number;
  locations: SurfsharkLocation[];
  providers: ProviderView[];
  browserProfiles: BrowserProfileSummary[];
  settings: SettingsView;
  profiles: ProfileCardView[];
  countries: CountryOption[];
  setup: SetupStatus;
  protection: ProtectionView;
}

export interface CreateSlotPayload {
  name: string;
  port: number | null;
  mode: SlotMode;
  locationId: string | null;
  adapterHint: string | null;
  autoStart: boolean;
}

// ---- firewall guard (macOS: is the LuLu hard block in force?) ----
export type GuardLevel = "active" | "problem" | "unknown" | "not_configured" | "not_installed" | "not_applicable";
export type GuardProblem =
  | "extension_not_running"
  | "lulu_disabled"
  | "filter_not_enabled"
  | "allow_list_active"
  | "block_rule_disabled"
  | "block_rule_temporary"
  | "allow_rule_overrides"
  /** Never sent by the backend: shown instead of a quiet hint when the user relied on the block before. */
  | "block_rule_missing"
  | "lulu_missing"
  | "kernel_folder_missing";
export interface FirewallGuardView {
  level: GuardLevel;
  problems: GuardProblem[];
  /** The AdsPower kernel folder the block rule must cover; "" when not applicable. */
  kernelDir: string;
}
