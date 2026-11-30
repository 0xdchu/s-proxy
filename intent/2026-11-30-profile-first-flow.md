---
status: shipped (v1.4.0; owner-only checks on real AdsPower pending)   # draft -> approved -> planned -> building -> verified -> shipped (PR #n)
---
# Luồng "Profile-first": chọn profile -> chọn quốc gia -> Bật (dễ như Surfshark)

**Problem** — Chủ sản phẩm (làm MMO ~20 năm, 1–5 profile AdsPower, mỗi profile một quốc gia cố định, dùng macOS hằng ngày) mở v1.3.0 cùng AdsPower mà "vẫn chả biết phải làm gì" (phản hồi thật, 2026-11-30).
Nguyên nhân gốc: giao diện xoay quanh khái niệm kỹ thuật (Slot, Adapter Bridge, Multi-VPN, port) thay vì việc người dùng muốn làm. Thanh bên chỉ có icon không chữ. Muốn chạy một profile phải tự đi qua 6 chỗ rải rác: Settings (đổi provider) -> tab Profile (tải) -> tab Hub (tạo/bật Slot) -> gán -> mở AdsPower -> tự kiểm tra IP. Không có chỗ nào nói "đã sẵn sàng và an toàn". Bản vá onboarding (nhánh `fix/browser-onboarding`) chỉ giảm đau, không đổi mô hình.

**Outcome** — xong khi đạt TẤT CẢ:
1. **Màn chính = danh sách profile AdsPower.** Mỗi dòng: tên profile, quốc gia (picker, có ô tìm), trạng thái (Tắt / Đang bật / Lỗi + lý do), nút Bật/Tắt. Màn chính không xuất hiện chữ Slot, port, Adapter, Wireproxy.
2. **Một nút Bật làm trọn chuỗi:** dựng tunnel WireGuard tới server của quốc gia đã chọn -> kiểm tra IP ra khác IP nhà mạng (VNPT) và DNS đi qua tunnel -> gán proxy `127.0.0.1:<port>` vào profile AdsPower -> mở profile. Bất kỳ bước nào hỏng thì KHÔNG mở profile, báo đúng bước hỏng và cách xử lý trong một câu.
3. **Từ lúc mở app tới lúc profile chạy đúng IP quốc gia: 3 thao tác** (chọn profile, chọn quốc gia, Bật), không đọc tài liệu. Kiểm chứng: chủ sản phẩm tự làm trên macOS, không cần hỏi.
4. **IP cố định theo profile:** profile nhớ (quốc gia, server); lần sau bấm Bật ra đúng IP đó. Đổi quốc gia bằng picker.
5. **Tắt gọn:** bấm Tắt thì đóng profile và dừng tunnel; không còn tiến trình mồ côi.
6. **Lần đầu có hướng dẫn 3 bước, mỗi bước có đèn xanh/đỏ:** (a) kết nối AdsPower; (b) Surfshark key + wireproxy sẵn sàng; (c) chọn profile đầu tiên. Bước nào đỏ thì có đúng một nút sửa.
7. **Một chỉ báo an toàn duy nhất, luôn thấy** ở đầu màn: "Được bảo vệ" hoặc "Không an toàn: <lý do>".
8. Các màn kỹ thuật cũ (Slot, Catalog, Providers, Status chi tiết) chuyển vào mục **Nâng cao**, không xóa.

Phác thảo màn chính:
```
 s-proxy                                   [● Được bảo vệ]    [Nâng cao]
 ───────────────────────────────────────────────────────────────────────
  AdsPower ● đã kết nối · 3 profile                          [Làm mới]

  Shop US 01      [🇺🇸 Hoa Kỳ  ▾]   ● Đang bật · 84.17.x.x      [ Tắt ]
  Shop UK 02      [🇬🇧 Anh      ▾]   ○ Tắt                       [ Bật ]
  Shop DE 03      [🇩🇪 Đức      ▾]   ✕ Lỗi: IP trùng nhà mạng    [ Thử lại ]
```

