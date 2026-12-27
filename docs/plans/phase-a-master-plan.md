# Kế Hoạch Tổng Thể Triển Khai `MovieRecommendation` (Pha A v2 — Cập Nhật Python AI Backend + AI Architecture + GitHub Sync)

> **Bối cảnh:** Ý tưởng gốc từ chính người phát triển ([`hoithoai.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/hoithoai.md)).
> **Chân dung người dùng lõi:** Người mê xem phim, thích lưu cảm xúc/nhật ký và nhìn mối liên hệ giữa các phim, **nhưng cực kỳ lười** sắp xếp và hay không biết tối nay xem gì.
> **Triết lý AI xuyên suốt:** **AI tự động làm trước (Zero-Effort Default) → Con người là người quyết định cuối cùng và toàn quyền chỉnh sửa mọi thứ** (thủ công hoặc ra lệnh cho AI có Preview & Undo).

---

## 0. Kết Quả Research Kỹ Thuật Bổ Sung (Vì Sao Chuyển Sang Python Backend?)

Đối chiếu trực tiếp bằng `codex --search exec` ngày 27/12/2026 ([`codex-phase-a2-tech-ai.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/research/codex-phase-a2-tech-ai.md)):

1. **Tại sao nên dùng Python (`FastAPI`) cho Backend thay vì TypeScript (`Fastify`)?**
   - Bản kế hoạch trước chọn Full TS vì ưu tiên chia sẻ DTO khi coi phần AI chủ yếu là gọi API. Khi thiết kế hệ thống AI bài bản (**embeddings + vector retrieval + NumPy mutual-kNN clustering + hybrid RRF/MMR reranking + bộ offline evals tiếng Việt**), **Python thắng rõ ở vòng lặp thử nghiệm → đánh giá → đưa thẳng vào production** mà không cần tách thêm service thứ 3.
   - **Đồng bộ kiểu dữ liệu Frontend ↔ Backend không bị vỡ:** FastAPI (`0.169.0`) + Pydantic (`2.14.4`) tự xuất `openapi.json` → `openapi-typescript` sinh type TS chuẩn cho `apps/web` (React/Vite).
   - **Bảo mật Supabase Auth trên Python:** FastAPI xác thực trực tiếp Supabase JWT qua JWKS (`/auth/v1/.well-known/jwks.json`, hỗ trợ ES256/RS256 + cache key rotation) và tự lấy `owner_id` từ token đã xác minh.
   - **Vừa vặn Docker RAM `3.68 GiB`:** Chạy **2 service gọn (`web:3001` + `api:8000`)** nối **Hosted Supabase**, khởi điểm dùng **NumPy thuần** cho clustering 20–500 phim (500 vector × 768 float32 ≈ 1,46 MiB), chỉ cài thêm `scikit-learn` nếu eval chứng minh vượt trội.
2. **Phiên bản thực tế đã xác minh (27/12/2026):**
   - Frontend: Vite `8.4.6` · React + TypeScript · `@xyflow/react` `13.x` (MIT) · `openapi-typescript` `7.x`.
   - Backend & AI: Python `3.12.10` (`uv 0.13.10`) · FastAPI `0.169.0` · Pydantic `2.14.4` · `google-genai` `3.12.0` · SQLAlchemy + `psycopg3` · `pgvector` Python `0.5.1` · `NumPy`.
   - Model AI 3 tầng + Embedding (tài liệu chính thức Google AI Studio 27/12/2026):
     - Embedding: **`gemini-embedding-2`** (768 chiều).
     - Tầng 1 (trích xuất nhật ký, nhãn, đặt tên cụm): **`gemini-3.5-flash-lite`**.
     - Tầng 2 (gợi ý có bằng chứng & AI Canvas Patch): **`gemini-helium`**.
     - Tầng 3 (escalate khi patch đa ràng buộc phức tạp lỗi validate): **`gemini-4-neon`**.

---

## 1. Thiết Kế Hệ Thống AI Chi Tiết

