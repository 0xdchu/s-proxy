# Plan: Luồng "Profile-first" (HOW)

Intent: `intent/2026-11-30-profile-first-flow.md` (approved). Plan này tự đủ: agent build chỉ cần đọc intent + plan.
Độ khó: **HARD** (đổi IPC contract + chuỗi fail-closed). Main (Opus 5.5) làm T3–T5 trực tiếp; `hard-reviewer` review; T1, T2, T6 giao `builder` rồi `reviewer`; T7 `transcriber`.

## 0. Quyết định kiến trúc (đọc 30 giây)

1. **Slot trở thành chi tiết nội bộ.** Một profile = một Slot `userspace_wg` (1–1). Ràng buộc profile -> quốc gia/server đã nằm sẵn trong `ProxySlotConfig` (`linked_profile_id/provider`, `country_code`, `location_id`, `connection_name`). **Không đổi schema `state.json`, không migrate.** Các Slot MY/CA/ID hiện có được tái dùng ("adopt") khi người dùng chọn đúng quốc gia đó.
2. **Một orchestrator duy nhất** (`profile_flow.rs`) sở hữu chuỗi Bật/Tắt. Nó chỉ gọi các khối đã có (`start_slot_internal`, `switch_slot_location`, check egress, `update_profile_proxy_blocking`) qua một trait `FlowEnv`, nên test được bằng môi trường giả, không cần mạng/AdsPower.
3. **Thứ tự cứng, fail-closed:** `Preflight -> Tunnel -> VerifyIp -> AssignProxy -> OpenProfile`. Profile **không bao giờ** được mở trước khi `VerifyIp` pass.
4. **Backend giữ trạng thái và tiến trình; UI chỉ render.** Lệnh `start_profile` trả về ngay (đã ở `preparing`), việc chạy nền; UI poll `get_hub_snapshot` mỗi 700 ms khi có profile đang `preparing`. Không thêm event/capability mới.
5. **UI mới tách module** (`src/profiles.ts`) thay vì phình thêm `main.ts` (hiện 4.3k dòng, `renderHubTab` fan-out 96). Màn kỹ thuật cũ giữ nguyên, chỉ chuyển vào "Nâng cao".

## 1. Luồng người dùng

### 1.1 Lần đầu (hướng dẫn 3 bước, tự bỏ qua bước đã xanh)

```mermaid
flowchart TD
  A[Mở app] --> B{AdsPower<br/>kết nối được?}
  B -- không --> B1["● Đỏ: Mở app AdsPower và bật Local API<br/>[Thử lại]"] --> B
  B -- có --> C{Có WireGuard key<br/>và wireproxy?}
  C -- thiếu key --> C1["● Đỏ: Cần key Surfshark<br/>[Mở trang Surfshark] → tải .conf → [Nhập .conf]"] --> C
  C -- thiếu wireproxy --> C2["● Đỏ: [Cài wireproxy] (một nút)"] --> C
  C -- đủ --> D["Danh sách profile AdsPower"]
  D --> E["Chọn quốc gia cho profile đầu tiên"] --> F["[Bật]"] --> G(("Profile chạy đúng IP"))
```
Người dùng hiện tại (đã có key, đã có Slot) đi thẳng vào D; hướng dẫn không hiện.

### 1.2 Hằng ngày

```mermaid
flowchart LR
  L["Danh sách profile"] --> P["Chọn quốc gia (picker)"]
  P --> T["[Bật]"]
  T --> R{"Chạy 5 bước<br/>(hiện tiến độ dưới dòng)"}
  R -- ok --> ON["● Đang bật · IP · quốc gia · [Tắt]"]
  R -- hỏng --> ER["✕ Lỗi: bước nào + 1 câu cách sửa · [Thử lại]"]
```

### 1.3 Màn hình (phác thảo; chi tiết thị giác do `impeccable` quyết ở T6)

```
 s-proxy      [● Được bảo vệ · 2 profile đang chạy]                 [Nâng cao ▾]
 ──────────────────────────────────────────────────────────────────────────────
  AdsPower ● đã kết nối · 3 profile                                  [Làm mới]

  Shop US 01   [🇺🇸 Hoa Kỳ ▾]   ● Đang bật · 84.17.46.12 · 38 ms          [ Tắt ]
  Shop MY 02   [🇲🇾 Malaysia ▾]  ◐ Bước 3/5 · Kiểm tra IP…                 [ Hủy ]
  Shop DE 03   [🇩🇪 Đức ▾]      ✕ IP trùng nhà mạng, đã thử 3 server  [Thử lại]
```
Quy tắc giao diện: mỗi dòng một hành động chính; trạng thái luôn có **chữ + màu**; câu lỗi nói "chuyện gì + làm gì", không có từ Slot/port/Adapter/Wireproxy; picker quốc gia có ô tìm, quốc gia từng dùng lên đầu; chỉ báo "Được bảo vệ / Không an toàn: <lý do>" ở đầu màn là một nguồn sự thật duy nhất (tính từ snapshot).

