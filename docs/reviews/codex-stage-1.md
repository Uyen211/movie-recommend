**Chưa nên chốt bộ tài liệu này làm hợp đồng triển khai.** Các nguyên tắc đúng hướng, nhưng nhiều lời hứa “không bao giờ mất”, “0% vi phạm” chưa được chuyển thành quy tắc dữ liệu và điều kiện kiểm thử đủ chặt.

Tôi đã đọc cả bốn tài liệu được yêu cầu; **không đọc `.env.md`**. Đây là review đặc tả và thiết kế, chưa phải kết luận rằng mã nguồn đang có lỗ hổng.

Quy ước: **Critical** chặn triển khai vì nguy cơ mất dữ liệu hoặc truy cập chéo tài khoản; **High** phá vỡ lời hứa cốt lõi; **Medium** gây sai lệch hoặc ma sát đáng kể; **Low** là điểm chưa nhất quán cần làm rõ.

### Critical

**C1. Kiểm tra `owner_id` từng đối tượng chưa đủ ngăn BOLA trên quan hệ và tác vụ nền.**

Căn cứ: [requirements — FR-01, NFR-04, AO-06](/D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/spec/requirements.md), [architecture — phân hệ 6–7](/D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/design/ai-architecture-plan.md).

- Thiết kế chưa phân biệt rõ `movie_id` catalog dùng chung với bản ghi phim riêng của user. Phim thật, ID tồn tại không có nghĩa người gọi được phép sửa ghi chú hoặc gắn quan hệ riêng lên nó.
- Kịch bản lọt: folder thuộc B nhưng membership, đầu cạnh, note hoặc action log thuộc A; API chỉ kiểm tra tài nguyên ngoài cùng. Job nền và endpoint Undo cũng có thể bỏ qua kiểm tra áp dụng cho request thường.
- **Sửa:** định nghĩa rõ catalog chung và `user_movie`; mọi quan hệ riêng phải ràng buộc cùng owner bằng khóa ngoại ghép hoặc ràng buộc tương đương. Kiểm tra toàn bộ đối tượng tham chiếu tại lúc commit. Quy định RLS và vai trò kết nối DB, đặc biệt đường chạy có thể bypass RLS.
- **Oracle:** B thử đọc/sửa/xóa/Undo action của A; patch trộn ID A/B; truy vấn vector, polling job và cache khác tài khoản. Ngoài `403/404`, phải chứng minh **không đổi dữ liệu và không trả dữ liệu riêng trong response**.

**C2. Undo bằng snapshot có thể xóa công việc hợp lệ sau Apply.**

Căn cứ: requirements FR-05.3/AO-04; architecture phân hệ 6.

- Chuỗi lỗi: AI Apply ở revision 10 → user sửa nhật ký hoặc thêm phim ở revision 11 → Undo khôi phục snapshot revision 9. Transaction vẫn nguyên tử nhưng dữ liệu mới bị mất.
- `base_revision` được nhắc ở dry-run; chưa quy định kiểm tra lại lúc Apply và Undo. Hai tab cùng Apply cũng chưa có hợp đồng.
- **Sửa:** khóa/kiểm tra revision trong transaction thực thi; preview gắn với đúng tập ops đã duyệt. Undo dùng inverse operations với tiền điều kiện trên các đối tượng bị tác động, hoặc từ chối khi revision không còn phù hợp. Thêm idempotency key cho Apply/Undo.
- **Oracle:** Apply → sửa tay → Undo phải giữ sửa tay hoặc báo conflict rõ; hai Apply đồng thời chỉ một lần thành công; retry không nhân đôi thao tác.

### High

**H1. Jaccard không bảo đảm giữ được ý định thủ công khi cụm tách/nhập.**

Căn cứ: requirements FR-03.5; architecture phân hệ 4.

