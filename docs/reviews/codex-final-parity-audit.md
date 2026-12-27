**Có tiến bộ thực chất, nhưng chưa đủ bằng chứng công nhận đã vượt ≥50% parity lõi.** Tôi ước lượng hiện tại **khoảng 48%**: nhóm A ~45%, nhóm B ~50%, sai số khoảng ±10 điểm. Đây là ước lượng năng lực đáp ứng nhu cầu theo audit cũ, không phải tỷ lệ đếm tính năng.

**1. Kết quả đối chiếu 10 hạng mục**

| # | Nâng cấp thực tế | Mức xác nhận |
|---|---|---|
| 1 | Auto-organize khóa sớm hơn, đọc lại exclusions/tombstones; bỏ embedding khác revision | Một phần; chưa có test hai session đồng thời, các đường ghi chưa thống nhất thứ tự khóa |
| 2 | Sửa ưu tiên vi phạm bộ lọc; siết seed tích cực | **Test xác nhận bộ lọc**; phân loại gu vẫn heuristic, chưa test chỉ có phim ghét |
| 3 | Kiểm tra quote có trong note | Một phần; chưa thu hồi liên kết cũ, Apply/Undo note chưa kích hoạt extraction |
| 4 | Guard đổi tài khoản | **Chưa sửa**; đường callback giữ token cũ vẫn tồn tại |
| 5 | Rate limit theo user; enrich TMDB song song có timeout | **Test xác nhận limiter**; chưa kiểm chứng burst HTTP, nhiều worker hay deadline toàn request |
| 6 | Chuẩn hóa điểm Letterboxd, tìm phim cho URL pending, tăng batch lên 200 | **Test xác nhận điểm**; chưa test URL hoàn tất hoặc CSV 500 dòng/resume |
| 7 | Capture/import kích hoạt organize nền | Có mã; chưa chứng minh tự chạy qua E2E, chưa có job bền vững/retry |
| 8 | Thêm phim vào nhóm, tạo/ẩn edge, giao diện sửa block | Một phần; E2E chỉ mở Canvas/thêm block, chưa xác nhận các thao tác mới |
| 9 | Mặc định ba lựa chọn, tìm trong blocks, lưu dismiss, link JustWatch | E2E chờ link xuất hiện; chưa kiểm tra tìm cảnh hay thực sự mở nguồn xem |
| 10 | Abort khi đổi phim, lưu draft note | Một phần; chưa kiểm chứng keyboard/mobile sau đăng nhập, vẫn thiếu focus trap/restore |

**Chốt số lượng:** **9/10 có thay đổi mã**, **3/10 có test trực tiếp xác nhận một phần nâng cấp mới** (#2, #5, #6), **0/10 đủ bằng chứng đóng trọn hạng mục**.

[API ghi nhận 20/20 pass](apps/api/docs/testing/LATEST.md); [web typecheck/build pass, 2 test helper pass](apps/web/docs/testing/LATEST.md). Tôi đối chiếu log và mã, không chạy lại test, không đọc `.env`/`.env.md`.

**2. Vì sao chưa công nhận vượt 50%**

[E2E hiện tại](apps/web/e2e/logged_in_e2e.mjs) có luồng đăng nhập và ảnh kết quả, nhưng vẫn **bấm nút organize**, chưa sửa tay rồi chạy AI lại/reload, chưa đổi tài khoản, chưa mở link xem và chưa đo hoàn thành trong một phút. Điều kiện vượt mốc do audit ban đầu đặt ra vì vậy chưa đạt.

**3. Những hạn chế cần nói rõ với người dùng**

- **Riêng tư và đồng thời:** nguy cơ hiển thị dữ liệu tài khoản cũ chưa đóng; concurrency chưa được kiểm chứng.
- **Import và tự xếp:** quá 200 dòng vẫn bị cắt; API trả `truncated_count` nhưng UI không hiển thị. Job nền có thể mất khi tiến trình dừng.
- **Canvas:** phát hiện lỗi trong [MovieDetailCanvas](apps/web/src/components/MovieDetailCanvas.tsx:303): `useMemo` thiếu dependencies của trạng thái sửa block, nên bấm “Sửa” có thể không hiện editor. Hai Canvas vẫn thiếu `onNodesChange`.
- **Gợi ý và nguồn xem:** hiểu gu còn đơn giản; quote tồn tại không bảo đảm lý giải đúng. “Tìm nguồn xem” chỉ mở trang tìm kiếm JustWatch Việt Nam, chưa xác nhận phim có trên dịch vụ nào hoặc xem được ngay.