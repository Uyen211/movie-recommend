# Design Intent, Netflix UI Patterns & Interaction/Motion Contract (`design-intent-and-interaction.md`)

> **Tuân thủ:** `system-v3/core/human-interaction.md`, `packs/platforms/web/PACK.md`, và kết quả khảo sát Netflix UI Design Patterns ([`codex-netflix-design-patterns.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/research/codex-netflix-design-patterns.md)).

---

## 1. Design Intent (Ngắn gọn, có căn cứ)

- **Người dùng & Tác vụ chính:** Người mê phim Việt Nam nhưng cực kỳ lười — muốn (1) lưu phim ≤ 2 chạm hoặc dán cả danh sách, (2) duyệt nhanh thư viện theo hàng poster kiểu Netflix rồi chuyển mượt sang Bản đồ Canvas 2 cấp để nhìn mối liên hệ, (3) chọn 1 phim cho tối nay kèm lý do từ chính nhật ký.
- **Hướng thẩm mỹ (Netflix Dark Cinema Editorial):**
  - **Palette (đã tính tương phản WCAG 2.2 AA cho cặp màu đặc):**
    - Nền chính (`--bg-base`): `#0B0B0F` · Chữ chính (`--text-primary`): `#F5F5F7` (**18.04:1**).
    - Bề mặt thẻ/panel (`--bg-surface`): `#17171F` · Nền nổi (`--bg-elevated`): `#20202B` · Chữ phụ (`--text-secondary`): `#B8BAC4` (**9.21:1**).
    - CTA chính kiểu Netflix Crimson (`--accent-primary`): `#B91C32` · Chữ trên CTA: `#FFFFFF` (**6.41:1**).
    - Badge tích cực / Hợp gu (`--badge-pos-bg` / `--badge-pos-fg`): `#173225` / `#86EFAC` (**9.84:1**).
    - Viền control (`--border-control`): `#8B8D98` trên `#17171F` (**5.40:1**).
    - Chế độ Light Mode tùy chọn (`--bg-base: #F8F8FA`, `--text-primary: #111118`, `--accent-primary: #B91C32`).
  - **Typography Tiếng Việt:** `<html lang="vi">`, font **Be Vietnam Pro / Noto Sans** (đủ glyph Latin Extended Additional: `ă, â, đ, ê, ô, ơ, ư` + dấu chồng thường & HOA), body `16px / line-height 1.6`, tránh `height` cố định gây cắt dấu, kiểm thử chuẩn chuỗi *"Những thước phim khiến tôi day dứt — Nguyễn, Ỹ, Ễ, Ặ"*.
- **Anti-patterns của Netflix cần loại bỏ:** Không autoplay video/âm thanh; không hero quá lớn đẩy thư viện xuống sâu; không giấu nút thao tác chính chỉ sau hover; không phóng to card làm xô lệch bố cục khi cuộn; không dựng `% Match` giả khi chưa hiệu chỉnh.

---

## 2. Kiến Trúc 3 Không Gian Giao Diện

1. **Thư viện (`Hàng phim Netflix Rail` ↔ `Bản đồ Library Canvas`):**
   - Thanh điều hướng sticky bán trong suốt có lớp nền tối dự phòng (`rgba(11,11,15,0.92)`): `Thư viện` · `Tối nay xem gì?` · ô `Tìm phim…` (hỗ trợ không dấu) · nút `+ Thêm phim` (CTA chính) · công tắc chuyển `Hàng phim | Bản đồ` · nút `Nhờ AI sắp xếp`.
   - **Chế độ Hàng phim (Netflix Rail):** Spotlight gọn đầu trang (*"Chọn một phim cho tối nay"*), các hàng ngang poster 2:3 theo từng thư mục (có tên, số phim, badge nguồn nhóm `[Cùng đạo diễn]` / `[Nhóm AI]` / `[Thủ công]`, nút `Xem trên bản đồ` và `Xem tất cả`). Poster có tên + năm ngay dưới ảnh, thao tác 1 chạm *Đã xem / Muốn xem* luôn truy cập được không cần hover.
   - **Chế độ Bản đồ (`@xyflow/react` v13):** Giữ nguyên ngữ cảnh (thư mục đang mở, phim đang chọn, bộ lọc) khi chuyển từ Rail sang Canvas. Mặc định hiện các vùng thư mục và poster; khi chọn phim mới tô sáng các đường nối liên quan với **3 kiểu nét + nhãn + màu phân biệt**:
     - `Metadata`: nét liền xanh dương (`#60A5FA`), nhãn *"Cùng đạo diễn / Cùng loạt phim"*.
     - `Ghi chú của bạn`: nét liền vàng ấm (`#FBBF24`), nhãn *"Bạn từng liên hệ"* (bấm mở câu gốc).
     - `AI đề xuất`: nét đứt tím nhạt (`#C084FC`), nhãn *"Cùng không khí"* (có nút Ẩn 1 chạm).
   - Mọi thao tác kéo thả đều có nút thay thế (click/keyboard): *Chuyển/thêm vào thư mục · Ghim vị trí · Ẩn liên kết*.
2. **Xem nhanh (Quick-Action Drawer) & Canvas Riêng Từng Phim (Movie Detail Canvas):**
   - Bấm poster mở Drawer nhanh (poster, năm, thời lượng, trạng thái *Đã xem/Muốn xem*, điểm tùy chọn, ô *"Bạn nhớ gì về phim này?"*, tách riêng 2 ô *Nguồn khiến bạn muốn xem* và *Link xem đã lưu*, nút **Mở canvas phim**). Giữ vị trí cuộn & trả focus về poster khi đóng (Esc).
   - **Movie Detail Canvas** dựng sẵn gồm: thẻ thông tin phim, trình soạn nhật ký dễ đọc (không bắt zoom để đọc chữ nhỏ), dải tín hiệu AI hiểu sau khi lưu (*"AI hiểu bạn thích… / muốn tránh…"* — bấm xóa/sửa được), và không gian `@xyflow/react` nhỏ để thêm thẻ *Phân cảnh đáng nhớ / Trích dẫn / Link phân tích / Liên kết phim khác*.
3. **Không gian "Tối nay xem gì?":**
   - Chọn phạm vi (*Muốn xem · Từ thư mục · Toàn thư viện · Mô tả tự do*) + chip lọc nhanh (Thời lượng, Thể loại, Quốc gia, Thập niên) + ô tiếng Việt tự do + CTA **Gợi ý cho tối nay**.
   - Kết quả đúng **3–6 phim**: 1 Spotlight nổi bật + 2–5 lựa chọn thay thế kèm lý do trích dẫn thật, badge *"Hợp gu"* / *"Đáng thử"* / *"Dựa trên yêu cầu tối nay"*, nút **Lưu Muốn xem** và **Không hợp tối nay** (không đánh đồng thành ghét lâu dài).

---

## 3. Interaction, Async & Motion Contract

| Tác vụ quan trọng | Guard & Chống race | Lỗi & Phục hồi | Motion & Accessibility |
|---|---|---|---|
| **Tìm kiếm / Lọc tiếng Việt** | Bỏ qua sự kiện khi `isComposing === true` (Telex/VNI); dùng `AbortController` hủy request tìm kiếm cũ; debounce 250ms. | Hiện thông báo lỗi nhẹ + nút Thử lại, giữ nguyên text user đã gõ. | Không nhảy bố cục; `aria-live="polite"` báo số kết quả. |
| **1-Tap Đã xem / Muốn xem** | Khóa nút theo `movieId` khi in-flight; chống double-click bằng idempotency key. | Rollback trạng thái ngay nếu server trả lỗi + toast rõ ràng (không giả vờ "đã lưu"). | Fade 150ms (`opacity`/`transform`), tắt khi `prefers-reduced-motion: reduce`. |
| **Lưu Nhật ký & Trích xuất AI** | Lưu nhật ký vào DB trước (xác nhận ngay); trích xuất tín hiệu AI chạy nối tiếp/nền không chặn thao tác đóng. | Giữ bản nháp cục bộ nếu lỗi mạng; nếu AI trích xuất lỗi, nhật ký gốc vẫn an toàn. | Thông báo nhẹ *"Đã lưu nhật ký"*, tín hiệu AI hiện dần không làm mất focus ô gõ. |
| **AI Sửa Canvas (Patch & Undo)** | Gửi kèm `base_revision`; nếu revision lệch trả `409 Conflict` và yêu cầu tải lại trạng thái mới. | Preview Diff bắt buộc trước khi bấm **Áp dụng**; Undo 1 chạm khôi phục đúng phạm vi patch (cảnh báo nếu có chỉnh sửa tay phát sinh sau patch). | Tô sáng tạm thời các node bị tác động (200ms); tắt hiệu ứng khi `reduced-motion`. |
| **Đóng/Mở Drawer & Modal** | Khóa cuộn nền, trap focus trong modal, hỗ trợ `Escape`. | Giữ bản nháp đang gõ dở. | Trả focus chính xác về poster/nút đã mở drawer. |