- Nhóm G tách thành G1/G2: tên sửa tay, exclusions và cạnh ẩn thuộc nhóm nào? Hai nhóm nhập lại thì tên nào thắng? Chưa có quy tắc.
- Nếu nhóm được tạo lại với ID mới, exclusions theo ID cũ không còn tác dụng; phim bị kéo ra có thể quay lại qua “nhóm mới”.
- **Sửa:** Folder phải có danh tính bền vững độc lập với Cluster. Tách lớp kết quả tự động khỏi lớp override của user; quy định split/merge, tombstone thư mục đã xóa và khóa cạnh ẩn ổn định. Không tự xóa folder có nội dung người dùng.
- **Oracle:** thử split, merge, thay metadata và đổi thuật toán; tên, nội dung, vị trí và lựa chọn loại trừ vẫn tồn tại theo chính sách đã công bố.

**H2. Bảo toàn sửa tay mới bảo vệ một số cờ, chưa bảo vệ toàn bộ ý định.**

Căn cứ: Outcome “mọi chỉnh sửa thủ công”; FR-03.5; architecture phân hệ 6.

- Kéo node nhưng chưa ghim có được giữ không? Thêm phim thủ công vào nhóm có bị lần chạy sau loại ra? Xóa nhóm tự động có khiến nó xuất hiện lại?
- AI được user yêu cầu đổi tên có đặt `manual_renamed` không? Nếu không, lần tự động sau có thể ghi đè lựa chọn user vừa duyệt.
- **Sửa:** lập bảng ưu tiên cho từng thuộc tính và quan hệ: tự động, chỉnh tay, AI đã duyệt. Thay đổi AI được duyệt phải có quyền bảo toàn như thay đổi tay. Có thao tác rõ để “cho phép tự động quản lý lại”.
- Cảnh báo `pinned` trong Preview chưa đủ: phải chỉ rõ override nào được đề nghị bỏ và user đã duyệt điều gì.

**H3. Tác vụ AI cũ có thể phục hồi dữ liệu đã sửa hoặc xóa.**

Căn cứ: requirements FR-04.3; architecture phân hệ 2–3.

- User lưu note v1, sửa thành v2 rồi xóa. Job trích xuất v1 hoàn tất muộn có thể tạo lại vector, avoidance và cạnh trích câu đã xóa.
- User sửa thẻ tín hiệu AI nhưng job tái chạy có thể ghi đè sửa đó.
- **Sửa:** job mang `note_revision`, nguồn trích dẫn và phiên bản extractor; chỉ ghi khi nguồn còn tồn tại và revision khớp. Có invalidation cho vector/cạnh/tín hiệu; giữ override riêng của user.
- **Oracle:** đảo thứ tự hoàn tất job v1/v2; xóa note khi job đang chạy; không được còn tín hiệu hiệu lực hoặc trích dẫn từ nội dung đã xóa.

**H4. Recommendation scope bị trộn giữa nguồn ngữ cảnh và tập kết quả.**

Căn cứ: requirements FR-06.1; architecture `QueryIntent`.

- Requirements nói “khám phá phim mới từ thư mục”; architecture lại có `current_folder | full_library | watchlist_only | discover_new`.
- Chọn `current_folder` có thể bị hiểu là chỉ trả phim trong folder, hoặc dùng folder làm seed. Điều kiện loại đã xem chỉ gắn với `discover_new`, nên các chế độ khám phá còn lại có thể trả phim đã xem.
- **Sửa:** tách `context_scope` khỏi `candidate_scope`, chẳng hạn ngữ cảnh folder X, ứng viên catalog chưa xem. Quy định “mới” là chưa xem hay chưa từng lưu.
- **Oracle:** kiểm thử tích các phạm vi với watched/watchlist và folder rỗng.

**H5. “Không kết buồn” có thể bị vi phạm mà AO-05 vẫn PASS.**

Căn cứ: architecture phân hệ 5 coi “điều muốn tránh” là mềm; AO-05 không kiểm tra kết buồn.

