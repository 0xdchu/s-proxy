# Plan: React + Radix UI (v1.6.0)

Intent: `intent/2026-11-30-react-radix-ui.md`. Độ khó: foundation + CSP + gỡ code cũ = **HARD** (main làm); từng màn = **MEDIUM** (`builder`, rồi `reviewer`); chữ/CSS thuần = EASY. Rust không đổi.

## 1. Kiến trúc

```
src/
  main.tsx                    entry: <StrictMode><HubProvider><App/></HubProvider>
  app/App.tsx                 shell: rail (Profile | Nâng cao), Radix Tabs cho Nâng cao, ToastProvider, lang
  app/store.tsx               HubProvider + useHub(): snapshot, lang, t, run(), toast(), apply()
  api.ts                      MỌI invoke() có kiểu, trả HubSnapshot (một chỗ duy nhất gọi IPC)
  i18n.ts                     useT() (strings.ts hiện có) + useLocal(dict) cho chữ riêng từng màn
  lib/                        logic thuần chuyển từ main.ts (múi giờ, địa lý, format) — không HTML
  ui/                         bộ thành phần dùng chung (Radix + CSS): Button, IconButton, Card, Badge, Field,
                              TextInput, SelectField(Radix Select), ConfirmDialog(AlertDialog), Dialog, Tooltip,
                              Tabs, Switch, ToggleGroup, Progress, Collapsible, Pill, Dot, EmptyState
  screens/                    ProfileScreen, HubScreen(+QuickConnectDeck), StatusScreen, CatalogScreen,
                              ProvidersScreen, LinkerScreen, SettingsScreen  (mỗi màn: .tsx + .css + .strings.ts)
  styles/tokens.css           Radix Colors + khoảng cách/chữ/bo góc; base.css reset + focus ring
dev/                          preview.html + mock-tauri.js: backend giả + CSP giống Tauri để chụp ảnh/đọc console
```
- **Trạng thái:** một `useReducer` trong `HubProvider` giữ `HubSnapshot`; `run(action)` gọi `api.*`, áp snapshot trả về, báo lỗi bằng Toast. Poll `get_hub_snapshot` khi có profile `preparing` (700 ms) hoặc `on` (5 s) ở một hook `usePolling` duy nhất. Không có state library.
- **Radix:** Tabs (Nâng cao), AlertDialog (xác nhận xóa, cảnh báo Impossible Travel), Dialog (thêm profile/Slot nếu cần), Select (quốc gia, máy chủ, nhà cung cấp), ToggleGroup (AdsPower|Manual), Switch (cài đặt bảo mật), Progress (bước 1..5), Tooltip (giải thích nút khóa), Toast (thông báo), Collapsible (chẩn đoán), Popover, Label, Separator. **Không dùng ScrollArea** (chèn `<style>` nội tuyến, bị CSP chặn).
- **Màu/icon:** `@radix-ui/colors` (slate, blue, green, amber, red; bản sáng) làm token; `@radix-ui/react-icons` thay mọi emoji-làm-icon. Cờ quốc gia: ô mã 2 chữ (Windows không vẽ emoji cờ).
- **CSP:** giữ `style-src 'self'`. React `style={{}}` đặt qua CSSOM nên hợp lệ; chỉ thẻ `<style>` nội tuyến bị chặn. `dev/preview.html` bật đúng CSP của `tauri.conf.json` và kiểm `console` không có vi phạm làm mất chức năng.

## 2. Hợp đồng nền tảng cho các màn (do main viết trước, builder chỉ dùng)
- `useHub()` -> `{ snapshot: HubSnapshot, lang: "vi"|"en", t: I18nStrings, busy: ReadonlySet<string>, run(key, fn, opts?): Promise<HubSnapshot|undefined>, toast(msg, kind?), applySnapshot(s) }`. `run` giữ cờ `busy` theo `key`, bắt lỗi -> Toast, áp snapshot.
- `api.<lệnh>(...)`: bản kiểu của từng command Rust (tên/đối số chính xác như `main.ts` hiện gọi).
- `useLocal({en:{...}})` trả đối tượng chữ (tiếng Anh duy nhất; thêm ngôn ngữ = mở rộng `UiLanguage`), để mỗi builder tự thêm chữ mới trong **file riêng** (không sửa `strings.ts` chung, tránh xung đột khi làm song song).
- `ui/*`: props ổn định, có `className`, ref và `data-*` truyền thẳng; mọi thành phần có hover/focus-visible/disabled/loading.

