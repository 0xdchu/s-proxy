import type { AppLanguage } from "../types";

/** Profile screen text that the shared dictionary does not have. */
export interface ProfileStrings {
  installedToast: string;
  listLabel: string;
  proxyLabel: string;
  sourceAdsPower: string;
}

export const PROFILE_STRINGS: Record<AppLanguage, ProfileStrings> = {
  vi: {
    installedToast: "Đã tải và cài đặt wireproxy thành công!",
    listLabel: "Danh sách profile",
    proxyLabel: "Proxy",
    sourceAdsPower: "AdsPower",
  },
  en: {
    installedToast: "wireproxy downloaded and installed!",
    listLabel: "Profiles",
    proxyLabel: "Proxy",
    sourceAdsPower: "AdsPower",
  },
};
