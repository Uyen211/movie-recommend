# Phase A-2 Live Research Brief — Python vs TypeScript Backend & Deep AI Architecture

Đọc `D:\Projects_Code\Web_App_Software\MovieRecommendation\hoithoai.md` và `docs/research/codex-phase-a-research.md` (KHÔNG đọc `.env.md`).
Người dùng đặt 2 câu hỏi kỹ thuật cốt lõi:
1. **Vì sao bài toán nhiều AI này không dùng Python cho Backend?**
2. **Thiết kế hệ thống AI chi tiết** (không chỉ prompt + gọi API mà gồm embeddings, vector retrieval, clustering, entity linking, structured tool-use/patch, guardrails, evals, fallback).

Thực hiện tra cứu web trực tiếp nguồn chính thức (ghi rõ URL + phiên bản + ngày kiểm tra + Fact/Inference/Assumption):

## Phần 1: So sánh Backend Python (FastAPI) vs TypeScript (Fastify) cho MovieRecommendation
Đối chiếu khách quan theo `system-design.md` (6 chiều + ràng buộc Docker RAM **3,68 GiB**, Hosted Supabase Postgres + Auth, Frontend React/Vite `@xyflow/react`):
1. **Python Backend (`FastAPI` + `Pydantic v2` + `google-genai` Python SDK + `SQLAlchemy`/`psycopg3` hoặc `asyncpg` + `pgvector` + `numpy`/`scikit-learn`):**
   - Xác minh phiên bản ổn định mới nhất của `fastapi`, `google-genai` (Python), `pgvector` (Python), `pydantic`, `scikit-learn` (hoặc giải pháp clustering nhẹ ít tốn RAM trong Docker 3.68 GiB).
   - Ưu điểm thực sự cho bài toán AI (embedding math, clustering, reranking, AI evals, structured outputs, ecosystem AI).
   - Nhược điểm / phản chứng thực tế: chia sẻ schema/types giữa Python API ↔ React TS frontend (giải quyết bằng OpenAPI -> `openapi-typescript`?), kích thước Docker image & RAM khi cài `scikit-learn`/`scipy` vs chỉ `numpy`, và xác thực Supabase JWT (JWKS / ES256 / RS256) trên FastAPI.
2. **TypeScript Backend (`Fastify` + `Drizzle` + `@google/genai`):**
   - Ưu/nhược điểm so với Python khi phải làm embedding clustering, hybrid reranking, NLP tiếng Việt & AI evals.
3. **Kết luận kiến trúc đề xuất:** So sánh rõ **Python FastAPI Backend + React TS Frontend** vs **Full TS** vs **3-service (React + TS API + Python AI service)** dưới giới hạn RAM Docker 3.68 GiB (nhớ cân nhắc tránh over-engineering 3 container nếu 2 container `web + python-api` gọn hơn).

## Phần 2: Xác minh Thành phần Kỹ thuật cho Thiết kế Hệ thống AI
Tra cứu tài liệu chính thức (URL + phiên bản + giới hạn):
1. **Gemini Embedding Model hiện hành:** Model embedding chính thức khuyến nghị hiện nay trên Gemini API (`gemini-embedding-001` hay bản mới hơn?), hỗ trợ tiếng Việt, kích thước vector (`output_dimensionality` / Matryoshka, VD 768 vs 1536 vs 3072), và tương thích `pgvector` HNSW (lưu ý giới hạn 2000 chiều của `vector` HNSW trong pgvector vs `halfvec`!).
2. **Supabase `pgvector`:** Xác nhận phiên bản/cách bật `vector` extension trên Hosted Supabase, index HNSW, kết hợp lọc `owner_id` (pre-filter vs iterative scan / RLS).
3. **Gemini Structured Output & Tool-Use trên Python `google-genai`:** Xác nhận cách dùng `google-genai` Python SDK với Pydantic schema (`response_mime_type="application/json"`, `response_schema=PydanticModel` hoặc `Interactions` API) và model khuyến nghị cho 3 tầng tác vụ (trích xuất/nhãn nhẹ, gợi ý + giải thích tiếng Việt, AI canvas patch).
4. **Clustering nhẹ trên Python cho 20–500 phim:** So sánh `scikit-learn` (AgglomerativeClustering / HDBSCAN) vs thuật toán đồ thị/cosine thuần `numpy` về chất lượng phân cụm 20–500 vector phim & mức tiêu thụ RAM/size Docker image.

Trả kết quả tiếng Việt súc tích, có URL, phiên bản, phản chứng rõ ràng.
