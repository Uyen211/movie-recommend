# Decision Dossier (MADR) — `MovieRecommendation`

> **Tuân thủ:** `system-v3/core/system-design.md` (Mental Map 6 chiều, Invariants, Phản biện mạnh nhất, Revisit Triggers).
> **Bằng chứng sống (Live Spike 27/12/2026):**
> - Hosted Supabase PostgreSQL `17.12` kết nối thành công qua `DIRECT_URL` & `DATABASE_URL` (`prepare_threshold=None`), `pgvector 0.8.2` sẵn sàng bật.
> - Supabase JWKS trả `200 OK`, 1 khóa ký **`ES256`**.
> - TMDB API v3 trả dữ liệu phim `vi-VN` kèm `credits, keywords, recommendations`.
> - Gemini API xác nhận hoạt động trực tiếp với `gemini-embedding-2` (768 chiều), `gemini-3.5-flash-lite`, `gemini-helium`, `gemini-4-neon`.

---

## ADR-01: Chọn Kiến Trúc 2 Service (`React/Vite TS` + `FastAPI Python`) + Hosted Supabase

- **Bối cảnh:** Ứng dụng có 2 mặt tải khác nhau: (1) Frontend Canvas 2 cấp nặng tương tác (`@xyflow/react` v13 + Netflix-style poster rails), và (2) Backend AI chuyên sâu (dual-layer embeddings, NumPy mutual-kNN clustering, RRF/MMR reranking, Vietnamese negation extraction, AI Canvas Patch + Offline Evals). Giới hạn Docker RAM là `3.68 GiB`.
- **Các phương án đã xét:**
  1. *Full TypeScript (Vite + Fastify + Drizzle)* — ưu điểm chung ngôn ngữ, nhưng yếu về vòng lặp thử nghiệm thuật toán vector/clustering/evals.
  2. *3 Services (Vite + Fastify API + Python AI Service)* — thừa network boundary, internal auth và nhân đôi RAM trong Docker `3.68 GiB`.
  3. **Đã chọn: 2 Services (`apps/web` Vite React TS + `apps/api` FastAPI Python 3.12 + NumPy + `pgvector` + `google-genai`) + Hosted Supabase**.
- **Đồng bộ hợp đồng API:** FastAPI tự xuất OpenAPI 3.1 → `openapi-typescript` sinh type TS tự động cho `apps/web` (không duy trì DTO 2 nơi bằng tay).
- **Phản biện mạnh nhất chống lại phương án chọn:** Hai ngôn ngữ (TS + Python) tăng nhẹ chi phí cấu hình toolchain và CI (cần chạy cả `pytest` + `vitest` + sinh OpenAPI types).
- **Cách giảm thiểu:** Quản lý gọn bằng `uv` (Python) + `pnpm` (Web), 1 script đồng bộ OpenAPI, 2 Dockerfile multi-stage nhẹ, 1 uvicorn worker để giữ RAM an toàn dưới `3.68 GiB`.
- **Revisit Triggers:** Nếu số người dùng đồng thời tăng mạnh gây nghẽn CPU clustering trên API process → tách worker nền (Celery/ARQ) nhưng vẫn giữ chung codebase Python.

---

## ADR-02: Dual-Layer Embeddings (`gemini-embedding-2`, 768d) & Chiến Lược `pgvector`

- **Quyết định:**
  - Dùng `gemini-embedding-2` với `output_dimensionality=768` (tự chuẩn hóa L2).
  - Tách bảng `movie_catalog_embeddings` (metadata công khai TMDB) khỏi `user_note_embeddings` (nhật ký riêng từng `owner_id`, không bao giờ rò sang catalog chung).
  - Lưu kèm `model_id`, `dimensions`, `purpose`, `content_hash`, `template_version`.
  - Truy vấn thư viện cá nhân (20–500 phim) bằng `WHERE owner_id = :uid` + **exact cosine distance** (tránh lỗi thiếu kết quả của ANN pre-filter); chỉ tạo HNSW index (`vector_cosine_ops`) trên `movie_catalog_embeddings`.
- **Phản biện mạnh nhất:** 768 chiều có thể mất một phần chi tiết ngữ nghĩa so với 1536 chiều; và exact scan sẽ chậm nếu 1 user có > 5.000 phim.
- **Revisit Triggers:** Benchmark 768 vs 1536 trên bộ eval tiếng Việt nếu Recall@10 chưa đạt; bật HNSW iterative scan (`pgvector 0.8.2` hỗ trợ `hnsw.iterative_scan`) khi personal library vượt 2.000 phim/user.

---

## ADR-03: Tách `Cluster` Khỏi `Folder` & Command Pattern Cho AI Canvas Patch

- **Quyết định:**
  - Một phim có thể thuộc nhiều thư mục (`folder_items`), nhưng trỏ về 1 `user_movies` record duy nhất (dùng chung điểm, nhật ký, link).
  - Bảng `folder_exclusions` lưu vĩnh viễn cặp `(folder_id, user_movie_id)` người dùng đã chủ động kéo ra → lần Auto-Organize sau tuyệt đối không thêm lại.
  - Mọi thao tác sửa Canvas của AI phải đi qua cùng tập lệnh nghiệp vụ (`CreateGroup`, `RenameGroup`, `AddMembership`, `RemoveMembership`, `MoveNode`, `PinNode`, `AddEdge`, `HideEdge`, `UpdateNote`), kèm `base_revision` (optimistic lock) và lưu snapshot trước/sau vào `ai_action_logs` cho Undo nguyên tử.
- **Phản biện mạnh nhất:** Tập lệnh có giới hạn không thể thực hiện những yêu cầu tự do kỳ lạ (như đổi màu nền từng pixel) như freeform LLM JSON.
- **Lý do chấp nhận:** Bảo vệ 100% tính toàn vẹn dữ liệu, chống mất công sức chỉnh sửa thủ công và đảm bảo Undo nguyên tử.
