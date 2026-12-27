**Ước lượng hiện tại: khoảng 35% chuẩn lõi thực tế** — nhóm A khoảng **40%**, nhóm B khoảng **30%**, sai số ±10 điểm. Đây là đánh giá khả năng hoàn thành nhu cầu người dùng, không phải tỷ lệ số tính năng.

Đã đọc yêu cầu, Stage 4 và mã API/web; **không đọc `.env`/`.env.md`, không chạy ứng dụng/test**. Log mới ghi [API 17/17 pass](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/docs/testing/LATEST.md), [web 2/2 pass](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/docs/testing/LATEST.md). Vì vậy, kết quả integration FAIL trong Stage 4 đã cũ. Nhưng test web vẫn chỉ kiểm tra hai helper; integration dùng auth override và thao tác tuần tự.

Mốc đối chiếu: [MyCinema](https://mycinema.tv/vi/discover) cho lưu nhanh và mở nguồn xem; [Trakt](https://roadmap.trakt.tv/changelog/rocket-trakt-product-update-november-2026) cho ngữ cảnh gợi ý/nhóm; [Letterboxd](https://letterboxd.com/welcome/) cho nhật ký; [mymind](https://mymind.com/how-to-get-the-most-out-of-spaces) cho tự tổ chức; [Obsidian Canvas](https://obsidian.md/canvas) cho quyền chỉnh sửa; [Netflix](https://help.netflix.com/en/node/100639/) cho chọn nhanh và học từ phản hồi. Theo `hoithoai.md`, trọng tâm vẫn là **lưu → tự xếp → nhớ lại → chọn phim**, không yêu cầu tự biết tiến độ xem bên ngoài.

**(A) Core Logic / AI / Concurrency / Security**

1. **P0 — Chưa bảo vệ được chỉnh sửa đồng thời.**  
   [auto_organize.py:147](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/auto_organize.py:147) đọc exclusions/folders trước, flush dữ liệu rồi mới khóa canvas ở dòng 400. Người dùng vừa bỏ phim khỏi nhóm có thể bị job dùng snapshot cũ thêm lại. [diary_ai.py:241](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/diary_ai.py:241) khóa `UserMovie` trước, trong khi AI Apply khóa canvas trước: còn nguy cơ đảo thứ tự khóa.  
   **Nâng cấp/test:** thống nhất thứ tự khóa; tính AI ngoài transaction, khóa rồi đọc lại/version-check trước ghi. Test hai session PostgreSQL với lịch xen kẽ remove/organize, edit/extract, Apply/merge.

2. **P1 — Gợi ý có thể học ngược gu và vượt bộ lọc cứng.**  
   [recommendations.py:290](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/recommendations.py:290) coi mọi `quick_note` là seed, kể cả “phim quá dở”; thiếu seed tích cực thì dùng cả thư viện. Ranking chưa dùng vector nhật ký làm hồ sơ gu. Ngoài ra, `_check_hard_filters()` trả `unknown` ngay khi thiếu năm/quốc gia, chưa xét vi phạm phía sau; bật `include_unknown_runtime` có thể nhận phim **đã biết dài quá giới hạn**.  
   **Nâng cấp/test:** tách thích/chê/chưa biết; xét hết điều kiện với `violation` ưu tiên cao nhất. Test “chỉ có phim ghét”, cold start và tổ hợp metadata thiếu + runtime vi phạm.

3. **P1 — “Có bằng chứng” chưa bảo đảm bằng chứng thật hoặc còn đúng.**  
   [recommendations.py:227](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/recommendations.py:227) chỉ xác minh ID phim, không kiểm tra `evidence_quote` thuộc nhật ký. [diary_ai.py:265](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/diary_ai.py:265) không thu hồi liên kết cũ khi câu nhắc phim bị xóa; [ai_patch.py:403](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/ai_patch.py:403) sửa note nhưng không enqueue extraction.  
   **Nâng cấp/test:** lưu provenance theo note/block/revision, kiểm tra quote, vô hiệu hóa dữ liệu suy diễn cũ. Test AI bịa quote, xóa câu liên hệ và Apply/Undo note.

4. **P0 — Guard đổi tài khoản vẫn có đường lọt dữ liệu cũ.**  
   [App.tsx:68](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/App.tsx:68): mutation của A hoàn tất sau khi chuyển B có thể gọi callback giữ token A; `fetchLibrary()` lúc ấy chụp ref người dùng B, khiến guard chấp nhận response thư viện A. Đây là rủi ro hiển thị riêng tư phía client; chưa kết luận backend BOLA.  
   **Nâng cấp/test:** gắn request với danh tính sở hữu token và session generation; hủy request/reset state khi đổi user. Test A→B với response mutation/refresh trả đảo thứ tự, kiểm tra cả DOM.

5. **P1 — Request AI/TMDB chưa có giới hạn tài nguyên đủ rõ.**  
   [recommendations.py:319](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/recommendations.py:319) gọi seed/discover rồi enrich tới 12 phim tuần tự; Gemini không có deadline/budget riêng trong mã. [main.py](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/main.py) chưa có rate limit; async route vẫn dùng DB đồng bộ. Nhiều request hợp lệ có thể chiếm connection và tăng chi phí upstream.  
   **Nâng cấp/test:** quota theo user, giới hạn concurrency, deadline toàn request, cache và fallback nhanh. Test burst nhiều user, 429, timeout; xác nhận API thông thường vẫn đáp ứng.

**(B) Real-World Netflix UX / Canvas / Accessibility / Lazy-User Flows**

6. **P1 — Nhập thư viện có thể mất dòng, sai điểm và mắc kẹt link.**  
   [capture.py:199](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/capture.py:199) chỉ xử lý `rows[:50]`, không báo số dòng bị bỏ. Điểm Letterboxd `4.5/5` giữ thành `4.5/10`, làm lệch gu. URL tạo pending không có candidates, còn [CaptureModal.tsx:352](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/CaptureModal.tsx:352) chỉ render candidates nên không có đường hoàn tất.  
   **Nâng cấp/test:** import có tiến độ/resume, ánh xạ thang điểm theo nguồn, tìm/chọn phim cho URL. Test CSV 500 dòng, retry từng phần và dán link tới khi lưu thành công.

7. **P1 — “Tự xếp” vẫn bắt người lười nhớ bấm nút.**  
   [movies.py:159](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/routers/movies.py:159) capture chỉ enqueue catalog embedding; import cũng không kích hoạt organize. Auto-organize chỉ chạy qua nút riêng. [auto_organize.py:310](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/auto_organize.py:310) chủ yếu thêm membership, chưa đối soát loại membership tự động hết phù hợp.  
   **Nâng cấp/test:** job bền vững, gom nhiều sự kiện thành một lần organize; giữ override nhưng cập nhật phần tự động. Test “nhập phim rồi không làm gì”, restart giữa job và chạy lại không nhân bản nhóm.

8. **P1 — Quyền chỉnh tay Canvas chưa trọn vòng.**  
   [LibraryCanvasView.tsx:317](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/LibraryCanvasView.tsx:317) kéo chỉ lưu tọa độ; node bị giới hạn trong parent, chưa có chuyển/thêm sang thư mục khác. UI thiếu tạo/ẩn edge và bỏ ghim; [MovieDetailCanvas.tsx:158](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/MovieDetailCanvas.tsx:158) cho thêm/xóa block nhưng chưa sửa nội dung. Hai Canvas truyền controlled nodes mà chưa nối `onNodesChange`, cần kiểm chứng kéo thực tế.  
   **Nâng cấp/test:** menu thao tác chung cho chuột/bàn phím, sửa block tại chỗ, cập nhật node state. Test chỉnh tay khi AI offline, reload vẫn giữ kết quả.

9. **P1 — Có danh sách gợi ý nhưng chưa giúp “chọn xong và mở xem”.**  
   [RecommendTonightView.tsx:276](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/RecommendTonightView.tsx:276) chỉ có lưu/bỏ qua; thiếu nguồn xem theo vùng/dịch vụ và CTA mở nguồn. “Không hợp tối nay” chỉ nằm trong state, mất khi rời view. [App.tsx:133](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/App.tsx:133) tìm lại chỉ bằng tên/quick note, bỏ qua nội dung scene/quote.  
   **Nâng cấp/test:** mặc định ba lựa chọn, nguồn xem đáng tin, phản hồi tạm thời và lâu dài riêng, tìm toàn bộ ghi chú. Test từ mở app tới chọn/mở nguồn và tìm phim chỉ nhớ một cảnh.

10. **P1 — Accessibility và giữ công ghi chép chưa đủ dùng thật.**  
    [CaptureModal.tsx:171](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/CaptureModal.tsx:171) có `aria-modal` nhưng thiếu focus trap/restore; nhiều input chỉ có placeholder. [MovieDetailCanvas.tsx:39](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/MovieDetailCanvas.tsx:39) tải blocks không abort/sequence: chuyển phim nhanh có thể nhận blocks phim trước; draft chưa lưu cũng mất khi rời trang.  
    **Nâng cấp/test:** dialog chuẩn, label rõ, chế độ danh sách thay Canvas, draft theo user/phim và guard response. Test keyboard/screen reader, mobile sau đăng nhập, mạng chậm và quay lại draft.

**Đường ngắn nhất để vượt 50%**

Ưu tiên bốn gói, mục tiêu **55–60% sau khi kiểm chứng**:

- **An toàn dữ liệu:** đóng #1 và #4; thêm quota/deadline tối thiểu của #5.
- **Lưu một lần, tự nhận giá trị:** hoàn thiện #6–7 với job retry được và override bền vững.
- **Gợi ý đáng tin, chọn được phim:** sửa #2–3, trả ba lựa chọn và hoàn tất đường mở nguồn của #9.
- **Con người sửa được mọi quyết định:** hoàn thiện thao tác Canvas thiết yếu và accessibility của #8–10.

Chỉ công nhận vượt mốc khi E2E sau đăng nhập chứng minh được: **nhập thư viện thật → tự xếp → sửa tay → chạy AI lại vẫn giữ sửa → chọn/mở nguồn phim trong khoảng một phút**, kèm các test concurrency và đổi tài khoản ở trên.