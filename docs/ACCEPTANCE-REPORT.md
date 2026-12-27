# Báo Cáo Nghiệm Thu — `MovieRecommendation` (CineCanvas)

> **Ngày nghiệm thu:** 27/12/2026
> **Kho lưu trữ GitHub:** `https://github.com/Uyen211/movie-recommend.git` (đã đẩy các nhánh giai đoạn & merge sạch vào `main`; `.env` và `.env.md` được `.gitignore` chặn tuyệt đối).
> **Nguyên tắc trung thực (`system-v3`):** Phân định rõ `PASS` / `FAIL` / `BLOCKED` / `UNVERIFIED`; không tự quy `BLOCKED`/`UNVERIFIED` thành `PASS`.

---

## 1. Kiến Trúc & Sản Phẩm Đã Triển Khai

- **Frontend (`apps/web`):** Vite 6 + React 19 + TypeScript + `@xyflow/react` + Supabase Auth (`http://127.0.0.1:3001`), giao diện Netflix Dark Cinema Editorial (WCAG AA solid-pair palette `#0B0B0F` / `#17171F` / `#F5F5F7` / `#B91C32` + Light Mode toggle), tiếng Việt `<html lang="vi">`, hỗ trợ IME `isComposing`, footer attribution TMDB bắt buộc.
- **Backend & AI Engine (`apps/api`):** Python 3.12 (`uv`) + FastAPI `0.169.0` + Pydantic `2.14.4` + SQLAlchemy 2 + `psycopg3` (`prepare_threshold=None`) + `pgvector 0.5.1` + `NumPy` + `google-genai 3.12.0` (`http://127.0.0.1:8000`).
- **Database (`Hosted Supabase PostgreSQL 17.12` + `pgvector 0.8.2`):** Đã khởi tạo thành công 13 bảng, HNSW index trên `movie_catalog_embeddings`, khóa ngoại ghép `(owner_id, ...)` chống BOLA ở tầng DB (kể cả `ON DELETE SET NULL (linked_user_movie_id)`), và bật PostgreSQL RLS trên toàn bộ 11 bảng dữ liệu người dùng.
- **Hợp tác & Phản biện Chéo 4 Vòng Với Codex CLI (`gpt-6.1-sol`):**
  - `docs/research/codex-phase-a-research.md`, `codex-phase-a2-tech-ai.md`, `codex-netflix-design-patterns.md`.
  - `docs/reviews/codex-stage-1.md`, `codex-stage-2.md`, `codex-stage-3.md`, `codex-stage-4.md` — toàn bộ Critical (C1, C2) và các lỗi High/Medium trọng yếu (composite FK, safe Inverse-Op Undo + 409 conflict, JWKS `ES256`, lock order, `note_revision` stale job guard, client cross-account state reset, TMDB error handling, `12 Angry Men`/`1917` paste parser, HTTP `503` healthcheck khi DB lỗi) đã được vá.

---

## 2. Kết Quả Kiểm Chứng Thực Tế (5 Cấp Độ & Vận Hành)

| Hạng mục kiểm chứng | Trạng thái | Bằng chứng thực tế |
|---|---|---|
| **Component + PBT (`pytest` + `Hypothesis` + `vitest`)** | **`PASS`** | Backend `17 passed` (`apps/api/docs/testing/LATEST.md`), gồm Hypothesis PBT chuẩn hóa tiếng Việt không dấu, chặn URL nguy hiểm, parser dán danh sách (`12 Angry Men`, `1917`), CSV BOM, mutual-kNN anti-chaining, hard-filter 3 trạng thái, avoidance penalty. Frontend `2 passed` + `tsc --noEmit` + `vite build` PASS (`apps/web/docs/testing/LATEST.md`). |
| **Component-Integration (Hosted Supabase DB thật)** | **`PASS`** | `test_integration_bola_auto_organize_and_safe_undo` PASS trên Hosted Supabase: kiểm chứng BOLA user B vs A (`404` & 0 đổi dữ liệu), Auto-Organize bảo toàn `manual_renamed` & `folder_exclusions`, AI Patch Apply + Idempotent Replay + `409 Conflict` khi sửa tay xen giữa + Undo nguyên tử. |
| **OpenAPI Contract Audit (`audit_openapi.py`)** | **`PASS`** | `docs/design/openapi.json` (OpenAPI 3.1.0): 27 paths, 30 operations, 55 refs, **0 errors, 0 warnings**. |
| **Live External Integrations Spike** | **`PASS`** | Xác minh trực tiếp PostgreSQL `17.12` + `pgvector 0.8.2`, Supabase JWKS `200 OK` (`ES256`), TMDB `/3` (`vi-VN`), và Gemini API (`gemini-embedding-2` 768d + `gemini-3.5-flash-lite` JSON). |
| **Docker Compose Build, Healthcheck & RAM Budget** | **`PASS`** | `docker compose up -d --build` thành công; `movierecommendation-api-1` (`healthy`, `0 errors` trong log, `/api/health` trả `200 OK` với `db: ok`, `503` khi DB lỗi) & `movierecommendation-web-1` (`HTTP 200` trên `127.0.0.1:3001`). Tổng RAM thực đo: **`135.7 MiB`** (`web: 9.78 MiB`, `api: 125.9 MiB`) / giới hạn `3.68 GiB` (**3.6%**). |
| **Secret Safety (`safety_scan.py`)** | **`PASS`** | 0 bí mật trong bất kỳ file nào được commit/push lên GitHub (chỉ có file `.env.md` cục bộ được `.gitignore` chặn tuyệt đối). |
| **AI Evals (Deterministic Fallback & Guardrails)** | **`PASS` (giới hạn)** | 3/3 test eval vàng tiếng Việt (phủ định, phủ định kép, remake disambiguation, cold-start không bịa) PASS ở mức deterministic. Benchmark chất lượng Gemini live trên tập lớn 50+ câu tiếng Việt: **`UNVERIFIED`**. |
| **Visual UI Gate (`visual_ui_gate.mjs`) & Live Chrome Walkthrough** | **`BLOCKED`** | `visual_ui_gate.mjs` báo Playwright chưa cài trong `node_modules`; Chrome subagent báo không tìm thấy `DevToolsActivePort` vì Chrome chưa bật remote debugging khi bạn đang ngủ. Cần bạn mở `http://127.0.0.1:3001` trên trình duyệt thật để nghiệm thu trực quan & kiểm thử bàn phím/focus WCAG AA. |

---

## 3. Hướng Dẫn Chạy & Trải Nghiệm Ngay Khi Bạn Thức Dậy

Hai container Docker đang chạy sẵn trên máy:
- Mở web ngay tại: **http://127.0.0.1:3001**
- Xem API Swagger tại: **http://127.0.0.1:8000/docs**
- Nếu muốn khởi động lại bất cứ lúc nào: `cd D:\Projects_Code\Web_App_Software\MovieRecommendation; docker compose up -d --build`
