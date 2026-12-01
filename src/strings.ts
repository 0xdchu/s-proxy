import type { UiLanguage, FlowStep, FlowErrorKind } from "./types";

type GuardProblemKey =
  | "extension_not_running"
  | "lulu_disabled"
  | "filter_not_enabled"
  | "allow_list_active"
  | "block_rule_disabled"
  | "block_rule_temporary"
  | "allow_rule_overrides"
  | "block_rule_missing"
  | "lulu_missing"
  | "kernel_folder_missing";

export interface I18nStrings {
  tabs: {
    proxyHub: string;
    statusTab: string;
    surfsharkCatalog: string;
    providersTab: string;
    gologinSync: string;
    settings: string;
    profiles: string;
  };
  firewall: {
    problemTitle: string;
    problemIntro: string;
    problems: Record<GuardProblemKey, string>;
    howToFix: string;
    checkAgain: string;
    checking: string;
    active: string;
    unknown: string;
    notInstalled: string;
    notConfigured: string;
    learnMore: string;
    dismiss: string;
  };
  /** Short labels for the left rail (the rail is 76 px wide). */
  rail: {
    profiles: string;
    proxies: string;
    security: string;
    locations: string;
    providers: string;
    sync: string;
    settings: string;
    mainGroup: string;
    setupGroup: string;
  };
  header: {
    brandSubtitle: string;
    ispIp: string;
    surfsharkAdapter: string;
    wireproxyCore: string;
    connected: string;
    disconnected: string;
    ready: string;
    missing: string;
  };
  hub: {
    addAdapterSlot: string;
    addMultiVpnSlot: string;
    startAll: string;
    stopAll: string;
    checkAllIps: string;
    copyAllSocks5: string;
    copiedAll: string;
    refreshSystem: string;
    emptySlots: string;
    slotsTitle: string;
    colSlotName: string;
    colMode: string;
    colEndpoint: string;
    colStatus: string;
    colEgress: string;
    colGoLogin: string;
    colActions: string;
    copySocks5: string;
    copyHttp: string;
    copied: string;
    checkIp: string;
    checking: string;
    start: string;
    stop: string;
    delete: string;
    cancel: string;
    forceSwitch: string;
    serverLabel: string;
    sync: string;
    selectProfilePrompt: string;
    adapterDiagnostics: string;
    adapterDiagnosticsDesc: string;
    colAdapterName: string;
    colAdapterDesc: string;
    colAdapterIp: string;
    colAdapterStatus: string;
    colAdapterKind: string;
    kindSurfshark: string;
    kindOtherVpn: string;
    kindPrimaryIsp: string;
    modalCreateTitle: string;
    modalCreateMultiTitle: string;
    selectServerLabel: string;
    slotNameLabel: string;
    slotPortLabel: string;
    slotPortHint: string;
    adapterHintLabel: string;
    adapterHintPlaceholder: string;
    autoStartLabel: string;
    createBtn: string;
    cancelBtn: string;
  };
  catalog: {
    searchPlaceholder: string;
    filterAll: string;
    filterGeneric: string;
    filterStatic: string;
    colCountry: string;
    colCity: string;
    colType: string;
    colLoad: string;
    colServer: string;
    colAction: string;
    createAndStart: string;
    serverCount: string;
    noServersMatch: string;
    genericType: string;
    staticType: string;
    recommendedTitle: string;
    fastestLocation: string;
    nearestCountry: string;
    allLocations: string;
  };
  gologin: {
    title: string;
    fetchProfiles: string;
    fetching: string;
    fetchHint: string;
    colProfileName: string;
    colProfileId: string;
    colProfileOs: string;
    colCurrentProxy: string;
    colAssignSlot: string;
    colAction: string;
    assignBtn: string;
    selectSlotPrompt: string;
    proxyModeSocks5: string;
    proxyModeHttp: string;
    noProfiles: string;
    directNoProxy: string;
    statusIdle: string;
    statusConnecting: string;
    statusConnected: string;
    statusFailed: string;
    connectBtn: string;
    retryBtn: string;
    stepsTitle: string;
    stepAds1: string;
    stepGologin1: string;
    step2: string;
    step3: string;
    linkedTo: string;
    noSlots: string;
  };
  settings: {
    title: string;
    subtitle: string;
    wgSection: string;
    wgPrivateKey: string;
    wgPrivateKeyPlaceholder: string;
    wgPrivateKeyHint: string;
    openSurfsharkKeyPage: string;
    wgAddress: string;
    wgDns: string;
    browserProviderSection: string;
    browserProvider: string;
    adspowerApiBase: string;
    adspowerApiKey: string;
    adspowerApiKeyPlaceholder: string;
    adspowerHint: string;
    unknownProxy: string;
    gologinSection: string;
    gologinToken: string;
    gologinTokenPlaceholder: string;
    gologinTokenHint: string;
    networkSection: string;
    basePort: string;
    allowLan: string;
    allowLanDesc: string;
    language: string;
    wireproxySection: string;
    wireproxyPath: string;
    wireproxyReady: string;
    wireproxyMissing: string;
    installWireproxy: string;
    installing: string;
    importConfSection: string;
    importConfDesc: string;
    importConfPlaceholder: string;
    importConfBtn: string;
    uploadConfBtn: string;
    saveBtn: string;
    saving: string;
    savedSuccess: string;
  };
  status: {
    running: string;
    stopped: string;
    killSwitch: string;
    error: string;
    leakSafe: string;
    leakBlocked: string;
    leakUnchecked: string;
    leakError: string;
    modeAdapterBridge: string;
    modeUserspaceWg: string;
  };
  statusPage: {
    title: string;
    subtitle: string;
    allProtectionsActive: string;
    allProtectionsDesc: string;
    customProtectionMode: string;
    customProtectionDesc: string;
    resetDefaultsBtn: string;
    refreshStatusBtn: string;
    protectionsSectionTitle: string;
    stateOn: string;
    stateOff: string;
    killSwitchTitle: string;
    killSwitchDesc: string;
    dnsLeakTitle: string;
    dnsLeakDesc: string;
    ipv6BlockTitle: string;
    ipv6BlockDesc: string;
    ispGuardTitle: string;
    ispGuardDesc: string;
    autoVerifyTitle: string;
    autoVerifyDesc: string;
    localhostOnlyTitle: string;
    localhostOnlyDesc: string;
    subsystemSectionTitle: string;
    vpnAdapterCardTitle: string;
    ispGuardCardTitle: string;
    wireguardEngineCardTitle: string;
    proxyHubCardTitle: string;
    activeSlotsCount: string;
    keyConfigured: string;
    keyNotSet: string;
  };
  providersPage: {
    title: string;
    subtitle: string;
    statusReady: string;
    statusMissingKey: string;
    serversAvailable: string;
    privateKeyLabel: string;
    privateKeyPlaceholder: string;
    addressLabel: string;
    dnsLabel: string;
    apiTokenLabel: string;
    apiTokenPlaceholder: string;
    saveProviderBtn: string;
    syncCatalogBtn: string;
    importConfFilesBtn: string;
    browseServersBtn: string;
    surfsharkDesc: string;
    nordvpnDesc: string;
    mullvadDesc: string;
    protonvpnDesc: string;
    customDesc: string;
    savedToast: string;
    syncedToast: string;
    importedToast: string;
  };
  profiles: {
    title: string;
    pillProtectedOne: string;
    pillProtectedMany: string;
    pillUnverified: string;
    pillNotProven: string;
    pillUnsafe: string;
    pillIdle: string;
    setupTitle: string;
    setupAdsOk: string;
    setupAdsChecking: string;
    setupAdsBad: string;
    setupAdsBadPaid: string;
    useManual: string;
    sourceLabel: string;
    providerManual: string;
    addProfile: string;
    addNameLabel: string;
    addNamePlaceholder: string;
    addNameNeedsCountry: string;
    addCountryLabel: string;
    suggestLabel: string;
    suggestShuffle: string;
    addSubmit: string;
    addCancel: string;
    remove: string;
    removeConfirmTitle: string;
    removeConfirmBody: string;
    removeCancel: string;
    removeTip: string;
    trafficWaiting: string;
    trafficSeen: string;
    trafficSilent: string;
    trafficTip: string;
    connectionOne: string;
    connectionMany: string;
    copyProxy: string;
    copied: string;
    copyFailed: string;
    pasteHint: string;
    emptyManual: string;
    footnoteManual: string;
    stepPrepare: string;
    retry: string;
    setupKeyOk: string;
    setupKeyMissing: string;
    openKeyPage: string;
    importConf: string;
    setupWpOk: string;
    setupWpMissing: string;
    installWp: string;
    refresh: string;
    refreshing: string;
    emptyList: string;
    countryLabel: string;
    countryPlaceholder: string;
    countryLockedTip: string;
    stateOff: string;
    stepLine: string;
    closing: string;
    stateOn: string;
    ispUnknown: string;
    openManually: string;
    start: string;
    stop: string;
    cancel: string;
    dismiss: string;
    needCountryTip: string;
    needSetupTip: string;
    progressLabel: string;
    footnote: string;
    steps: Record<FlowStep, string>;
    errors: Record<Exclude<FlowErrorKind, "cancelled">, { message: string; hint: string }>;
  };
}