### 1.4 Điều hướng
Thanh bên có **chữ**: `Profile` (mặc định) và `Nâng cao`. Trong `Nâng cao`: Hub (Slot), Trạng thái & Bảo mật, Danh mục máy chủ, VPN Providers, Cài đặt. Code các màn này không đổi.

## 2. Kiến trúc

```mermaid
flowchart TB
  subgraph UI["Frontend (Vanilla TS) — chỉ render + invoke"]
    PT["profiles.ts<br/>(màn Profile + wizard + poll)"]
    MT["main.ts<br/>(nav, màn Nâng cao cũ)"]
  end
  subgraph IPC["Tauri IPC"]
    CMD["start_profile · stop_profile · set_profile_country<br/>fetch_browser_profiles · get_hub_snapshot"]
  end
  subgraph RS["Rust (src-tauri/src)"]
    PF["profile_flow.rs (MỚI)<br/>types · FlowEnv trait · run_start · run_stop<br/>chọn server · adopt slot"]
    LIB["lib.rs<br/>HubCore · RealEnv: FlowEnv · commands"]
    BP["browser_profiles.rs<br/>dispatch: list · set_proxy · open · close"]
    ADS["adspower.rs<br/>+ browser start/stop/active"]
    GL["gologin.rs<br/>(open/close: không hỗ trợ)"]
    SLOT["start_slot_internal · switch_slot_location<br/>check_slot_egress · leak guard"]
    WG["wireguard.rs + proxy_engine.rs<br/>wireproxy · SOCKS5/HTTP, DNS qua tunnel"]
  end
  EXT1[("AdsPower Local API<br/>127.0.0.1:50325")]
  EXT2[("Surfshark WireGuard servers")]
  PT --> CMD --> LIB --> PF
  MT --> CMD
  PF -. "trait FlowEnv" .-> LIB
  LIB --> SLOT --> WG --> EXT2
  LIB --> BP --> ADS --> EXT1
  BP --> GL
```

### 2.1 Mô hình dữ liệu (đổi IPC — HARD)

Rust `HubSnapshot` thêm (camelCase sang TS), các trường cũ giữ nguyên:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `profiles` | `Vec<ProfileCardView>` | Một dòng màn chính, hợp từ `browser_profiles` + Slot đã liên kết + `profile_runs` |
| `countries` | `Vec<CountryOption>` | `{code, name, serverCount, bestLoad}` từ catalog Surfshark, sắp theo tên; "đã dùng" do UI ghim lên đầu |
| `setup` | `SetupStatus` | `{adspower: {state, message}, wgKey: bool, wireproxy: bool, ready: bool}` |
| `protection` | `ProtectionView` | `{level: "protected"\|"unsafe"\|"idle", reason}` cho chỉ báo đầu màn |

`ProfileCardView`: `provider, id, name, countryCode?, serverLabel?, state: "off"|"preparing"|"on"|"error", step?: "preflight"|"tunnel"|"verify_ip"|"assign_proxy"|"open_profile"|"close_profile"|"stop_tunnel", stepIndex, stepTotal, exitIp?, exitCountry?, latencyMs?, error?: {step, message, hint}, canOpenAuto: bool` (false với provider không hỗ trợ mở, ví dụ GoLogin).

Trạng thái chạy (chỉ trong RAM, `HubCore.profile_runs: HashMap<String, ProfileRun>`; key `"{provider}:{profile_id}"`): `ProfileRun {state, step, error, exit, cancel: Arc<AtomicBool>}`. `browser_link: {ok, message}` cập nhật bởi `fetch_browser_profiles`.

Lệnh mới:
- `set_profile_country(profile_id, country_code)`: nếu đang chạy thì dừng trước (UI đã xác nhận); chọn server (§2.2); adopt/tạo/đổi Slot; lưu.
- `start_profile(profile_id)`: nếu chưa có quốc gia thì lỗi rõ; đặt `preparing`, `tokio::spawn(run_start)`, trả snapshot ngay.
- `stop_profile(profile_id)`: nếu `preparing` thì set `cancel` rồi dọn; nếu `on` thì `run_stop`.
- Giữ nguyên các lệnh cũ (màn Nâng cao dùng).

