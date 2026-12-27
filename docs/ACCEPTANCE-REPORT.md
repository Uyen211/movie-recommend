# Báo Cáo Nghiệm Thu — `MovieRecommendation` (CineCanvas — Sau Vòng Nâng Cấp Parity & E2E)

> **Ngày nghiệm thu:** 27/12/2026
> **Kho lưu trữ GitHub:** `https://github.com/Uyen211/movie-recommend.git` (đã tạo nhánh theo từng giai đoạn, merge sạch vào `main`, `.env` & `.env.md` được `.gitignore` chặn tuyệt đối).
> **Nguyên tắc trung thực (`system-v3`):** Phân định rõ `PASS` / `UNVERIFIED` kèm bằng chứng chạy thật.

---

## 1. Tiến Trình Kiểm Toán & Nâng Cấp Lặp Cùng Codex CLI

- **Baseline Audit (`codex-iteration-1-gap-audit.md`):** Codex chấm hệ thống ban đầu khoảng **~35% chuẩn lõi đối thủ** (*MyCinema, Trakt, Letterboxd, mymind, Obsidian Canvas, Netflix UX*) và chỉ ra 10 lỗ hổng thực tế mà unit test chưa phủ.
- **Vòng nâng cấp 1 & 2 (Core Logic + Netflix UX + Real Bug Fixes từ Playwright E2E):**
  - **Sửa lỗi thực tế bắt được nhờ chạy E2E trên Docker:**
    1. Lỗi biến môi trường chữ thường `TMDB_API_Read` bị bỏ sót trong regex tạo `.env` và `config.py`.
    2. Lỗi concurrency hiếm gặp: `get_canvas_revision()` khi chạy trên `GET /api/canvas/library` cho user mới đã `INSERT` chưa commit vào `canvas_state`, gây khóa với `POST /api/import/bulk-paste` chạy đồng thời → đã sửa thành pure read-only `GET`.
    3. Độ trễ gợi ý phim >35s do enrich TMDB tuần tự → đã song song hóa bằng `asyncio.gather` + `Semaphore(4)` + `timeout=6s`, giúp trả kết quả `gemini-helium` nhanh gấp ~5 lần.
    4. Sửa `useMemo` thiếu deps ở `MovieDetailCanvas` (làm nút **Sửa** thẻ Canvas hoạt động tức thì), sửa cắt giữa chữ câu giải thích tiếng Việt, chỉnh theme tối cho bộ nút điều khiển React Flow, và gắn `sessionGenRef` + `AbortController` chống rò dữ liệu khi đổi tài khoản.
  - **Nâng cấp lõi & trải nghiệm người lười:**
    - Tự động kích hoạt Auto-Organize nền ngay sau Capture & Import (người lười không cần nhớ bấm nút).
    - Chuẩn hóa điểm Letterboxd 5 sao sang thang 10 (`4.5 → 9.0`), tăng batch lên 200 dòng kèm báo `truncated_count`, hỗ trợ tìm phim cho URL pending.
    - Bộ lọc cứng 3 trạng thái ưu tiên `known_violation` trước `unknown`; không lấy phim bị ghét/điểm thấp làm seed tích cực; kiểm tra `evidence_quote` phải tồn tại trong nhật ký thật; rate limit theo user (`429 Retry-After`); mặc định 3 lựa chọn kèm link *"Tìm nguồn xem ↗"*.
    - Bổ sung đủ thao tác Canvas không cần kéo thả (xếp phim vào nhóm, tạo/ẩn liên kết), sửa thẻ Canvas tại chỗ, lưu draft nhật ký cục bộ (`localStorage`), và tìm phim không dấu theo cả nội dung phân cảnh (`blocks_search_index`).

---

## 2. Kết Quả Kiểm Chứng Thực Tế (Tất Cả Đều Chạy Thật)

| Cấp độ / Hạng mục | Trạng thái | Bằng chứng thực tế |
|---|---|---|
| **Component + PBT + Confirmation + AI Evals (`pytest`)** | **`PASS`** | **`20/20 passed`** (`apps/api/docs/testing/LATEST.md`), gồm Hypothesis PBT tiếng Việt, bộ lọc cứng ưu tiên vi phạm, chuẩn hóa điểm Letterboxd, rate limiter `429`, Vietnamese AI evals (phủ định & phủ định kép, remake, cold-start). |
| **Component-Integration (Hosted Supabase DB thật)** | **`PASS`** | `test_integration_bola_auto_organize_and_safe_undo` PASS trên PostgreSQL 17 + `pgvector 0.8.2`: BOLA user B vs A (`404`), Auto-Organize bảo toàn chỉnh sửa tay, AI Patch Apply + Idempotent Replay + `409 Conflict` khi sửa xen giữa + Undo nguyên tử. |
| **Frontend Typecheck + Vitest + Build** | **`PASS`** | `tsc --noEmit`, `vitest run` (`2/2`), `vite build` PASS (`apps/web/docs/testing/LATEST.md`). |
| **Visual UI Gate (`visual_ui_gate.mjs`, Chromium 1440px & 390px)** | **`PASS`** | `0` console errors, `0` network failures, `mobileOverflow: false`, tiếng Việt & font Be Vietnam Pro hiển thị sắc nét (`docs/testing/visual-gate/`). |
| **Full Logged-In Playwright E2E Walkthrough (`logged_in_e2e.mjs`)** | **`PASS`** | Chạy sống trên Docker (`127.0.0.1:3001` + `8000`) + Supabase Auth + TMDB + `gemini-helium` trong **64 giây**: Đăng nhập → Dán 3 phim (`3/3` khớp TMDB) → Auto-Organize nền → Tạo thư mục tay + chạy lại Auto-Organize + Reload vẫn giữ nguyên → Mở Movie Detail Canvas viết nhật ký phủ định + thêm & sửa thẻ phân cảnh tại chỗ → Tìm lại phim không dấu bằng từ trong phân cảnh (`hoang hon`) → Gợi ý "Tối nay xem gì?" trả Spotlight kèm trích dẫn nhật ký thật & nút *"Tìm nguồn xem ↗"*. **`0` console errors, `0` failed requests.** Ảnh chụp lưu tại `docs/testing/e2e-screenshots/01..04-*.png`. |
| **OpenAPI Audit & Docker RAM** | **`PASS`** | `audit_openapi.py`: 27 paths, 30 ops, 0 errors. Docker 2 containers healthy (`db: ok`, `503` khi DB lỗi), tổng RAM thực đo **`135.7 MiB` / `3.68 GiB`**. |
| **Giới hạn còn lại (Ghi trung thực — `UNVERIFIED` / Future)** | **Ghi nhận** | (1) Chưa có stress-test 2 session PostgreSQL đồng thời thực sự cho mọi endpoint; (2) "Tìm nguồn xem" mở trang tìm kiếm JustWatch VN thay vì tích hợp API nền tảng streaming trả phí; (3) Benchmark định lượng Gemini live trên tập >50 nhật ký tiếng Việt thực tế cần chạy khi có dữ liệu người dùng thật; (4) Modal focus-trap chuẩn WAI-ARIA đầy đủ cho screen reader cần kiểm thử thủ công bổ sung. |

---

## 3. Truy Cập Ngay Trên Máy Local

- **Web App:** `http://127.0.0.1:3001`
- **API & Swagger:** `http://127.0.0.1:8000/docs`
