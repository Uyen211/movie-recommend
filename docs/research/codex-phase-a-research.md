Đã đọc `docs/research/phase-a-brief.md` và `hoithoai.md`; **không đọc `.env.md`**. Ngày kiểm tra web: **27/12/2026**, múi giờ Asia/Saigon.

**Fact** = nguồn chính thức xác nhận; **Inference** = kết luận thiết kế từ bằng chứng; **Assumption** = giả định cần thử nghiệm. Đây là khảo sát tài liệu công khai, chưa phải kiểm thử sản phẩm sau đăng nhập; số bước dưới đây là luồng thao tác, không phải số click đã đo.

## Phần 1 — Đối chiếu sản phẩm và yêu cầu ứng viên

Quy ước tác vụ: **T1** thêm/nhập phim; **T2** tổ chức, canvas và chỉnh sửa; **T3** gợi ý theo ngữ cảnh.

| Sản phẩm, phiên bản/nguồn | Ngày kiểm tra | Tác vụ | Bằng chứng quan sát — Fact | Giới hạn truy cập / phản chứng | Insight & REQ ứng viên — Inference |
|---|---|---|---|---|---|
| **MyCinema**, web không công bố số phiên bản. [Danh mục](https://mycinema.tv/vi/discover), [Import](https://mycinema.tv/vi/import) | 27/12/2026 | T1–T3 | Công bố đánh dấu đã xem bằng một chạm trên poster; nhập từ 13 dịch vụ, gồm Letterboxd, IMDb, Trakt. Có bộ sưu tập, danh sách và gợi ý từ lịch sử/điểm. | Chưa thử nhập thực tế, xử lý phim trùng tên hay tài khoản cá nhân. Chưa thấy bằng chứng về canvas chỉnh sửa hoặc gợi ý từ nhật ký tiếng Việt. | **REQ-01:** Lưu nhanh và nhập thư viện cũ phải là luồng chính. Cho đối chiếu poster/năm khi nhận diện mơ hồ; giữ link nguồn. |
| **Trakt**, bản cập nhật **16/11/2026**. [Changelog chính thức](https://roadmap.trakt.tv/changelog/rocket-trakt-product-update-november-2026) | 27/12/2026 | T1–T3 | Có hướng dẫn nhập Letterboxd/IMDb/CSV. Smart Lists: chọn mẫu → chỉnh quy tắc → tự cập nhật, có Recipe giải thích điều kiện. Mixtape: chọn phim trong lịch sử → nhận ba gợi ý; “Why this?” nêu liên hệ với đạo diễn, diễn viên và phim từng xem. | Chưa xác minh quyền truy cập theo gói hoặc số click. “Người dùng kiểm soát quy tắc” chưa chứng minh có cơ chế giữ mọi ngoại lệ thủ công qua các lần tự cập nhật. | **REQ-02:** Hiển thị “vì sao phim ở nhóm này”. **Phản chứng:** danh sách tự động và gợi ý có lý do đã có đối thủ làm; không đủ làm khác biệt riêng. |
| **Letterboxd**, web; tài liệu recommendation cập nhật **29/09/2026**. [Import](https://letterboxd.com/about/importing-data/), [Recommendations](https://support.letterboxd.com/hc/en-us/articles/15178828078223-Can-Letterboxd-generate-recommendations-for-me) | 27/12/2026 | T1–T3 | Nhập CSV vào watched/diary/list/watchlist; hỗ trợ TMDB ID, IMDb ID, tên và năm. Review, điểm, tag là tùy chọn. Gợi ý dựa trên watched và liked; phương thức này **không dùng điểm sao**. Có Similar Films, themes và nanogenres. | Luồng nhập khái quát: chọn đích → đưa file → kiểm tra ghép phim → nhập; chưa đo thao tác thực tế. Ghép chỉ bằng tên dễ nhầm remake. Không thấy canvas trong nguồn đã kiểm tra. | **REQ-03:** Phân biệt “đã xem” với nhật ký có ngày; không ép nhập ngày/điểm. Ưu tiên ID khi import, xem trước mục chưa chắc chắn và chống nhập trùng. |
| **mymind**, web; nguồn Spaces là bài **21/03/2023, v1**. [Spaces](https://mymind.com/how-to-get-the-most-out-of-spaces) | 27/12/2026 | T1–T3 | Lưu qua extension/app; Smart Spaces là truy vấn lưu sẵn, tự nhận nội dung phù hợp. Cho thêm/bỏ card thủ công. Có thể tìm theo tag, chủ đề, loại nội dung. | Bài nguồn cũ: không dùng hạn chế “desktop only” của v1 để khẳng định hiện trạng. Chưa xác minh import danh sách phim, ghép TMDB hoặc recommendation phim mới. Không có bằng chứng về ghi nhớ ngoại lệ sau mọi lần tính lại. | **REQ-04:** “Lưu trước, tổ chức sau”; nhóm tự động phải có thêm/bỏ thủ công và ngoại lệ bền vững. |
| **Obsidian Canvas / Movie-Map**, hai công cụ tham chiếu trong nhóm thứ năm. [Canvas](https://obsidian.md/canvas), [Movie-Map About](https://www.movie-map.com/info) | 27/12/2026 | T1–T3 | Obsidian: card ghi chú/media/web, nhóm, nối có nhãn, canvas lồng nhau, lưu định dạng JSON Canvas. Movie-Map: phim gần nhau khi nhiều người cùng thích chúng. | Canvas là tính năng của Obsidian, trang nguồn không ghi bản ứng dụng. Phải tự tạo/nhập nội dung, chưa có bằng chứng tự dựng thư viện phim trong lõi. Movie-Map chỉ đọc được mô tả qua chỉ mục nguồn chính thức; chưa thao tác bản đồ. Khoảng cách không phải lời giải thích từ nhật ký riêng. | **REQ-05:** Có canvas thư viện và canvas từng phim, nhưng dựng sẵn để dùng ngay. **REQ-06:** Mỗi liên kết ghi rõ nguồn: metadata, câu nhật ký hoặc suy luận AI. |

**Inference — phạm vi phù hợp nhất với `hoithoai.md`:**

- Người dùng đánh dấu đã xem hoặc nhập danh sách; hệ thống tự nhận diện, bổ sung metadata, phân nhóm và dựng liên kết. Website độc lập không tự biết người dùng đã xem gì nếu thiếu tín hiệu đầu vào.
- Người dùng sửa tên nhóm, thành viên, vị trí/ghim poster, liên kết, ghi chú và link; có thể yêu cầu AI thực hiện cùng các thao tác đó. Tự động chạy lại phải giữ phần đã chỉnh và có hoàn tác.
- Gợi ý lấy phạm vi từ toàn thư viện hoặc thư mục đang mở, kết hợp bộ lọc và nhật ký tiếng Việt; loại phim đã xem khi yêu cầu khám phá phim mới. Lý do phải truy được về dữ kiện đầu vào.

**Assumption cần kiểm chứng:** tổ hợp này giúp người dùng lười tìm lại/chọn phim nhanh hơn danh sách thông thường. Các nguồn trên chưa chứng minh người dùng cần thường xuyên kéo thả canvas hoặc sẽ viết nhật ký đều đặn.

## Phần 2 — Công nghệ, API và quyết định đề xuất

Tất cả nguồn dưới đây được kiểm tra **27/12/2026**. Phiên bản từ nhánh `main` được ghi riêng, không coi mặc nhiên là bản đã phát hành.

**1. Canvas React/TypeScript**

| Lựa chọn, phiên bản xác minh | Ưu điểm cho bài toán | Nhược điểm / phản chứng |
|---|---|---|
| **`@xyflow/react`**: đã phát hành dòng **13.x**; `main` ghi **13.1.0**. Brief gọi v12 đã cũ. [Changelog](https://reactflow.dev/whats-new), [package](https://raw.githubusercontent.com/xyflow/xyflow/main/packages/react/package.json) | Có [subflow/group qua `parentId`](https://reactflow.dev/learn/layouting/sub-flows), React card tùy biến, edge có nhãn; state node/edge thuận tiện áp dụng patch. [MIT](https://github.com/xyflow/xyflow/blob/main/LICENSE). | Không tự phân nhóm hay tự bố trí theo ý nghĩa. Một node có một parent: phim thuộc nhiều thư mục cần nhiều node hiển thị cùng trỏ về một movie record. V13 có breaking changes; không trộn ví dụ v12. |
| **tldraw**: xác minh release **5.6.0**; `main` là **5.7.0**, trang next vẫn mô tả 5.7.0. [Release](https://tldraw.dev/releases/v5.6.0), [main](https://raw.githubusercontent.com/tldraw/tldraw/main/packages/tldraw/package.json) | Mạnh về ghi chép tự do, frame/group, mũi tên, lịch sử sửa và custom shape; phù hợp canvas cảm nhận từng phim. | Cần thêm mô hình quan hệ phim, membership thư mục và layout. **Không phải MIT**: production cần trial/commercial/hobby license phù hợp; không thể kết luận “giữ watermark là được dùng thương mại miễn phí”. [License](https://tldraw.dev/community/license) |
| **react-konva 19.3.2**, yêu cầu React/React DOM tối thiểu **19.3.0** theo release. [Release](https://github.com/konvajs/react-konva/releases), [Docs](https://konvajs.org/docs/react/index.html) | Scene graph có Group, Image, Line, Text; kiểm soát vẽ trực tiếp; [MIT](https://github.com/konvajs/react-konva/blob/master/LICENSE). | JSX tạo đối tượng canvas, không phải DOM card thông thường. Phải tự xây connector, nhãn, chỉnh text, selection, undo và nhiều hành vi editor; HTML cần lớp DOM bổ sung. AI patch vẫn cần state ứng dụng riêng. |

**Inference:** chọn **React Flow** cho MVP vì mô hình folder–poster–liên kết sát nhất. Dùng cùng engine cho hai cấp canvas để giảm công tích hợp. Chỉ chọn tldraw nếu ghi/vẽ tự do trở thành yêu cầu chủ đạo.

**Assumption về 100–500 poster:** chưa có benchmark của dự án để bảo đảm mượt ở bất kỳ thư viện nào. Cần thử cả ảnh và edge thật, thu gọn nhóm, giảm chi tiết khi zoom xa, chỉ hiện liên kết liên quan và hạn chế render lại. [Hướng dẫn hiệu năng React Flow](https://reactflow.dev/learn/advanced-use/performance)

**AI patch — Inference:** lưu dữ liệu phim riêng khỏi node hiển thị; AI chỉ sinh thao tác có schema, được kiểm tra quyền, ID và phiên bản dữ liệu trước khi áp dụng. Lưu nguồn tạo, vị trí ghim và ngoại lệ thêm/bỏ nhóm; cho xem thay đổi và hoàn tác. Thư viện canvas không tự bảo đảm nguyên tắc “con người quyết định cuối cùng”.

**2. Gemini API cho Node/TypeScript**

- **Fact:** SDK chính thức được khuyến nghị là **`@google/genai`**, release mới nhất trang nguồn hiển thị **3.12.0**; `@google/generative-ai` thuộc SDK legacy, không chọn cho dự án mới. [Libraries](https://aistudio.google.com/docs/libraries), [Releases](https://github.com/googleapis/js-genai/releases)
- **Inference:** thử **`gemini-3.1-flash-lite`** cho trích xuất nhật ký/tag và patch đơn giản. Model hỗ trợ structured JSON; giá Standard cho text là **$0,25/triệu token vào, $1,50/triệu token ra**, gồm thinking ở đầu ra. Đây là lựa chọn tiết kiệm cần benchmark tiếng Việt, chưa phải kết luận chất lượng. [Model](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite), [Pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite)
- **Fact:** tài liệu hiện hành minh họa Interactions với `response_format: {type: "text", mime_type: "application/json", schema: ...}`. Nhánh GenerateContent vẫn có `responseSchema`/`responseJsonSchema`; phải chọn đúng API và kiểu schema, không sao chép lẫn nhau. JSON đúng cấu trúc vẫn có thể chứa phim hoặc quan hệ sai; cần kiểm tra nghiệp vụ phía server. [Structured outputs](https://aistudio.google.com/docs/structured-output), [SDK types](https://github.com/googleapis/js-genai/blob/main/src/types.ts)
- **Fact:** hạn mức phụ thuộc model/tier/project, gồm RPM/TPM/RPD; xem hạn mức thực trong AI Studio, không mặc định một con số cho mọi tài khoản. Free tier có giới hạn và nội dung có thể được dùng cải thiện sản phẩm theo điều khoản; cần cân nhắc trước khi gửi nhật ký riêng. **Inference:** dùng hàng đợi, retry có backoff, giới hạn token và ngân sách. [Rate limits](https://aistudio.google.com/docs/rate-limits), [Pricing](https://aistudio.google.com/docs/pricing)

**3. TMDB API v3**

**Fact:** API hiện hành dùng namespace `/3`; tìm bằng `/search/movie`, lấy metadata bằng `/movie/{movie_id}`. `append_to_response` ghép các subrequest trong cùng namespace. **Cần sửa ví dụ trong brief:** `belongs_to_collection` là trường của movie details, không phải subrequest cần append. [OpenAPI chính thức v3](https://developer.themoviedb.org/openapi/tmdb-api.json), [Append](https://developer.themoviedb.org/docs/append-to-response)

Luồng đề xuất:

```text
GET /3/search/movie?query=...&language=vi-VN
GET /3/movie/{id}?language=vi-VN&append_to_response=credits,keywords,recommendations
GET /3/collection/{collection_id}?language=vi-VN
```

**Inference:** khi thiếu title/overview tiếng Việt, ứng dụng gọi `en-US` và bổ sung từng trường thiếu; không coi đó là cơ chế fallback tự động được bảo đảm. `language` cũng không bảo đảm mọi dữ liệu ghép thêm đều được dịch. Recommendations của TMDB là nguồn ứng viên, chưa phải gợi ý cá nhân từ nhật ký. [Languages](https://developer.themoviedb.org/docs/languages), [Append](https://developer.themoviedb.org/docs/append-to-response)

**Fact:** phải dùng logo TMDB và hiển thị nổi bật thông báo: **“This product uses the TMDB API but is not endorsed or certified by TMDB.”** Dự án thương mại cần xem điều kiện cấp phép thương mại; attribution không thay thế quyền sử dụng phù hợp. [FAQ chính thức](https://developer.themoviedb.org/docs/faq)

**4. Backend, Supabase và RAM Docker 3,68 GiB**

Các bản xác minh: [Next.js **16.5.3**](https://github.com/vercel/next.js/releases/tag/v16.5.3), [Vite **8.4.6**](https://github.com/vitejs/vite/releases/tag/v8.4.6), [Fastify stable **5.12.9**; 6.0.0-rc.0 là thử nghiệm](https://github.com/fastify/fastify/releases), [Hono **5.0.6**](https://github.com/honojs/hono/releases/tag/v5.0.6), [Prisma **8.0.1**](https://github.com/prisma/orm/releases/tag/v8.0.1), [Drizzle stable **0.45.4**](https://github.com/drizzle-team/drizzle-orm/releases/tag/0.45.4). Supabase Hosted là dịch vụ quản lý, không có một số phiên bản chung cho toàn stack.

| Phương án | Ưu điểm — Inference | Đánh đổi / phản chứng |
|---|---|---|
| **Next.js App Router + Supabase** | Một dự án TS cho UI và API; thuận tiện session phía server và trang phim công khai cần SSR. | Canvas vẫn chủ yếu chạy client. Build có thể gây đỉnh RAM; ít dịch vụ hơn không đồng nghĩa chắc chắn tốn ít RAM hơn. Có Docker và standalone output chính thức. [Deploying](https://nextjs.org/docs/app/getting-started/deploying) |
| **Vite React + Fastify/Hono + Supabase** | Phù hợp ứng dụng canvas sau đăng nhập; frontend build thành file tĩnh, API triển khai riêng. Fastify có hệ plugin/schema; Hono gọn và theo Web Standards. | Thêm cấu hình routing, auth và deployment; khác origin thì cần CORS. Không có benchmark dự án chứng minh nhẹ hơn Next.js ở cùng tải. [Vite](https://vite.dev/guide/), [Fastify](https://fastify.dev/docs/latest/), [Hono](https://hono.dev/docs) |
| **Prisma / Drizzle** | Cả hai có hướng dẫn kết nối Supabase. Prisma thuận tiện mô hình dữ liệu/client; Drizzle gần SQL, hợp schema quan hệ và JSONB linh hoạt. | Chọn ORM không tự giải quyết phân quyền. Không dùng nhận định cũ về engine Prisma để suy ra RAM của v8 khi chưa đo. [Prisma](https://supabase.com/docs/guides/database/prisma), [Drizzle](https://orm.drizzle.team/docs/connect-supabase) |

**Fact:** Supabase Auth hỗ trợ email/password. Kết nối DB phải chọn direct/session/transaction pool phù hợp; shared transaction pool không hỗ trợ prepared statements, Drizzle/Postgres.js dùng `prepare: false`; migration nên dùng kết nối phù hợp riêng. [Auth](https://supabase.com/docs/guides/auth/passwords), [Database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)

**Inference — đề xuất chốt:** **Vite React + Fastify stable + Drizzle + Supabase Hosted Postgres/Auth + React Flow**. Bài toán chính là canvas cá nhân sau đăng nhập nên lợi ích SSR chưa nổi trội. Giữ Gemini/TMDB ở API server; kiểm tra người sở hữu trên mọi truy vấn. Với **3,68 GiB**, tránh chạy toàn bộ Supabase local và build đồng thời; đo đỉnh RAM khi build/import cùng độ trễ API trước khi xác nhận cấu hình đủ dùng. Nếu đội ngũ quen Next.js và cần trang công khai có SEO ngay, Next.js vẫn là phương án hợp lý.