Toàn bộ kiến trúc 7 phân hệ AI (không chỉ prompt + call API) được đặc tả đầy đủ tại [`docs/design/ai-architecture-plan.md`](file:///D:/Projects_Code/Web_App_Software/MovieRecommendation/docs/design/ai-architecture-plan.md):
1. **Entity Linking & TMDB Enrichment** (chống trùng/remake, không cho LLM bịa ID).
2. **Dual-Layer Embeddings (`gemini-embedding-2`, 768d) & `pgvector`** (tách vector catalog chung với vector nhật ký riêng của từng user; lọc `owner_id` + exact search cho thư viện cá nhân).
3. **Vietnamese Diary Signal Extractor** (tách `liked_aspects`, `disliked_aspects`, `avoidances`, `mood_tags`, `movie_mentions` → chống bẫy phủ định tiếng Việt).
4. **Hybrid Auto-Organize & Clustering** (Metadata deterministic + NumPy mutual-kNN cosine graph + LLM chỉ đặt tên cụm; tôn trọng `pinned`, `manual_renamed`, `excluded_by_user`, `hidden_edges`).
5. **Multi-Stage Hybrid Recommendation** (Intent parser → Multi-source recall → RRF + Multi-cluster taste rerank + Avoidance penalty + MMR diversity → `gemini-helium` giải thích bám sát bằng chứng).
6. **Controlled AI Canvas Patch Engine** (dùng chung bộ lệnh với thao tác tay, kiểm tra `owner_id` / ID thật / `base_revision`, Preview Diff → Transaction nguyên tử + Undo 1 chạm).
7. **Guardrails, Degraded Mode Fallback & Vietnamese Offline Evals (`apps/api/evals/`)**.

---

## 2. Kết Nối GitHub & Quy Tắc Push An Toàn

- **Repo đích:** Kết nối `D:\Projects_Code\Web_App_Software\MovieRecommendation` tới remote GitHub trong `.env.md` (`origin` → `Uyen211/movie-recommend.git`).
- **Bảo vệ tuyệt đối bí mật trước khi commit đầu tiên:**
  1. Tạo `.gitignore` **TRƯỚC** khi `git add` (loại trừ cứng `.env`, `.env.md`, `.env.*`, `*.log`, `node_modules/`, `.venv/`, `__pycache__/`).
  2. Tạo `.env.example` chỉ chứa tên biến (không có giá trị).
  3. Chạy `safety_scan.py` và kiểm tra `git status` / `git diff --cached` trước **MỖI** lần `git commit` + `git push`.
- **Nhịp push theo từng giai đoạn:** Push lên GitHub sau mỗi cột mốc hoàn chỉnh & đã qua kiểm chứng:
  1. Sau **Giai đoạn 1 + 2** (Spec + Design + AI Architecture + Spike).
  2. Sau **Slice 1–2** (Foundation + Auth + Zero-Effort Capture/Import).
  3. Sau **Slice 3–4** (Auto-Organize + Library Canvas + Movie Detail Canvas).
  4. Sau **Slice 5–6** (AI Canvas Patch + Multi-Stage Recommendation + AI Evals).
  5. Sau **Slice 7 + Giai đoạn 4 & 5** (UX/IME Polish + 5-Level Testing + Docker + Acceptance Report).

---

## 3. Lộ Trình 5 Giai Đoạn Thực Thi (Pha B — Tự Động Chạy Sau Khi Duyệt)

### Giai đoạn 1: Discovery & Đặc Tả Yêu Cầu 2 Phía (User lười + Dev/Ops)
- Viết `docs/spec/requirements.md` (FR/NFR, acceptance oracle, exclusions).
- **Codex Double-Check (`docs/reviews/codex-stage-1.md`):** Soi ma sát nhập liệu cho người lười, xung đột auto-organize vs chỉnh sửa tay, edge-case remake/CSV.

### Giai đoạn 2: Thiết Kế UX/UI/Motion, Kiến Trúc DB/API/AI & Spike Xác Minh
- Viết `docs/design/design-intent-and-interaction.md` (Dark Cinema Editorial, tiếng Việt/IME `isComposing`, Motion Contract), `docs/design/decision-dossier.md` (MADR), `docs/design/database-schema.md`.
- **Spike xác minh thực tế (trước khi code sâu):**
  1. Kiểm tra kết nối Hosted Supabase Postgres (`psycopg3`, `prepare=False` nếu qua pooler, `DIRECT_URL` cho Alembic migration) và kiểm tra phiên bản `pgvector` extension thực tế trên project.
  2. Kiểm tra TMDB `/3/search/movie` + `vi-VN` fallback.
  3. Kiểm tra 1 lời gọi `gemini-embedding-2` (768d) và 1 lời gọi structured JSON (`gemini-3.5-flash-lite` / `gemini-helium`).
- **Codex Double-Check (`docs/reviews/codex-stage-2.md`, `reasoning_effort="high"`):** Phản biện kiến trúc DB, JWKS/RLS/BOLA, AI Patch contract, `audit_openapi.py`.
- **GitHub Push #1** (sau khi tạo `.gitignore`, `safety_scan.py` PASS).

### Giai đoạn 3: Triển Khai Code Theo 7 Vertical Slices Nhỏ
- **Slice 1 — Foundation, Auth & DB Migrations:** Khởi tạo `apps/api` (Python `uv` + FastAPI + Alembic + SQLAlchemy + `pgvector`) & `apps/web` (Vite React TS + `openapi-typescript`), xác thực Supabase JWKS, middleware `owner_id`, healthcheck `/api/health`, footer attribution TMDB.
- **Slice 2 — Zero-Effort Capture, Entity Linking & Import:** Thêm 1 chạm (*Đã xem* / *Muốn xem*, không ép ngày/điểm), dán hàng loạt tên phim/URL, nhập CSV (Letterboxd/IMDb/tự do), hộp chọn poster/năm khi trùng tên remake, tự động sinh embedding catalog nền.
  - *Codex Double-Check (`codex-stage-3a.md`) + **GitHub Push #2**.*
- **Slice 3 — Hybrid Auto-Organize & Library Canvas (`@xyflow/react` v13):**
  - Tầng Metadata + NumPy mutual-kNN clustering + LLM đặt tên cụm.
  - Canvas thư viện song song chế độ Danh sách, 3 loại cạnh phân biệt màu/nhãn (`Metadata` / `Ghi chú của bạn` / `AI gợi ý`).
  - Kéo thả, ghim (`pinned`), tạo/đổi tên thư mục, loại trừ phim (`folder_exclusions`), ẩn cạnh — bền vững qua mọi lần auto-organize lại.
- **Slice 4 — Movie Detail Canvas & Nhật Ký Tiếng Việt:**
  - Canvas riêng dựng sẵn cho từng phim: nhật ký 1 câu/cảm xúc, điểm tùy chọn, tách *Link nguồn biết tới phim* vs *Link trang xem*, thẻ phân cảnh, nối 2 chiều sang phim khác.
  - Chạy `DiarySignalExtraction` (bất đồng bộ/nhẹ) để trích xuất `liked/disliked/avoidances/mentions` + nhúng vector nhật ký riêng.
  - *Codex Double-Check (`codex-stage-3b.md`) + **GitHub Push #3**.*
- **Slice 5 — AI-Assisted Canvas Editing (Command Pattern + Preview + Undo):**
  - Khung lệnh tiếng Việt tự nhiên trên cả 2 cấp Canvas → `gemini-helium` sinh `CanvasPatch` → Server validate `owner_id`/ID/`base_revision`/xung đột ghim → Preview Diff → Áp dụng nguyên tử + Undo 1 chạm.
- **Slice 6 — Multi-Stage Hybrid Recommendation ("Tối Nay Xem Gì?") & AI Evals:**
  - Scope (thư mục / toàn thư viện / watchlist / khám phá mới) + bộ lọc cứng + mô tả tiếng Việt tự do → Multi-source Recall → RRF + Multi-cluster Rerank + Avoidance Penalty + MMR → `gemini-helium` viết lý do có trích dẫn → Verify TMDB ID (0% bịa phim).
  - Chạy bộ **Vietnamese Offline AI Evals (`apps/api/evals/`)** kiểm chứng phủ định, remake, BOLA, patch safety & degraded fallback.
  - *Codex Double-Check (`codex-stage-3c.md`) + **GitHub Push #4**.*
- **Slice 7 — Polish UX, Tiếng Việt/IME, Hiệu Năng Canvas & Responsive:**
  - Thu gọn nhóm, lọc cạnh khi chọn node, memo custom node, kiểm tra Telex/VNI `isComposing`, tìm kiếm không dấu, keyboard/focus restoration, `prefers-reduced-motion`, WCAG AA contrast.

### Giai đoạn 4: Kiểm Chứng 5 Cấp Độ ISTQB & Visual / Live Browser QA
1. `component`: `pytest` + `Hypothesis` (PBT) cho parser dán danh sách/CSV, bộ lọc không dấu, NumPy mutual-kNN clustering, tôn trọng `pinned`/`excluded`, validator AI Patch; `vitest` cho UI state/IME.
2. `component-integration`: API integration test (BOLA user A vs B, idempotent import, optimistic lock `base_revision`, Undo nguyên tử, Degraded Mode khi mock Gemini 429).
3. `system`: Chạy thật `web:3001` + `api:8000` + Playwright E2E toàn luồng người dùng.
4. `system-integration`: Kiểm chứng thật với Hosted Supabase (`pgvector`), TMDB API, Gemini API.
5. `acceptance`: Live Browser Walkthrough + `visual_ui_gate.mjs`, `safety_scan.py`, `test_report.py`, `validate_v3.py --check-evidence`.
- **Codex Double-Check (`docs/reviews/codex-stage-4.md`, `reasoning_effort="high"`):** Rà soát toàn bộ bằng chứng test, AI evals, bảo mật và đối chiếu ngược `hoithoai.md`.

### Giai đoạn 5: Đóng Gói Docker, Nghiệm Thu & GitHub Push Cuối
- `Dockerfile` multi-stage nhẹ cho `apps/web` (Nginx static `3001`) và `apps/api` (Python 3.12 slim + `uv` + 1 worker `8000`), `compose.yaml` nối Hosted Supabase, kiểm chứng `docker compose up --build` hoạt động ổn định trong giới hạn `3.68 GiB` RAM.
- Xuất `docs/ACCEPTANCE-REPORT.md` kèm ảnh chụp, kết quả test/evals, và thực hiện **GitHub Push #5 (Final)** (luôn chạy `safety_scan.py` trước khi push).

---

## 4. 5 Quyết Định Cần Bạn Chốt Trong 1 Lần Duyệt Duy Nhất

1. **Stack kỹ thuật mới (2 service gọn):** **Frontend React/Vite TS (`@xyflow/react` v13) + Backend Python (`FastAPI` + `Pydantic v2` + `google-genai` + `SQLAlchemy/psycopg3` + `pgvector` + `NumPy`) + Hosted Supabase** — đồng ý chốt phương án này chứ?
2. **Thiết kế AI 7 phân hệ:** Embedding 2 lớp (`gemini-embedding-2` 768d) + trích xuất tín hiệu phủ định tiếng Việt + clustering Hybrid (Metadata + NumPy mutual-kNN + LLM đặt tên) + Recommendation đa tầng (Recall → RRF/MMR Rerank → Grounded Explanation) + Canvas Patch có Preview & Undo + Offline Evals tiếng Việt — đồng ý chứ?
3. **Giao diện mặc định:** **Dark Cinema Editorial** (nền tối dịu mắt nổi bật poster & đường nối Canvas, tiếng Việt mặc định, font Be Vietnam Pro/Inter, có nút đổi Light Mode) — hay bạn muốn Light Mode mặc định?
4. **Hành vi AI sửa Canvas:** Mặc định hiện **Preview thay đổi → bấm "Áp dụng"** (kèm **Undo** 1 chạm) để giữ đúng tinh thần *"con người quyết định cuối cùng"* — đồng ý chứ?
5. **Kết nối GitHub (`Uyen211/movie-recommend.git`):** Tự động tạo `.gitignore` chặn tuyệt đối `.env` & `.env.md`, kiểm tra `safety_scan.py` và **commit + push lên nhánh `main` sau mỗi giai đoạn hoàn chỉnh** (5 mốc push) — bạn muốn push thẳng lên `main` hay tạo nhánh riêng (VD: `dev`)?
