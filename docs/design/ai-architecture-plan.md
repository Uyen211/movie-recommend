# Kế Hoạch Thiết Kế Hệ Thống AI Chi Tiết — `MovieRecommendation`

> **Nguyên tắc cốt lõi:** Không xây AI theo kiểu "ghép prompt + gọi 1 API LLM rồi tin kết quả". Hệ thống AI của `MovieRecommendation` được thiết kế thành **7 phân hệ có ranh giới dữ liệu, thuật toán nền xác định, bộ lọc bảo vệ (guardrails), chế độ dự phòng (fallback) và bộ đánh giá tiếng Việt (offline evals)**.
> **Triết lý Human-in-the-loop:** AI tự động làm trước (Zero-Effort Default) → Con người là người quyết định cuối cùng và toàn quyền chỉnh sửa thủ công hoặc ra lệnh cho AI (có Preview & Undo).

---

## 1. Tổng Quan Kiến Trúc AI (7 Phân Hệ)

```text
[Dữ liệu đầu vào: Thêm 1 chạm / Dán danh sách / CSV / Nhật ký tiếng Việt / Lệnh AI]
        │
        ▼
(1) Entity Linking & TMDB Enrichment (Xác định danh tính phim thật, chống trùng/remake)
        │
        ├──► (2) Dual-Layer Embedding Pipeline (gemini-embedding-2, 768 dims, pgvector)
        │         • Catalog Vector (chung: metadata TMDB)
        │         • Private Note Vector (riêng từng user, tuyệt đối không rò sang catalog chung)
        │
        ├──► (3) Vietnamese Diary Signal Extractor (gemini-3.5-flash-lite, Structured JSON)
        │         • Tách rõ: liked_aspects | disliked_aspects | avoidances | mood_tags | movie_mentions
        │         • Chống bẫy phủ định ("ghét kết buồn" ≠ kéo gần phim kết buồn)
        │
        ├──► (4) Hybrid Auto-Organize & Clustering Engine (Metadata + NumPy mutual-kNN + LLM Naming)
        │         • Tầng A: Luật metadata (Collection, Đạo diễn, Thập niên/Quốc gia)
        │         • Tầng B: Mutual-kNN Cosine Graph (NumPy) tìm cụm cảm xúc/chủ đề ẩn
        │         • Tầng C: LLM chỉ đặt tên/mô tả cụm (tách biệt với logic thành viên)
        │         • Bất biến: Luôn tôn trọng pinned / manual_renamed / excluded_by_user / hidden_edges
        │
        ├──► (5) Multi-Stage Hybrid Recommendation ("Tối Nay Xem Gì?")
        │         • Scope + Intent Parser (Hard Filters vs Soft Preferences)
        │         • Multi-Source Recall (pgvector + TMDB recommendations/discover + Graph neighbors)
        │         • RRF Fusion + Multi-Cluster Taste Rerank + Avoidance Penalty + MMR Diversity
        │         • Grounded Explanation (gemini-helium chỉ giải thích trên shortlist TMDB đã xác minh)
        │
        ├──► (6) Controlled AI Canvas Patch Engine (Command Pattern + Optimistic Lock + Undo)
        │         • AI chỉ sinh danh sách lệnh nghiệp vụ có schema (CreateGroup, MoveNode, AddEdge...)
        │         • Server kiểm tra owner_id, ID thật, base_revision, xung đột pinned/excluded
        │         • Preview Diff → Transaction nguyên tử → Lưu snapshot vào ai_action_logs (Undo 1 chạm)
        │
        └──► (7) Guardrails, Degraded Mode Fallback & Vietnamese Offline Evals
                  • Prompt-injection defense · Token/Rate cap · Fallback không cần Gemini · Golden Eval Suite
```

---

## 2. Chi Tiết Kỹ Thuật Từng Phân Hệ

