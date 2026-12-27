# Thiết Kế Cơ Sở Dữ Liệu (`database-schema.md`) — PostgreSQL 17 + `pgvector 0.8.2` (Hosted Supabase)

> **Quy tắc bảo mật & kết nối:**
> - Migrations (Alembic) chạy qua `DIRECT_URL` (`:5432`).
> - Runtime API (FastAPI + SQLAlchemy + `psycopg3`) chạy qua `DATABASE_URL` (`:6543`) với `prepare_threshold=None` (tắt prepared statements cho PgBouncer transaction pooler).
> - Mọi bảng dữ liệu người dùng đều có `owner_id UUID NOT NULL` (lấy từ Supabase JWT `sub` đã xác minh qua JWKS `ES256`) và bật PostgreSQL **Row Level Security (RLS)** làm lớp phòng thủ chiều sâu song song với kiểm tra `owner_id` bắt buộc ở tầng FastAPI.
> - Tuyệt đối **không gọi TMDB hay Gemini API bên trong DB transaction**.

---

## 1. Extension & Bảng Dữ Liệu Chung (Catalog)

```sql
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
```

### `movies_catalog` (Cache metadata TMDB dùng chung — không chứa dữ liệu riêng tư)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `id` | `UUID PK` | ID nội bộ chuẩn hóa |
| `tmdb_id` | `INTEGER NOT NULL` | ID TMDB |
| `media_type` | `TEXT NOT NULL DEFAULT 'movie'` | `'movie' \| 'tv'` — `UNIQUE(tmdb_id, media_type)` |
| `imdb_id` | `TEXT` | Hỗ trợ khớp CSV IMDb/Letterboxd |
| `title_vi` | `TEXT NOT NULL` | Tên tiếng Việt (fallback sang `original_title` nếu TMDB thiếu) |
| `original_title` | `TEXT NOT NULL` | Tên gốc |
| `search_text_norm` | `TEXT NOT NULL` | Chuỗi không dấu viết thường để tìm kiếm tiếng Việt không dấu |
| `release_year` | `INTEGER` | Năm phát hành |
| `runtime_minutes` | `INTEGER` | Thời lượng (phút, có thể `NULL` nếu TMDB không có) |
| `overview_vi` | `TEXT` | Tóm tắt tiếng Việt (fallback `en-US`) |
| `poster_path` | `TEXT` | Đường dẫn poster TMDB |
| `backdrop_path` | `TEXT` | Đường dẫn backdrop (dùng cho Netflix Hero & Movie Canvas header) |
| `genres` | `JSONB NOT NULL DEFAULT '[]'` | Danh sách `{id, name}` |
| `countries` | `JSONB NOT NULL DEFAULT '[]'` | Mã/tên quốc gia sản xuất |
| `directors` | `JSONB NOT NULL DEFAULT '[]'` | Danh sách tên đạo diễn |
| `cast_top` | `JSONB NOT NULL DEFAULT '[]'` | Top 5 diễn viên chính |
| `keywords` | `JSONB NOT NULL DEFAULT '[]'` | Từ khóa TMDB |
| `collection_id` | `INTEGER` | `belongs_to_collection.id` (dùng gom loạt phim tự động) |
| `collection_name` | `TEXT` | Tên loạt phim |
| `vote_average` | `REAL` | Điểm trung bình TMDB |
| `raw_synced_at` | `TIMESTAMPTZ NOT NULL` | Thời điểm cache TMDB |

### `movie_catalog_embeddings` (Vector lớp 1 — Công khai)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `movie_id` | `UUID PK FK -> movies_catalog(id)` | 1-1 với phim catalog |
| `embedding` | `extensions.vector(768) NOT NULL` | Vector `gemini-embedding-2` (768d) |
| `model_id` | `TEXT NOT NULL` | `'gemini-embedding-2'` |
| `dimensions` | `INTEGER NOT NULL DEFAULT 768` | Số chiều |
| `content_hash` | `TEXT NOT NULL` | SHA-256 nội dung đầu vào (tránh re-embed thừa) |
| `template_version` | `TEXT NOT NULL DEFAULT 'v1'` | Phiên bản template ghép text |
| `updated_at` | `TIMESTAMPTZ NOT NULL` | Thời điểm tạo |
- Index: `CREATE INDEX idx_catalog_emb_hnsw ON movie_catalog_embeddings USING hnsw (embedding extensions.vector_cosine_ops);`

---

## 2. Bảng Dữ Liệu Riêng Tư Của Từng Người Dùng (`owner_id` + RLS)

