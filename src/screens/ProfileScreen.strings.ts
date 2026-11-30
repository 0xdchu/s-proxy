import type { UiLanguage } from "../types";

/** Profile screen text that the shared dictionary does not have. */
export interface ProfileStrings {
  installing: string;
  installedToast: string;
  installError: string;
  listLabel: string;
  proxyLabel: string;
  sourceAdsPower: string;
}

export const PROFILE_STRINGS: Record<UiLanguage, ProfileStrings> = {
  en: {
    installing: "Installing wireproxy...",
    installedToast: "wireproxy downloaded and installed!",
    installError: "Install Error",
    listLabel: "Profiles",
    proxyLabel: "Proxy",
    sourceAdsPower: "AdsPower",
  },
};
