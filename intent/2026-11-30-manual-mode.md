---
status: shipped (v1.5.0; owner-only checks pending)   # draft -> approved -> planned -> building -> verified -> shipped (PR #n)
---
# Chế độ thủ công trên màn Profile (không cần API của trình duyệt antidetect)

**Problem** — Chủ sản phẩm dùng AdsPower gói không có Local API (AdsPower ghi: "only available for paid plans"). Màn Profile của v1.4.x phụ thuộc hoàn toàn vào API đó nên không dùng được; thông báo "Can't reach AdsPower" không nói nguyên nhân thật. Phải đi vòng qua Nâng cao -> Proxy Hub, vốn đầy khái niệm kỹ thuật (xác nhận bằng phản hồi thật 2026-11-30: "vẫn chưa biết làm thế nào để dùng").

**Outcome** — xong khi đạt TẤT CẢ:
1. Trên màn Profile có bộ chọn nguồn `AdsPower | Thủ công`. Ở "Thủ công" không cần API, không cần mạng tới AdsPower.
2. "+ Thêm profile": nhập tên + chọn quốc gia, thêm ngay một dòng. Slot Surfshark đang rảnh cùng quốc gia (MY/CA/ID...) được tái dùng; không thì tạo mới.
3. Bấm **Bật** chạy các bước còn áp dụng (dựng kết nối, kiểm tra IP công khai khác IP nhà mạng) rồi hiện `socks5://127.0.0.1:<cổng>` kèm nút **Chép proxy** và hướng dẫn một câu "dán vào AdsPower: Proxy -> SOCKS5". Có nút **Xóa** profile thủ công khi đang tắt.
4. Chế độ thủ công KHÔNG bao giờ hiện "Được bảo vệ": chỉ "Chưa xác minh được profile dùng kết nối này" (s-proxy không chứng minh được profile thật sự dùng proxy).
5. Khi không kết nối được AdsPower, thông báo nói rõ "Local API chỉ có ở gói trả phí của AdsPower" và có nút "Dùng chế độ thủ công".
6. Dữ liệu cũ vẫn đọc được (không đổi schema `state.json`); GoLogin và AdsPower không đổi hành vi.

**Constraints** — fail-closed, bind 127.0.0.1, dải cổng 10800..10899, không thêm dependency, mọi mạng ở Rust, TS chỉ render. Đổi IPC (`BrowserProvider::Manual`, thẻ profile thêm `port`/`proxyUri`, 2 command mới) là việc HARD (main làm, reviewer độc lập).

**Out of scope** — Tự mở/đóng profile hay gán proxy trong AdsPower (cần API). Đọc lại danh sách profile từ AdsPower. Đổi tên profile thủ công (xóa rồi thêm lại). Notarize macOS.

**Open questions** — (mặc định đề xuất) Xóa profile thủ công chỉ gỡ liên kết, Slot giữ lại trong Nâng cao.
