Đã kiểm tra mã nguồn trong `apps/api/app/` và `apps/web/src/`; **không đọc `.env` hoặc `.env.md`**, không chạy ứng dụng vì khởi tạo cấu hình có thể tự đọc các file này. Đây là review tĩnh; các tình huống concurrency dưới đây được suy ra từ thứ tự đọc, khóa và ghi trong mã.

**Kết quả: chưa phát hiện Critical; có 4 High, 8 Medium và 2 Low.**

**High**

1. **Dữ liệu tài khoản cũ có thể xuất hiện sau khi đổi tài khoản.**  
   [App.tsx:45](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/App.tsx:45), dòng 57–72 và 138–139: thay đổi phiên chỉ gọi `setSession`; không xóa `libraryData`, phim đang chọn hay toast. Request thư viện cũng không có hủy bỏ hoặc kiểm tra danh tính khi nhận kết quả.  
   **Tình huống:** A đăng xuất, B đăng nhập trong cùng tab; B thấy dữ liệu A trong lúc tải, hoặc lâu hơn nếu request B thất bại. Response của A trả muộn còn có thể ghi đè dữ liệu B. Đây là rò rỉ phía client, dù API có lọc owner.  
   **Sửa:** reset state theo `session.user.id`, hủy request cũ và chỉ nhận response thuộc phiên hiện tại.

2. **Khóa canvas quá muộn, vẫn có thể mất chỉnh sửa và phát sinh deadlock.**  
   [movies.py:180](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/routers/movies.py:180), dòng 201–214; [canvas.py:155](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/routers/canvas.py:155), dòng 161–185; [auto_organize.py:170](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/auto_organize.py:170), dòng 306–308, 400.  
   Các luồng này đọc entity và thay đổi ORM object **trước** khi khóa canvas. Auto-organize còn giữ snapshot `manual_renamed`, exclusions và tombstones qua thời gian gọi Gemini. Người dùng đổi tên/xóa membership trong lúc đó vẫn có thể bị dữ liệu cũ ghi đè hoặc thêm lại.  
   Ngoài ra, `merge_user_movie()` flush entity trước khóa canvas, trong khi AI Apply khóa canvas trước entity: hai thứ tự khóa ngược nhau có thể deadlock.  
   **Sửa:** thống nhất thứ tự khóa; lấy khóa trước khi đọc trạng thái dùng để quyết định ghi. Sau lời gọi mạng, mở transaction mới và kiểm tra lại revision.

3. **Merge/import phim đã tồn tại không tăng canvas revision, làm Undo bỏ sót chỉnh sửa mới.**  
   [capture.py:151](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/capture.py:151), dòng 151–167; [ai_patch.py:440](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/ai_patch.py:440), dòng 500–506.  
   Nhánh merge existing thay đổi status/rating/note/URL nhưng không bump revision.  
   **Tình huống:** AI xóa quick note → capture/import bổ sung note mới → Undo vẫn thấy `current_rev == applied_revision` → `RestoreNote` ghi đè note vừa bổ sung.  
   **Sửa:** mọi thay đổi dữ liệu liên quan canvas phải tham gia cùng cơ chế revision; Undo nên kiểm tra thêm giá trị/revision của trường bị đảo ngược.

4. **Sửa/xóa canvas block không vô hiệu hóa job AI cũ.**  
   [canvas.py:527](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/routers/canvas.py:527), dòng 527–540, 561–562; [diary_ai.py:234](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/diary_ai.py:234), dòng 240–256.  
   PATCH/DELETE block không tăng `note_revision`, không bump canvas revision và không chạy lại extraction. Job đã đọc nội dung cũ vẫn vượt kiểm tra revision rồi ghi signals, embeddings hoặc liên kết từ nội dung người dùng đã sửa/xóa.  
   **Sửa:** tăng revision của note khi nội dung thay đổi/xóa và enqueue extraction mới; cập nhật revision canvas phù hợp.

**Medium**

5. **Xóa hết nhật ký vẫn giữ embedding cũ.**  
   [diary_ai.py:254](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/diary_ai.py:254): chỉ gọi `upsert_user_note_embedding()` khi `combined_text` có nội dung. Nhánh xóa embedding khi text rỗng ở [embeddings.py:116](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/embeddings.py:116) vì thế không được gọi. Auto-organize vẫn dùng vector cũ.  
   **Sửa:** gọi hàm upsert cả với chuỗi rỗng; khi đọc embedding, đối chiếu `note_revision`.

6. **`PinNode` được preview và báo Apply thành công nhưng không thực thi.**  
   [ai_patch.py:37](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/ai_patch.py:37), dòng 145–152, 220–399, 419: schema/preview nhận `PinNode`, nhưng vòng Apply không có nhánh xử lý. Revision và log vẫn tăng, `applied_count` vẫn đếm operation đó.  
   **Sửa:** triển khai thao tác cùng inverse operation, hoặc từ chối rõ ràng trước Apply; chỉ đếm thao tác thực sự áp dụng.

7. **Idempotency có race và frontend không giữ key khi retry.**  
   [ai_patch.py:193](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/ai_patch.py:193), dòng 193–209; [LibraryCanvasView.tsx:362](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/LibraryCanvasView.tsx:362).  
   Hai request cùng key có thể cùng đọc “chưa có log”; request thứ hai sau khi chờ khóa nhận conflict revision thay vì replay. Nếu server commit nhưng response thất lạc, lần bấm lại sinh key khác, không lấy lại kết quả cũ và ID để Undo.  
   **Sửa:** kiểm tra lại log sau khi lấy khóa; giữ key ổn định cho một lần duyệt patch và các lần retry của nó.

