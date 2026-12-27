# Giai Đoạn 1: Đặc Tả Yêu Cầu 2 Phía (User + Dev/Ops) — `MovieRecommendation`

> **Nguồn đầu vào:** [`hoithoai.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/hoithoai.md), [`codex-phase-a-research.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/research/codex-phase-a-research.md), [`codex-phase-a2-tech-ai.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/research/codex-phase-a2-tech-ai.md), [`ai-architecture-plan.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/design/ai-architecture-plan.md).
> **Định dạng tuân thủ:** `system-v3/core/product-decisions.md` (Outcome, Invariants, Assumptions, Exclusions, Acceptance Oracles).

---

## 1. Tách Bài Toán Khỏi Giải Pháp & Outcome Mong Muốn

- **Chân dung người dùng mục tiêu:** Người rất mê xem phim, thích lưu giữ cảm xúc/phân cảnh/link và nhìn thấy mối liên hệ giữa các bộ phim, **nhưng cực kỳ lười**:
  - Ngại nhập từng trường (ngày xem, điểm số, đạo diễn, thể loại).
  - Ngại tự tạo thư mục và phân loại thủ công từ đầu.
  - Thường xuyên mở web/app nhưng không biết tối nay xem phim gì tiếp theo.
- **Outcome đo được (Quality-in-Use, ISO 25019):**
  1. **Zero-Friction Capture:** Thêm 1 phim đã xem/muốn xem trong ≤ 2 thao tác (không bắt buộc ngày xem, điểm hay review); dán một danh sách 10 tựa phim hoặc nhập CSV tạo ra thư viện hoàn chỉnh trong < 15 giây mà không cần tự điền metadata.
  2. **Instant Structure Without Effort:** Ngay sau khi thêm phim, người dùng thấy ngay thư viện đã được tự động gom nhóm và liên kết trên Canvas (và Danh sách) mà chưa cần kéo thả một node nào.
  3. **Human Sovereignty Over AI:** Mọi chỉnh sửa thủ công (đổi tên nhóm, kéo/ghim poster, bỏ phim khỏi nhóm, ẩn cạnh) **không bao giờ bị mất** khi hệ thống tự động sắp xếp lại; đồng thời người dùng có thể gõ yêu cầu tiếng Việt tự nhiên để AI thực hiện cùng các thao tác đó với **Preview Diff + Undo 1 chạm**.
  4. **Grounded "Pick Tonight" Recommendation:** Người dùng chọn được phim phù hợp cho tối nay từ thư mục đang mở, watchlist hoặc kho phim mới với lý do giải thích trích dẫn đúng phim/nhật ký thật của chính họ (0% phim bịa).

---

## 2. Yêu Cầu Chức Năng (Functional Requirements — Góc Nhìn Người Dùng Lười)

### FR-01: Tài khoản & Cô lập dữ liệu cá nhân
- **FR-01.1:** Đăng ký, đăng nhập, đăng xuất bằng Email + Mật khẩu qua Supabase Auth.
- **FR-01.2:** Mọi dữ liệu thư viện, thư mục, canvas, nhật ký, link và lịch sử AI đều thuộc riêng `owner_id` xác minh từ JWT; tuyệt đối không lộ hay sửa được dữ liệu người khác.

### FR-02: Lưu Phim Siêu Nhanh & Nhập Thư Viện Cũ (Zero-Effort Capture)
- **FR-02.1 (1-Tap Capture):** Tìm phim tiếng Việt/tiếng Anh (hỗ trợ tìm không dấu) → bấm 1 chạm *Đã xem* hoặc *Muốn xem*. Cho phép bỏ trống `watched_at`, `rating`, `note`.
- **FR-02.2 (Bulk Paste — Tên phim & Link):** Ô dán nhiều dòng (VD: mỗi dòng 1 tên phim, hoặc kèm năm, hoặc dán URL trang xem/bài giới thiệu). Hệ thống tự nhận diện qua TMDB, tự điền poster/năm/đạo diễn/quốc gia/collection/từ khóa, chống trùng lặp (idempotent).
- **FR-02.3 (CSV Import):** Nhập file CSV (hỗ trợ cột kiểu Letterboxd/IMDb như `Name/Title`, `Year`, `Rating`, `Watched Date`, `TMDB ID`/`IMDb ID`). Ưu tiên khớp ID trước, khớp tên+năm sau.
- **FR-02.4 (Disambiguation cho Remake/Trùng tên):** Nếu một dòng có nhiều bản phim trùng tên (remake/nhiều năm), hiển thị danh sách ứng viên kèm **poster + năm + đạo diễn** để người dùng chạm chọn nhanh; không tự đoán bừa và không để LLM bịa ID.
- **FR-02.5 (Phân biệt Link & Trạng thái):** Mỗi phim hỗ trợ lưu tách biệt 2 loại link:
  - `discovery_url` (*Link bài viết/nguồn khiến mình muốn xem phim này* — mặc định vào *Muốn xem*).
  - `watch_url` (*Link trang web mình đã/sẽ mở xem phim này*).