### Phân hệ 1: Entity Linking & Metadata Enrichment (Không để LLM bịa ID)
- **Ưu tiên nguồn:** Nếu import có `tmdb_id` / `imdb_id` → ghép trực tiếp. Luôn lưu `media_type` (`movie` | `tv`) để tránh trùng namespace.
- **Khớp tên tự do / tiếng Việt:** Gọi TMDB `/3/search/movie` (`vi-VN`, fallback từng trường thiếu sang `en-US`) kèm năm nếu tách được. Chuẩn hóa Unicode & so khớp không dấu.
- **Xử lý mơ hồ / Remake:** Nếu điểm khớp không rõ ràng (nhiều bản remake hoặc nhiều ứng viên cùng điểm) → đưa vào hàng đợi **Chọn nhanh poster + năm** thay vì đoán bừa; tuyệt đối không cho LLM tự bịa `tmdb_id`.
- **Phân biệt trạng thái:** Dán link bài review/giới thiệu → mặc định vào `watchlist` (*Muốn xem*) + lưu `source_url`; thao tác *Đã xem* hoặc import lịch sử mới ghi `watched` (chấp nhận `watched_at = NULL`, `rating = NULL`).

### Phân hệ 2: Dual-Layer Embeddings & Vector Search (`gemini-embedding-2` + `pgvector`)
- **Model:** `gemini-embedding-2` (bản stable, hỗ trợ >100 ngôn ngữ, tự chuẩn hóa ở chiều rút gọn). Khởi điểm **768 chiều** (có thể benchmark 1536 sau).
- **Tách biệt 2 lớp vector (chống rò rỉ riêng tư & chống nhiễu):**
  - `movie_catalog_embeddings` (dùng chung): gộp tên gốc + tên Việt + tóm tắt + thể loại + từ khóa + đạo diễn + quốc gia + thập niên. Có thể gắn HNSW index (`vector_cosine_ops`, 768 ≤ giới hạn 2.000 chiều của pgvector).
  - `user_note_embeddings` (riêng từng `owner_id`): nhúng cảm nhận/nhật ký cá nhân của người dùng. Tuyệt đối không đưa vào bảng catalog chung.
- **Metadata chống lỗi migration:** Mỗi vector lưu `model_id`, `dimensions`, `purpose`, `content_hash`, `template_version`, `created_at`. Chỉ re-embed khi `content_hash` đổi; không bao giờ tính cosine giữa 2 model khác nhau.
- **Chiến lược truy vấn:** Thư viện cá nhân (20–500 phim) dùng **lọc `WHERE owner_id = :uid` + exact cosine search** (500 vector × 768 float32 chỉ ≈ 1,46 MiB — chính xác 100%, tránh lỗi thiếu kết quả của ANN pre-filter).

### Phân hệ 3: Trích Xuất Tín Hiệu Nhật Ký Tiếng Việt & Liên Kết Phim
- **Model:** `gemini-3.5-flash-lite` qua `google-genai` Python SDK (`client.interactions.create` hoặc `generate_content` theo chuẩn SDK v3.12, Structured Output ép theo Pydantic model `DiarySignalExtraction`).
- **Schema đầu ra (`DiarySignalExtraction`):**
  - `liked_aspects: list[str]` (VD: `"kể chuyện qua lời khai mâu thuẫn"`, `"nhịp nhanh"`)
  - `disliked_aspects: list[str]` (VD: `"nửa đầu lê thê"`)
  - `avoidances: list[str]` (VD: `"kết buồn"`, `"cảnh hù jumpscare"`)
  - `mood_tags: list[str]` (VD: `"u buồn"`, `"hoài niệm"`, `"căng não"`)
  - `mentioned_titles: list[{ raw_text, relation_quote }]` → Chuyển sang bộ Entity Linker để khớp với phim thật trong thư viện/TMDB → tự tạo cạnh `movie_links` với `source = "user_note"` và trích dẫn nguyên văn câu nhật ký!
- **Giải quyết bẫy phủ định:** Embedding thuần thường kéo câu *"Tôi ghét phim có kết buồn"* về gần các phim kết buồn. Việc tách trường `avoidances` và `disliked_aspects` giúp tầng Rerank **trừ điểm/loại bỏ** thay vì cộng điểm nhầm.

