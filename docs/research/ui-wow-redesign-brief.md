# Research Brief — "WOA" UI/UX Redesign, Motion Patterns & Nocturne Moth Mascot

Đọc `D:\Projects_Code\Web_App_Software\MovieRecommendation\hoithoai.md` và `docs/design/design-intent-and-interaction.md` (KHÔNG đọc `.env` hay `.env.md`).

Người dùng yêu cầu nâng cấp giao diện CineCanvas từ kiểu đóng khung đơn sơ sang một phong cách **WOA — có bản sắc riêng, giàu chuyển động, Dark + Dreamy + Cinematic**, với bảng màu cố định:
- Nền chính: `#0F1020` (xanh tím than rất tối)
- Nền phụ: `#1B1D33`
- Màu nhấn 1: `#B8A1FF` (tím lavender)
- Màu nhấn 2: `#7FE0D6` (xanh ngọc nhẹ)
- Chữ chính: `#F5F3FF`
- Chữ phụ: `#A7A9BE`
- Pattern nhẹ nhàng (không dày): quầng sáng mờ (aurora/glow), họa tiết cánh bướm cách điệu, bụi sáng / sao nhỏ li ti.
- Mascot: **Con Bướm Đêm (Nocturne Moth)** với bộ emoji/icon biểu cảm riêng tương tác theo hành động người dùng.

Thực hiện 3 phần tra cứu & thiết kế súc tích (có URL chính thức, kiểm tra tương phản WCAG AA cho các cặp màu trên):

## Phần 1: Tra cứu Repo / Skill / Component Library UI-UX "WOA" cho React
Tìm các nguồn/repo/skill UI-UX nổi bật thực sự dùng được cho React + Vite + TS (kèm URL, giấy phép, điểm mạnh & giới hạn hiệu năng):
- Các kho hiệu ứng & motion hiện đại: **Motion (`motion` / Framer Motion)**, **GSAP**, **React Bits**, **Magic UI**, **Aceternity UI**, **Inspira/Cult UI**, hoặc các agent skill UI/UX nổi tiếng (như `frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`).
- Chọn ra đúng **2–3 kỹ thuật/thư viện nhẹ nhất** giúp tạo cảm giác "WOA" thực sự (ambient glow, luminous spotlight border, smooth layout/shared-element transitions, magnetic buttons, floating glass sidebar, custom cursor/card tilt nhẹ) mà KHÔNG làm nặng trình duyệt hay phá `@xyflow/react`.

## Phần 2: Kiến trúc Shell & Layout có bản sắc (Header + Collapsible Sidebar + Atmospheric Footer)
Đề xuất bố cục không gian mới cho 4 màn hình chính (Auth/Welcome, Thư viện Rail ↔ Library Canvas, Movie Detail Sanctuary, Tối nay xem gì?) giải quyết triệt để cảm giác "đơn sơ, không có sidebar/header/footer đẹp".

## Phần 3: Thiết kế Hệ thống Mascot "Bướm Đêm" (Nocturne Moth) & Bộ 8 SVG Emoji/Icon Tương Tác
Thiết kế chi tiết 8 trạng thái/emoji SVG cách điệu của mascot Bướm Đêm (dùng màu `#B8A1FF`, `#7FE0D6`, `#F5F3FF` trên nền `#0F1020`/`#1B1D33`) và ánh xạ chính xác từng trạng thái vào tương tác người dùng:
1. `idle` (đậu trên logo/sidebar, vỗ cánh chậm nhịp thở)
2. `curious` (đang tìm phim / chờ gợi ý AI — râu phát sáng `#7FE0D6`)
3. `sparkle` (tìm ra phim hợp gu / lưu phim thành công — rắc bụi sáng)
4. `sleepy` (thư viện trống / người dùng lười — cuộn cánh dễ thương)
5. `organizing` (AI đang gom nhóm & nối dây bản đồ)
6. `diary` (ở trang Movie Detail Canvas — ôm mảnh ghi chú/ánh trăng)
7. `oops` (lỗi mạng / 429 / không tìm thấy phim)
8. `celebrate` (hoàn tất nhập hàng loạt / áp dụng AI patch)

Đồng thời kiểm tra tương phản WCAG AA cho bảng màu người dùng chọn (đặc biệt `#B8A1FF` & `#7FE0D6` khi làm nền nút vs làm chữ/viền trên `#0F1020` và `#1B1D33`!).
