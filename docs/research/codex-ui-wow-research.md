Đề xuất chốt: **CineCanvas như một “đài quan sát ký ức điện ảnh”** — nền tím than, ánh lavender/ngọc, sidebar nổi và Bướm Đêm dẫn đường. Đã đọc hai tài liệu yêu cầu cùng tài liệu design intent được brief dẫn chiếu; không đọc `.env` hay `.env.md`.

**Nguồn React và skill đáng dùng**

Các nhận xét hiệu năng dưới đây là đánh giá kiến trúc, chưa phải benchmark trên dự án.

| Nguồn chính thức | Giấy phép | Giá trị và giới hạn |
|---|---|---|
| [Motion](https://github.com/motiondivision/motion) | MIT, phần lõi | Phù hợp drawer, chuyển trang, shared element. Dùng `LazyMotion`; layout transition vẫn có chi phí đo bố cục. |
| [GSAP](https://gsap.com/community/standard-license/) | Standard “No Charge”, có điều kiện riêng | Mạnh về timeline/SVG phức tạp; chưa cần thêm cho MVP vì trùng vai trò Motion. |
| [React Bits](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md) | MIT + Commons Clause | Nhiều hiệu ứng nổi bật; được dùng trong ứng dụng thương mại, hạn chế phân phối/bán lại component. Chọn từng component, tránh nền WebGL chạy thường trực. |
| [Magic UI](https://github.com/magicuidesign/magicui) | MIT | Hợp luminous border, spotlight, micro-interaction; chỉ lấy component cần thiết và kiểm tra dependency. |
| [Aceternity UI](https://ui.aceternity.com/pricing) | Theo điều khoản từng gói/item | Spotlight và card giàu chiều sâu; nhiều mẫu hướng landing page, cần giản lược để hợp ứng dụng canvas. |
| [Cult UI](https://github.com/nolly-studio/cult-ui) | MIT | Component React/Tailwind/Motion có thể chỉnh trực tiếp; kiểm tra mẫu có phụ thuộc Next.js trước khi đưa sang Vite. |
| [Inspira UI](https://github.com/unovue/inspira-ui) | MIT | Dành cho **Vue/Nuxt**; tham khảo hình ảnh, không cài trực tiếp vào React. |

Skill phù hợp: [frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) — Apache-2.0, định hướng bản sắc; [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) — MIT, tra cứu hệ thống thiết kế; [web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) — kiểm tra tương tác và accessibility. Skill không tăng bundle trình duyệt, nhưng kết quả vẫn cần kiểm chứng.

**Chọn đúng 3 kỹ thuật cho MVP:**

1. **CSS ambient glow:** hai radial-gradient lavender/ngọc cố định, chỉ chuyển `opacity`/`transform`; không animate blur toàn màn hình.
2. **Motion:** drawer, toast, chuyển nội dung và poster được chọn. Tải tính năng theo nhu cầu bằng [LazyMotion](https://motion.dev/docs/react-reduce-bundle-size); shared layout cần nhóm tính năng hỗ trợ layout.
3. **SVG mascot + luminous border bằng CSS:** tạo dấu ấn riêng với rất ít runtime; spotlight chỉ hoạt động trên thiết bị có con trỏ chính xác.

Với `@xyflow/react`: để React Flow sở hữu transform của viewport/node; motion đặt ở lớp nội dung con. Memoize node/edge, giữ props ổn định, dừng hiệu ứng trang trí lúc pan/zoom. Đây cũng là hướng [tối ưu chính thức của React Flow](https://reactflow.dev/learn/advanced-use/performance).

**Shell đề xuất**

Desktop dùng CSS Grid: header `64px`, sidebar `248px ↔ 72px`, main co giãn, footer `40px`; khoảng cách nền tảng `8px`, bo panel `20px`.

| Thành phần | Thiết kế và hành vi |
|---|---|
| **Header** | Logo moth, breadcrumb, tìm kiếm, CTA lavender **Thêm phim**, tài khoản. Nền `#1B1D33`, chữ `#F5F3FF`; tìm kiếm luôn truy cập được. |
| **Sidebar nổi** | Cách mép `12px`; Thư viện, Tối nay xem gì, Nhật ký, Thư mục. Mục chọn có vạch ngọc + nhãn; chân sidebar có mascot và nút **Nhờ AI**. Thu gọn vẫn có accessible name/tooltip. |
| **Footer khí quyển** | Đường cánh bướm mảnh, trạng thái lưu thực tế, Trợ giúp và Quyền riêng tư. Canvas dùng footer gọn trong hàng riêng, không phủ controls. |
| **Mobile** | Header `56px`, sidebar thành drawer có quản lý focus; tìm kiếm và Thêm phim vẫn hiện. Footer theo luồng trang, có safe-area. |

Bốn không gian:

- **Auth/Welcome:** moth lớn cạnh lời hứa “Lưu một chạm, tìm lại cả một thế giới”; form rõ ràng, CTA nhập danh sách phim, glow tĩnh.
- **Library Rail ↔ Canvas:** spotlight thấp; Rail theo thư mục, poster có thao tác luôn hiện. Chuyển chế độ giữ phim chọn, bộ lọc, thư mục và viewport. Canvas mặc định hiển thị vùng; chọn phim mới mở đường nối.
- **Movie Detail Sanctuary:** poster + metadata, nhật ký đọc được ngay, canvas ký ức bên cạnh. Quick drawer có lối mở trang đầy đủ; đóng trả focus đúng poster.
- **Tối nay xem gì:** chọn phạm vi, thời lượng và tâm trạng; trả 3–6 phim có lý do thật. “Không hợp tối nay” tách khỏi sở thích lâu dài.

Liên kết canvas phân biệt bằng **nét + nhãn**: metadata liền/ngọc; ghi chú cá nhân liền/chữ chính; AI đứt/lavender. AI luôn có preview, **Áp dụng**, **Hoàn tác**, tôn trọng vị trí ghim và sửa tay.

**Motion Contract**

| Tương tác | Quy ước |
|---|---|
| Hover/press | `120–160ms`; dịch tối đa `2px`, press scale `0.98`; không làm xô poster lân cận. |
| Drawer/modal | `220–280ms`, dịch `12–16px`, easing `cubic-bezier(.22,1,.36,1)`; Escape, focus trap và trả focus. |
| Rail ↔ Canvas | Crossfade `180–240ms`; chỉ shared-element poster đang chọn, không animate hàng trăm node. |
| Lưu phim | Phản hồi `150ms`; trạng thái optimistic có rollback. Mascot thành công chỉ xuất hiện sau xác nhận lưu. |
| AI sắp xếp | Hiện tiến trình thật; preview tô vùng ảnh hưởng `200ms`; kiểm tra revision trước áp dụng. |
| Ambient/mascot | Một mascot chuyển động tại một thời điểm; nhịp thở `4s`, tự dừng sau một chu kỳ hoặc theo tùy chọn người dùng. |

`prefers-reduced-motion` tắt bay, tilt, parallax và lặp; giữ biểu cảm tĩnh cùng thông báo chữ. Dừng animation khi tab ẩn/offscreen. Search debounce `250ms`, tôn trọng IME Telex/VNI, hủy request cũ; trạng thái dùng `aria-live="polite"`.

**Bộ 8 SVG Nocturne Moth**

Ngôn ngữ chung: `viewBox="0 0 64 64"`, silhouette bốn cánh tròn, thân ngắn, râu lông vũ; cánh `#B8A1FF`, điểm sáng `#7FE0D6`, chi tiết `#F5F3FF`, mắt/nét mặt `#0F1020`. Dùng ở `32/48/64px`; glow là lớp trang trí riêng.

| ID | Tạo hình SVG | Trigger và chuyển động |
|---|---|---|
| `idle` | Cánh mở đối xứng, mắt nhỏ, râu cong | Đậu logo/sidebar; cánh nghiêng ±`3°` trong `4s`, rồi đứng yên. |
| `curious` | Nghiêng đầu `8°`, mắt mở, đầu râu ngọc | Đang tìm phim/chờ gợi ý; hai điểm râu sáng luân phiên, dừng khi request kết thúc. |
| `sparkle` | Mắt cong vui, ba ngôi sao bốn cánh | Lưu thành công hoặc nhận gợi ý phù hợp; bụi sáng tan trong `600ms`. |
| `sleepy` | Cánh cuộn ôm thân, mắt khép | Thư viện trống; tư thế tĩnh kèm **Thêm phim đầu tiên**, không phán xét người dùng. |
| `organizing` | Cánh dang, ba node và hai dây nối | AI đang phân nhóm; sáng lần lượt các node, không giả phần trăm tiến độ. |
| `diary` | Hai cánh ôm tờ ghi chú có trăng khuyết | Trang chi tiết/nhật ký; gật nhẹ khi nhật ký đã lưu. |
| `oops` | Một râu cụp, mắt lệch, dấu `!` trong vòng tròn | Lỗi mạng/429/không có kết quả; mỗi trường hợp có lời giải thích và hành động riêng. |
| `celebrate` | Cánh mở cao, mắt cười, vòng sao | Import hoàn tất hoặc patch đã áp dụng thành công; một burst `800ms`, rồi về `idle`. |

Cấu trúc asset: tám `<symbol id="moth-…">`, dùng chung path thân/cánh qua `<use>`; tách nhóm `wings`, `antennae`, `face`, `props`, `particles` để animate. `sleepy` có path cánh cuộn riêng. Không nhúng chữ trong SVG; mascot cạnh thông báo đặt `aria-hidden="true"`, mascot đứng độc lập có `<title>`. Chỉ dùng sáu mã màu đã chốt; không thêm vàng/đỏ cho sao hay lỗi.

**Kiểm tra tương phản WCAG AA**

Tính bằng luminance sRGB cho **màu đặc, opacity 100%**. Chữ thường cần `4.5:1`, chữ lớn `3:1`; dấu hiệu control/đồ họa mang nghĩa cần `3:1` theo [W3C về chữ](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) và [đồ họa/control](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

| Chữ/icon | Trên `#0F1020` | Trên `#1B1D33` | Chữ thường AA |
|---|---:|---:|---|
| `#F5F3FF` | 17.17 | 15.07 | Đạt |
| `#A7A9BE` | 8.13 | 7.13 | Đạt |
| `#B8A1FF` | 8.59 | 7.54 | Đạt |
| `#7FE0D6` | 12.14 | 10.66 | Đạt |

Các cặp còn lại:

| Cặp màu | Tỷ lệ | Kết luận |
|---|---:|---|
| Hai nền tối | 1.14 | Không đủ làm ranh giới control duy nhất |
| Lavender / ngọc | 1.41 | Không đủ phân biệt trạng thái bằng màu |
| Chữ chính / lavender | 2.00 | Không đạt |
| Chữ chính / ngọc | 1.41 | Không đạt |
| Chữ phụ / lavender | 1.06 | Không đạt |
| Chữ phụ / ngọc | 1.49 | Không đạt |
| Chữ chính / chữ phụ | 2.11 | Không đạt nếu dùng làm chữ/nền |

**Quy tắc triển khai:** nút lavender/ngọc dùng chữ `#0F1020`; focus ring ngọc có khoảng hở nền tối; mắt mascot dùng nét tối trên cánh sáng. Glow và glass cần đo lại trên nền đã compositing. Các tỷ lệ trên xác nhận cặp màu, chưa chứng nhận toàn bộ giao diện đạt WCAG AA.