### Phân hệ 4: Hybrid Auto-Organize & Clustering (Đa Thư Mục + Bền Vững Chỉnh Sửa Tay)
- **Tách bạch `Cluster` (tính toán nội bộ) khỏi `Folder` (thực thể người dùng nhìn thấy):** Một phim có thể thuộc nhiều thư mục cùng lúc (VD: vừa ở *"Vương Gia Vệ"* vừa ở *"Những cuộc gặp lỡ nhịp"*).
- **3 tầng gom nhóm:**
  1. **Tầng Metadata (0 chi phí LLM, tức thì):** Gom theo `belongs_to_collection` (series/franchise), cùng Đạo diễn (≥ 2 phim), và nhóm dự phòng theo Thể loại/Quốc gia/Thập niên khi thư viện còn nhỏ.
  2. **Tầng Ngữ nghĩa (NumPy Mutual-kNN Cosine Graph):** Tính ma trận cosine trên vector (catalog + positive note signals), chỉ giữ cạnh khi cả 2 phim nằm trong top-k láng giềng của nhau và vượt ngưỡng `tau` (tránh hiệu ứng nối dây chuyền của connected components). Phim không đủ liên kết nằm ở vùng *"Chưa phân loại"* thay vì bị ép vào nhóm sai. *(Chỉ cân nhắc thêm `scikit-learn` Agglomerative/HDBSCAN nếu eval thực tế chứng minh tốt hơn baseline NumPy).*
  3. **Tầng Đặt tên (LLM Naming):** Chỉ gửi danh sách tiêu đề + từ khóa + cụm mood của từng cụm cho `gemini-3.5-flash-lite` đặt tên ngắn tiếng Việt.
- **3 nguồn liên kết cạnh (`movie_links.source`):**
  - `metadata`: *Cùng đạo diễn / Cùng loạt phim* (dữ kiện xác định).
  - `user_note`: *Bạn từng so sánh trong nhật ký* (kèm trích dẫn câu viết).
  - `ai_inferred`: *Gợi ý cùng không khí/chủ đề* (kèm lý do ngắn, cho phép ẩn 1 chạm).
- **Bất biến khi chạy lại Auto-Organize:**
  - Giữ nguyên tên thư mục đã đổi (`manual_renamed = true`), vị trí đã ghim (`pinned = true`), cạnh đã ẩn (`hidden = true`).
  - Không bao giờ thêm lại phim vào thư mục mà user đã kéo ra (`folder_exclusions`).
  - Khớp cụm mới với cụm cũ theo độ chồng lấn thành viên (Jaccard overlap) để giữ ổn định ID và bố cục canvas.

### Phân hệ 5: Multi-Stage Hybrid Recommendation ("Tối Nay Xem Gì?")
1. **Phân tích ngữ cảnh & ý định (`QueryIntent`):**
   - Phạm vi: `current_folder` | `full_library` | `watchlist_only` | `discover_new`.
   - Tách **Bộ lọc cứng** (năm, thể loại, quốc gia, thời lượng tối đa, loại phim đã xem nếu `discover_new`) và **Sở thích mềm** (vibe, cách kể chuyện, điều muốn tránh).
2. **Tạo ứng viên đa nguồn (Candidate Recall, ~50–100 ứng viên thật từ TMDB/DB):**
   - Tìm kiếm vector (`pgvector`) từ vector ngữ cảnh yêu cầu + centroid các phim được thích trong phạm vi (không lấy trung bình mù quáng toàn bộ phim đã xem vì 1 người có nhiều gu khác nhau).
   - TMDB `/movie/{id}/recommendations` & `/discover/movie` áp dụng bộ lọc cứng.
   - Láng giềng đồ thị (cùng đạo diễn, collection, từ khóa chung với phim user chấm cao).
3. **Hợp nhất & Xếp hạng xác định (RRF + Preference Rerank + MMR):**
   - Áp dụng bộ lọc cứng (nếu phim thiếu dữ liệu `runtime`, đánh dấu rõ chứ không khẳng định đạt điều kiện thời lượng).
   - Kết hợp điểm ngữ nghĩa + điểm metadata bằng **Reciprocal Rank Fusion (RRF)**.
   - Cộng điểm khớp `liked_aspects`, **trừ điểm mạnh** nếu trùng `disliked_aspects` / `avoidances`.
   - Áp dụng **MMR (Maximal Marginal Relevance)** để top 5–6 gợi ý đa dạng, không lặp 5 phim y hệt nhau.