- Trừ điểm mạnh không bảo đảm loại bỏ. Thiết kế cũng chưa nêu nguồn dữ liệu dùng để xác định phim có kết buồn.
- Runtime thiếu được phép xuất hiện chỉ cần gắn nhãn, trong khi yêu cầu là bộ lọc cứng. Như vậy nhãn cảnh báo đang thay thế việc tuân thủ.
- **Sửa:** phân biệt `must_exclude` với `prefer_avoid`; quy định `known_match / known_violation / unknown`. Unknown không được nằm trong tập “đạt bộ lọc cứng”; chỉ hiển thị riêng nếu người dùng cho phép.
- **Oracle:** fixture có phim vi phạm, thiếu runtime, thiếu dữ liệu ending; không phim nào được lách vào tập đạt chuẩn.

**H6. Người không ghi điểm/nhật ký chưa có đường nhận gợi ý hoàn chỉnh.**

Căn cứ: FR-02 cho bỏ trống rating/note; architecture phân hệ 5 dựa vào phim được thích/chấm cao và bắt buộc dẫn chứng cá nhân.

- Chỉ đánh dấu “đã xem” không đồng nghĩa “thích”. Thư viện rỗng thì không có nhật ký thật để trích.
- Thiết kế hiện có thể buộc model bịa sở thích, hoặc buộc user nhập thêm để tiếp tục.
- **Sửa:** quy định fallback cho thư viện rỗng và thư viện chỉ có trạng thái: dựa vào truy vấn hiện tại, metadata, hoặc đa dạng hóa; giải thích đúng mức bằng chứng. Không suy “đã xem → thích”.
- **Oracle:** user không rating, không note vẫn nhận được kết quả hoặc trạng thái không đủ ứng viên rõ ràng; không có câu “bạn thích…” vô căn cứ.

**H7. ID thật không bảo đảm giải thích đúng.**

Căn cứ: FR-06.3; architecture chỉ kiểm tra `tmdb_id` thuộc shortlist.

- Model có thể trích đúng một nhật ký nhưng đảo nghĩa “ghét nhịp chậm” thành “thích nhịp chậm”; hoặc nói phim có đặc tính chưa có dữ liệu chứng minh.
- **Sửa:** explanation trả cấu trúc gồm claim, evidence ID, revision, đoạn trích và polarity. Server kiểm tra quyền, nguồn còn hiệu lực và quote đúng; dùng mẫu xác định khi không đủ bằng chứng.
- **Oracle:** chấm riêng tính đúng ID, đúng trích dẫn và mức độ bằng chứng hỗ trợ kết luận. Không gộp thành “0% phim bịa”.

**H8. Cam kết nhập 10 phim hoàn chỉnh dưới 15 giây xung đột trực tiếp với hàng đợi remake/link.**

Căn cứ: Outcome 1, FR-02.2–02.4, AO-01.

- Danh sách có tựa mơ hồ hoặc bài viết nói nhiều phim không thể vừa “không đoán bừa”, vừa “hoàn chỉnh” trước khi user trả lời.
- Nếu mỗi dòng mở modal chọn riêng, luồng “lười” biến thành công việc duyệt dữ liệu.
- **Sửa:** tách lưu đầu vào khỏi resolve: lưu ngay bản nháp bền vững, xử lý nền, chỉ đưa các dòng cần chọn vào một hàng đợi gộp. Cho bỏ qua và quay lại; lỗi một dòng không chặn dòng khác.
- **Oracle:** đo riêng thời gian ghi nhận, hoàn tất enrichment và thời gian người dùng chọn; báo rõ resolved/pending/failed.

**H9. Idempotency import chưa có quy tắc merge nên vẫn có thể làm mất lịch sử.**

Căn cứ: FR-02.2–02.3; FR-03.2.

- CSV có nhiều lần xem cùng phim: gộp theo phim có thể mất nhật ký từng lần xem.
- Import watchlist lên phim đã watched có hạ trạng thái không? Rating rỗng có xóa rating cũ? Hai ID cung cấp mâu thuẫn thì chọn cái nào?
- **Sửa:** tách catalog, phim trong thư viện và viewing events/notes. Quy định rõ null không ghi đè, watched không tự hạ, xung đột cần xử lý, khóa nguồn import và unique constraint chống nhập đồng thời.
- **Oracle:** import lại, import song song, thay thứ tự dòng và thử rating xung đột; dữ liệu cũ phải được giữ theo chính sách xác định.