### FR-03: Tự Động Phân Nhóm & Canvas Thư Viện (Library Canvas)
- **FR-03.1 (Auto-Organize 3 tầng):**
  - Tầng Metadata (tức thì, 0 LLM): gom theo loạt phim (`belongs_to_collection`), cùng đạo diễn (≥ 2 phim), hoặc thể loại/quốc gia/thập niên.
  - Tầng Ngữ nghĩa (NumPy mutual-kNN cosine trên embedding phim + tín hiệu tích cực từ nhật ký): tạo nhóm theo không khí/chủ đề; phim lạc lõng nằm ở *"Chưa phân loại"* thay vì ép gộp sai.
  - Tầng Đặt tên: LLM đặt tên tiếng Việt ngắn gọn cho cụm ngữ nghĩa (tách khỏi logic thành viên).
- **FR-03.2 (Đa thư mục — Shared Movie Record):** Một bộ phim có thể thuộc nhiều thư mục cùng lúc (hiển thị nhiều node trên canvas nếu cần) nhưng dùng chung 1 bản ghi phim, điểm số và nhật ký.
- **FR-03.3 (3 Nguồn Liên Kết Minh Bạch):** Mọi đường nối giữa 2 phim hiển thị rõ nhãn & màu theo nguồn:
  - `metadata`: *Cùng đạo diễn / Cùng loạt phim*.
  - `user_note`: *Bạn từng nhắc trong nhật ký* (trích dẫn câu gốc).
  - `ai_inferred`: *AI gợi ý cùng không khí/chủ đề* (kèm lý do ngắn, ẩn được bằng 1 chạm).
- **FR-03.4 (Song song Canvas ↔ Danh sách Netflix-style):** Người dùng có thể chuyển tức thì giữa **Library Canvas trực quan** (zoom, pan, thu gọn nhóm, lọc cạnh khi chọn phim) và **Chế độ Thư viện/Danh sách** (hàng poster ngang theo thư mục kiểu Netflix để duyệt cực nhanh).
- **FR-03.5 (Chỉnh sửa thủ công & Bất biến bảo toàn):**
  - Tạo/đổi tên/xóa thư mục; kéo thả phim vào/ra thư mục; ghim vị trí node (`pinned`); thêm/ẩn liên kết.
  - **Invariant:** Khi chạy lại Auto-Organize, hệ thống **bắt buộc giữ nguyên** tên thư mục đã sửa tay (`manual_renamed`), vị trí đã ghim (`pinned`), cạnh đã ẩn (`hidden`), và không bao giờ nhét lại phim vào thư mục mà user đã chủ động loại ra (`folder_exclusions`).

### FR-04: Canvas Riêng Của Từng Phim & Nhật Ký Cảm Xúc (Movie Detail Canvas)
- **FR-04.1 (Dựng sẵn, không bắt thiết kế trang):** Mở bất kỳ poster nào là có ngay Movie Detail Canvas gồm: thẻ metadata phim (poster, năm, thời lượng, đạo diễn, thể loại), ô ghi chú nhanh 1 câu / nhật ký cảm xúc, chấm điểm tùy chọn (1–10 hoặc 0.5–5 sao), 2 loại link (`discovery_url` & `watch_url`).
- **FR-04.2 (Thẻ ghi chép trực quan trên Movie Canvas):** Cho phép thêm/kéo thả/sửa/xóa các thẻ tự do trên canvas riêng của phim: *Phân cảnh đáng nhớ*, *Cảm nhận sau lần xem lại*, *Link bài phân tích*, hoặc *Thẻ liên kết tới phim khác* (bấm vào mở ngay phim đầu bên kia và tự đồng bộ cạnh `user_note` lên Library Canvas).
- **FR-04.3 (Trích xuất tín hiệu tiếng Việt tự động):** Khi người dùng lưu nhật ký, hệ thống tự trích xuất `liked_aspects`, `disliked_aspects`, `avoidances` (xử lý phủ định), `mood_tags`, và `mentioned_titles` (tự đề xuất hoặc nối cạnh `user_note`). Người dùng xem và sửa/xóa được các thẻ tín hiệu này nếu AI hiểu sai.

