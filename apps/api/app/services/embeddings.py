from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from google import genai
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.text_norm import sha256_text
from app.models.schema import MovieCatalog, MovieCatalogEmbedding, UserMovie, UserNoteEmbedding

logger = logging.getLogger(__name__)
TEMPLATE_VERSION = "v1"


def _get_genai_client() -> genai.Client | None:
    settings = get_settings()
    if not settings.gemini_api:
        return None
    return genai.Client(api_key=settings.gemini_api)


def build_catalog_embed_text(movie: MovieCatalog) -> str:
    genres = ", ".join(g.get("name", "") for g in (movie.genres or []) if isinstance(g, dict))
    directors = ", ".join(movie.directors or [])
    keywords = ", ".join(movie.keywords or [])
    countries = ", ".join(movie.countries or [])
    parts = [
        f"Title: {movie.title_vi} ({movie.original_title})",
        f"Year: {movie.release_year or 'unknown'} | Countries: {countries}",
        f"Genres: {genres}",
        f"Directors: {directors}",
        f"Keywords: {keywords}",
        f"Overview: {movie.overview_vi or ''}",
    ]
    return "\n".join(parts)


def compute_embedding_sync(text: str) -> list[float] | None:
    """Compute a 768-dim embedding via gemini-embedding-2. Returns None gracefully on quota/network fault."""
    client = _get_genai_client()
    if client is None or not text.strip():
        return None
    settings = get_settings()
    try:
        res = client.models.embed_content(
            model=settings.gemini_embed_model,
            contents=text[:6000],
            config={"output_dimensionality": settings.gemini_embed_dims},
        )
        if res.embeddings and res.embeddings[0].values:
            return [float(v) for v in res.embeddings[0].values]
    except Exception as exc:
        logger.warning("Gemini embedding unavailable (degraded fallback): %s", type(exc).__name__)
    return None


def ensure_catalog_embedding(db: Session, movie: MovieCatalog) -> bool:
    """Compute and upsert catalog embedding only when content_hash changed (call outside long tx)."""
    text = build_catalog_embed_text(movie)
    c_hash = sha256_text(f"{TEMPLATE_VERSION}:{text}")
    settings = get_settings()

    existing = db.execute(
        select(MovieCatalogEmbedding).where(MovieCatalogEmbedding.movie_id == movie.id)
    ).scalar_one_or_none()
    if (
        existing is not None
        and existing.content_hash == c_hash
        and existing.model_id == settings.gemini_embed_model
        and existing.dimensions == settings.gemini_embed_dims
    ):
        return True

    vec = compute_embedding_sync(text)
    if vec is None:
        return False

    now = datetime.now(UTC)
    if existing is None:
        db.add(
            MovieCatalogEmbedding(
                movie_id=movie.id,
                embedding=vec,
                model_id=settings.gemini_embed_model,
                dimensions=settings.gemini_embed_dims,
                purpose="catalog_semantic",
                content_hash=c_hash,
                template_version=TEMPLATE_VERSION,
                updated_at=now,
            )
        )
    else:
        existing.embedding = vec
        existing.model_id = settings.gemini_embed_model
        existing.dimensions = settings.gemini_embed_dims
        existing.content_hash = c_hash
        existing.template_version = TEMPLATE_VERSION
        existing.updated_at = now
    db.flush()
    return True


def upsert_user_note_embedding(
    db: Session,
    owner_id: UUID,
    user_movie_id: UUID,
    note_text: str,
    note_revision: int,
) -> bool:
    """Upsert private per-user note embedding ONLY if user_movie still exists and note_revision matches (H3)."""
    cleaned = note_text.strip()
    if not cleaned:
        existing = db.execute(
            select(UserNoteEmbedding).where(
                UserNoteEmbedding.owner_id == owner_id,
                UserNoteEmbedding.user_movie_id == user_movie_id,
            )
        ).scalar_one_or_none()
        if existing is not None:
            db.delete(existing)
            db.flush()
        return True

    c_hash = sha256_text(f"{TEMPLATE_VERSION}:{cleaned}")
    settings = get_settings()
    vec = compute_embedding_sync(cleaned)
    if vec is None:
        return False

    # Re-verify current revision inside DB before writing (prevents stale overwrite H3)
    um = db.execute(
        select(UserMovie).where(UserMovie.owner_id == owner_id, UserMovie.id == user_movie_id)
    ).scalar_one_or_none()
    if um is None or um.note_revision != note_revision:
        return False

    existing = db.execute(
        select(UserNoteEmbedding).where(
            UserNoteEmbedding.owner_id == owner_id,
            UserNoteEmbedding.user_movie_id == user_movie_id,
        )
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if existing is None:
        db.add(
            UserNoteEmbedding(
                user_movie_id=user_movie_id,
                owner_id=owner_id,
                embedding=vec,
                model_id=settings.gemini_embed_model,
                dimensions=settings.gemini_embed_dims,
                purpose="user_note_semantic",
                note_revision=note_revision,
                content_hash=c_hash,
                template_version=TEMPLATE_VERSION,
                updated_at=now,
            )
        )
    else:
        existing.embedding = vec
        existing.model_id = settings.gemini_embed_model
        existing.dimensions = settings.gemini_embed_dims
        existing.note_revision = note_revision
        existing.content_hash = c_hash
        existing.updated_at = now
    db.flush()
    return True