export const DICTIONARY: Record<UiLanguage, I18nStrings> = {
  en: {
    tabs: {
      proxyHub: "Proxy Hub",
      statusTab: "Status & Security",
      surfsharkCatalog: "VPN Locations",
      providersTab: "VPN Providers",
      gologinSync: "Manual assign",
      settings: "Settings",
      profiles: "Profile",
    },
    firewall: {
      problemTitle: "The firewall block is not in force",
      problemIntro: "While this is wrong, a profile with a wrong or missing proxy setting may reach the internet with your real IP.",
      problems: {
        extension_not_running: "LuLu's firewall is not running (its system extension is stopped). Open LuLu and approve the extension in System Settings.",
        lulu_disabled: "LuLu is switched off. Turn it on from its menu bar icon.",
        filter_not_enabled:
          "macOS has not approved LuLu's network filter. Allow \"filter network content\" (System Settings, Network Extensions), or quit and reopen LuLu to see the prompt again.",
        allow_list_active: "LuLu's allow list is on: anything on it bypasses every rule, including the block. Turn it off in LuLu's settings.",
        block_rule_disabled: "The block rule for the AdsPower browser folder is switched off in LuLu.",
        block_rule_temporary: "The block rule for the AdsPower browser folder is temporary and will expire. Add it again as permanent.",
        allow_rule_overrides:
          "An Allow rule that can apply to the AdsPower browser overrides the block: one for a program inside its folder or stored under its name, a parent folder, a global rule with a specific address or port, or any \"process + kids\" rule. Delete it in LuLu, Rules.",
        block_rule_missing: "The block rule for the AdsPower browser folder is gone from LuLu. Add it again as the guide shows.",
        lulu_missing: "LuLu was in use here before but is not installed any more. Without it nothing blocks the AdsPower browser from the internet.",
        kernel_folder_missing: "The AdsPower browser folder was not found any more (AdsPower moved or removed). A block rule on the old folder no longer covers the new one.",
      },
      howToFix: "How to fix",
      checkAgain: "Check again",
      checking: "Checking...",
      active:
        "Firewall guard on: LuLu's block rule covers the AdsPower browser folder and nothing in the LuLu settings this check can read overrides it. It reads settings, it is not a live test, and LuLu's DNS allowance (on by default) is not covered.",
      unknown:
        "The firewall guard could not be verified (a LuLu or macOS file could not be read, or the AdsPower folder was not found). Test with a profile that has no proxy: it must not load pages.",
      notInstalled:
        "Optional: a firewall such as LuLu can stop the AdsPower browser from reaching the internet except through s-proxy.",
      notConfigured:
        "LuLu is installed, but no block rule covers the AdsPower browser folder yet. Optional: add it so a wrong proxy setting means no connection.",
      learnMore: "Read the guide",
      dismiss: "Dismiss",
    },
    rail: {
      profiles: "Profile",
      proxies: "Proxies",
      security: "Security",
      locations: "Locations",
      providers: "Providers",
      sync: "Sync",
      settings: "Settings",
      mainGroup: "Main",
      setupGroup: "Setup",
    },
    header: {
      brandSubtitle: "Surfshark & GoLogin Hybrid Proxy Hub",
      ispIp: "Host ISP IP",
      surfsharkAdapter: "Surfshark Adapter",
      wireproxyCore: "Wireproxy Core",
      connected: "Connected",
      disconnected: "Disconnected",
      ready: "Ready",
      missing: "Missing",
    },
    hub: {
      addAdapterSlot: "+ Adapter Bridge Slot",
      addMultiVpnSlot: "+ Multi-VPN Slot",
      startAll: "▶ Start All",
      stopAll: "■ Stop All",
      checkAllIps: "⟳ Check All IPs",
      copyAllSocks5: "⎘ Copy All SOCKS5",
      copiedAll: "Copied all proxy endpoints to clipboard!",
      refreshSystem: "Refresh System",
      emptySlots: "No proxy slots configured yet. Create one above or pick a server from Surfshark tab.",
      slotsTitle: "Active Proxy Slots",
      colSlotName: "Slot Name",
      colMode: "Mode",
      colEndpoint: "Dual Endpoint (127.0.0.1:port)",
      colStatus: "Status",
      colEgress: "Exit IP / Latency",
      colGoLogin: "Browser Profile",
      colActions: "Actions",
      copySocks5: "Copy SOCKS5",
      copyHttp: "Copy HTTP",
      copied: "Copied!",
      checkIp: "Check IP",
      checking: "Checking...",
      start: "Start",
      stop: "Stop",
      delete: "Delete",
      cancel: "Cancel",
      forceSwitch: "Switch anyway",
      serverLabel: "Server",
      sync: "Assign Profile",
      selectProfilePrompt: "-- Select Profile --",
      adapterDiagnostics: "System Network Adapters (Fail-Closed Diagnostics)",
      adapterDiagnosticsDesc: "S-proxy isolates egress via IP_UNICAST_IF / IP_BOUND_IF and strictly refuses fallback to host ISP Wi-Fi/Ethernet.",
      colAdapterName: "Adapter Name",
      colAdapterDesc: "Hardware / Virtual NIC Description",
      colAdapterIp: "IPv4",
      colAdapterStatus: "Link Status",
      colAdapterKind: "Kind",
      kindSurfshark: "Surfshark (VPN)",
      kindOtherVpn: "Other VPN / NetBird",
      kindPrimaryIsp: "Primary ISP (Protected against leaks)",
      modalCreateTitle: "Create Adapter Bridge Slot",
      modalCreateMultiTitle: "Create Multi-VPN Slot (Userspace WireGuard)",
      selectServerLabel: "Select High-Quality Server (UTC+7 & Nearby APAC Hubs)",
      slotNameLabel: "Slot Name",
      slotPortLabel: "Listen Port",
      slotPortHint: "Leave blank to auto-assign the next free port",
      adapterHintLabel: "Target Adapter Hint (Optional)",
      adapterHintPlaceholder: "Leave blank to auto-detect active Surfshark VPN adapter",
      autoStartLabel: "Start proxy slot immediately after creation",
      createBtn: "Create Slot",
      cancelBtn: "Cancel",
    },
    catalog: {
      searchPlaceholder: "Search country, city, connection name...",
      filterAll: "All Server Types",
      filterGeneric: "Standard (Generic)",
      filterStatic: "Static IP",
      colCountry: "Country",
      colCity: "City / Location",
      colType: "Type",
      colLoad: "Server Load",
      colServer: "WireGuard Server",
      colAction: "Action",
      createAndStart: "+ Create & Start Proxy",
      serverCount: "Showing {count} curated high-quality servers (UTC+7 / APAC)",
      noServersMatch: "No servers match your filter criteria.",
      genericType: "Standard",
      staticType: "Static IP",
      recommendedTitle: "Recommended (Same Timezone & Fastest Cable Hubs)",
      fastestLocation: "Lowest-load APAC Cable Hub (UTC+8)",
      nearestCountry: "Best Same-Timezone Node (UTC+7)",
      allLocations: "Curated High-Quality Locations (UTC+7 to UTC+9)",
    },
    gologin: {
      title: "Antidetect Browser Profile Synchronization",
      fetchProfiles: "Fetch Profiles",
      fetching: "Fetching...",
      fetchHint: "Pick a provider and set its connection (GoLogin token or AdsPower Local API) in Settings first.",
      colProfileName: "Profile Name",
      colProfileId: "Profile ID",
      colProfileOs: "OS",
      colCurrentProxy: "Current Proxy",
      colAssignSlot: "Assign s-proxy Slot",
      colAction: "Action",
      assignBtn: "Assign to Profile",
      selectSlotPrompt: "-- Select Proxy Slot --",
      proxyModeSocks5: "SOCKS5",
      proxyModeHttp: "HTTP",
      noProfiles: "No profiles loaded. Click 'Fetch Profiles' to retrieve.",
      directNoProxy: "Direct (No Proxy)",
      statusIdle: "Not connected. Press 'Connect' to load your profiles.",
      statusConnecting: "Connecting to {provider}...",
      statusConnected: "Connected to {provider} — {n} profiles",
      statusFailed: "Could not connect to {provider}",
      connectBtn: "Connect",
      retryBtn: "Retry",
      stepsTitle: "How to use (3 steps)",
      stepAds1: "Open the AdsPower app on this machine, sign in and turn on the Local API (AdsPower Settings → API).",
      stepGologin1: "Enter your GoLogin API Token in the Settings tab.",
      step2: "Press 'Connect'. Your profiles appear right below.",
      step3: "Pick a proxy Slot for a profile and press 'Assign'. Then open that profile in your antidetect browser.",
      linkedTo: "Assigned",
      noSlots: "No proxy Slot yet. Create one in the Proxy Hub tab first.",
    },
    settings: {
      title: "s-proxy Hub Settings",
      subtitle: "WireGuard credentials, GoLogin integration, and network parameters",
      wgSection: "Userspace WireGuard Engine",
      wgPrivateKey: "Surfshark WireGuard PrivateKey",
      wgPrivateKeyPlaceholder: "Paste WireGuard private key (32 bytes base64)",
      wgPrivateKeyHint: "Obtain from Surfshark Account -> Manual Setup -> WireGuard",
      openSurfsharkKeyPage: "Get WireGuard Key on Surfshark Web ↗",
      wgAddress: "Tunnel Address",
      wgDns: "Tunnel DNS Server",
      browserProviderSection: "Antidetect Browser",
      browserProvider: "Active provider",
      adspowerApiBase: "AdsPower Local API",
      adspowerApiKey: "AdsPower API Key (optional)",
      adspowerApiKeyPlaceholder: "Only needed when AdsPower API security is on",
      adspowerHint: "Run the AdsPower app on this same machine. Only 127.0.0.1 or localhost is accepted.",
      unknownProxy: "Configured inside the antidetect browser",
      gologinSection: "GoLogin Integration",
      gologinToken: "GoLogin API Token",
      gologinTokenPlaceholder: "Paste GoLogin API Token",
      gologinTokenHint: "Obtain from GoLogin -> Settings -> API -> Generate Token",
      networkSection: "Network & Port Allocation",
      basePort: "Base Port for New Slots",
      allowLan: "Allow LAN Bind (0.0.0.0)",
      allowLanDesc: "Caution: Only enable if other devices on your LAN need to connect to these proxies.",
      language: "Interface Language",
      wireproxySection: "Userspace WireGuard Binary (wireproxy)",
      wireproxyPath: "Path to wireproxy binary",
      wireproxyReady: "Installed and ready",
      wireproxyMissing: "wireproxy binary not found",
      installWireproxy: "Auto-Install / Download wireproxy",
      installing: "Downloading and installing...",
      importConfSection: "Quick Import from Surfshark .conf File",
      importConfDesc: "Paste the content of a downloaded Surfshark WireGuard configuration file (.conf) to auto-fill PrivateKey, Address, and DNS.",
      importConfPlaceholder: "[Interface]\n" + "Private" + "Key = <base64-key>\nAddress = 10.14.0.2/16\nDNS = 162.252.172.57",
      importConfBtn: "Import & Apply .conf",
      uploadConfBtn: "Choose .conf File...",
      saveBtn: "Save Settings",
      saving: "Saving...",
      savedSuccess: "Settings saved successfully!",
    },
    status: {
      running: "Running",
      stopped: "Stopped",
      killSwitch: "Kill-Switch (Protected)",
      error: "Error",
      leakSafe: "Safe (IP Changed)",
      leakBlocked: "ISP Leak Blocked",
      leakUnchecked: "Unchecked",
      leakError: "Check Failed",
      modeAdapterBridge: "Adapter Bridge",
      modeUserspaceWg: "Userspace WG",
    },
    statusPage: {
      title: "System Status & Security Protections",
      subtitle: "All IP/DNS leak protections are ON by default. View live status below or toggle individual protections OFF/ON when needed.",
      allProtectionsActive: "All 6 Security Protections Are Active (ON)",
      allProtectionsDesc: "Every proxy slot is strictly bound to Surfshark VPN tunnels with zero fallback to host ISP Wi-Fi/Ethernet.",
      customProtectionMode: "Custom Security Mode (One or more protections OFF)",
      customProtectionDesc: "You have manually disabled one or more safety layers. Re-enable all toggles for maximum GoLogin anti-detect isolation.",
      resetDefaultsBtn: "Restore Safe Defaults (All ON)",
      refreshStatusBtn: "Refresh Status",
      protectionsSectionTitle: "Security & Leak Protection Toggles (Default: ON)",
      stateOn: "ACTIVE (ON)",
      stateOff: "DISABLED (OFF)",
      killSwitchTitle: "1. Fail-Closed Kill-Switch & Adapter Lock (IP_UNICAST_IF / IP_BOUND_IF)",
      killSwitchDesc: "Binds every outbound TCP/UDP socket directly to the Surfshark interface (Wintun / utun) or WireGuard tunnel. Drops traffic immediately if VPN disconnects—never falls back to ISP Wi-Fi/Ethernet.",
      dnsLeakTitle: "2. Tunnel-Only DNS Leak Protection (RFC 1035)",
      dnsLeakDesc: "Resolves all SOCKS5 (ATYP=DOMAIN) and HTTP CONNECT hostnames exclusively inside the VPN tunnel (162.252.172.57), preventing OS/ISP DNS leaks.",
      ipv6BlockTitle: "3. IPv6 Dual-Stack Leak Blocker",
      ipv6BlockDesc: "Rejects raw IPv6 socket requests (ATYP=0x04) and enforces IPv4-only tunnel resolution so websites cannot leak your real ISP IPv6 address.",
      ispGuardTitle: "4. Real ISP IP Egress Verification Guard",
      ispGuardDesc: "Continuously compares each slot's exit IP against your detected host ISP IP and flags any accidental ISP match as LEAK BLOCKED.",
      autoVerifyTitle: "5. Auto-Verify Exit IP on Slot Start",
      autoVerifyDesc: "Automatically probes exit IP, country, and latency through the proxy tunnel immediately after a slot starts.",
      localhostOnlyTitle: "6. Localhost-Only Socket Isolation (127.0.0.1)",
      localhostOnlyDesc: "Restricts proxy listeners strictly to 127.0.0.1 on this PC so other devices on your local network cannot use your proxy ports.",
      subsystemSectionTitle: "Live Core Subsystem Status",
      vpnAdapterCardTitle: "Surfshark Adapter",
      ispGuardCardTitle: "Host ISP IP Baseline",
      wireguardEngineCardTitle: "Wireproxy Multi-VPN",
      proxyHubCardTitle: "Active Proxy Slots",
      activeSlotsCount: "{running} / {total} slots running",
      keyConfigured: "PrivateKey Ready",
      keyNotSet: "PrivateKey Missing",
    },
    providersPage: {
      title: "VPN Providers (Multi-Provider WireGuard Hub)",
      subtitle: "Configure Surfshark, NordVPN, Mullvad, ProtonVPN, or import custom WireGuard .conf files to spawn parallel SOCKS5/HTTP proxy slots.",
      statusReady: "Ready",
      statusMissingKey: "Key Not Set",
      serversAvailable: "{count} servers",
      privateKeyLabel: "WireGuard PrivateKey (Base64)",
      privateKeyPlaceholder: "Paste 44-char base64 WireGuard PrivateKey...",
      addressLabel: "Tunnel Interface Address",
      dnsLabel: "Tunnel DNS Server",
      apiTokenLabel: "Access Token (Auto-fetch PrivateKey & Servers)",
      apiTokenPlaceholder: "Paste Access Token from provider account...",
      saveProviderBtn: "Save Provider",
      syncCatalogBtn: "⟳ Sync API & Servers",
      importConfFilesBtn: "Import .conf File(s)...",
      browseServersBtn: "Browse Servers →",
      surfsharkDesc: "Auto-loads 180 Surfshark locations worldwide. Paste your WireGuard PrivateKey or import any downloaded .conf file.",
      nordvpnDesc: "NordLynx WireGuard: Paste your NordVPN Access Token and click 'Sync API & Servers' to auto-fetch your PrivateKey and 300+ servers.",
      mullvadDesc: "Click 'Sync API & Servers' to fetch all global Mullvad WireGuard relays, then import a .conf file or enter your PrivateKey + Address.",
      protonvpnDesc: "Download WireGuard .conf files from your ProtonVPN dashboard and click 'Import .conf File(s)...' (supports selecting multiple files).",
      customDesc: "Use any WireGuard-compatible VPN (Windscribe, PIA, IVPN, Cloudflare WARP, or self-hosted VPS) by importing one or more .conf files.",
      savedToast: "Provider configuration saved!",
      syncedToast: "Provider catalog & credentials synchronized!",
      importedToast: "Imported WireGuard .conf file(s) successfully!",
    },
    profiles: {
      title: "Profile",
      pillProtectedOne: "Protected · {n} profile running",
      pillProtectedMany: "Protected · {n} profiles running",
      pillUnverified: "Host ISP IP not verified",
      pillNotProven: "Cannot confirm the profile uses this connection",
      pillUnsafe: "Not safe: {reason}",
      pillIdle: "No profile running",
      setupTitle: "Setup before you start",
      setupAdsOk: "{name} connected",
      setupAdsChecking: "Checking {name}...",
      setupAdsBad: "Can't reach {name}. Open the {name} app, sign in and turn on Local API.",
      setupAdsBadPaid:
        "Can't reach {name}. Open the {name} app, sign in and turn on Local API (paid plans only).",
      useManual: "Use manual mode",
      sourceLabel: "Profile source",
      providerManual: "Manual",
      addProfile: "+ Add profile",
      addNameLabel: "Profile name",
      addNamePlaceholder: "Type a name or pick one below",
      addNameNeedsCountry: "Choose a country first",
      addCountryLabel: "Country",
      suggestLabel: "Suggested names",
      suggestShuffle: "Show other names",
      addSubmit: "Add",
      addCancel: "Cancel",
      remove: "Delete",
      removeConfirmTitle: "Delete profile {name}?",
      removeConfirmBody: "This only removes the profile from s-proxy. The profile in AdsPower is not deleted. Remember to change that profile's proxy in AdsPower: this port may be reused by another profile of the same country.",
      removeCancel: "Cancel",
      removeTip: "Delete this profile (nothing is deleted in AdsPower)",
      trafficWaiting: "Waiting for the profile to connect through this tunnel.",
      trafficSeen: "{count} reached this proxy since turn-on. Any app can connect, so this is a hint, not proof.",
      trafficSilent: "No connection to this proxy for {secs} s. Is the profile open and set to use it?",
      trafficTip:
        "Connections accepted on this proxy's port since you turned the profile on, not counting s-proxy's own checks. They may come from any program on this Mac (AdsPower's Check proxy button counts too), and they say nothing about WebRTC, DNS or the profile's other connections.",
      connectionOne: "1 connection",
      connectionMany: "{n} connections",
      copyProxy: "Copy proxy",
      copied: "Copied",
      copyFailed: "Couldn't copy. Select the proxy text and copy it by hand.",
      pasteHint: "Paste into AdsPower: Proxy → SOCKS5 → 127.0.0.1 → port {port}",
      emptyManual: "No profiles yet. Press 'Add profile', choose a country and pick a name.",
      footnoteManual:
        "s-proxy shows whether anything connects to this proxy, but it cannot tell which program, or that the profile uses it for everything. After pasting the proxy and opening the profile, check the IP at ipinfo.io. WebRTC: set it to Replace or Disable in AdsPower.",
      stepPrepare: "Preparing",
      retry: "Try again",
      setupKeyOk: "Surfshark key found",
      setupKeyMissing: "A Surfshark WireGuard key is needed",
      openKeyPage: "Open key page",
      importConf: "Import .conf file",
      setupWpOk: "wireproxy installed",
      setupWpMissing: "wireproxy is not installed",
      installWp: "Install wireproxy",
      refresh: "Refresh",
      refreshing: "Refreshing...",
      emptyList: "{name} has no profiles yet. Create a profile in {name}, then press Refresh.",
      countryLabel: "Country for profile {name}",
      countryPlaceholder: "Choose a country...",
      countryLockedTip: "Turn the profile off to change country",
      stateOff: "Off",
      stepLine: "Step {i}/{n} · {step}",
      closing: "Turning off...",
      stateOn: "On",
      ispUnknown: "host ISP IP not verified",
      openManually: "Open the profile in your antidetect browser",
      start: "Turn on",
      stop: "Turn off",
      cancel: "Cancel",
      dismiss: "Turn off",
      needCountryTip: "Choose a country first",
      needSetupTip: "Finish the setup above first",
      progressLabel: "Progress",
      footnote:
        "Tip: in {name}, set the profile's WebRTC to Replace or Disable. s-proxy only secures the proxy path; it does not control WebRTC inside the browser. If the profile is already open in {name}, pressing Turn on closes it and reopens it.",
      steps: {
        preflight: "Checking {name}",
        tunnel: "Connecting",
        verify_ip: "Checking IP",
        assign_proxy: "Assigning proxy",
        open_profile: "Opening profile",
        close_profile: "Closing profile",
        stop_tunnel: "Turning off connection",
      },
      errors: {
        provider_unreachable: {
          message: "Can't reach {name}.",
          hint: "Open the {name} app, sign in and turn on Local API (paid plans only), then try again, or use manual mode.",
        },
        tunnel_failed: {
          message: "Couldn't connect to the server.",
          hint: "Check your network, or try another country.",
        },
        ip_leak: {
          message: "The exit IP matches your ISP's IP.",
          hint: "The profile was not opened. Try again or pick another country.",
        },
        ip_unverifiable: {
          message: "Couldn't read the exit IP.",
          hint: "Check your network and try again. The profile was not opened.",
        },
        assign_failed: {
          message: "{name} didn't accept the proxy.",
          hint: "Check {name}'s Local API / API key and try again.",
        },
        open_failed: {
          message: "{name} couldn't open the profile.",
          hint: "Try again. If it keeps failing, open {name} to check.",
        },
        proxy_not_used: {
          message: "The profile opened but is not using this connection.",
          hint: "In {name}, remove the profile's own saved proxy and try again. The profile was closed.",
        },
        close_failed: {
          message: "Couldn't close the profile.",
          hint: "Close the profile in {name}. The connection has been turned off.",
        },
        no_country: { message: "No country chosen.", hint: "Choose a country, then press Turn on." },
        busy: { message: "The profile is already running.", hint: "" },
        internal: { message: "Internal error.", hint: "Try again." },
      },
    },
  },
};
