# Kế Hoạch Thiết Kế Lại Giao Diện "WOA" — **CineCanvas: Đài Quan Sát Ký Ức Điện Ảnh (Nocturne Moth Edition)**

> **Nguồn nghiên cứu:** [`codex-ui-wow-research.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/research/codex-ui-wow-research.md) + `ui-ux-pro-max` skill + kiểm toán tương phản WCAG 2.2 cơ học.
> **Mục tiêu:** Xóa bỏ hoàn toàn cảm giác "web đóng khung đơn sơ, nhàm chán" hiện tại; thay bằng một không gian **Dark + Dreamy + Cinematic** có bản sắc riêng biệt, hệ thống **Header + Floating Glass Sidebar + Atmospheric Footer** đầy đủ, chuyển động mượt có chủ đích (`Motion` / `LazyMotion` + CSS luminous spotlight) và linh vật **Bướm Đêm (Nocturne Moth)** với 8 biểu cảm SVG tương tác sống động.

---

## 1. Hệ Thống Thị Giác & Màu Sắc (Khớp 100% Bảng Màu Bạn Chọn — Đạt WCAG AA/AAA)

| Vai trò Token | Mã màu | Tỷ lệ tương phản đã tính cơ học | Quy tắc áp dụng |
|---|---|---|---|
| `--bg-base` (Nền chính) | **`#0F1020`** | Nền đêm xanh tím than | Phủ toàn trang + 2 quầng sáng aurora mờ cố định |
| `--bg-surface` (Nền phụ / Panel) | **`#1B1D33`** | Glassmorphic panel + viền luminous tinh tế | Sidebar nổi, thẻ phim, modal, drawer |
| `--accent-lavender` (Nhấn 1) | **`#B8A1FF`** | **8.59:1** trên `#0F1020` · **7.54:1** trên `#1B1D33` | CTA chính (chữ nút dùng `#0F1020` đạt **8.59:1**), điểm nhấn cánh bướm, cạnh AI |
| `--accent-mint` (Nhấn 2) | **`#7FE0D6`** | **12.14:1** trên `#0F1020` · **10.66:1** trên `#1B1D33` | Trạng thái active (vạch ngọc sidebar), focus ring, râu phát sáng mascot, cạnh metadata |
| `--text-primary` (Chữ chính) | **`#F5F3FF`** | **17.17:1** trên `#0F1020` · **15.07:1** trên `#1B1D33` | Tiêu đề, nội dung chính, nhật ký |
| `--text-secondary` (Chữ phụ) | **`#A7A9BE`** | **8.13:1** trên `#0F1020` · **7.13:1** trên `#1B1D33` | Mô tả, metadata phụ, nhãn nhỏ |

**Pattern nền tinh tế (dùng nhẹ, không dày, tắt khi `prefers-reduced-motion`):**
1. **Quầng sáng mờ (Ambient Aurora Glow):** 2 lớp `radial-gradient` cố định góc trên-trái (`#B8A1FF` 10% opacity) và góc dưới-phải (`#7FE0D6` 8% opacity), chỉ thở `opacity` nhẹ, không animate `filter: blur()`.
2. **Bụi sáng / Sao nhỏ li ti (Subtle Stardust):** Lớp SVG/CSS ~24 hạt sao siêu nhỏ (`1–2px`, opacity `0.15–0.45`) lơ lửng chậm ở nền sâu (`pointer-events: none`), dừng khi tab ẩn hoặc khi pan/zoom Canvas.
3. **Họa tiết cánh bướm cách điệu (Filigree Moth Wing):** Đường nét mảnh (`stroke-opacity: 0.08`) làm dấu ấn tinh tế ở góc Hero Spotlight, Auth Welcome và đường phân cách Footer.

---

## 2. Repo / Thư Viện UI-UX "WOA" Đã Khảo Sát & Lựa Chọn Cho React

Từ khảo sát của Codex CLI (`Motion`, `GSAP`, `React Bits`, `Magic UI`, `Aceternity UI`, `Cult UI`, `ui-ux-pro-max`), chốt đúng **3 công nghệ nhẹ nhất nhưng hiệu quả "WOA" cao nhất** (không làm nặng `@xyflow/react`):
1. **`motion` (`LazyMotion` + `domAnimation`, MIT):** Chuyển cảnh mượt giữa 4 không gian, hiệu ứng mở/đóng Drawer & Modal dạng spring, stagger reveal khi poster/gợi ý xuất hiện, và chuyển động tinh tế cho Mascot.
2. **Luminous Spotlight Border & Glassmorphic Cards (cảm hứng Magic UI / React Bits — viết gọn bằng CSS + pointer CSS vars `--mx/--my`):** Khi rê chuột qua poster card hoặc panel, viền sáng lavender/ngọc bám theo con trỏ mượt mà (`@media (hover: hover) and (pointer: fine)`), không đẩy layout, không chạy WebGL nặng RAM.
3. **Custom Animated SVG Mascot Sprite (`NocturneMoth.tsx`):** Zero ảnh raster nặng, sắc nét ở mọi độ phân giải `32/48/64/96px`, tách nhóm `<g>` (`wings`, `antennae`, `face`, `particles`) để animate độc lập.

---

## 3. Linh Vật "Bướm Đêm" (Nocturne Moth) — Bộ 8 Biểu Cảm SVG Tương Tác

Thiết kế theo ngôn ngữ hình học mềm (`viewBox="0 0 64 64"`, 4 cánh tròn đối xứng màu `#B8A1FF`, đốm mắt cánh & râu phát sáng `#7FE0D6`, chi tiết ánh trăng `#F5F3FF`, mắt `#0F1020`), **phản hồi sống động theo đúng hành động của người dùng**:

| Biểu cảm | Tạo hình & Chuyển động riêng | Xuất hiện khi nào? |
|---|---|---|
| `idle` | Cánh mở đối xứng, vỗ cánh chậm ±3° theo nhịp thở 4s | Đậu trên Logo góc trái & chân Floating Sidebar |
| `curious` | Nghiêng đầu 8°, 2 đầu râu ngọc `#7FE0D6` sáng luân phiên | Khi đang tìm phim TMDB hoặc chờ AI gợi ý |
| `sparkle` | Mắt cong cười + 3 ngôi sao bốn cánh tan trong 600ms | Khi lưu phim thành công hoặc tìm ra phim hợp gu |
| `sleepy` | Cánh cuộn ôm thân dễ thương, mắt khép lim dim | Khi thư viện trống (kèm lời mời ấm áp cho người lười) |
| `organizing` | Cánh dang rộng, 3 node + 2 dây nối phát sáng tuần tự | Khi AI đang tự gom thư mục & nối bản đồ |
| `diary` | Hai cánh ôm mảnh giấy nhật ký có trăng khuyết, gật nhẹ khi lưu | Ở trang Movie Detail Sanctuary & khi lưu nhật ký |
| `oops` | Một râu cụp, mắt lệch tinh nghịch, chấm `!` trong vòng tròn | Khi lỗi mạng, 429 hoặc bộ lọc cứng không có kết quả |
| `celebrate` | Cánh mở cao + vòng bụi sáng burst 800ms rồi về `idle` | Khi hoàn tất nhập hàng loạt hoặc áp dụng AI Patch |

---

## 4. Kiến Trúc Shell Mới: Header + Floating Sidebar + Atmospheric Footer

Thay thế thanh ngang đơn điệu hiện tại bằng bố cục **Observatory Shell** chuẩn ứng dụng hiện đại:
- **Sticky Glass Header (`64px`):**
  - Trái: Nút thu gọn Sidebar + Breadcrumb không gian hiện tại (*Đài quan sát / Thư viện · Bản đồ · Chi tiết phim · Tối nay xem gì*).
  - Giữa: Thanh tìm kiếm dạng **Command Pill** (`Tìm phim, phân cảnh, cảm nhận không dấu...` + phím tắt `/`).
  - Phải: Nút **+ Thêm phim** (gradient `#B8A1FF → #7FE0D6`, chữ `#0F1020`, glow nhẹ khi hover) + avatar/menu tài khoản.
- **Floating Glass Sidebar (`248px` mở rộng ↔ `76px` thu gọn, cách mép `12px`, bo `20px`):**
  - Logo **CineCanvas** + Mascot `idle` đậu bên cạnh.
  - Điều hướng chính (mục đang chọn có **vạch sáng xanh ngọc `#7FE0D6`** + nền glow mềm):
    - *Thư viện (Hàng phim)*
    - *Bản đồ Canvas*
    - *Tối nay xem gì?*
    - *Danh sách thư mục nhanh* (bấm nhảy thẳng tới thư mục đó trên Rail hoặc Canvas!)
  - Chân Sidebar: **Góc Bướm Đêm tương tác** (hiển thị trạng thái mascot theo hoạt động gần nhất + nút nhanh **Tự động sắp xếp** / **Nhờ AI chỉnh**).
  - Mobile (`< 900px`): Tự động chuyển thành Slide-over Drawer có focus trap & nút mở trên Header.
- **Atmospheric Footer (`44px`):**
  - Đường kẻ mảnh có họa tiết cánh bướm cách điệu ở giữa, trạng thái đồng bộ/lưu thực tế, và dòng attribution TMDB bắt buộc được tích hợp tinh tế.

---

## 5. Nâng Cấp Trải Nghiệm Từng Màn Hình (4 Không Gian)

1. **Auth / Welcome Screen (Ấn tượng đầu tiên "WOA"):**
   - Bố cục **Split Cinematic**: Bên trái là sân khấu đêm với Mascot Bướm Đêm lớn (`96px`) phát bụi sáng nhẹ + tiêu đề *"Lưu một chạm, giữ trọn cả một thế giới điện ảnh"* + 3 thẻ lợi ích cho người lười; bên phải là form Đăng nhập / Đăng ký glassmorphic viền sáng lavender.
2. **Thư viện (Netflix Editorial Rails ↔ Spatial Library Canvas):**
   - Hero Spotlight gọn có **họa tiết cánh bướm cách điệu** ở nền, gợi ý hành động 1 chạm (*Chọn phim tối nay* / *Dán danh sách phim*).
   - Poster Card mới: không còn khung viền xám nhàm chán — thay bằng **Luminous Border Card** có ánh sáng lavender bám chuột, hiệu ứng nâng nhẹ (`-3px`), badge trạng thái tinh tế, nút *Canvas phim* & *Đã xem/Muốn xem* luôn truy cập được.
   - Chuyển đổi **Hàng phim ↔ Bản đồ Canvas** bằng crossfade mượt `200ms` (tắt khi `prefers-reduced-motion`). Trên Canvas, các cạnh phân biệt rõ: `Metadata` (liền xanh ngọc `#7FE0D6`), `Nhật ký của bạn` (liền ánh trăng `#F5F3FF`), `AI gợi ý` (nét đứt lavender `#B8A1FF`).
3. **Movie Detail Sanctuary (Trang Chi Tiết & Nhật Ký):**
   - Header sử dụng **TMDB Backdrop** thật với lớp phủ mờ sang `#0F1020` tạo chiều sâu điện ảnh, mascot `diary` ngồi cạnh khu vực viết cảm nhận.
   - Nhật ký & 2 ô Link đặt trong panel glassmorphic thoáng, dễ đọc lâu; bên dưới là Movie Detail Canvas có lưới sao nhẹ.
4. **Tối Nay Xem Gì? (Night Oracle):**
   - Giao diện giống một bàn chiêm tinh chọn phim: chip thể loại/thời lượng kiểu pill phát sáng khi chọn (`aria-pressed`), khi bấm **Gợi ý cho tối nay**, mascot chuyển sang `curious` (râu ngọc nhấp nháy) rồi `sparkle` khi Spotlight #1 hiện ra kèm trích dẫn nhật ký thật.

---

## 6. Lộ Trình Thực Thi (4 Bước Ngắn Gọn, Kiểm Chứng & Push GitHub)

1. **Bước 1 — Design Tokens, Atmosphere & Mascot Engine:** Cài `motion`, viết lại `theme.css` theo chuẩn màu `#0F1020 / #1B1D33 / #B8A1FF / #7FE0D6 / #F5F3FF / #A7A9BE` + lớp Ambient Glow / Stardust / Luminous Card, và tạo component `NocturneMoth.tsx` với trọn bộ **8 biểu cảm SVG có animation + `prefers-reduced-motion`**.
2. **Bước 2 — Observatory Shell (Header + Collapsible Floating Sidebar + Atmospheric Footer):** Tái cấu trúc `App.tsx` với layout Shell hoàn chỉnh, responsive Mobile Drawer, và kết nối Mascot phản hồi live theo trạng thái app (đang tải, đã lưu, đang tổ chức, lỗi, trống).
3. **Bước 3 — Nâng cấp 4 Màn Hình (Auth Split Cinematic, Luminous Poster Rails + Canvas, Backdrop Movie Sanctuary, Night Oracle Recommendation):** Áp dụng `LazyMotion` cho modal/drawer/stagger reveal/view transitions, giữ nguyên 100% logic & API đã kiểm chứng.
4. **Bước 4 — Kiểm Chứng Toàn Diện & Codex Double-Check:**
   - Chạy lại `npm run typecheck`, `vitest`, `vite build`, `visual_ui_gate.mjs` (1440px + 390px), và **Full Logged-In Playwright E2E** (`logged_in_e2e.mjs`) chụp đủ 5 ảnh mới (Auth + Rails + Canvas + Movie Sanctuary + Night Oracle) để tự soi trực quan từng pixel.
   - Gọi **Codex CLI review** kiểm tra tương phản WCAG AA, IME tiếng Việt, motion/reduced-motion và hiệu năng Canvas.
   - Rebuild Docker (`http://127.0.0.1:3001`), merge nhánh `feat/ui-wow-nocturne-moth` vào `main` và push lên GitHub.