4. **Giải thích có bằng chứng (`gemini-helium`):**
   - Chỉ truyền top 6–8 ứng viên đã xác minh từ TMDB + trích dẫn nhật ký/phim liên quan của chính user.
   - Model chọn 3–6 phim phù hợp nhất và viết lý do tiếng Việt ngắn gọn, **bắt buộc dẫn chiếu** tới phim/câu ghi chú thật (VD: *"Vì bạn từng thích cách kể đa điểm nhìn ở Phim A và muốn phim dưới 110 phút"*).
   - Server kiểm tra chéo lại mọi `tmdb_id` trả về phải nằm trong shortlist đầu vào (tỷ lệ bịa phim = **0%**).

### Phân hệ 6: AI-Assisted Canvas Editing (Command Pattern + Guardrails + Undo)
- **Bộ lệnh nghiệp vụ chuẩn (dùng chung cho cả thao tác tay và AI):**
  `CreateGroup`, `RenameGroup`, `AddMembership`, `RemoveMembership`, `MoveNode`, `PinNode`, `AddEdge`, `HideEdge`, `UpdateNote`.
- **Luồng thực thi an toàn:**
  1. User gõ lệnh tiếng Việt tự nhiên (VD: *"Gom phim buồn kiểu Vương Gia Vệ vào thư mục 'Mưa & Cô Đơn', bỏ phim X ra, nối Past Lives với In the Mood for Love"*).
  2. Backend gửi ngữ cảnh thu gọn (danh sách folder/movie IDs hiện có trong phạm vi) cho `gemini-helium` (chỉ escalate sang `gemini-4-neon` nếu patch phức tạp không vượt qua bước validate).
  3. **Server Dry-Run & Guardrails:**
     - Kiểm tra `owner_id` và sự tồn tại của mọi `movie_id` / `folder_id` / `edge_id`.
     - Kiểm tra `base_revision` (optimistic locking — chống ghi đè thao tác tay vừa xảy ra).
     - Giới hạn tối đa số thao tác mỗi patch (VD: ≤ 30 ops) và cấm lệnh phá hủy ngoài danh sách.
     - Phát hiện xung đột với node đã `pinned` hoặc `manual_renamed` để cảnh báo rõ trong Preview.
  4. **Preview & Apply + Undo:** Trả về bản xem trước rõ ràng (*sẽ tạo 1 nhóm, thêm 3 phim, bỏ 1 phim, nối 1 cạnh*). Khi user bấm **Áp dụng**, thực thi trong 1 DB transaction nguyên tử và lưu bản chụp trước/sau vào `ai_action_logs` để **Hoàn tác (Undo)** 1 chạm.

### Phân hệ 7: Guardrails, Degraded Mode & Bộ Đánh Giá Tiếng Việt (`apps/api/evals/`)
- **Bảo mật Prompt Injection:** Nhật ký người dùng và mô tả TMDB được bọc trong ranh giới dữ liệu không tin cậy; LLM không bao giờ có quyền chạy SQL, gọi API ghi dữ liệu tự động hay đọc dữ liệu user khác.
- **Kiểm soát chi phí & Rate-limit:** Cache embedding theo `content_hash`, cache metadata TMDB trong DB, giới hạn tần suất gọi Gemini theo user, timeout rõ ràng + retry có backoff giới hạn.
- **Chế độ dự phòng (Degraded Mode):** Khi Gemini lỗi / 429 / hết quota → web vẫn chạy bình thường với Auto-Organize theo Metadata + Vector đã cache, tìm kiếm & lưu phim TMDB, chỉnh sửa thủ công trên Canvas, và gợi ý xếp hạng xác định kèm lý do theo mẫu (hiển thị banner nhẹ báo tính năng AI đang tạm nghỉ).
- **Bộ đánh giá tự động (`apps/api/evals/`):**
  - Tập test vàng tiếng Việt gồm: câu phủ định (*"không thích kết buồn"*), khen-chê xen kẽ (*"diễn viên hay nhưng nửa đầu lê thê"*), tên phim trùng/remake, yêu cầu thiếu dữ kiện.
  - Bắt buộc đạt: **0%** truy cập chéo user (BOLA), **0%** bịa phim ngoài shortlist, **0%** vi phạm bộ lọc cứng, **0%** ghi đè chỉnh sửa thủ công đã ghim/loại trừ, **100%** rollback nguyên tử khi patch lỗi.
