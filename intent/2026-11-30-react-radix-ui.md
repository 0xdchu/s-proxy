---
status: shipped (v1.6.0; owner-only checks on real hardware pending)   # draft -> approved -> planned -> building -> verified -> shipped (PR #n)
---
# Giao diện React + Radix Primitives (v1.6.0)

**Problem** — Chủ sản phẩm: giao diện còn "kiểu Windows 98" (emoji làm icon, nút to, khối chữ nhật, chữ xuống dòng không theo hệ thống, hộp thoại gốc không hoạt động trong WebView macOS). `main.ts` 4.600 dòng dựng HTML bằng chuỗi, tự gắn sự kiện, tự render lại toàn bộ; mỗi màn có cách bố cục riêng nên lộn xộn và khó giữ nhất quán.

**Outcome** — xong khi đạt TẤT CẢ:
1. Toàn bộ giao diện chạy bằng React 19 + TypeScript với **Radix Primitives** (Dialog/AlertDialog, Select, Tabs, Tooltip, Toast, Switch, ToggleGroup, Progress, Collapsible, Label), màu từ **Radix Colors**, icon từ **Radix Icons** (không còn emoji làm icon). `main.ts`, `profiles.ts`, `dialog.ts`, `styles.css` cũ bị xóa.
2. Mọi màn hiện có được giữ nguyên chức năng: Profile (AdsPower/Thủ công), Proxy Hub (Slot + panel kết nối nhanh), Trạng thái & Bảo mật, Máy chủ VPN (catalog), Nhà cung cấp VPN, Gán thủ công, Cài đặt; **chỉ tiếng Anh** (quyết định chủ sản phẩm 2026-11-30: bỏ tiếng Việt, khi nào cần sẽ thêm lại; không còn bộ chuyển ngôn ngữ); không mất lệnh IPC nào.
3. Một hệ thiết kế duy nhất: cùng token màu/chữ/khoảng cách, cùng bộ Button/Card/Badge/Field/Select/Dialog/Tooltip/Tabs; mọi hộp xác nhận là AlertDialog; thông báo là Radix Toast; điều khiển bàn phím và focus đúng chuẩn Radix.
4. **Rust và hợp đồng IPC không đổi** (không đổi `HubSnapshot`, `capabilities/`, CSP). Không có thay đổi hành vi fail-closed.
5. Chạy được trong WebView thật với CSP hiện tại (`style-src 'self'`): không có vi phạm CSP làm hỏng chức năng (kiểm bằng cách tái tạo CSP trong trang xem thử và đọc console).
6. Cửa sổ tối thiểu 740x520 dùng được; không có chữ tràn/ngắt dòng vô nghĩa.

**Constraints** — Không thêm gì ngoài: react, react-dom, @vitejs/plugin-react, @types/react(+dom), các gói @radix-ui/react-* kể trên, @radix-ui/colors, @radix-ui/react-icons. Không Tailwind, không state library (React context + useReducer). Mọi mạng/VPN ở Rust. Không nới CSP; tránh component Radix cần `<style>` nội tuyến (ScrollArea). Bundle: mục tiêu ban đầu < 400 kB JS đã vượt (thực tế ~518 kB, 163 kB nén; React + Radix + dữ liệu địa lý); chấp nhận vì app tải từ đĩa cục bộ, chỉ tách mã nếu khởi động chậm.

**Out of scope** — Chế độ tối; đổi hành vi hay thêm tính năng mới; notarize; đổi tên sản phẩm/logo; viết lại Rust.

**Open questions** — (đã quyết) Giao diện mặc định và duy nhất là tiếng Anh; chữ tiếng Việt bị xóa khỏi `strings.ts` và các `*.strings.ts`.
