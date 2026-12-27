**Đề xuất điều chỉnh lựa chọn trước đây sang React/TypeScript frontend + FastAPI/Python backend + Supabase Hosted.** Python phù hợp hơn nếu clustering, xử lý vector và đánh giá chất lượng AI là phần phát triển thường xuyên. Full TypeScript vẫn hợp lý nếu phần AI chủ yếu gọi API và truy vấn SQL; chưa có lý do đủ mạnh để tách thêm một Python AI service ngay ở MVP.

Đã đọc ba tài liệu được yêu cầu và hướng dẫn `RTK.md`; **không đọc `.env.md`**. Ngày kiểm tra nguồn web: **27/12/2026, Asia/Saigon**. Không tìm thấy `system-design.md` trong workspace, vì vậy sáu chiều so sánh dưới đây là khung đánh giá của báo cáo, chưa thể khẳng định trùng khung của tài liệu đó.

Quy ước: **Fact** là thông tin nguồn chính thức xác nhận; **Inference** là đề xuất thiết kế; **Assumption** là giả định cần đo. Báo cáo chưa chạy benchmark Docker, gọi API bằng tài khoản dự án hoặc kiểm tra phiên bản extension trong Supabase thực tế.

## Phần 1 — Python FastAPI hay TypeScript Fastify?

**1. Phiên bản kiểm chứng**

Các số dưới đây là bản phát hành quan sát được trên nguồn chính thức ngày **27/12/2026**, không lấy phiên bản từ nhánh `main` làm bản ổn định.

