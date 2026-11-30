import type { UiLanguage } from "../types";

/** Profile screen text that the shared dictionary does not have. */
export interface ProfileStrings {
  installedToast: string;
  listLabel: string;
  proxyLabel: string;
  sourceAdsPower: string;
}

export const PROFILE_STRINGS: Record<UiLanguage, ProfileStrings> = {
  en: {
    installedToast: "wireproxy downloaded and installed!",
    listLabel: "Profiles",
    proxyLabel: "Proxy",
    sourceAdsPower: "AdsPower",
  },
};