### 2.2 Chọn server và Slot (cố định theo profile)
- Quốc gia -> server: trong catalog Surfshark lọc `country_code`, loại server trong `exclude`, chọn **load thấp nhất**; ghi `location_id` vào Slot. Lần sau dùng đúng Slot đó => IP/server cố định. Chỉ đổi server khi: người dùng đổi quốc gia, hoặc `VerifyIp` báo rò (thử tối đa 2 server khác, rồi **ghi server mới** vào Slot).
- Tìm Slot cho profile, theo thứ tự: (1) Slot có `linked_profile_id == profile_id` (cùng provider); (2) Slot `userspace_wg` **chưa liên kết** có `country_code` khớp -> adopt (gán link); (3) tạo Slot mới qua logic của `create_slot` (port từ `next_available_port`, trong `10800..10899`). Không bao giờ adopt Slot đang được profile khác liên kết, và không đụng Slot `adapter_bridge`.

## 3. Sequence

### 3.1 Bật (đường thành công)

```mermaid
sequenceDiagram
  autonumber
  actor U as Người dùng
  participant UI as profiles.ts
  participant C as lib.rs (command + RealEnv)
  participant F as profile_flow::run_start
  participant S as Slot/wireproxy/proxy_engine
  participant A as AdsPower Local API
  U->>UI: Bấm [Bật] (Shop US 01)
  UI->>C: invoke start_profile(id)
  C->>C: profile_runs[id]=preparing(step=preflight)
  C-->>UI: snapshot (preparing) — trả ngay
  C->>F: spawn run_start(env, id, country)
  loop poll 700 ms khi có preparing
    UI->>C: get_hub_snapshot
    C-->>UI: step + stepIndex hiện tại
  end
  F->>A: [1 preflight] GET /status (qua cổng giới hạn 1 req/s)
  A-->>F: ok
  F->>S: [2 tunnel] ensure slot + start_slot_internal
  S-->>F: port 10801 (wireproxy bắt tay xong)
  F->>S: [3 verify_ip] check_slot_egress(port) qua socks5h
  S-->>F: exit 84.17.46.12 ≠ IP nhà mạng, DNS qua tunnel
  F->>A: [4 assign_proxy] GET browser/active — nếu Active thì GET browser/stop trước
  A-->>F: Inactive
  F->>A: POST user/update (chỉ user_id + user_proxy_config)
  A-->>F: code 0
  F->>A: [5 open_profile] GET browser/start?user_id=…
  A-->>F: code 0 + ws/debug_port (đang mở)
  F->>C: profile_runs[id]=on(exit ip, country, latency)
  UI-->>U: ● Đang bật · 84.17.46.12
```

### 3.2 Bật khi IP rò (thử server khác, rồi dừng — không bao giờ mở profile)

```mermaid
sequenceDiagram
  autonumber
  participant F as run_start
  participant S as Slot/wireproxy
  participant A as AdsPower
  F->>S: tunnel (server #1) + verify_ip
  S-->>F: exit IP == IP nhà mạng (rò)
  F->>S: dừng tunnel, đổi sang server #2 cùng quốc gia, verify_ip
  S-->>F: vẫn rò
  F->>S: server #3, verify_ip
  S-->>F: vẫn rò
  F->>S: dừng tunnel
  Note over F,A: KHÔNG gọi assign_proxy, KHÔNG gọi open_profile
  F-->>F: state=error(step=verify_ip, "IP trùng nhà mạng, đã thử 3 server")
```

### 3.3 Tắt, đổi quốc gia, thoát app

```mermaid
sequenceDiagram
  autonumber
  actor U as Người dùng
  participant C as lib.rs
  participant F as run_stop
  participant A as AdsPower
  participant S as Slot/wireproxy
  U->>C: stop_profile (hoặc đổi quốc gia → UI xác nhận → stop + set_profile_country + start)
  C->>F: run_stop
  F->>A: close_profile (đóng browser)
  A-->>F: ok / "đã đóng"
  F->>S: dừng tunnel + proxy listener
  F->>C: state=off
  Note over U,S: Thoát app từ tray khi còn profile chạy: hỏi "Tắt hết rồi thoát?" → run_stop từng profile → thoát. HubCore::stop_all() ở RunEvent::Exit vẫn là lưới an toàn cho tunnel.
```

