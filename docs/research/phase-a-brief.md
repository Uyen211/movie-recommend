# Phase A Live Research Brief — MovieRecommendation

Đọc `D:\Projects_Code\Web_App_Software\MovieRecommendation\hoithoai.md` để nắm đúng bài toán người dùng (người mê phim nhưng cực kỳ lười sắp xếp; muốn hệ thống tự lưu/phân nhóm/tạo liên kết trước, người dùng toàn quyền chỉnh thủ công hoặc nhờ AI chỉnh, có canvas thư viện + canvas riêng của từng phim, và gợi ý phim mới từ thư viện/thư mục + nhật ký tiếng Việt).

Thực hiện **2 phần tra cứu web trực tiếp** (ghi rõ URL chính thức, phiên bản/ngày kiểm tra, không đoán từ trí nhớ, tuyệt đối KHÔNG đọc hay in `.env.md`):

## Phần 1: Khảo sát sản phẩm tương tự theo `product-decisions.md`
Đối chiếu 5 sản phẩm: **MyCinema**, **Trakt**, **Letterboxd**, **mymind**, **Obsidian Canvas / Movie-Map** trên cùng 3 tác vụ cốt lõi:
1. Thêm phim nhanh / nhập danh sách cũ cho người lười (số bước, lỗi dễ gặp).
2. Tự động phân nhóm / Canvas trực quan / ghi chú & liên kết giữa các phim (và cách tôn trọng chỉnh sửa thủ công).
3. Gợi ý phim dựa trên thư viện + ngữ cảnh / lý do giải thích.

Trình bày bảng gọn gồm: `Sản phẩm | Nguồn (URL) | Ngày kiểm tra | Tác vụ | Bằng chứng quan sát | Giới hạn truy cập | Insight & REQ ứng viên`.

## Phần 2: Xác minh công nghệ & API hiện hành (`evidence-and-knowledge.md`)
Tra cứu tài liệu chính thức (kèm URL + phiên bản hiện hành + phản chứng/giới hạn):
1. **Canvas UI cho React/TS:** So sánh `@xyflow/react` (React Flow v12) vs `tldraw` vs `react-konva` cho bài toán: nhóm folder (subflow/group node), 100–500 poster node, đường nối có nhãn, custom React card, license (MIT vs watermark/commercial), và dễ tích hợp AI patch.
2. **Gemini API cho TypeScript/Node:** Xác nhận SDK chính thức hiện hành (`@google/genai` vs `@google/generative-ai`), model khuyến nghị cho tốc độ + chi phí + Structured JSON Output (`responseSchema`), và lưu ý rate limit / free tier.
3. **TMDB API v3:** Xác nhận endpoint chính (`/search/movie`, `/movie/{id}?append_to_response=credits,keywords,recommendations,belongs_to_collection`), hỗ trợ `language=vi-VN` + fallback `en-US`, và yêu cầu attribution bắt buộc của TMDB.
4. **Backend + DB Stack:** So sánh nhanh **Next.js App Router (Full-stack TS)** vs **Vite React + Fastify/Hono API** khi kết nối Supabase Hosted Postgres + Auth (Email/Password) + Prisma/Drizzle ORM, với ràng buộc Docker RAM 3.68 GiB.

Trả kết quả tiếng Việt súc tích, phân biệt rõ `Fact` vs `Assumption` vs `Inference`.