**Constraints**
- macOS là nền tảng dùng hằng ngày; Windows vẫn phải build và pass test, không được hỏng.
- 1–5 profile song song: mỗi profile một tunnel userspace WireGuard (wireproxy) riêng. Không làm bảng lớn hay thao tác hàng loạt.
- Giữ nguyên quy tắc dự án: fail-closed (không bao giờ ra mạng bằng host ISP), bind `127.0.0.1`, dải port `10800..10899`, DNS đi qua tunnel. Không đổi mặc định âm thầm.
- Toàn bộ mạng/VPN/AdsPower nằm ở Rust (`src-tauri`); TS chỉ render `HubSnapshot` và gọi command. Không thêm dependency, không React/Vue/state library.
- Lớp provider trình duyệt vẫn pluggable (AdsPower trước; Dolphin Anty, Multilogin, GemLogin sau). Luồng không được gắn cứng vào AdsPower.
- AdsPower Local API: cần thêm gọi mở/đóng profile; endpoint và payload phải đối chiếu docs chính thức ở phase plan. Giới hạn tần suất 1 request/giây.
- Đổi IPC (`HubSnapshot`, `ProxySlot`, command mới) là việc HARD: main session làm trực tiếp, `hard-reviewer` review.

**Out of scope**
- Quản lý 30+ profile, chọn nhiều dòng, gán quốc gia hàng loạt, tìm kiếm nâng cao.
- Tự xoay IP theo lịch; nút "Đổi IP cùng quốc gia" (làm ở bản sau).
- Dolphin Anty, Multilogin, GemLogin (chỉ chừa chỗ trong kiến trúc, chưa làm).
- Tự lấy WireGuard key Surfshark bằng cách đăng nhập (vẫn dán key/conf; chỉ hướng dẫn tốt hơn).
- Xóa hay viết lại các màn kỹ thuật cũ (chỉ chuyển vào Nâng cao).
- Tự động hóa bên trong trình duyệt profile (Playwright/CDP).
- Ký và notarize ứng dụng macOS.

**Open questions** — mỗi câu có mặc định đề xuất; duyệt intent = chấp nhận mặc định, hoặc sửa tại đây:
1. ~~WireGuard private key Surfshark đã nằm trong app chưa?~~ **Đã trả lời (2026-11-30, kiểm tra `state.json`, không in giá trị):** key đã có (44 ký tự), Surfshark provider đã có key, và đã có 4 Slot `userspace_wg` (MY, CA, ID, "GoLogin PP") + 1 Slot `adapter_bridge`. Luồng mới phải **tái dùng** các Slot này (chuyển thành ràng buộc profile -> quốc gia/server), không bắt người dùng nhập lại. Bước (b) của hướng dẫn lần đầu vẫn cần cho máy chưa có key: dẫn người dùng tới trang Surfshark Manual setup -> WireGuard -> tải `.conf` -> nút Import conf có sẵn. Agent không bao giờ tự lấy hay nhập key.
2. Đổi quốc gia khi profile đang mở. *(Mặc định: hỏi xác nhận, rồi đóng profile, dựng tunnel mới, mở lại.)*
3. Bấm Bật mà IP ra trùng nhà mạng (rò). *(Mặc định: thử tối đa 2 server khác cùng quốc gia; vẫn trùng thì dừng và báo lỗi, không mở profile.)*
4. Thoát app khi còn profile đang chạy. *(Mặc định: hỏi "Tắt hết rồi thoát?"; không tự bỏ rơi tunnel.)*
5. Profile AdsPower đã gán sẵn proxy trong danh sách proxy của AdsPower (`proxyid`): lệnh cập nhật của mình có ghi đè được không. *(Mặc định: kiểm chứng trên AdsPower thật ở phase verify; nếu không ghi đè được thì báo lỗi rõ, không bỏ qua.)*