### 3.4 Máy trạng thái của một profile

```mermaid
stateDiagram-v2
  [*] --> off
  off --> preparing: start_profile
  preparing --> on: 5 bước pass
  preparing --> error: bước nào hỏng (đã dọn)
  preparing --> off: hủy
  on --> off: stop_profile
  on --> error: tunnel chết (tripwire)
  error --> preparing: Thử lại
  error --> off: Đóng lỗi
```
`on -> error` do tripwire sẵn có (`refresh_system_state` + kill-switch); khi tunnel chết, proxy nội bộ không còn upstream nên profile mất mạng (fail-closed), UI hiện đỏ.

## 4. Bất biến fail-closed (reviewer kiểm từng điều)

1. `open_profile` chỉ chạy sau `verify_ip` **pass** trong cùng lần Bật. Không có đường tắt.
2. Không bao giờ gọi AdsPower với proxy `none`/host khác `127.0.0.1` (đã chặn trong `build_adspower_proxy_update_payload`; giữ nguyên).
3. Bất kỳ lỗi nào sau khi tunnel đã dựng mà chưa mở profile => dừng tunnel, không để Slot `running` mồ côi.
4. `verify_ip` luôn chạy, **kể cả khi `isp_ip_guard` tắt** (guard chỉ quyết định có ngắt Slot tự động hay không; luồng này không bao giờ mở profile khi rò).
5. Không xác định được IP nhà mạng: **không** coi là an toàn im lặng; chỉ báo `⚠ chưa xác minh được` và vẫn cho Bật nếu IP ra khác dải riêng/loopback (quyết định rủi ro ghi ở §7).
6. Bind `127.0.0.1`, dải `10800..10899`, DNS qua tunnel: không đổi; không thêm dependency.
7. Không in/log WireGuard key, AdsPower key, token.
9. **Bằng chứng profile dùng tunnel là PHÁT HIỆN sau khi mở, không phải chặn trước.** Docs AdsPower không có API đọc lại proxy đã gán. Sau `open_profile`, luồng yêu cầu một kết nối MỚI tới cổng proxy cục bộ trong 25 s (baseline lấy ngay trước khi mở); không thấy thì đóng profile, dừng tunnel, báo `proxy_not_used` (hoặc `close_failed` + "Không an toàn" nếu đóng không được). **Cửa sổ rủi ro còn lại:** một profile bị `proxyid` riêng của AdsPower ghi đè có thể duyệt web bằng tuyến đó tối đa ~25 s trước khi bị đóng. Chủ sản phẩm phải kiểm chứng điều này trên AdsPower thật (xem Proof). Provider không mở được profile (GoLogin) không có bằng chứng nào: luôn hiện "Chưa xác minh", không bao giờ "Được bảo vệ".
8. Docs AdsPower **không nói** đổi proxy khi profile đang mở có hiệu lực ngay hay không => luôn đảm bảo profile **đã đóng** trước `user/update`, rồi mới mở. Profile người dùng đang tự mở sẵn: UI cảnh báo "sẽ đóng và mở lại" trước khi chạy.

## 5. Danh sách file theo thứ tự thực thi

| # | File | Việc | Mức |
|---|---|---|---|
| T1 | `src-tauri/src/adspower.rs` | Thêm `open_browser` (`GET /api/v1/browser/start?user_id=`), `close_browser` (`GET /api/v1/browser/stop?user_id=`), `browser_status` (`GET /api/v1/browser/active?user_id=` -> `data.status` `Active`/`Inactive`) + parser + test; **cổng giới hạn chung** tối thiểu 1,1 s giữa hai lời gọi AdsPower (mọi hàm trong file đi qua cổng này, kể cả list/update đã có); dùng V1 cho khớp `user/update` V1 (V2 cần bản AdsPower mới hơn). `noproxy="*"` như các hàm cũ | MEDIUM |
| T2 | `src-tauri/src/browser_profiles.rs`, `gologin.rs` | Dispatch `open/close/is_open`; GoLogin trả `Unsupported` => `canOpenAuto=false`, luồng bỏ bước 5 và nói "Hãy mở profile trong GoLogin" | MEDIUM |
| T3 | `src-tauri/src/profile_flow.rs` (mới) | Kiểu dữ liệu, `trait FlowEnv`, `run_start`/`run_stop`, chọn server, quy tắc adopt Slot, hủy (`cancel`), + toàn bộ test với `FakeEnv` | **HARD** |
| T4 | `src-tauri/src/lib.rs` | `HubCore.profile_runs/browser_link`, `RealEnv: FlowEnv` (bọc `start_slot_internal`, egress, assign, open), 3 command mới, snapshot `profiles/countries/setup/protection`, hỏi khi thoát tray | **HARD** |
| T5 | `src/types.ts` | Hợp đồng TS khớp T4 | **HARD** (cùng T4) |
| T6 | `src/profiles.ts` (mới), `src/main.ts`, `src/styles.css`, `src/strings.ts` | Màn Profile + wizard + poll; nav có chữ + "Nâng cao"; vi/en. **Trước khi code: chạy `impeccable` (shape/craft) ra brief thị giác, duyệt bằng ảnh chụp** | MEDIUM (+EASY CSS/strings) |
| T7 | `README.md`, `SPEC.md` | Mục "Profile-first flow" (3 thao tác, ảnh/sơ đồ) | EASY |
| T8 | `package.json`, `tauri.conf.json`, `Cargo.toml/lock` | Bump 1.4.0, build DMG, release — **chỉ khi chủ sản phẩm ra lệnh** | owner |

