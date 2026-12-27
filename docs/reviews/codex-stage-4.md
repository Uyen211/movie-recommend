**Kết luận: chưa đủ điều kiện nghiệm thu bàn giao local/Docker.** Một số finding đã được sửa trong mã, nhưng vẫn còn High và nhiều Medium chưa đóng hoàn toàn. Đây là review tĩnh và đối chiếu log có sẵn; tôi không đọc `.env`/`.env.md`, không khởi chạy ứng dụng hay chạy lại test vì cấu hình có thể tự đọc các file đó.

**1. Trạng thái bản vá Stage 3**

| Finding | Đánh giá |
|---|---|
| **High #1 — dữ liệu tài khoản cũ** | **Vá một phần.** Có reset theo user và abort lần tải ban đầu; các lời gọi `fetchLibrary()` sau mutation vẫn không có signal/guard danh tính, nên response của A có thể ghi lại sau khi chuyển sang B. [App.tsx:66](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/App.tsx:66) |
| **High #2 — thứ tự khóa/concurrency** | **Chưa vá.** Auto-organize vẫn dùng snapshot cũ rồi khóa cuối luồng; merge vẫn flush entity trước khóa canvas, ngược thứ tự AI Apply. Nguy cơ mất chỉnh sửa/deadlock còn nguyên. |
| **High #3 — revision khi merge** | **Đã thêm bump revision**, xử lý tình huống Undo tuần tự đã nêu; vẫn phụ thuộc sửa lỗi khóa #2. [capture.py:166](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/capture.py:166) |
| **High #4 — job AI sau sửa/xóa block** | **Đã bổ sung cơ chế chính:** tăng note/canvas revision và enqueue extraction khi sửa nội dung/xóa note, scene, quote. Chưa đủ để đóng rủi ro concurrent write vì revision vẫn được đọc/sửa trước khóa. |
| **Medium #5 — embedding cũ** | **Vá một phần:** đã xóa embedding khi text rỗng; auto-organize vẫn đọc vector không đối chiếu `note_revision`, nên vẫn có thể dùng vector cũ lúc job chờ/thất bại. |
| **Medium #6 — PinNode** | **Vá một phần:** đã có Apply/Undo với `folder_id`; preview vẫn nhận `folder_name` của nhóm mới nhưng Apply bỏ qua trường hợp này, trong khi `applied_count` vẫn đếm. [ai_patch.py:339](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/ai_patch.py:339) |
| **Medium #7 — idempotency** | **Vá phía server cho canvas state đã tồn tại**; frontend vẫn sinh key mới mỗi lần retry. |
| **Medium #8 — TMDB** | **Vá search בלבד**; resolve vẫn gọi upstream không catch, capture chưa có fallback catalog. |
| **Medium #9 — event loop** | **Đã chuyển Gemini sang thread**, nhưng chưa có timeout/budget và giới hạn concurrency riêng rõ ràng. |
| **Medium #10 — embedding trong khóa** | **Đã sửa trong mã:** tính vector trước transaction lấy `FOR UPDATE`. |
| **Medium #11 — accessibility** | **Chưa đóng:** thêm `aria-pressed` cho genre chưa giải quyết focus trap/restore và label còn thiếu. |
| **Medium #12 — search/IME stale response** | **Đã sửa cơ chế abort/sequence**, chưa có regression test UI chứng minh. |

**2. Bằng chứng cần ghi trung thực**

- **Component:** API có unit/PBT nhưng phạm vi hẹp; web chỉ **2 test xử lý văn bản**, chưa kiểm chứng state/IME/modal.
- **Component-integration:** **FAIL** — API tổng cộng **16 passed, 1 failed**, lỗi thiếu `DATABASE_URL / DIRECT_URL`. Test BOLA/Undo chưa tới các assertion nghiệp vụ; auth cũng được override trong test.
- **System:** E2E web–API thực tế **UNVERIFIED**.
- **System-integration:** Supabase/pgvector, JWT/JWKS thật, TMDB/Gemini thật **UNVERIFIED** theo bằng chứng hiện có.
- **Acceptance:** walkthrough, visual/a11y, các gate nghiệm thu và RAM Docker **UNVERIFIED**.
- **AI evals:** 3 test pass chủ yếu kiểm tra deterministic fallback/helper; chưa chứng minh chất lượng Gemini thật, xử lý 429/timeout, grounding hay tỷ lệ lỗi trên tập dữ liệu đại diện.

**3. Bàn giao**

Web typecheck/build đã pass; cấu hình Docker có hai service, bind localhost và chờ healthcheck. Tuy nhiên **healthcheck có thể báo healthy khi DB hỏng**: `/api/health` trả HTTP 200 với `status=degraded`, còn Compose chỉ kiểm tra HTTP thành công. [main.py:53](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/main.py:53), [compose.yaml:13](/D:/Projects_Code/Web_App_Software/MovieRecommendation/compose.yaml:13).

Có thể bàn giao mã để tiếp tục kiểm thử, nhưng **chưa xác nhận chạy local/Docker thành công**. Điều kiện đóng nghiệm thu: sửa các finding còn mở, chạy integration trên DB kiểm thử đã migrate, rồi có smoke/E2E và bằng chứng Docker khởi động, readiness, RAM thực tế.