### FR-05: Chỉnh Sửa Có Trợ Giúp Của AI (Dual-Mode AI Editing + Undo)
- **FR-05.1 (Lệnh tiếng Việt tự nhiên):** Khung lệnh AI trên cả Library Canvas và Movie Detail Canvas cho phép mô tả mong muốn (VD: *"Gom các phim buồn chậm kiểu Vương Gia Vệ vào thư mục 'Mưa & Cô Đơn', bỏ phim X ra, nối Past Lives với In the Mood for Love"*).
- **FR-05.2 (Bộ lệnh chuẩn & Preview Diff):** AI chỉ sinh danh sách lệnh có schema (`CreateGroup`, `RenameGroup`, `AddMembership`, `RemoveMembership`, `MoveNode`, `PinNode`, `AddEdge`, `HideEdge`, `UpdateNote`). Backend kiểm tra quyền, ID thật, `base_revision` và cảnh báo nếu đụng node đã `pinned`. Hiển thị **Preview Diff** rõ ràng → người dùng bấm **Áp dụng** hoặc **Hủy**.
- **FR-05.3 (Undo 1 chạm):** Mọi lần áp dụng AI Patch đều lưu snapshot trước/sau vào `ai_action_logs` và hiển thị nút **Hoàn tác (Undo)** khôi phục nguyên trạng trong 1 transaction nguyên tử.

### FR-06: Gợi Ý Phim Thông Minh ("Tối Nay Xem Gì?")
- **FR-06.1 (4 Phạm vi linh hoạt):**
  - *Trong danh sách Muốn xem (Watchlist)* — giải quyết nỗi đau "lưu quá nhiều không biết chọn gì".
  - *Khám phá phim mới từ Thư mục đang mở* (dùng các phim trong thư mục đó làm ngữ cảnh).
  - *Khám phá phim mới từ Toàn thư viện*.
  - *Khám phá phim mới theo mô tả tự do* (kể cả khi thư viện còn ít phim).
- **FR-06.2 (Bộ lọc cứng + Mô tả tiếng Việt tự nhiên):** Hỗ trợ tag lọc nhanh (Thể loại, Năm/Thập niên, Quốc gia, Thời lượng tối đa) kết hợp ô mô tả tự do (VD: *"tối nay có 100 phút, muốn trinh thám kể phi tuyến tính, nhịp nhanh, không thích kết buồn"*).
- **FR-06.3 (Grounded Explanations & 1-Tap Save):** Trả về 3–6 phim thật đã xác minh từ TMDB (tự loại phim đã xem khi ở chế độ khám phá mới), kèm **lý do giải thích bám sát nhật ký/lịch sử của chính user**, badge độ khớp và nút 1 chạm lưu vào *Muốn xem*.

---

## 3. Yêu Cầu Phi Chức Năng (NFR — 2 Phía User & Dev/Ops)

| Nhóm | Mã | Ngưỡng / Ràng buộc cụ thể |
|---|---|---|
| **Hiệu năng UI** | NFR-01 | Tải màn hình chính < 2.5s trên local; chuyển đổi Canvas ↔ Danh sách mượt; Canvas giữ phản hồi mượt với 100–300 poster (thu gọn nhóm, chỉ hiện cạnh liên quan khi chọn node, memo custom node). |
| **Ngôn ngữ & IME** | NFR-02 | `<html lang="vi">` động; font đủ dấu tiếng Việt không cắt dấu; không submit/lọc gãy khi gõ Telex/VNI (`isComposing === true`); tìm kiếm phim hỗ trợ không dấu. |
| **Accessibility** | NFR-03 | Đạt WCAG 2.2 AA (contrast tính cơ học ≥ 4.5:1 cho text thường, target size ≥ 24×24px hoặc ngoại lệ hợp lệ, focus restoration sau đóng modal, hỗ trợ `prefers-reduced-motion: reduce`). |
| **Bảo mật & Quyền** | NFR-04 | Xác thực Supabase JWT qua JWKS ở FastAPI; 100% endpoint kiểm tra `owner_id` từ token (0 lỗ hổng BOLA/IDOR); API key TMDB/Gemini chỉ nằm trên backend; `.env`/`.env.md` tuyệt đối không lên Git; nhật ký riêng không đưa vào catalog chung hay log. |
| **Độ tin cậy AI & Fallback** | NFR-05 | 0% bịa `tmdb_id` ngoài shortlist; 0% vi phạm bộ lọc cứng; không gọi TMDB/Gemini bên trong DB transaction; timeout rõ ràng cho mọi external HTTP call; Degraded Mode tự hoạt động bằng Metadata + Vector cache khi Gemini lỗi/429. |
| **Vận hành & Docker RAM** | NFR-06 | Chạy trọn bộ 2 container (`web:3001` + `api:8000`) nối Hosted Supabase trong giới hạn Docker RAM **3.68 GiB** (1 API worker, NumPy nhẹ không kéo dependency nặng không cần thiết). |
| **Pháp lý TMDB** | NFR-07 | Hiển thị logo TMDB và dòng thông báo bắt buộc *"This product uses the TMDB API but is not endorsed or certified by TMDB."* trong footer/about. |