Bản vá `fix/browser-onboarding` (chưa commit) là tạm: T6 thay thế phần tab Profile của nó. Quyết định ở đầu phase build: commit bản vá làm nền hay bỏ đi (đề xuất: commit riêng một lần để có điểm quay lại).

## 6. Rủi ro và check bắt chúng

| Rủi ro | Check |
|---|---|
| Mở profile khi IP chưa an toàn | Test `FakeEnv`: leak => không có lời gọi `assign`/`open` trong log gọi; reviewer kiểm §4.1 |
| Slot `running` mồ côi sau lỗi | Test: lỗi ở mỗi bước 3/4/5 => log có `stop_tunnel` |
| Race: bấm Bật hai lần, hoặc Tắt khi đang `preparing` | Test: `start_profile` khi `preparing` trả lỗi "đang chạy"; `cancel` giữa các bước |
| Ứng dụng khác kết nối vào cổng của Slot vừa được adopt làm bằng chứng "có lưu lượng" giả | Chỉ adopt Slot đang dừng; baseline lấy ngay trước khi mở. Rủi ro còn lại nhỏ, chấp nhận và ghi chú |
| Bằng chứng lưu lượng là phát hiện sau, cửa sổ ≤25 s | §4.9; chủ sản phẩm kiểm chứng trên AdsPower thật với profile có `proxyid` riêng |
| Hai profile cùng chọn một Slot / cùng port | Test chọn Slot: không adopt Slot đã liên kết; `validate_slots` bắt trùng port |
| AdsPower đã gán `proxyid` sẵn làm lệnh cập nhật không ghi đè | Owner-only (§7); nếu sau khi `assign` đọc lại không khớp thì báo lỗi, không mở |
| Fingerprint bị ghi đè bởi `user/update` | Giữ payload chỉ `user_id`+`user_proxy_config`; owner so fingerprint trước/sau |
| UI poll làm render lại mất focus ô tìm quốc gia | Chỉ render lại vùng dòng đang đổi; picker mở thì hoãn render (test ảnh chụp) |
| `main.ts` phình thêm | Màn mới nằm hoàn toàn trong `profiles.ts` |
| WebRTC/DNS **trong trình duyệt profile** không do s-proxy kiểm soát | Ghi trong wizard/README: đặt WebRTC của profile AdsPower ở chế độ Replace/Disable; s-proxy chỉ bảo đảm đường proxy |
| IP nhà mạng không đo được => so sánh vô nghĩa | §4.5: hiện `⚠`, không im lặng |
| Profile đang mở sẵn bởi người dùng, đổi proxy không có hiệu lực | §4.8: đóng trước, cảnh báo trước khi chạy; test `open_profile_is_closed_before_assign` |
| Vượt giới hạn tần suất AdsPower | Cổng giới hạn chung 1,1 s trong `adspower.rs`; test thời gian trên cổng giả |

## 7. Proof (định nghĩa "xong", chạy trước khi báo xong)

