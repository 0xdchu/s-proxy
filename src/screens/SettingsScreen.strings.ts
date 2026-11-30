import type { AppLanguage } from "../types";

// Text that does not exist in the shared dictionary (strings.ts). Everything else reuses `t.settings.*`.
export const SETTINGS_STRINGS: Record<AppLanguage, {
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
  languageTitle: string;
  languageDesc: string;
  wireproxyTitle: string;
  wireproxyDesc: string;
  wireproxyAuto: string;
  wireproxyDone: string;
  unsaved: string;
  allSaved: string;
  nothingToSave: string;
  openLinkFailed: string;
}> = {
  vi: {
    vpnTitle: "Kết nối VPN (WireGuard)",
    vpnDesc: "Khóa và địa chỉ đường hầm dùng để tạo các proxy WireGuard độc lập.",
    wgAddressHint: "Địa chỉ trong tệp .conf của Surfshark, dạng 10.14.0.2/16.",
    wgDnsHint: "DNS của đường hầm: mọi truy vấn tên miền đi qua đây, không qua DNS của máy.",
    importTitle: "Nhập nhanh từ tệp .conf",
    importEmpty: "Vui lòng dán nội dung file .conf",
    importDone: "Đã nhập cấu hình .conf thành công!",
    importUploadFailed: "Không đọc được tệp đã chọn",
    browserTitle: "Trình duyệt antidetect",
    browserDesc: "Chọn phần mềm bạn gán proxy vào. Chỉ hiện các trường của lựa chọn này.",
    providerLabel: "Nhà cung cấp đang dùng",
    manualNote: "Chế độ thủ công không cần API hay token: danh sách profile nằm trong ứng dụng và bạn tự dán proxy vào trình duyệt.",
    adspowerKeyHint: "Để trống nếu AdsPower không bật xác thực API. Giá trị đã lưu được giữ nguyên khi để trống.",
    networkTitle: "Mạng",
    networkDesc: "Cổng cấp cho proxy mới và phạm vi truy cập.",
    basePortHint: "Slot mới nhận cổng liên tiếp bắt đầu từ số này (1024-65000).",
    languageTitle: "Ngôn ngữ",
    languageDesc: "Ngôn ngữ giao diện của ứng dụng.",
    wireproxyTitle: "wireproxy",
    wireproxyDesc: "Chương trình chạy WireGuard ở chế độ userspace cho từng proxy.",
    wireproxyAuto: "Tự tìm trong PATH hoặc AppData",
    wireproxyDone: "Đã tải và cài đặt wireproxy thành công!",
    unsaved: "Chưa lưu",
    allSaved: "Mọi thay đổi đã được lưu",
    nothingToSave: "Chưa có thay đổi nào để lưu",
    openLinkFailed: "Không mở được trang web",
  },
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
    languageTitle: "Language",
    languageDesc: "The language of the app interface.",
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