## 3. Thứ tự (mỗi đợt kết thúc bằng bản chạy/biên dịch được)
- **Đợt 0 (song song):** main: scaffold (deps, vite, tsconfig, index.html, tokens, api, store, i18n, ui kit, shell, `dev/` mock). Builder L: tách logic thuần từ `main.ts` (dòng ~41-1000: múi giờ, địa lý, Impossible Travel, format) sang `src/lib/*.ts` nguyên văn, có kiểu, không HTML, có test chạy bằng tsx/vitest? (không thêm dev-dependency: kiểm bằng script `node --experimental-strip-types`).
- **Đợt 1 (6 builder song song, mỗi người một thư mục màn riêng):** P ProfileScreen (port `profiles.ts`, gồm chế độ thủ công) · H HubScreen + QuickConnectDeck · S StatusScreen · C CatalogScreen · PL ProvidersScreen + LinkerScreen · SET SettingsScreen. Mỗi người chỉ chạy `tsc --noEmit` lọc theo file của mình (không `vite build`, vì file người khác chưa xong).
- **Đợt 2 (main):** ghép vào shell, xóa `main.ts/profiles.ts/dialog.ts/styles.css` cũ, `npm run build`, chụp ảnh toàn bộ màn (tiếng Anh, 740/980/1280) trên `dev/preview.html` có CSP, đọc console.
- **Đợt 3:** reviewer độc lập theo lát (A: shell+store+api+ui+CSP; B: Profile+Hub; C: Status+Catalog+Providers+Linker+Settings) -> sửa -> đóng gói DMG, kiểm ký, chạy thử app đã đóng gói -> bump 1.6.0 -> merge -> tag -> release.

## 4. Rủi ro và check
| Rủi ro | Check |
|---|---|
| Mất chức năng khi viết lại | Danh sách lệnh IPC của `lib.rs` đối chiếu với `api.ts`; mỗi màn có checklist chức năng cũ -> mới trong báo cáo builder; reviewer đối chiếu bằng `git show main:src/main.ts` |
| CSP chặn `<style>` của Radix | `dev/preview.html` bật CSP, đọc `console`; cấm ScrollArea; nếu một primitive cần `<style>` thì thay bằng CSS tự viết |
| Mất `window.confirm` (đã bỏ) / hộp thoại | Chỉ AlertDialog/Dialog của Radix; grep `window.confirm|alert(|prompt(` = 0 |
| Render lại làm mất focus / đóng ô chọn khi poll | Cập nhật theo state React (không innerHTML); test thủ công: focus select, chờ poll, select vẫn mở/giữ giá trị |
| XSS | React escape mặc định; cấm `dangerouslySetInnerHTML` (grep = 0) |
| Bundle phình | `vite build` in kích thước; thực tế 557 kB (175 kB nén): chấp nhận cho app cục bộ |
| Hai builder sửa cùng file | Mỗi màn một thư mục/file riêng; chữ riêng từng màn; `strings.ts` chỉ đọc |
| Hồi quy fail-closed | Không đụng Rust; `cargo test` vẫn 104 pass |

## 5. Proof (chạy và dán kết quả)
1. `npm run build` pass; kích thước bundle.
2. `cargo test` (104) và `cargo clippy -D warnings` vẫn pass (Rust không đổi).
3. `grep -rn "innerHTML\|dangerouslySetInnerHTML\|window.confirm\|alert(" src` = 0; không còn emoji dùng làm icon (grep dải emoji trong `src/**/*.tsx`).
4. Ảnh chụp từng màn (tiếng Anh, 740/980/1280 px) trên bản xem thử có CSP; `console` không có lỗi CSP nghiêm trọng.
5. Tương tác thử trong bản xem thử: bật/tắt profile, thêm/xóa profile thủ công, xóa Slot (hộp xác nhận), đổi ngôn ngữ, đổi tab Nâng cao, lưu cài đặt.
6. Reviewer độc lập 3 lát -> không còn FAIL.
7. `npm run tauri build -- --bundles dmg`; `codesign --verify --deep --strict` OK; mở app đã đóng gói, chụp cửa sổ thật (nếu công cụ cho phép).
Chỉ chủ sản phẩm kiểm: cảm nhận giao diện trên máy thật, và các luồng cần AdsPower/Surfshark thật.