---

## 4. Invariants, Assumptions & Exclusions

- **Invariants (Tuyệt đối không được sai):**
  1. `owner_id` luôn rút từ JWT đã xác minh — không tin body/query/LLM.
  2. Auto-organize & AI Patch không bao giờ ghi đè âm thầm `pinned`, `manual_renamed`, `folder_exclusions`, `hidden_edges`.
  3. Mọi phim trong kết quả gợi ý hoặc liên kết đều phải có bản ghi thật (từ TMDB hoặc thư viện user) — không chấp nhận phim ảo do LLM bịa.
  4. Mọi AI Patch áp dụng theo transaction nguyên tử (hoặc thành công toàn bộ, hoặc rollback 100% không để trạng thái dở dang).
- **Assumptions cần kiểm chứng:**
  - `unverified`: `gemini-embedding-2` (768d) + `gemini-3.5-flash-lite`/`gemini-helium` xử lý chính xác tiếng Việt có phủ định và tên phim phiên âm (sẽ kiểm chứng ở Spike Giai đoạn 2 + AI Evals Giai đoạn 3).
  - `unverified`: Hosted Supabase project hiện tại đã hỗ trợ `pgvector` extension (sẽ kiểm chứng ở Spike Giai đoạn 2).
- **Exclusions:** Xem [`work-profile.json`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/work-profile.json) (không stream video, không mạng xã hội công khai, không chạy Supabase local trong Docker, không sửa `build-skill`).

---

## 5. Bảng Acceptance Oracles Đo Được

| Mã | Kịch bản kiểm chứng | Oracle (Điều kiện PASS) |
|---|---|---|
| AO-01 | Dán 5 tựa phim (gồm 1 tên trùng remake + 1 link bài viết) | Nhận diện đúng TMDB, bật chọn poster cho tên trùng, link bài viết vào *Muốn xem*, dán lại lần 2 không tạo trùng. |
| AO-02 | Chạy Auto-Organize → User đổi tên 1 nhóm, ghim 1 poster, kéo 1 phim ra khỏi nhóm → Chạy lại Auto-Organize | Tên nhóm giữ nguyên, tọa độ poster ghim giữ nguyên, phim đã kéo ra không bị thêm lại. |
| AO-03 | Mở Movie Detail Canvas → Viết nhật ký tiếng Việt Telex có nhắc tên 1 phim khác + 1 câu phủ định *"ghét kết buồn"* | Lưu không gãy IME; tạo cạnh `user_note` trích câu gốc; trích xuất `avoidances` chứa *"kết buồn"*. |
| AO-04 | Nhập lệnh AI sửa Canvas → Xem Preview → Áp dụng → Bấm Undo | Preview liệt kê đúng ops; sau Apply trạng thái cập nhật đúng; sau Undo khôi phục 100% trạng thái cũ. |
| AO-05 | Gợi ý "Tối nay xem gì?" với bộ lọc *phim mới, < 120 phút, không kết buồn* | 100% kết quả là phim thật từ TMDB, không chứa phim đã xem, không vi phạm thời lượng (hoặc ghi rõ thiếu dữ liệu), lý do dẫn chiếu nhật ký thật. |
| AO-06 | BOLA / Security & Degraded Mode | User B gọi API đọc/sửa/patch tài nguyên User A trả `403/404` và không đổi dữ liệu; khi Gemini mock 429, web vẫn mở Canvas, lưu phim và gợi ý bằng fallback xác định không crash. |