Tự động (agent chạy, dán output):
1. `cargo test --manifest-path src-tauri/Cargo.toml` — pass, gồm các test mới: `start_happy_path_call_order`, `leak_retries_two_alt_servers_then_fails_without_assign_or_open`, `adspower_down_fails_preflight_before_any_tunnel`, `assign_failure_stops_tunnel_and_does_not_open`, `open_failure_stops_tunnel`, `open_profile_is_closed_before_assign`, `adspower_rate_gate_spaces_calls`, `cancel_during_tunnel_cleans_up`, `stop_closes_profile_before_tunnel`, `double_start_rejected`, `pick_server_lowest_load_excluding`, `adopt_unlinked_slot_same_country`, `never_adopt_linked_or_bridge_slot`, `provider_without_open_skips_open_step`, cộng test AdsPower open/close parse.
2. `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` — 0 warning.
3. `npm run build` — pass.
4. `git grep -iE "PrivateKey\s*=|gl_eyJ|Bearer eyJ"` — không thêm hit mới (5 hit nền là docs trích câu lệnh).
5. Ảnh chụp 6 trạng thái bằng trang preview giả backend (Orca browser): wizard đỏ/xanh, danh sách `off`, `preparing` bước 3/5, `on`, `error` (rò), picker có ô tìm. Chủ sản phẩm duyệt ảnh trước khi build tiếp.
6. `npm run tauri build -- --bundles dmg` — đóng gói được sau khi đổi `Cargo.toml`/`tauri.conf.json`.

**Chỉ chủ sản phẩm làm được (macOS thật + AdsPower thật):**
- 3 thao tác từ mở app tới profile chạy (đo bằng mắt, không đọc tài liệu).
- Mở 2 profile (ví dụ MY + CA) song song; trong mỗi profile vào `ipinfo.io`/`whoer.net`: đúng quốc gia, IP khác IP nhà mạng (VNPT), không rò DNS.
- Giết tiến trình `wireproxy` giữa chừng: profile **mất mạng** chứ không ra IP nhà mạng.
- Tắt: `pgrep wireproxy` rỗng, profile AdsPower đã đóng. Thoát app từ tray khi còn profile chạy: có hỏi.
- `user/update` với profile đã gán `proxyid` sẵn trong AdsPower; so fingerprint trước/sau.

## 8. Đã xác minh từ docs chính thức (2026-11-30) và phần còn mở

Nguồn: `localapi-doc-en.adspower.com` (Open Browser V1 cập nhật 2025-02-18, Close V1 2025-04-24, Check Status V1 2024-05-23, API Overview 2025-11-19) và `github.com/AdsPower/localAPI`. Docs **không có request mẫu** cho các trang này; request ở T1 dựng từ bảng tham số, phản hồi là nguyên văn docs.

| Hạng mục | Kết quả |
|---|---|
| Mở | `GET /api/v1/browser/start`, bắt buộc `user_id`. Thành công `{"code":0,"data":{"ws":{...},"debug_port":"..","webdriver":".."},"msg":"success"}`; lỗi `{"code":-1,"data":{},"msg":"failed"}` |
| Đóng | `GET /api/v1/browser/stop`, `user_id`. Thành công `{"code":0,"data":{},"msg":"success"}` |
| Trạng thái | `GET /api/v1/browser/active`, `user_id` -> `data.status` = `Active`/`Inactive`. Có thêm `GET /api/v1/browser/local-active` liệt kê tất cả profile đang mở |
| Giới hạn tần suất | Overview: 2 req/s (<=200 profile), 5 req/s (<=5000); riêng một danh sách endpoint (ảnh, **không đọc được**) là 1 req/s. README nói chung 1 req/s. **Chọn an toàn: 1 req/s cho mọi lời gọi AdsPower** |

Còn mở, chỉ chủ sản phẩm kiểm chứng được trên AdsPower thật (đã nằm trong Proof):
- Mở profile đang mở sẵn thì sao (docs không nói) => luồng đã tránh bằng cách đóng trước.
- Đổi proxy khi profile đang mở có hiệu lực ngay không (docs không nói) => luồng đã tránh bằng bất biến §4.8.
- Mở profile mà proxy không tới được: docs chỉ có `code:-1 "failed"`, **không có mã lỗi riêng cho proxy**. Vì `verify_ip` đã chạy trước, lỗi này hiếm; nếu xảy ra, UI hiện "AdsPower không mở được profile (code -1)" kèm nút Thử lại, và **dừng tunnel**.
- `ip_tab`/`proxy_detection`: mặc định AdsPower mở thêm tab kiểm tra IP khi start; giữ mặc định (có ích để chủ sản phẩm tự nhìn IP).
- Thời gian một lần Bật: tối thiểu ~4–5 lời gọi AdsPower x 1,1 s cộng thời gian wireproxy bắt tay và kiểm tra IP => chấp nhận khoảng 8–15 s; UI hiện tiến độ từng bước để không giống "treo".