### `user_movies` (Thư viện cá nhân — 1 bản ghi duy nhất cho mỗi phim của user)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `id` | `UUID PK` | ID mục thư viện |
| `owner_id` | `UUID NOT NULL` | Supabase Auth `sub` |
| `movie_id` | `UUID NOT NULL FK -> movies_catalog(id)` | `UNIQUE(owner_id, movie_id)` |
| `status` | `TEXT NOT NULL` | `'watched' \| 'watchlist'` |
| `rating` | `REAL` | Tùy chọn (0.5–5.0 hoặc 1–10, `NULL` cho người lười) |
| `watched_at` | `DATE` | Tùy chọn (`NULL` = "đã xem, không nhớ khi nào") |
| `quick_note` | `TEXT` | Ghi chú ngắn 1 câu / cảm nhận chính |
| `discovery_url` | `TEXT` | Link nguồn bài viết/review khiến muốn xem |
| `watch_url` | `TEXT` | Link trang web đã/sẽ xem phim |
| `ai_signals` | `JSONB NOT NULL DEFAULT '{}'` | `{liked_aspects, disliked_aspects, avoidances, mood_tags, updated_at}` — user sửa được |
| `note_revision` | `INTEGER NOT NULL DEFAULT 1` | Tăng mỗi lần sửa nhật ký — chống stale AI job ghi đè dữ liệu mới (H3) |
| `created_at` / `updated_at` | `TIMESTAMPTZ NOT NULL` | Dấu thời gian |
- Ràng buộc chống BOLA quan hệ (C1): `UNIQUE(owner_id, id)` để mọi bảng con tham chiếu khóa ngoại ghép `(owner_id, user_movie_id)`.

### `deleted_auto_folders` (Tombstone thư mục tự động đã bị user xóa — H1)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `owner_id` | `UUID NOT NULL` | Chủ sở hữu |
| `auto_rule_key` | `TEXT NOT NULL` | `PRIMARY KEY (owner_id, auto_rule_key)` — ngăn Auto-Organize dựng lại nhóm đã xóa |
| `deleted_at` | `TIMESTAMPTZ NOT NULL` | Thời điểm xóa |

### `user_note_embeddings` (Vector lớp 2 — Riêng tư tuyệt đối)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `user_movie_id` | `UUID PK FK -> user_movies(id) ON DELETE CASCADE` | Gắn với phim của user |
| `owner_id` | `UUID NOT NULL` | Bắt buộc để lọc `WHERE owner_id = :uid` |
| `embedding` | `extensions.vector(768) NOT NULL` | Nhúng từ `quick_note` + các thẻ nhật ký trên Movie Canvas |
| `model_id` / `dimensions` / `content_hash` / `template_version` | `TEXT/INT` | Quản lý vòng đời vector |
| `updated_at` | `TIMESTAMPTZ NOT NULL` | Thời điểm cập nhật |

### `folders` (Thư mục / Vùng trên Library Canvas)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `id` | `UUID PK` | ID thư mục |
| `owner_id` | `UUID NOT NULL` | Chủ sở hữu |
| `name` | `TEXT NOT NULL` | Tên thư mục |
| `description` | `TEXT` | Mô tả ngắn / nhật ký của cả thư mục |
| `origin` | `TEXT NOT NULL` | `'auto_metadata' \| 'auto_semantic' \| 'manual' \| 'ai_patch'` |
| `auto_rule_key` | `TEXT` | Khóa đối chiếu ổn định (VD: `collection:123`, `director:Wong Kar-wai`, `semantic:c1`) |
| `manual_renamed` | `BOOLEAN NOT NULL DEFAULT FALSE` | Nếu `TRUE`, auto-organize không bao giờ đổi tên |
| `collapsed` | `BOOLEAN NOT NULL DEFAULT FALSE` | Trạng thái thu gọn trên Canvas |
| `pos_x` / `pos_y` / `width` / `height` | `REAL` | Vị trí & kích thước vùng trên Library Canvas |
| `pinned` | `BOOLEAN NOT NULL DEFAULT FALSE` | Nếu `TRUE`, auto-layout không di chuyển vùng |
| `created_at` / `updated_at` | `TIMESTAMPTZ NOT NULL` | Dấu thời gian |