**H10. Link là một luồng chưa được thiết kế, gồm cả nhận diện lẫn bảo mật.**

Căn cứ: FR-02.2/02.5; architecture phân hệ 1 dùng `source_url` thay vì hai trường của requirements.

- Chưa nói cách lấy phim từ URL. Một bài viết có thể nhắc 20 phim; URL không chứng minh user đã xem phim nào.
- Nếu backend fetch URL để đọc nội dung, phát sinh bề mặt SSRF qua địa chỉ nội bộ và redirect. Nếu chỉ lưu URL, phải chặn scheme nguy hiểm và nội dung chèn khi render.
- **Sửa:** chốt có fetch hay không. Nếu có: kiểm tra đích kết nối và từng redirect, chặn mạng nội bộ, giới hạn dung lượng/thời gian, không gửi credential. Chỉ cho mở link với scheme được phép; không nhúng HTML không tin cậy.
- Lưu nguồn chưa resolve và hỗ trợ một nguồn gắn nhiều phim; không ép một bài viết thành một phim.

### Medium

**M1. Tiếng Việt/remake có normalization nhưng thiếu chính sách quyết định.**

Căn cứ: FR-02.4; architecture phân hệ 1.

- Không dấu có thể tăng va chạm; `vi-VN` thiếu kết quả không được giải quyết chỉ bằng fallback trường hiển thị.
- Tựa như “1984”, “1917” không được tách thành năm một cách máy móc. Tên TV được cho phép trong `media_type`, nhưng luồng tìm chỉ mô tả movie.
- **Sửa:** giữ nguyên chuỗi gốc; dùng NFC và khóa không dấu để truy hồi, không làm định danh. Chốt ngưỡng match, khoảng cách giữa hai ứng viên đầu và điều kiện bắt buộc hỏi. Chốt hỗ trợ TV hay loại khỏi MVP. ID nhập vào phải được xác minh và xử lý mâu thuẫn.

**M2. CSV chưa có hợp đồng định dạng thực dụng.**

- Thiếu encoding/BOM, dấu `;`, trường có xuống dòng, rating 5 sao so với 10 điểm, ngày mơ hồ, giới hạn file/dòng và lỗi cục bộ.
- Một CSV có `Rating` không đủ để xác định là lịch sử xem.
- **Sửa:** định nghĩa adapter theo nguồn, mapping một lần khi không nhận ra; hiển thị lỗi theo dòng và cho nhập phần hợp lệ. Không suy watched chỉ vì có rating. Nếu xuất CSV, xử lý ô có thể bị bảng tính diễn giải thành công thức.

**M3. Trích xuất tiếng Việt có thể biến cảm nhận cục bộ thành luật vĩnh viễn.**

Căn cứ: schema `DiarySignalExtraction`.

- “Không phải mình ghét kết buồn”, “hôm nay không muốn phim buồn”, “bạn mình ghét phim này” cần scope, chủ thể và thời hạn khác nhau.
- Nhắc tựa “Her” hoặc “Up” không luôn là nhắc phim.
- **Sửa:** thêm evidence span, chủ thể, polarity, phạm vi hiệu lực và confidence. Tín hiệu không chắc chỉ đề xuất; không tự tạo avoidance toàn cục. Bộ eval phải có phủ định kép, tiếng lóng, trích lời người khác và tựa trùng từ thông dụng.

**M4. Mutual-kNN không tự bảo đảm cụm không bị nối dây chuyền.**

Căn cứ: architecture phân hệ 4 khẳng định tránh chaining.

- Mutual-kNN lọc cạnh nhưng chưa định nghĩa cách chuyển graph thành cụm. Nếu vẫn dùng connected components thì chưa có bảo đảm như lời mô tả.
- Chưa có `k`, `tau`, tie-break, kích thước nhóm hay công thức kết hợp catalog với note.
- **Sửa:** chốt thuật toán sinh cụm và tiêu chí độ gắn kết; thử graph có hai cụm nối bằng cầu. Giới hạn số nhóm trùng lặp hiển thị để người dùng không phải dọn bản đồ tự động.