8. **TMDB lỗi ở search/resolve trở thành lỗi 500 không được chuẩn hóa.**  
   [movies.py:88](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/routers/movies.py:88), [movies.py:307](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/routers/movies.py:307); [tmdb.py:55](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/tmdb.py:55).  
   Timeout, 429, lỗi HTTP hoặc thiếu cấu hình không được catch tại hai endpoint này. Capture có chuyển thành 502, nhưng luôn fetch TMDB trước, kể cả phim đã có trong catalog, nên không lưu được phim cached khi TMDB ngừng hoạt động.  
   **Sửa:** chuẩn hóa lỗi upstream, có thông báo thử lại và fallback catalog khi dữ liệu hiện có đủ dùng.

9. **Gemini đồng bộ chặn event loop của endpoint recommendations.**  
   [recommendations.py:395](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/recommendations.py:395), dòng 445–446; [embeddings.py:49](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/embeddings.py:49).  
   Hàm endpoint là `async` nhưng gọi SDK đồng bộ cho embedding và explanation. Gemini chậm sẽ giữ event loop của worker, ảnh hưởng cả request khác; fallback chỉ xảy ra sau khi SDK kết thúc hoặc báo lỗi.  
   **Sửa:** dùng SDK async hoặc thread pool, đặt ngân sách thời gian và giới hạn concurrency rõ ràng.

10. **Gọi embedding Gemini khi đang giữ khóa `UserMovie`.**  
    [diary_ai.py:235](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/diary_ai.py:235), dòng 238–257; [embeddings.py:130](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/embeddings.py:130).  
    Job lấy `FOR UPDATE` rồi gọi mạng để tính embedding, giữ khóa đến commit. Người dùng lưu nhật ký trong thời gian này phải chờ upstream.  
    **Sửa:** tính signals và vector trước transaction ghi; sau đó lấy khóa, kiểm tra revision và ghi kết quả.

11. **Modal thiếu quản lý focus; nhiều ô nhập chỉ có placeholder.**  
    [CaptureModal.tsx:167](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/CaptureModal.tsx:167), dòng 230–239, 298–304, 327–340; [MovieDetailCanvas.tsx:275](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/MovieDetailCanvas.tsx:275).  
    `aria-modal="true"` chưa đi kèm focus trap, vô hiệu hóa nền hay khôi phục focus khi đóng. Tab có thể đi ra giao diện phía sau. Search, nội dung dán, CSV và rating thiếu label; placeholder biến mất khi nhập. Các nút chọn genre cũng chưa công bố trạng thái bằng `aria-pressed`.  
    **Sửa:** dùng dialog có quản lý focus, thêm label và trạng thái truy cập được. Chưa đủ cơ sở xác nhận WCAG AA.

12. **TMDB search vẫn nhận response cũ trong lúc đổi query/IME.**  
    [CaptureModal.tsx:47](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web/src/components/CaptureModal.tsx:47), dòng 48–58, 67–78.  
    Request cũ chỉ bị abort và sequence chỉ tăng khi timer mới chạy. Khi query ngắn dưới hai ký tự hoặc đang composition, effect return sớm: response cũ vẫn có thể điền lại kết quả. Cleanup chỉ xóa timer.  
    **Sửa:** abort và vô hiệu hóa sequence ngay khi query/composition thay đổi; guard cả nhánh lỗi theo sequence hiện hành.

**Low**

13. **Chuẩn hóa danh sách dán làm hỏng tên phim bắt đầu bằng số.**  
    [capture.py:38](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/services/capture.py:38): `lstrip("-•*0123456789.) ")` xóa mọi ký tự đầu thuộc tập này. Ví dụ `12 Angry Men` thành `Angry Men`, `1917` thành rỗng và bị bỏ qua.  
    **Sửa:** chỉ loại bullet hoặc số thứ tự có dấu phân cách xác định.

14. **JWT cho phép RS256 ngoài yêu cầu ES256.**  
    [auth.py:42](/D:/Projects_Code/Web_App_Software/MovieRecommendation/apps/api/app/core/auth.py:42): allowlist là `["ES256", "RS256"]`. Đây là sai lệch nếu yêu cầu dự án là ES256-only; **chưa phải bằng chứng bypass chữ ký**.  
    **Sửa:** giới hạn `["ES256"]` nếu không có nhu cầu tương thích RS256 được xác định.

Về các phần chưa thấy lỗ hổng trực tiếp: các endpoint tài nguyên riêng đã lọc `owner_id`, nhiều quan hệ có khóa ngoại ghép owner; chưa thấy BOLA/IDOR xuyên tài khoản trong các đường đã đọc. JWT yêu cầu `exp/sub/aud/iss` và kiểm tra issuer/audience. URL được giới hạn HTTP(S), React render nội dung dưới dạng text, link ngoài có `noopener noreferrer`; chưa thấy luồng backend fetch URL do người dùng cung cấp để kết luận SSRF.

Giao diện đã có rail poster, focus-visible, reduced-motion và thông báo live. Tuy nhiên, các lỗi focus/label nêu trên và việc chưa kiểm thử bàn phím, screen reader, reflow, contrast trên giao diện thực tế khiến chưa thể kết luận đạt WCAG AA.