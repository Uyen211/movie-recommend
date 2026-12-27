# CineCanvas — Nhật Ký Phim Tự Động, Bản Đồ Canvas 2 Cấp & Gợi Ý Phim AI

> Xây dựng theo chuẩn `system-v3` với kiến trúc **React/Vite TS + Python FastAPI AI Engine + Hosted Supabase (PostgreSQL 17 + `pgvector 0.8.2` + Auth JWKS `ES256`)**.

## Tính Năng Cốt Lõi
- **Zero-Effort Capture:** Tìm & lưu phim 1 chạm (*Đã xem* / *Muốn xem*, không ép nhập ngày hay điểm), dán hàng loạt tên phim/link (bảo toàn tên phim bắt đầu bằng số như `12 Angry Men`, `1917`), nhập CSV (Letterboxd/IMDb), hộp chọn poster khi trùng tên remake.
- **Netflix-Inspired Rail ↔ 2-Level Interactive Canvas (`@xyflow/react`):**
  - **Library Canvas:** Tự động gom nhóm 3 tầng (Metadata Collection/Đạo diễn/Thể loại + NumPy Mutual-kNN Cosine Clustering + LLM đặt tên cụm), đường nối phân biệt rõ 3 nguồn (`Metadata` · `Nhật ký của bạn` · `AI gợi ý`). Tôn trọng tuyệt đối chỉnh sửa thủ công (`pinned`, `manual_renamed`, `folder_exclusions`, `deleted_auto_folders`, `hidden` edges).
  - **Movie Detail Canvas:** Dựng sẵn cho từng phim gồm nhật ký tiếng Việt, tách 2 loại link (*Nguồn khiến bạn muốn xem* vs *Link xem phim*), thẻ phân cảnh/trích dẫn/liên kết phim 2 chiều, và tín hiệu AI hiểu có thể sửa/xóa.
- **AI-Assisted Canvas Editing + Safe Undo:** Gõ yêu cầu tiếng Việt tự nhiên → Preview Diff → Áp dụng nguyên tử kèm `base_revision` optimistic lock & `idempotency_key` → Hoàn tác (Undo) bằng inverse operations (chặn ghi đè nếu có chỉnh sửa tay mới hơn).
- **Multi-Stage Hybrid Recommendation ("Tối Nay Xem Gì?"):** Tách `context_scope` & `candidate_scope`, bộ lọc cứng 3 trạng thái (`known_match` / `known_violation` / `unknown`), RRF + avoidance penalty (xử lý phủ định tiếng Việt) + MMR diversity + giải thích trích dẫn bám sát shortlist TMDB thật (0% bịa phim) + Degraded Mode khi Gemini ngoại tuyến.

## Chạy Nhanh Bằng Docker (Khuyến nghị)
1. Sao chép `.env.example` thành `.env` và điền thông tin Supabase, TMDB, Gemini của bạn.
2. Khởi chạy 2 container nhẹ (`~136 MiB` RAM tổng):
   ```powershell
   docker compose up -d --build
   ```
3. Mở trình duyệt tại:
   - **Web App:** `http://127.0.0.1:3001`
   - **Backend API & Swagger Docs:** `http://127.0.0.1:8000/docs` (Health: `http://127.0.0.1:8000/api/health`)

## Chạy Kiểm Thử Cục Bộ
```powershell
# Backend (Unit + Hypothesis PBT + Vietnamese AI Evals + Hosted Supabase BOLA/Undo Integration)
cd apps/api
uv run pytest -v

# Frontend (TypeScript + Vitest + Production Build)
cd apps/web
npm run typecheck
npm test
npm run build
```

---
*This product uses the TMDB API but is not endorsed or certified by TMDB.*
