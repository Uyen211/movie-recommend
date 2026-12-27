from __future__ import annotations

import sys

from sqlalchemy import create_engine, text

import app.models.schema  # noqa: F401  (register all ORM tables)
from app.core.config import get_settings
from app.core.db import Base

RLS_USER_TABLES = [
    "user_movies",
    "user_note_embeddings",
    "folders",
    "folder_items",
    "folder_exclusions",
    "deleted_auto_folders",
    "movie_links",
    "movie_canvas_blocks",
    "import_pending_items",
    "canvas_state",
    "ai_action_logs",
]


def init_database() -> dict[str, object]:
    settings = get_settings()
    direct_url = settings.sqlalchemy_direct_url
    if not direct_url:
        raise RuntimeError("DIRECT_URL is not configured")

    engine = create_engine(direct_url, connect_args={"prepare_threshold": None})
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;"))
        ext_ver = conn.execute(
            text("SELECT extversion FROM pg_extension WHERE extname = 'vector';")
        ).scalar_one()

    Base.metadata.create_all(bind=engine)

    with engine.begin() as conn:
        # PostgreSQL 17 column-level ON DELETE SET NULL composite FK for movie_canvas_blocks.linked_user_movie_id
        conn.execute(
            text(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'fk_movie_blocks_owner_linked'
                    ) THEN
                        ALTER TABLE movie_canvas_blocks
                        ADD CONSTRAINT fk_movie_blocks_owner_linked
                        FOREIGN KEY (owner_id, linked_user_movie_id)
                        REFERENCES user_movies (owner_id, id)
                        ON DELETE SET NULL (linked_user_movie_id);
                    END IF;
                END $$;
                """
            )
        )
        # HNSW index on shared catalog embeddings (768 <= 2000 dims limit)
        conn.execute(
            text(
                """
                CREATE INDEX IF NOT EXISTS idx_catalog_emb_hnsw
                ON movie_catalog_embeddings
                USING hnsw (embedding extensions.vector_cosine_ops);
                """
            )
        )
        # Enable RLS + strict owner_id policy on every user table
        for table in RLS_USER_TABLES:
            conn.execute(text(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;"))
            policy_name = f"rls_owner_isolation_{table}"
            conn.execute(
                text(
                    f"""
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_policies
                            WHERE schemaname = 'public' AND tablename = '{table}' AND policyname = '{policy_name}'
                        ) THEN
                            CREATE POLICY {policy_name} ON {table}
                            USING (owner_id = auth.uid())
                            WITH CHECK (owner_id = auth.uid());
                        END IF;
                    END $$;
                    """
                )
            )

    engine.dispose()
    return {"ok": True, "pgvector_version": ext_ver, "tables_initialized": len(Base.metadata.tables)}


if __name__ == "__main__":
    result = init_database()
    print(result)
    sys.exit(0)