---

## 6. Bổ Sung Chốt Chặt Sau Phản Biện Codex Giai Đoạn 1 (`codex-stage-1.md`)

Tất cả các phát hiện Critical (`C1–C2`) và High (`H1–H10`) đã được đưa thành quy tắc bắt buộc:

1. **C1 — Chống BOLA ở tầng quan hệ & tác vụ nền:** Tách rạch ròi `movies_catalog` (chung) với `user_movies` (riêng theo `owner_id`). Mọi bảng quan hệ (`folder_items`, `folder_exclusions`, `movie_links`, `movie_canvas_blocks`, `ai_action_logs`) đều dùng ràng buộc khóa ngoại ghép `(owner_id, ...)` và xác minh 100% ID tham chiếu thuộc `owner_id` trong cùng transaction trước khi commit.
2. **C2 — Undo an toàn bằng Inverse Operations + Optimistic Lock:** Không dùng khôi phục snapshot toàn cục (tránh xóa nhầm chỉnh sửa tay phát sinh sau Apply). Mỗi AI Patch lưu `inverse_ops_json` + `affected_entity_ids` + `applied_revision` + `idempotency_key`. Khi bấm Undo, server kiểm tra `canvas_state.revision` và xem các thực thể bị tác động có bị chỉnh tay sau đó không; nếu có chỉnh sửa xen giữa → trả `409 Conflict` nêu rõ xung đột thay vì âm thầm ghi đè.
3. **H1–H2 — Danh tính Folder độc lập Cluster & Bảo toàn toàn diện ý định người dùng:**
   - Mọi chỉnh sửa **do tay người dùng** HOẶC **do AI thực hiện sau khi người dùng bấm Áp dụng** đều có cùng mức độ bảo toàn (`origin = 'manual' | 'ai_patch'`, đặt `manual_renamed = true` khi đổi tên, `pinned = true` khi di chuyển/ghim).
   - Khi user xóa 1 thư mục tự động, lưu `auto_rule_key` vào bảng `deleted_auto_folders` (tombstone) để lần Auto-Organize sau không tự dựng lại.
   - Bổ sung thao tác *"Đặt lại quản lý tự động"* nếu user muốn nhả khóa thủ công.
4. **H3 — Chống Stale AI Job ghi đè nhật ký:** `user_movies` có cột `note_revision INTEGER NOT NULL DEFAULT 1`. Tác vụ trích xuất tín hiệu AI & nhúng vector nhật ký mang `note_revision`; trước khi ghi vào DB phải kiểm tra `note_revision` còn khớp và bản ghi chưa bị xóa.
5. **H4–H7 — Recommendation Scope, Bộ lọc cứng 3 trạng thái, Cold-Start & Grounded Explanation:**
   - Tách `context_scope` (`folder` | `library` | `query_only`) khỏi `candidate_scope` (`watchlist` | `discover_unseen`).
   - Bộ lọc cứng phân biệt 3 trạng thái: `known_match` | `known_violation` | `unknown`. Phim `unknown` (VD thiếu `runtime_minutes` khi lọc `<100 phút`) **không** lọt vào tập đạt chuẩn; chỉ hiện ở mục phụ nếu user chọn mở rộng.
   - Cold-start (0 rating / 0 note): dùng tín hiệu từ truy vấn hiện tại + metadata, gắn nhãn *"Dựa trên yêu cầu tối nay"*, tuyệt đối không bịa *"vì bạn thích..."*.
   - Giải thích có cấu trúc `{ claim, evidence_user_movie_id?, quote?, polarity }` được server đối chiếu tồn tại & quyền sở hữu trước khi trả về.
6. **H8–H10 — Merge Policy khi Import & An toàn URL (0 SSRF):**
   - Import tách bước ghi nhận (tức thì) và hàng đợi disambiguation gộp cho các dòng trùng tên/remake (không chặn dòng đã rõ).
   - Quy tắc merge: `NULL` không bao giờ ghi đè giá trị đang có; `watched` không bao giờ tự hạ xuống `watchlist`; import trùng là idempotent.
   - **An toàn Link (0 SSRF):** Backend **KHÔNG** tự fetch nội dung từ URL người dùng dán; chỉ chuẩn hóa và chấp nhận scheme `http://` hoặc `https://` (chặn tuyệt đối `javascript:`, `data:`, `file:`) rồi lưu an toàn vào `discovery_url` / `watch_url`.

