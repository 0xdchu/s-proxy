import type { AppLanguage, FlowStep, FlowErrorKind } from "./types";

export interface I18nStrings {
  tabs: {
    proxyHub: string;
    statusTab: string;
    surfsharkCatalog: string;
    providersTab: string;
    gologinSync: string;
    settings: string;
    profiles: string;
    advanced: string;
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
    addSubmit: string;
    addCancel: string;
    remove: string;
    removeConfirmTitle: string;
    removeConfirmBody: string;
    removeCancel: string;
    removeTip: string;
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

export const DICTIONARY: Record<AppLanguage, I18nStrings> = {
  vi: {
    tabs: {
      proxyHub: "Proxy Hub",
      statusTab: "Trạng thái & Bảo mật",
      surfsharkCatalog: "Máy chủ VPN",
      providersTab: "Nhà cung cấp VPN",
      gologinSync: "Gán thủ công",
      settings: "Cài đặt",
      profiles: "Profile",
      advanced: "Nâng cao",
    },
    header: {
      brandSubtitle: "Cổng Proxy Lai Surfshark & GoLogin",
      ispIp: "IP Thật Máy Chủ (ISP)",
      surfsharkAdapter: "Card Mạng Surfshark",
      wireproxyCore: "Lõi Wireproxy",
      connected: "Đã kết nối",
      disconnected: "Chưa kết nối",
      ready: "Sẵn sàng",
      missing: "Chưa có",
    },
    hub: {
      addAdapterSlot: "+ Thêm Slot Adapter Bridge",
      addMultiVpnSlot: "+ Thêm Slot Multi-VPN",
      startAll: "▶ Bật tất cả",
      stopAll: "■ Dừng tất cả",
      checkAllIps: "⟳ Kiểm tra tất cả IP",
      copyAllSocks5: "⎘ Chép toàn bộ SOCKS5",
      copiedAll: "Đã chép toàn bộ danh sách proxy!",
      refreshSystem: "Làm mới Hệ thống",
      emptySlots: "Chưa có slot proxy nào. Hãy tạo slot mới ở trên hoặc chọn máy chủ từ tab Surfshark.",
      slotsTitle: "Danh sách Proxy Slot đang hoạt động",
      colSlotName: "Tên Slot",
      colMode: "Chế độ",
      colEndpoint: "Cổng nội bộ (127.0.0.1:port)",
      colStatus: "Trạng thái",
      colEgress: "IP Egress / Độ trễ",
      colGoLogin: "Profile trình duyệt",
      colActions: "Thao tác",
      copySocks5: "Chép SOCKS5",
      copyHttp: "Chép HTTP",
      copied: "Đã chép!",
      checkIp: "Kiểm tra IP",
      checking: "Đang kiểm...",
      start: "Khởi động",
      stop: "Dừng",
      delete: "Xóa",
      cancel: "Hủy",
      forceSwitch: "Vẫn đổi",
      serverLabel: "Máy chủ",
      sync: "Gán Profile",
      selectProfilePrompt: "-- Chọn Profile --",
      adapterDiagnostics: "Chẩn đoán Card Mạng Hệ thống (Fail-Closed Chống Rò Rỉ)",
      adapterDiagnosticsDesc: "S-proxy isolates egress via IP_UNICAST_IF / IP_BOUND_IF and strictly refuses fallback to host ISP Wi-Fi/Ethernet.",
      colAdapterName: "Tên Card",
      colAdapterDesc: "Mô tả phần cứng / Virtual NIC",
      colAdapterIp: "IPv4",
      colAdapterStatus: "Trạng thái",
      colAdapterKind: "Phân loại",
      kindSurfshark: "Surfshark (VPN)",
      kindOtherVpn: "VPN khác / NetBird",
      kindPrimaryIsp: "Primary ISP (Bảo vệ chống rò rỉ)",
      modalCreateTitle: "Tạo Slot Adapter Bridge Mới",
      modalCreateMultiTitle: "Tạo Slot Multi-VPN (WireGuard Độc lập)",
      selectServerLabel: "Chọn Máy chủ Chất lượng cao (Cùng & Cận múi giờ UTC+7)",
      slotNameLabel: "Tên Slot",
      slotPortLabel: "Cổng lắng nghe (Port)",
      slotPortHint: "Để trống để tự động lấy cổng khả dụng tiếp theo",
      adapterHintLabel: "Chỉ định Card Mạng (Tùy chọn)",
      adapterHintPlaceholder: "Để trống để tự nhận diện Card Surfshark đang kết nối",
      autoStartLabel: "Tự động khởi động slot ngay sau khi tạo",
      createBtn: "Tạo Slot",
      cancelBtn: "Hủy",
    },
    catalog: {
      searchPlaceholder: "Tìm theo quốc gia, thành phố, tên server...",
      filterAll: "Tất cả máy chủ",
      filterGeneric: "Tiêu chuẩn (Generic)",
      filterStatic: "IP Cố định (Static)",
      colCountry: "Quốc gia",
      colCity: "Thành phố / Vị trí",
      colType: "Loại",
      colLoad: "Tải máy chủ",
      colServer: "Máy chủ WireGuard",
      colAction: "Thao tác",
      createAndStart: "+ Tạo & Bật Proxy",
      serverCount: "Ưu tiên {count} máy chủ chất lượng cao (UTC+7 / Châu Á)",
      noServersMatch: "Không tìm thấy máy chủ nào khớp với điều kiện tìm kiếm.",
      genericType: "Tiêu chuẩn",
      staticType: "IP Cố định",
      recommendedTitle: "Gợi ý tối ưu (Cùng múi giờ & Tuyến cáp biển nhanh nhất)",
      fastestLocation: "Tuyến quốc tế tải thấp nhất (UTC+8 Hub)",
      nearestCountry: "Cùng múi giờ chuẩn nhất (UTC+7)",
      allLocations: "Danh sách Máy chủ Chất lượng cao (Cùng & Cận múi giờ UTC+7..+9)",
    },
    gologin: {
      title: "Đồng bộ Profile Trình duyệt Antidetect",
      fetchProfiles: "Tải danh sách Profile",
      fetching: "Đang tải...",
      fetchHint: "Chọn nhà cung cấp và nhập thông tin kết nối (GoLogin token hoặc AdsPower Local API) trong Cài đặt trước khi tải.",
      colProfileName: "Tên Profile",
      colProfileId: "Mã Profile",
      colProfileOs: "HĐH",
      colCurrentProxy: "Proxy Hiện Tại",
      colAssignSlot: "Gán Slot Proxy s-proxy",
      colAction: "Hành động",
      assignBtn: "Gán vào Profile",
      selectSlotPrompt: "-- Chọn Proxy Slot --",
      proxyModeSocks5: "SOCKS5",
      proxyModeHttp: "HTTP",
      noProfiles: "Chưa có danh sách profile. Bấm 'Tải danh sách Profile' để nạp.",
      directNoProxy: "Không có proxy (Trực tiếp)",
      statusIdle: "Chưa kết nối. Bấm 'Kết nối' để tải danh sách profile.",
      statusConnecting: "Đang kết nối {provider}...",
      statusConnected: "Đã kết nối {provider} — {n} profile",
      statusFailed: "Chưa kết nối được {provider}",
      connectBtn: "Kết nối",
      retryBtn: "Thử lại",
      stepsTitle: "Cách dùng (3 bước)",
      stepAds1: "Mở app AdsPower trên máy này, đăng nhập và bật Local API (Cài đặt AdsPower → API).",
      stepGologin1: "Nhập GoLogin API Token trong tab Cài đặt.",
      step2: "Bấm 'Kết nối'. Danh sách profile sẽ hiện ngay bên dưới.",
      step3: "Chọn Slot proxy cho profile rồi bấm 'Gán'. Sau đó mở profile đó trong trình duyệt antidetect.",
      linkedTo: "Đã gán",
      noSlots: "Chưa có Slot proxy. Vào tab Proxy Hub để tạo một Slot trước.",
    },
    settings: {
      title: "Cấu hình Hệ thống s-proxy",
      subtitle: "Thông tin bảo mật WireGuard, liên kết GoLogin và tham số mạng máy chủ",
      wgSection: "Cấu hình Động cơ WireGuard (Userspace)",
      wgPrivateKey: "WireGuard PrivateKey (Khóa Riêng Surfshark)",
      wgPrivateKeyPlaceholder: "Dán khóa riêng WireGuard (32 bytes base64)",
      wgPrivateKeyHint: "Lấy từ tài khoản Surfshark -> Manual Setup -> WireGuard",
      openSurfsharkKeyPage: "Lấy khóa trên Surfshark Web ↗",
      wgAddress: "Địa chỉ IP Đường hầm (Tunnel Address)",
      wgDns: "Máy chủ DNS Đường hầm",
      browserProviderSection: "Trình duyệt Antidetect",
      browserProvider: "Nhà cung cấp đang dùng",
      adspowerApiBase: "AdsPower Local API",
      adspowerApiKey: "AdsPower API Key (tùy chọn)",
      adspowerApiKeyPlaceholder: "Chỉ cần khi AdsPower bật xác thực API",
      adspowerHint: "Mở app AdsPower trên cùng máy này. Địa chỉ chỉ chấp nhận 127.0.0.1 hoặc localhost.",
      unknownProxy: "Cấu hình trong trình duyệt antidetect",
      gologinSection: "Tích hợp GoLogin",
      gologinToken: "GoLogin API Token",
      gologinTokenPlaceholder: "Dán API Token GoLogin",
      gologinTokenHint: "Lấy từ GoLogin -> Settings -> API -> Generate Token",
      networkSection: "Cổng mạng & Bảo mật truy cập",
      basePort: "Cổng khởi đầu cho Slot mới (Base Port)",
      allowLan: "Cho phép truy cập qua Mạng Cục bộ (LAN Bind 0.0.0.0)",
      allowLanDesc: "Cảnh báo: Chỉ bật khi muốn máy khác trong mạng LAN truy cập proxy.",
      language: "Ngôn ngữ hiển thị (Language)",
      wireproxySection: "Bộ thực thi Userspace WireGuard (wireproxy)",
      wireproxyPath: "Đường dẫn tệp thực thi wireproxy",
      wireproxyReady: "Đã cài đặt và sẵn sàng",
      wireproxyMissing: "Chưa phát hiện wireproxy",
      installWireproxy: "Tự động cài đặt / Tải wireproxy",
      installing: "Đang tải và cài đặt...",
      importConfSection: "Nhập nhanh từ File Cấu hình Surfshark (.conf)",
      importConfDesc: "Dán nội dung tệp .conf tải từ trang cá nhân Surfshark để tự động trích xuất PrivateKey, Address và DNS.",
      importConfPlaceholder: "[Interface]\n" + "Private" + "Key = <base64-key>\nAddress = 10.14.0.2/16\nDNS = 162.252.172.57",
      importConfBtn: "Nhập & Áp dụng .conf",
      uploadConfBtn: "Chọn file .conf từ máy...",
      saveBtn: "Lưu Cài đặt",
      saving: "Đang lưu...",
      savedSuccess: "Đã lưu cài đặt thành công!",
    },
    status: {
      running: "Đang chạy",
      stopped: "Đã dừng",
      killSwitch: "Kill-Switch (Đã chặn)",
      error: "Lỗi kết nối",
      leakSafe: "An toàn (Đã đổi IP)",
      leakBlocked: "Rò rỉ ISP (Đã ngắt)",
      leakUnchecked: "Chưa kiểm tra",
      leakError: "Kiểm tra thất bại",
      modeAdapterBridge: "Cầu nối Adapter",
      modeUserspaceWg: "WireGuard Độc lập",
    },
    statusPage: {
      title: "Trạng thái Hệ thống & Khiên Bảo vệ",
      subtitle: "Tất cả cơ chế chống rò rỉ IP/DNS được BẬT mặc định. Bạn có thể kiểm tra trực quan từng tính năng và bật/tắt ngay bên dưới.",
      allProtectionsActive: "Tất cả 6 lớp bảo vệ an toàn đang BẬT (ON)",
      allProtectionsDesc: "Mọi kết nối qua s-proxy đều được khóa cứng vào đường hầm VPN và chống rò rỉ DNS/IPv6/ISP.",
      customProtectionMode: "Một số tính năng bảo vệ đang TẮT (OFF)",
      customProtectionDesc: "Bạn đã tắt thủ công một hoặc nhiều lớp bảo vệ. Khuyến nghị bật lại để đảm bảo an toàn tuyệt đối cho GoLogin.",
      resetDefaultsBtn: "Khôi phục Mặc định An toàn (Bật tất cả)",
      refreshStatusBtn: "Làm mới Trạng thái",
      protectionsSectionTitle: "Trạng thái các Tính năng An toàn (Bật / Tắt)",
      stateOn: "ĐANG BẬT (ON)",
      stateOff: "ĐANG TẮT (OFF)",
      killSwitchTitle: "1. Khóa cứng Card VPN & Fail-Closed Kill-Switch (IP_UNICAST_IF / IP_BOUND_IF)",
      killSwitchDesc: "Buộc mọi socket đi ra qua giao diện Surfshark (Wintun / utun) hoặc đường hầm WireGuard. Ngắt kết nối ngay lập tức nếu VPN rớt, tuyệt đối không rớt về Wi-Fi/Ethernet.",
      dnsLeakTitle: "2. Chống rò rỉ DNS qua Đường hầm (Tunnel-Only DNS RFC 1035)",
      dnsLeakDesc: "Phân giải tên miền SOCKS5 (ATYP=DOMAIN) và HTTP CONNECT trực tiếp bên trong đường hầm Surfshark (162.252.172.57), không dùng DNS của nhà mạng ISP.",
      ipv6BlockTitle: "3. Chặn rò rỉ IPv6 Dual-Stack (IPv6 Leak Blocker)",
      ipv6BlockDesc: "Từ chối toàn bộ yêu cầu kết nối IPv6 (ATYP=0x04) và chỉ chọn địa chỉ IPv4 để ngăn trình duyệt rò rỉ qua IPv6 của nhà mạng.",
      ispGuardTitle: "4. Khiên đối chiếu IP Thật Nhà mạng (Real ISP IP Egress Guard)",
      ispGuardDesc: "Tự động so sánh Exit IP của từng cổng proxy với IP thật của nhà mạng (VNPT/Viettel/FPT). Cảnh báo và gắn nhãn chặn nếu phát hiện trùng IP ISP.",
      autoVerifyTitle: "5. Tự động Kiểm tra Exit IP khi Bật Slot (Auto-Verify Egress)",
      autoVerifyDesc: "Tự động kiểm tra địa chỉ IP đầu ra, vị trí quốc gia và độ trễ ngay sau khi khởi động bất kỳ Proxy Slot nào.",
      localhostOnlyTitle: "6. Cô lập Cổng Nội bộ Localhost (127.0.0.1 Isolation)",
      localhostOnlyDesc: "Chỉ cho phép ứng dụng trên chính máy tính này (GoLogin/Trình duyệt) kết nối vào cổng proxy; chặn truy cập từ các thiết bị khác trong mạng LAN.",
      subsystemSectionTitle: "Trạng thái Trực tiếp các Thành phần Lõi",
      vpnAdapterCardTitle: "Card Mạng Surfshark",
      ispGuardCardTitle: "IP Thật Máy Chủ (ISP)",
      wireguardEngineCardTitle: "Lõi Multi-VPN Wireproxy",
      proxyHubCardTitle: "Cổng Proxy Đang Chạy",
      activeSlotsCount: "{running} / {total} slot đang chạy",
      keyConfigured: "Đã nạp PrivateKey",
      keyNotSet: "Chưa nạp PrivateKey",
    },
    providersPage: {
      title: "Nhà cung cấp VPN (Multi-Provider WireGuard Hub)",
      subtitle: "Kết nối đồng thời Surfshark, NordVPN, Mullvad, ProtonVPN hoặc bất kỳ file .conf WireGuard nào để tạo cổng SOCKS5/HTTP tốc độ cao.",
      statusReady: "Sẵn sàng",
      statusMissingKey: "Chưa nạp khóa",
      serversAvailable: "{count} máy chủ",
      privateKeyLabel: "WireGuard PrivateKey (Base64)",
      privateKeyPlaceholder: "Dán khóa riêng WireGuard 44 ký tự...",
      addressLabel: "Địa chỉ IP Đường hầm (Tunnel IP)",
      dnsLabel: "Máy chủ DNS Đường hầm",
      apiTokenLabel: "Access Token / Mã Tài Khoản (Tự động lấy Key & Server)",
      apiTokenPlaceholder: "Dán Access Token từ trang tài khoản VPN...",
      saveProviderBtn: "Lưu Cấu hình",
      syncCatalogBtn: "⟳ Đồng bộ API Máy chủ & Key",
      importConfFilesBtn: "Nhập File .conf...",
      browseServersBtn: "Xem Máy chủ →",
      surfsharkDesc: "Tự động đọc 180 cụm máy chủ Surfshark toàn cầu. Dán PrivateKey hoặc chọn file .conf tải từ my.surfshark.com.",
      nordvpnDesc: "Hỗ trợ NordLynx WireGuard: Dán Access Token (từ my.nordaccount.com) rồi bấm 'Đồng bộ API' để tự lấy PrivateKey và 300+ máy chủ NordVPN.",
      mullvadDesc: "Bấm 'Đồng bộ API' để tải toàn bộ danh sách máy chủ Mullvad toàn cầu, sau đó nạp file .conf hoặc nhập PrivateKey + Tunnel IP.",
      protonvpnDesc: "Tải các file cấu hình WireGuard (.conf) từ trang quản trị ProtonVPN và bấm 'Nhập File .conf...' (hỗ trợ chọn nhiều file cùng lúc).",
      customDesc: "Tích hợp bất kỳ nhà cung cấp VPN nào khác (Windscribe, IVPN, PIA, Cloudflare WARP, VPS riêng) bằng cách nhập các file .conf chuẩn WireGuard.",
      savedToast: "Đã lưu cấu hình nhà cung cấp VPN!",
      syncedToast: "Đã đồng bộ danh sách máy chủ & khóa thành công!",
      importedToast: "Đã nhập cấu hình .conf thành công!",
    },
    profiles: {
      title: "Profile",
      pillProtectedOne: "Được bảo vệ · {n} profile đang chạy",
      pillProtectedMany: "Được bảo vệ · {n} profile đang chạy",
      pillUnverified: "Chưa xác minh được IP nhà mạng",
      pillNotProven: "Chưa xác minh được profile dùng kết nối này",
      pillUnsafe: "Không an toàn: {reason}",
      pillIdle: "Chưa bật profile nào",
      setupTitle: "Thiết lập trước khi dùng",
      setupAdsOk: "Đã kết nối {name}",
      setupAdsChecking: "Đang kiểm tra {name}...",
      setupAdsBad: "Chưa kết nối được {name}. Mở app {name}, đăng nhập và bật Local API.",
      setupAdsBadPaid:
        "Không kết nối được {name}. Mở app {name}, đăng nhập và bật Local API (chỉ có ở gói trả phí).",
      useManual: "Dùng chế độ thủ công",
      sourceLabel: "Nguồn profile",
      providerManual: "Thủ công",
      addProfile: "+ Thêm profile",
      addNameLabel: "Tên profile",
      addNamePlaceholder: "Tên profile",
      addSubmit: "Thêm",
      addCancel: "Hủy",
      remove: "Xóa",
      removeConfirmTitle: "Xóa profile {name}?",
      removeConfirmBody: "Chỉ xóa profile khỏi s-proxy. Profile trong AdsPower không bị xóa. Nhớ đổi proxy của profile đó trong AdsPower, vì cổng này có thể được dùng lại cho profile khác cùng quốc gia.",
      removeCancel: "Hủy",
      removeTip: "Xóa profile này (không xóa gì trong AdsPower)",
      copyProxy: "Chép proxy",
      copied: "Đã chép",
      copyFailed: "Không chép được. Hãy bôi đen proxy rồi chép tay.",
      pasteHint: "Dán vào AdsPower: Proxy → SOCKS5 → 127.0.0.1 → cổng {port}",
      emptyManual: "Chưa có profile nào. Bấm 'Thêm profile', nhập tên rồi chọn quốc gia.",
      footnoteManual:
        "s-proxy không kiểm soát được profile có dùng đúng proxy này hay không. Sau khi dán proxy và mở profile, vào ipinfo.io để kiểm tra IP. WebRTC: đặt Replace hoặc Disable trong AdsPower.",
      stepPrepare: "Chuẩn bị",
      retry: "Thử lại",
      setupKeyOk: "Đã có key Surfshark",
      setupKeyMissing: "Cần key WireGuard của Surfshark",
      openKeyPage: "Mở trang lấy key",
      importConf: "Nhập file .conf",
      setupWpOk: "Đã cài wireproxy",
      setupWpMissing: "Chưa cài wireproxy",
      installWp: "Cài wireproxy",
      refresh: "Làm mới",
      refreshing: "Đang làm mới...",
      emptyList: "{name} chưa có profile nào. Tạo profile trong {name} rồi bấm Làm mới.",
      countryLabel: "Quốc gia cho profile {name}",
      countryPlaceholder: "Chọn quốc gia...",
      countryLockedTip: "Tắt profile để đổi quốc gia",
      stateOff: "Tắt",
      stepLine: "Bước {i}/{n} · {step}",
      closing: "Đang tắt...",
      stateOn: "Đang bật",
      ispUnknown: "chưa xác minh được IP nhà mạng",
      openManually: "Hãy mở profile trong trình duyệt antidetect",
      start: "Bật",
      stop: "Tắt",
      cancel: "Hủy",
      dismiss: "Tắt",
      needCountryTip: "Chọn quốc gia trước",
      needSetupTip: "Hoàn tất phần thiết lập phía trên trước",
      progressLabel: "Tiến độ",
      footnote:
        "Mẹo: trong {name}, đặt WebRTC của profile ở chế độ Replace hoặc Disable. s-proxy chỉ bảo đảm đường proxy, không kiểm soát WebRTC trong trình duyệt. Nếu profile đang mở sẵn trong {name}, bấm Bật sẽ đóng nó rồi mở lại.",
      steps: {
        preflight: "Kiểm tra {name}",
        tunnel: "Dựng kết nối",
        verify_ip: "Kiểm tra IP",
        assign_proxy: "Gán proxy",
        open_profile: "Mở profile",
        close_profile: "Đóng profile",
        stop_tunnel: "Tắt kết nối",
      },
      errors: {
        provider_unreachable: {
          message: "Không kết nối được {name}.",
          hint: "Mở app {name}, đăng nhập và bật Local API (chỉ có ở gói trả phí) rồi thử lại, hoặc dùng chế độ thủ công.",
        },
        tunnel_failed: {
          message: "Không dựng được kết nối tới máy chủ.",
          hint: "Kiểm tra mạng, hoặc thử quốc gia khác.",
        },
        ip_leak: {
          message: "IP ra mạng trùng IP nhà mạng.",
          hint: "Profile chưa được mở. Thử lại hoặc chọn quốc gia khác.",
        },
        ip_unverifiable: {
          message: "Không đọc được IP ra mạng.",
          hint: "Kiểm tra mạng rồi thử lại. Profile chưa được mở.",
        },
        assign_failed: {
          message: "{name} không nhận proxy.",
          hint: "Kiểm tra Local API / API key của {name} rồi thử lại.",
        },
        open_failed: {
          message: "{name} không mở được profile.",
          hint: "Thử lại. Nếu vẫn lỗi, mở {name} để kiểm tra.",
        },
        proxy_not_used: {
          message: "Profile đã mở nhưng không đi qua kết nối này.",
          hint: "Trong {name}, bỏ proxy đã lưu riêng của profile rồi thử lại. Profile đã được đóng.",
        },
        close_failed: {
          message: "Không đóng được profile.",
          hint: "Hãy đóng profile trong {name}. Kết nối đã được tắt.",
        },
        no_country: { message: "Chưa chọn quốc gia.", hint: "Chọn quốc gia rồi bấm Bật." },
        busy: { message: "Profile đang chạy.", hint: "" },
        internal: { message: "Lỗi nội bộ.", hint: "Thử lại." },
      },
    },
  },
  en: {
    tabs: {
      proxyHub: "Proxy Hub",
      statusTab: "Status & Security",
      surfsharkCatalog: "VPN Locations",
      providersTab: "VPN Providers",
      gologinSync: "Manual assign",
      settings: "Settings",
      profiles: "Profile",
      advanced: "Advanced",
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
      addNamePlaceholder: "Profile name",
      addSubmit: "Add",
      addCancel: "Cancel",
      remove: "Delete",
      removeConfirmTitle: "Delete profile {name}?",
      removeConfirmBody: "This only removes the profile from s-proxy. The profile in AdsPower is not deleted. Remember to change that profile's proxy in AdsPower: this port may be reused by another profile of the same country.",
      removeCancel: "Cancel",
      removeTip: "Delete this profile (nothing is deleted in AdsPower)",
      copyProxy: "Copy proxy",
      copied: "Copied",
      copyFailed: "Couldn't copy. Select the proxy text and copy it by hand.",
      pasteHint: "Paste into AdsPower: Proxy → SOCKS5 → 127.0.0.1 → port {port}",
      emptyManual: "No profiles yet. Press 'Add profile', type a name and choose a country.",
      footnoteManual:
        "s-proxy can't tell whether the profile really uses this proxy. After pasting the proxy and opening the profile, check the IP at ipinfo.io. WebRTC: set it to Replace or Disable in AdsPower.",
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
        "Tip: in {name}, set the profile's WebRTC to Replace or Disable. s-proxy only secures the proxy path; it does not control WebRTC inside the browser. If the profile is already open in {name}, pressing On closes it and reopens it.",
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