| Thành phần | Phiên bản xác minh — Fact | Nguồn |
|---|---:|---|
| FastAPI | **0.169.0**, phát hành 27/12/2026 | [PyPI FastAPI](https://pypi.org/project/fastapi/#history) |
| Pydantic | **2.14.4** | [PyPI Pydantic](https://pypi.org/project/pydantic/#history) |
| Google Gen AI SDK Python | **3.12.0** | [PyPI google-genai](https://pypi.org/project/google-genai/#history) |
| pgvector Python client | **0.5.1** | [PyPI pgvector](https://pypi.org/project/pgvector/) |
| scikit-learn | **1.10.0** | [PyPI scikit-learn](https://pypi.org/project/scikit-learn/) |
| Fastify stable | **5.12.10**; 6.0.0-rc.0 là thử nghiệm | [Fastify releases](https://github.com/fastify/fastify/releases) |
| Google Gen AI SDK JavaScript | **3.12.0** | [js-genai releases](https://github.com/googleapis/js-genai/releases) |
| Drizzle ORM stable | **0.45.4** | [Drizzle releases](https://github.com/drizzle-team/drizzle-orm/releases) |
| openapi-typescript | Dòng tài liệu **7.x**; chưa xác minh patch mới nhất | [Tài liệu chính thức](https://openapi-ts.dev/introduction) |

**Điểm sửa báo cáo trước:** Fastify **5.12.9** đã được thay bằng **5.12.10**; release mới được đánh dấu là bản sửa bảo mật. Cần cập nhật lựa chọn dependency trước khi triển khai. [Fastify release](https://github.com/fastify/fastify/releases/tag/v5.12.10)

**2. Đối chiếu theo sáu chiều**

Các nhận xét lựa chọn trong bảng là **Inference**, dựa trên đặc điểm kỹ thuật và phạm vi dự án.

| Chiều đánh giá | FastAPI/Python | Fastify/TypeScript | Phản chứng / điều kiện đảo quyết định |
|---|---|---|---|
| API, CRUD, gọi Gemini/TMDB | Đáp ứng tốt bằng I/O bất đồng bộ | Đáp ứng tốt, thuận tiện đội ngũ React/TS | Gọi dịch vụ AI từ xa không tự tạo lợi thế cho Python |
| Vector, clustering, thử nghiệm thuật toán | NumPy/scikit-learn thuận tiện; dễ tái sử dụng mã nghiên cứu vào backend | Cosine, lọc, RRF và thuật toán đồ thị nhỏ vẫn viết được | Với 20–500 phim, không bắt buộc dùng thư viện ML lớn |
| Schema và hợp đồng API | Pydantic → OpenAPI → sinh kiểu TS | Có thể dùng chung schema/type giữa frontend và API | Kiểu TS bị xóa khi chạy; cả hai vẫn cần validation runtime |
| NLP tiếng Việt và evals | Thuận tiện khi bổ sung mô hình, thư viện phân tích và pipeline offline | Đủ dùng nếu xử lý ngôn ngữ bằng Gemini API | Ngôn ngữ backend không làm cùng một model hiểu tiếng Việt tốt hơn |
| RAM và vận hành | Một API Python đủ cho MVP; phải quản lý tác vụ CPU và worker | Một API Node cũng đủ; CPU nặng có thể chặn event loop | Chưa có số đo chứng minh bên nào nhẹ hơn trong ứng dụng này |
| Tốc độ phát triển dài hạn | Hợp khi AI thực nghiệm là trọng tâm | Hợp khi đội ngũ chủ yếu TS và AI ít thay đổi | Chi phí học/vận hành thực tế của đội có thể lớn hơn lợi ích thư viện |

FastAPI hỗ trợ OpenAPI và JSON Schema; `openapi-typescript` sinh kiểu TS từ OpenAPI 3.0/3.1. Vì vậy, **khác ngôn ngữ không đồng nghĩa phải duy trì hai bộ DTO bằng tay**. Đổi lại, cần bước sinh client/type và kiểm tra thay đổi hợp đồng trong CI. [FastAPI](https://pypi.org/project/fastapi/), [openapi-typescript 7.x](https://openapi-ts.dev/introduction)

Fastify có validation/serialization theo schema. Chọn Full TS giúp chia sẻ mô hình thuận tiện, nhưng không thay thế kiểm tra dữ liệu nhận từ browser, database hay LLM. [Fastify validation](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)

**3. Python có lợi thế AI thực sự ở đâu?**

**Inference:** lợi thế lớn nhất là vòng lặp **thử nghiệm → đánh giá → đưa vào sản phẩm**:

- Thử nhiều cách phân cụm trên cùng tập vector.
- Tính độ tương đồng, độ đa dạng và độ ổn định nhóm.
- Phân tích lỗi recommendation theo tiếng Việt, dữ liệu ít và phản hồi tiêu cực.
- Thay thuật toán hoặc bổ sung reranker mà không cần một service ngôn ngữ khác.

**Phản chứng:** nếu Gemini tạo embedding, Postgres tìm kiếm và API chỉ tổng hợp kết quả, Full TS đã giải quyết phần lớn công việc. Python không tự làm recommendation chính xác hơn; chất lượng phụ thuộc dữ liệu, cách tạo ứng viên, mục tiêu xếp hạng và bộ đánh giá.

Không nên cài thêm framework agent lớn chỉ vì dự án có nhiều tính năng AI. Các pipeline hữu hạn với input/output rõ ràng sẽ dễ kiểm soát quyền và lỗi hơn trong MVP.

**4. Docker RAM 3,68 GiB: cần phân biệt dữ liệu, dependency và số tiến trình**

**Fact:** scikit-learn kéo theo NumPy, SciPy và các dependency khác. Tài liệu khuyến nghị dùng binary wheel, tránh biên dịch từ source khi không cần thiết. [scikit-learn 1.10 — installation](https://scikit-learn.org/stable/install.html)

**Inference:**

- Bản chỉ NumPy thường có ít dependency hơn bản thêm scikit-learn/SciPy.
- Dung lượng image trên đĩa không bằng RSS lúc chạy.
- Nhiều worker có thể nhân bản phần bộ nhớ runtime; không mặc định mở nhiều worker.
- Build frontend, cài dependency và chạy import cùng lúc có thể tạo đỉnh RAM lớn hơn hoạt động thường ngày.
- Hosted Supabase giữ Postgres và vector index ngoài ngân sách Docker local; ứng dụng vẫn chịu bộ nhớ của dữ liệu tải về, connection pool và job.

**Tính toán lý thuyết**, không phải benchmark: 500 vector × 768 chiều × 4 byte ≈ **1,46 MiB**; ma trận cosine 500 × 500 float32 ≈ **0,95 MiB**. Riêng tập vector nhỏ không phải lý do loại Python; bộ nhớ tiến trình, thư viện và concurrency mới cần đo.

**Assumption để thử:** frontend phục vụ file build tĩnh, một API worker, một job clustering tại một thời điểm, giới hạn luồng BLAS. Chưa thể cam kết cấu hình này đủ cho lượng người dùng chưa xác định.

**5. FastAPI xác thực Supabase JWT được không?**

**Được.** Supabase cung cấp JWKS cho khóa bất đối xứng; FastAPI không phụ thuộc việc frontend viết bằng ngôn ngữ nào. [Supabase JWT](https://supabase.com/docs/guides/auth/jwts), [Signing keys](https://supabase.com/docs/guides/auth/signing-keys)

**Inference — triển khai bằng thư viện JWT chuẩn:**

1. Lấy JWKS từ endpoint cố định của project: `/auth/v1/.well-known/jwks.json`.
2. Chọn khóa theo `kid`; chỉ cho phép thuật toán đã cấu hình, chẳng hạn ES256 hoặc RS256 theo project.
3. Kiểm tra chữ ký, issuer, audience, hạn dùng và các claim bắt buộc.
4. Lấy người dùng từ token đã xác minh; không tin `owner_id` browser gửi lên.
5. Cache khóa có thời hạn và hỗ trợ rotation.

Project còn dùng HS256 cần luồng phù hợp; không giả định JWKS chứa khóa đối xứng.

**Fact:** RLS có thể bị bypass bởi role có quyền tương ứng. **Inference:** kết nối SQLAlchemy bằng tài khoản đặc quyền không tự mang danh tính người dùng Supabase vào SQL. Phải chủ động chọn mô hình phân quyền: chuyển JWT qua Data API, hoặc cấu hình role/claims trong transaction đúng cách và kiểm tra owner tại backend. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

**6. Chọn kiến trúc nào?**

| Phương án — Inference | Khi phù hợp | Đánh đổi |
|---|---|---|
| **React TS + FastAPI Python** | AI/vector/clustering/evals là phần phát triển chính | Hai ngôn ngữ; cần sinh hợp đồng API |
| **React TS + Fastify TS** | Đội mạnh TS, AI chủ yếu qua API/SQL | Thử nghiệm ML chuyên sâu có thể cần pipeline Python riêng sau này |
| **React + TS API + Python AI service** | Có nhu cầu scale, deploy hoặc cô lập workload độc lập đã đo được | Thêm network boundary, auth nội bộ, retry, logging và hai backend |

**Đề xuất cho dự án này:** hai service `web + python-api`; Supabase Hosted cung cấp Postgres/Auth. Backend dùng FastAPI + Pydantic v2 + `google-genai`, SQLAlchemy + psycopg3, pgvector client và NumPy. Chỉ thêm scikit-learn khi phương án chuẩn của thư viện thắng baseline nhẹ qua đánh giá.

Đề xuất này thay đổi kết luận Full TS của báo cáo trước vì brief mới yêu cầu AI sâu hơn. **RAM 3,68 GiB chưa phải bằng chứng buộc chọn TS**, và số lượng tính năng AI cũng chưa phải bằng chứng buộc chọn Python.

## Phần 2 — Thiết kế hệ thống AI và giới hạn kỹ thuật

**1. Embedding hiện hành: cập nhật khỏi giả định `gemini-embedding-001`**

**Fact:** model mới nhất trong tài liệu embedding là **`gemini-embedding-2`**, có bản stable; `gemini-embedding-001` vẫn còn cho text. Model 2 nhận text/ảnh/audio/video/PDF, giới hạn đầu vào **8.192 token**, hỗ trợ **128–3072 chiều**, khuyến nghị **768/1536/3072**. [Model card Embedding 2](https://aistudio.google.com/docs/models/gemini-embedding-2)

Tài liệu công bố hỗ trợ hơn 100 ngôn ngữ, nhưng các trang đã kiểm tra không nêu riêng chất lượng tiếng Việt. **Assumption:** model đáp ứng tốt nhật ký tiếng Việt; phải kiểm chứng trên dữ liệu có phủ định, tiếng lóng và tên phim phiên âm. [Embedding guide](https://aistudio.google.com/docs/embeddings)

**Inference:** bắt đầu với **768 chiều**, thử 1536 bằng cùng tập đánh giá trước khi tăng chi phí lưu trữ.

Các lưu ý đã xác minh:

- `output_dimensionality` điều khiển số chiều.
- Model 2 tự chuẩn hóa ở chiều rút gọn; model 001 cần chuẩn hóa thủ công khi không dùng 3072 chiều.
- Model 2 có thể gộp nhiều input thành một embedding: không mặc định gửi danh sách 500 phim là nhận 500 vector độc lập.
- Không trộn vector của hai model vào cùng phép tìm kiếm; migration cần tái embedding. [Embedding guide](https://aistudio.google.com/docs/embeddings)

Mỗi vector nên lưu `model_id`, `dimensions`, `purpose`, `content_hash`, `template_version` và thời điểm tạo.

**2. pgvector: phiên bản upstream không bằng phiên bản Supabase của dự án**

**Fact:** pgvector Python **0.5.1** là client, khác extension Postgres. Nhánh upstream hiện ghi **1.0.0** trong `vector.control`; điều đó không chứng minh Hosted Supabase của dự án đã có 1.0.0. [Python client](https://pypi.org/project/pgvector/), [Upstream control](https://raw.githubusercontent.com/pgvector/pgvector/master/vector.control)

Supabase cho bật extension qua Dashboard hoặc SQL. Cần kiểm tra project thực tế:

```sql
create extension if not exists vector with schema extensions;

select extversion
from pg_extension
where extname = 'vector';

select default_version, installed_version
from pg_available_extensions
where name = 'vector';
```

Đây là câu lệnh đề xuất, **chưa chạy trên database của bạn**. [Supabase pgvector](https://supabase.com/docs/guides/database/extensions/pgvector)

**Fact:** HNSW hỗ trợ `vector` tới **2.000 chiều**, `halfvec` tới **4.000 chiều**. Vì vậy 3072 chiều không dùng trực tiếp HNSW `vector_cosine_ops`; cần giảm chiều hoặc dùng half precision và đánh giá mất mát. Giới hạn index khác giới hạn lưu trữ kiểu dữ liệu. [pgvector HNSW](https://github.com/pgvector/pgvector#hnsw)

**Inference:** thư viện cá nhân chỉ 20–500 phim nên ưu tiên lọc owner rồi tìm kiếm exact. HNSW đáng xét cho catalog chung lớn hơn.

Với ANN, `WHERE owner_id = ...` không bảo đảm luôn pre-filter trước khi tìm láng giềng. Kết quả có thể thiếu sau lọc; iterative scan và ngân sách quét phụ thuộc phiên bản. README hiện ghi cấu hình bật iterative scan riêng cho bản trước 1.0, nên không sao chép thiết lập 0.8.x một cách máy móc. [pgvector filtering và troubleshooting](https://github.com/pgvector/pgvector#filtering)

RLS bảo vệ quyền truy cập; HNSW tối ưu truy vấn. Không dùng index như cơ chế phân quyền. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

**3. Pipeline dữ liệu: lưu nhanh trước, AI xử lý tiếp**

Toàn bộ luồng sau là **Inference**, bám yêu cầu “người dùng lười, hệ thống tự làm, con người có toàn quyền sửa”.

```text
Đánh dấu / import / dán tên phim
→ lưu dữ liệu đầu vào và trạng thái
→ ghép danh tính phim
→ bổ sung metadata
→ tạo embedding và liên kết
→ đề xuất nhóm
→ dựng canvas, giữ chỉnh sửa cá nhân
```

**Entity linking:**

- Ưu tiên ID từ nguồn import; lưu cả loại nội dung movie/TV để tránh trùng ID giữa namespace.
- Khi chỉ có tên: tìm các ứng viên, đối chiếu tên gốc, tên dịch, năm và loại nội dung.
- Tên mơ hồ hoặc remake: cho chọn poster/năm; không để LLM tự tạo ID.
- Phân biệt “đã xem” với “đã lưu link”; không suy ra đã xem chỉ vì người dùng lưu bài giới thiệu.

TMDB API **v3** hỗ trợ tìm phim theo tên gốc, tên dịch và tên thay thế; có tham số năm. [TMDB movie search](https://developer.themoviedb.org/reference/search-movie)

**Mô hình dữ liệu đề xuất:**

| Nhóm dữ liệu | Vai trò |
|---|---|
| Catalog phim chung | Metadata nguồn, external IDs, embedding nội dung |
| Thư viện cá nhân | Trạng thái đã xem/muốn xem, điểm và thời điểm tùy chọn |
| Nhật ký riêng | Văn bản, đoạn trích, entity mentions, embedding riêng |
| Nhóm và membership | Thành viên tự động, thêm/bỏ thủ công bền vững |
| Canvas | Node hiển thị, vị trí, ghim, edge và nguồn bằng chứng |
| Job và lịch sử thay đổi | Retry, idempotency, revision, undo, phiên bản AI |

Một phim có thể có nhiều node hiển thị nhưng dùng chung record phim và ghi chú. Embedding nhật ký riêng không đưa vào catalog chung.

**4. Clustering 20–500 phim: so sánh có phản chứng**

| Cách làm — Inference | Ưu điểm | Nhược điểm / phản chứng |
|---|---|---|
| Quy tắc metadata | Dễ hiểu: cùng đạo diễn, collection, quốc gia | Không diễn đạt đủ chủ đề/cảm xúc |
| Đồ thị cosine bằng NumPy | Ít dependency; dễ giới hạn cạnh | Connected components có thể nối dây chuyền thành nhóm quá lớn |
| Agglomerative | Có cấu trúc phân cấp; thử ngưỡng khoảng cách | Dễ biến động nhóm khi thêm phim; cần chọn metric/linkage đúng |
| HDBSCAN | Có thể giữ phim nhiễu ngoài cụm | Với mẫu ít hoặc vector nhiều chiều, có thể quá nhiều noise hay một cụm lớn |

scikit-learn **1.10.0** cung cấp các phương pháp trên. Ward dựa trên khoảng cách Euclidean; nếu dùng cosine cần linkage phù hợp như average/complete. Không có thuật toán nào được tài liệu bảo đảm tốt nhất cho thư viện phim tiếng Việt của dự án. [Clustering guide](https://scikit-learn.org/stable/modules/clustering.html)

**Đề xuất:** tạo nhóm metadata làm nền; thử đồ thị mutual-kNN/cosine cho nhóm ngữ nghĩa; so với Agglomerative và HDBSCAN trên cùng dữ liệu. Cho phép phim chưa được phân nhóm.

Đặc biệt, **cluster không đồng nghĩa thư mục người dùng**. Phim có thể thuộc nhiều thư mục, trong khi nhiều thuật toán trả phân hoạch cứng. Lớp membership phải hỗ trợ nhiều nhóm và ngoại lệ riêng.

Khi chạy lại:

- Giữ tên nhóm đã sửa, node đã ghim và edge đã ẩn.
- Không tự thêm lại phim người dùng đã loại.
- Đối chiếu nhóm cũ–mới để hạn chế đổi ID.
- Tách việc đặt tên nhóm bằng LLM khỏi việc xác định thành viên.

**5. Recommendation: retrieval → ranking → giải thích**

**Inference — pipeline đề xuất:**

1. Xác định phạm vi: thư mục đang mở hoặc toàn thư viện.
2. Phân tích yêu cầu thành bộ lọc cứng và sở thích mềm.
3. Tạo ứng viên từ catalog, metadata và tìm kiếm vector; thêm nguồn khám phá bên ngoài khi cần.
4. Kết hợp semantic rank với keyword/title rank bằng RRF hoặc phương pháp đã hiệu chỉnh.
5. Áp dụng bộ lọc cứng, loại đã xem khi yêu cầu phim mới.
6. Rerank theo sở thích, tín hiệu không thích và độ đa dạng.
7. Đưa shortlist cùng bằng chứng cho LLM viết giải thích.

Không lấy trung bình mọi phim đã xem làm toàn bộ “gu”: đã xem không đồng nghĩa thích, và một người có nhiều nhóm sở thích. Điểm/like/chê và phủ định trong nhật ký cần được phân biệt.

Tên phim hợp lệ, runtime và điều kiện loại phải được kiểm tra bằng dữ liệu có nguồn. LLM chỉ giải thích các ứng viên được cung cấp. Nếu thiếu dữ liệu runtime, không khẳng định phim chắc chắn phù hợp yêu cầu “dưới 100 phút”.

**Phản chứng quan trọng:** embedding gần nhau có thể phản ánh nội dung giống nhau nhưng không phản ánh lý do người dùng thích. “Tôi ghét đoạn kết buồn” không nên biến thành ưu tiên phim kết buồn chỉ vì chứa đúng cụm từ đó.

**6. Structured output, tool-use và model ba tầng**

**Fact:** SDK Python **3.12.0** khuyến nghị Interactions API cho mã mới; `generate_content()` vẫn được hỗ trợ cho mã hiện có. SDK major 3 cũng thay đổi mặc định phiên bản API, nên phải pin SDK và kiểm tra migration. [google-genai](https://pypi.org/project/google-genai/)

Với Interactions, tài liệu minh họa Pydantic theo dạng:

```python
result = client.interactions.create(
    model="gemini-helium",
    input=prompt,
    response_format={
        "type": "text",
        "mime_type": "application/json",
        "schema": CanvasPatch.model_json_schema(),
    },
)
patch = CanvasPatch.model_validate_json(result.output_text)
```

`CanvasPatch` là schema ứng dụng cần định nghĩa. Nhánh GenerateContent dùng cấu hình `response_mime_type`/`response_schema`; không trộn hai cấu trúc request. JSON đúng schema vẫn cần kiểm tra ý nghĩa nghiệp vụ. [Structured outputs](https://aistudio.google.com/docs/structured-output)

**Đề xuất model — Inference, cần eval:**

| Tầng | Model khởi điểm | Điều kiện |
|---|---|---|
| Trích xuất nhãn, mentions, ý định nhẹ | **`gemini-3.5-flash-lite`** | Đo phủ định, mơ hồ và tiếng Việt |
| Gợi ý và giải thích dựa trên shortlist | **`gemini-helium`** | Chỉ dùng bằng chứng được cấp |
| Canvas patch nhiều ràng buộc | Helium trước; **`gemini-4-neon`** khi không đạt | Escalate theo lỗi/chất lượng, không theo mọi request |

Đây là các model hiện có trong tài liệu chính thức; không tiếp tục coi `gemini-3.1-flash-lite` là lựa chọn mới mặc định. [Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [Helium](https://aistudio.google.com/docs/models/gemini-helium), [Neon](https://aistudio.google.com/docs/models/gemini-4-neon)

Function calling cho phép model đề xuất gọi hàm và tham số; backend phải quyết định thực thi. Không bật tự động thực thi công cụ ghi dữ liệu nếu chưa có lớp kiểm soát quyền. [Function calling](https://aistudio.google.com/docs/function-calling)

**7. Canvas patch và quyền quyết định của người dùng**

**Inference:** AI dùng cùng bộ lệnh nghiệp vụ với chỉnh sửa thủ công, chẳng hạn:

```text
CreateGroup, RenameGroup, AddMembership, RemoveMembership,
MoveNode, PinNode, AddEdge, HideEdge, UpdateNote
```

Mỗi patch gồm `base_revision`, danh sách thao tác có giới hạn, ID đích và bằng chứng liên quan. Server kiểm tra:

- Owner và sự tồn tại của mọi ID.
- Schema, giới hạn số thao tác và loại thao tác được phép.
- Revision để tránh ghi đè thay đổi mới.
- Các ngoại lệ thủ công và vị trí ghim.
- Tính nguyên tử của transaction và khả năng hoàn tác.

Tự động bổ sung ban đầu có thể chạy theo chế độ người dùng đã chọn. Yêu cầu AI sửa nhiều mục cần bản xem trước rõ ràng; người dùng áp dụng hoặc bỏ, và có undo. Không để model thực thi SQL, JavaScript hay tùy ý sửa toàn bộ JSON canvas.

Mọi liên kết phải phân biệt: **metadata**, **người dùng nói**, hoặc **suy luận AI**. “Cùng đạo diễn” cần metadata; “bạn từng so sánh” cần đoạn nhật ký; tương đồng embedding chỉ là tín hiệu tương đồng.

**8. Guardrails, evals và fallback**

Tất cả dưới đây là **Inference**, chưa phải kết quả kiểm thử.

| Thành phần | Cách kiểm chứng | Fallback |
|---|---|---|
| Entity linking | Precision, tỷ lệ cần hỏi lại; test remake/tên Việt | Giữ mục chưa ghép và cho chọn ứng viên |
| Retrieval | Recall@k/nDCG so exact search và baseline metadata | Keyword, metadata, cached vectors |
| Clustering | Độ ổn định khi thêm phim; tỷ lệ sửa/thêm/bỏ nhóm | Nhóm metadata và nhóm “chưa phân loại” |
| Recommendation | So có/không nhật ký; vi phạm bộ lọc; thời gian chọn phim | Ranking xác định và lý do theo mẫu |
| Canvas patch | Sai owner, ID giả, stale revision, rollback, undo | Không áp patch; giữ chỉnh sửa thủ công |
| Gemini lỗi/429 | Timeout, retry có giới hạn, chi phí mỗi job | Job chờ, giữ trạng thái đã lưu và báo phần chưa xử lý |

Bộ đánh giá tiếng Việt cần có câu phủ định, chê một phần nhưng thích tổng thể, mỉa mai, tên phim trùng và yêu cầu không đủ dữ kiện. Không chỉ chấm “JSON hợp lệ”.

Guardrails gồm coi nhật ký/metadata là dữ liệu không đáng tin, không cho nội dung đó thay đổi quyền công cụ; giới hạn token, số lần gọi và số thao tác; không đưa nhật ký riêng vào log hoặc cache dùng chung.

**Tiêu chí nghiệm thu bắt buộc:** thử nghiệm phải chứng minh không truy cập chéo người dùng, không ghi đè chỉnh sửa thủ công và không áp patch một phần khi lỗi. Các chỉ số chất lượng recommendation/clustering cần đặt ngưỡng sau khi có baseline thực tế.

Lựa chọn triển khai phù hợp nhất hiện tại là **FastAPI + NumPy trước, Supabase vector exact cho thư viện nhỏ, clustering có đánh giá, LLM sinh dữ liệu có schema và patch có kiểm soát**. Chỉ bổ sung HNSW, scikit-learn hoặc service AI riêng khi số đo cho thấy chúng giải quyết được một giới hạn cụ thể.