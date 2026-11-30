import type { UiLanguage } from "../types";

// Text that does not exist in the shared dictionary (strings.ts). Everything else reuses `t.settings.*`.
export const SETTINGS_STRINGS: Record<UiLanguage, {
  vpnTitle: string;
  vpnDesc: string;
  wgAddressHint: string;
  wgDnsHint: string;
  importTitle: string;
  importEmpty: string;
  importDone: string;
  importUploadFailed: string;
  browserTitle: string;
  browserDesc: string;
  providerLabel: string;
  manualNote: string;
  adspowerKeyHint: string;
  networkTitle: string;
  networkDesc: string;
  basePortHint: string;
  wireproxyTitle: string;
  wireproxyDesc: string;
  wireproxyAuto: string;
  wireproxyDone: string;
  unsaved: string;
  allSaved: string;
  nothingToSave: string;
  openLinkFailed: string;
}> = {
  en: {
    vpnTitle: "VPN connection (WireGuard)",
    vpnDesc: "The key and tunnel address used to create the standalone WireGuard proxies.",
    wgAddressHint: "The address from your Surfshark .conf file, like 10.14.0.2/16.",
    wgDnsHint: "Tunnel DNS: every name lookup goes through here, never through the host DNS.",
    importTitle: "Quick import from a .conf file",
    importEmpty: "Please paste .conf content",
    importDone: "Imported .conf successfully!",
    importUploadFailed: "Could not read the chosen file",
    browserTitle: "Antidetect browser",
    browserDesc: "Choose the app you assign proxies to. Only that choice's fields are shown.",
    providerLabel: "Active provider",
    manualNote: "Manual mode needs no API or token: the profile list lives in this app and you paste the proxy into the browser yourself.",
    adspowerKeyHint: "Leave empty if AdsPower API security is off. A stored value is kept when this is empty.",
    networkTitle: "Network",
    networkDesc: "The port given to new proxies and who may connect.",
    basePortHint: "New slots get consecutive ports starting from this number (1024-65000).",
    wireproxyTitle: "wireproxy",
    wireproxyDesc: "The program that runs WireGuard in userspace for each proxy.",
    wireproxyAuto: "Auto-resolved in system PATH or AppData",
    wireproxyDone: "wireproxy downloaded and installed!",
    unsaved: "Unsaved",
    allSaved: "All changes saved",
    nothingToSave: "No changes to save",
    openLinkFailed: "Could not open the web page",
  },
};