**M5. Fallback chưa bao phủ trạng thái chưa có cache.**

Căn cứ: NFR-05; architecture phân hệ 7.

- Gemini lỗi ngay lần đầu thì chưa có vector; TMDB lỗi thì không thể hứa tìm và lưu metadata như thường.
- **Sửa:** lập bảng hành vi khi từng dependency lỗi, có/không cache; luôn giữ được dữ liệu user đã nhập. Quy định retry hữu hạn, trạng thái pending và cách tiếp tục sau reload.

### Low

**L1. Có các khoảng lệch phạm vi cần chốt trước khi sinh API/schema.**

- Hội thoại yêu cầu ghi chú trên **folder**, nhưng FR chỉ thể hiện rõ nhật ký phim.
- Movie Detail Canvas có thẻ tự do, nhưng bộ lệnh AI chưa biểu đạt đủ tạo/xóa/di chuyển từng thẻ; `UpdateNote` chưa rõ nhắm vào note nào.
- Một phim có nhiều node nhưng chưa xác định tọa độ/pin thuộc movie hay từng node instance.
- **Sửa:** lập bảng thao tác được hỗ trợ cho Library/Folder/Movie Canvas, định danh đối tượng và mức hỗ trợ tay/AI; ghi rõ phần hoãn khỏi MVP.

### Acceptance oracles cần sửa trước khi dùng làm gate

Các AO hiện là **kịch bản minh họa**, chưa đủ làm tiêu chuẩn nghiệm thu. “0%” chỉ có ý nghĩa trên tập kiểm thử được định nghĩa; không phải bằng chứng bảo đảm tuyệt đối.

| Oracle | Lỗ hổng hiện tại | Điều kiện cần bổ sung |
|---|---|---|
| AO-01 | Năm đầu vào không kiểm chứng cam kết 10 phim/CSV/15 giây | Fixture cố định có ID mong đợi, trạng thái từng dòng; đo riêng capture và enrichment; thử retry/import đồng thời |
| AO-02 | Chỉ rerun cùng dữ liệu | Split/merge, xóa nhóm, thay metadata, thêm tay, cạnh ẩn và node trùng phim |
| AO-03 | Một câu phủ định dễ; chỉ kiểm tra có chuỗi | Chấm precision/recall theo loại tín hiệu, evidence span, scope; kiểm tra IME không submit sớm/mất ký tự/lưu hai lần |
| AO-04 | “Khôi phục 100%” chưa xác định phạm vi | So sánh trường nghiệp vụ bị tác động; kiểm tra sửa xen giữa, revision conflict, retry và lỗi giữa transaction |
| AO-05 | Có thể PASS với kết quả rỗng; không kiểm tra ending | Fixture biết trước có đủ ứng viên; kiểm tra đầy đủ hard filters, unknown và evidence; cho phép trả ít khi thực sự thiếu |
| AO-06 | Một phép thử BOLA cộng một lỗi 429 quá hẹp | Ma trận tài nguyên × hành động × owner; job/cache/Undo/vector; timeout, lỗi dependency và cache rỗng |

Cuối cùng, cần **đo đúng lời hứa “cho người cực kỳ lười”**: xác định thao tác bắt đầu/kết thúc, có tính nhập chữ và chọn remake không; đo số lần phải sửa kết quả tự động, tỷ lệ bỏ cuộc khi import, thời gian tìm lại phim và thời gian chọn phim. NFR “mượt” và “<2.5s trên local” cũng cần thiết bị, dataset, trạng thái cache và percentile cụ thể.

**Ưu tiên sửa:** cô lập quyền và Undo trước; tiếp theo là mô hình override bền vững, hợp đồng import và recommendation scope; sau đó mới khóa oracle và tinh chỉnh clustering.