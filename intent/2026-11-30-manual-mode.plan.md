# Plan: chế độ thủ công

Intent: `intent/2026-11-30-manual-mode.md`. Độ khó HARD (đổi IPC). Main làm backend; `builder` làm UI; `reviewer` kiểm.

## Thiết kế
- `BrowserProvider::Manual` (đặt trước `Gologin` vì `#[serde(other)]` phải ở biến thể cuối). `can_open_auto=false`, preflight Ok, assign proxy là no-op Ok, open/close/is_open: không hỗ trợ.
- Profile thủ công = Slot `userspace_wg` có `linked_profile_provider=Manual`, `linked_profile_id="m<n>"`, `linked_profile_name=<tên>`. Danh sách profile của Manual được suy ra từ các Slot đó (không mạng). `HubCore::new` nạp sẵn khi provider là Manual.
- Lệnh mới: `add_manual_profile(name, countryCode)` (tạo id, nạp danh sách, `ensure_slot_for_profile`), `remove_manual_profile(profileId)` (từ chối khi preparing/on; dừng tunnel, gỡ liên kết).
- Thẻ profile thêm `port` và `proxyUri` (chỉ khi có Slot). `setup.browser` của Manual luôn Ok.
- Luồng Bật dùng lại `run_start` nguyên vẹn (4 bước, không mở profile); bảo vệ luôn `Unverified/profile_not_proven`.
- Thông báo lỗi AdsPower nêu rõ gói trả phí; checklist có nút "Dùng chế độ thủ công".

## Sequence (Bật, thủ công)
Preflight (no-op) -> Tunnel (adopt/tạo Slot, dựng WireGuard) -> VerifyIp (IP công khai, khác IP nhà mạng; rò thì thử tối đa 2 server khác) -> AssignProxy (no-op) -> On: UI hiện `socks5://127.0.0.1:<cổng>` + Chép proxy.

## Files
T1 `browser_profiles.rs` (Manual, dispatch) · T2 `profile_flow.rs` (run_key) · T3 `profile_runtime.rs` (view fields, 2 lệnh, manual_profiles) · T4 `lib.rs` (fetch cho Manual, nạp khi khởi động, đăng ký lệnh) · T5 `types.ts` · T6 `profiles.ts`/`main.ts`/`strings.ts`/`styles.css` (builder) · T7 README · T8 release 1.5.0.

## Proof
`cargo test` (thêm: Manual serialize/unknown fallback, add/remove manual profile, adopt Slot, không xóa khi đang chạy, Manual luôn Unverified, assign no-op, run_key), clippy, `npm run build`, ảnh chụp bản xem thử (thêm profile, đang bật có Chép proxy, rỗng, lỗi AdsPower có nút chuyển), reviewer độc lập, DMG ký ad-hoc kiểm `codesign --verify`. Chỉ chủ sản phẩm kiểm: dán proxy vào profile AdsPower gói hiện tại và vào ipinfo.io.