### `folder_items` (Quan hệ N-N: 1 phim có thể nằm ở nhiều thư mục)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `id` | `UUID PK` | ID hiển thị node trên Library Canvas |
| `owner_id` | `UUID NOT NULL` | Chủ sở hữu |
| `folder_id` | `UUID NOT NULL FK -> folders(id) ON DELETE CASCADE` | Thư mục chứa |
| `user_movie_id` | `UUID NOT NULL FK -> user_movies(id) ON DELETE CASCADE` | `UNIQUE(folder_id, user_movie_id)` |
| `source` | `TEXT NOT NULL` | `'auto' \| 'manual' \| 'ai_patch'` |
| `reason` | `TEXT` | Giải thích *"vì sao phim nằm ở nhóm này?"* |
| `pos_x` / `pos_y` | `REAL` | Tọa độ tương đối trong vùng folder |
| `pinned` | `BOOLEAN NOT NULL DEFAULT FALSE` | Nếu `TRUE`, auto-layout giữ nguyên tọa độ |

### `folder_exclusions` (Ngoại lệ bền vững chống Auto-Organize nhét lại)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `owner_id` | `UUID NOT NULL` | Chủ sở hữu |
| `folder_id` | `UUID NOT NULL FK -> folders(id) ON DELETE CASCADE` | Thư mục đã loại |
| `user_movie_id` | `UUID NOT NULL FK -> user_movies(id) ON DELETE CASCADE` | `PRIMARY KEY (folder_id, user_movie_id)` |
| `created_at` | `TIMESTAMPTZ NOT NULL` | Thời điểm user kéo ra |

### `movie_links` (Đường nối giữa 2 phim trên Library Canvas — 3 nguồn minh bạch)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `id` | `UUID PK` | ID cạnh |
| `owner_id` | `UUID NOT NULL` | Chủ sở hữu |
| `source_user_movie_id` | `UUID NOT NULL FK -> user_movies(id) ON DELETE CASCADE` | Phim đầu |
| `target_user_movie_id` | `UUID NOT NULL FK -> user_movies(id) ON DELETE CASCADE` | Phim đích |
| `link_source` | `TEXT NOT NULL` | `'metadata' \| 'user_note' \| 'ai_inferred'` |
| `label` | `TEXT NOT NULL` | Nhãn ngắn trên cạnh (VD: *"Cùng đạo diễn"*) |
| `evidence` | `TEXT` | Trích dẫn câu nhật ký hoặc lý do ngắn |
| `hidden` | `BOOLEAN NOT NULL DEFAULT FALSE` | Nếu user ẩn cạnh, auto-organize không hiện lại |

### `movie_canvas_blocks` (Canvas riêng của từng phim)
| Cột | Kiểu | Mô tả |
|---|---|---|
| `id` | `UUID PK` | ID thẻ trên Movie Detail Canvas |
| `owner_id` | `UUID NOT NULL` | Chủ sở hữu |
| `user_movie_id` | `UUID NOT NULL FK -> user_movies(id) ON DELETE CASCADE` | Phim sở hữu canvas |
| `block_type` | `TEXT NOT NULL` | `'note' \| 'scene' \| 'link' \| 'movie_ref' \| 'quote'` |
| `title` | `TEXT` | Tiêu đề ngắn |
| `content` | `TEXT NOT NULL` | Nội dung ghi chép / URL |
| `linked_user_movie_id` | `UUID FK -> user_movies(id) ON DELETE SET NULL` | Nếu là `movie_ref` → mở thẳng phim kia & đồng bộ `movie_links` |
| `pos_x` / `pos_y` | `REAL NOT NULL DEFAULT 0` | Vị trí thẻ trên Movie Detail Canvas |

### `canvas_state` & `ai_action_logs` (Optimistic Locking & Inverse-Op Undo — C2)
- **`canvas_state`**: `owner_id UUID PK`, `revision INTEGER NOT NULL DEFAULT 1`, `updated_at TIMESTAMPTZ`. Mọi AI Apply/Undo phải kiểm tra `base_revision` trong cùng DB transaction (`SELECT ... FOR UPDATE`).
- **`ai_action_logs`**: `id UUID PK`, `owner_id UUID NOT NULL`, `idempotency_key TEXT`, `scope TEXT` (`'library' | 'movie'`), `prompt TEXT`, `model_used TEXT`, `base_revision INTEGER NOT NULL`, `applied_revision INTEGER NOT NULL`, `operations_json JSONB NOT NULL`, `inverse_ops_json JSONB NOT NULL`, `affected_entities_json JSONB NOT NULL`, `undone_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ` — `UNIQUE(owner_id, idempotency_key)`. Khi Undo, chỉ chạy `inverse_ops_json` nếu các thực thể bị tác động chưa bị chỉnh tay ở revision mới hơn; nếu đã sửa xen giữa trả `409 Conflict`.
