from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _utcnow() -> datetime:
    return datetime.now(UTC)


class MovieCatalog(Base):
    __tablename__ = "movies_catalog"
    __table_args__ = (
        UniqueConstraint("tmdb_id", "media_type", name="uq_movies_catalog_tmdb_media"),
        Index("idx_movies_catalog_search_norm", "search_text_norm"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tmdb_id: Mapped[int] = mapped_column(Integer, nullable=False)
    media_type: Mapped[str] = mapped_column(String(16), nullable=False, default="movie")
    imdb_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    title_vi: Mapped[str] = mapped_column(Text, nullable=False)
    original_title: Mapped[str] = mapped_column(Text, nullable=False)
    search_text_norm: Mapped[str] = mapped_column(Text, nullable=False)
    release_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    runtime_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    overview_vi: Mapped[str | None] = mapped_column(Text, nullable=True)
    poster_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    backdrop_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    genres: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    countries: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    directors: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    cast_top: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    keywords: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    collection_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    collection_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    vote_average: Mapped[float | None] = mapped_column(Float, nullable=True)
    raw_synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class MovieCatalogEmbedding(Base):
    __tablename__ = "movie_catalog_embeddings"

    movie_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("movies_catalog.id", ondelete="CASCADE"),
        primary_key=True,
    )
    embedding: Mapped[list[float]] = mapped_column(Vector(768), nullable=False)
    model_id: Mapped[str] = mapped_column(String(64), nullable=False)
    dimensions: Mapped[int] = mapped_column(Integer, nullable=False, default=768)
    purpose: Mapped[str] = mapped_column(String(32), nullable=False, default="catalog_semantic")
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    template_version: Mapped[str] = mapped_column(String(16), nullable=False, default="v1")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class UserMovie(Base):
    __tablename__ = "user_movies"
    __table_args__ = (
        UniqueConstraint("owner_id", "movie_id", name="uq_user_movies_owner_movie"),
        UniqueConstraint("owner_id", "id", name="uq_user_movies_owner_id"),
        Index("idx_user_movies_owner_status", "owner_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, index=True)
    movie_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("movies_catalog.id", ondelete="RESTRICT"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="watched")
    rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    watched_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    quick_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    discovery_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    watch_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_signals: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    note_revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class UserNoteEmbedding(Base):
    __tablename__ = "user_note_embeddings"
    __table_args__ = (
        ForeignKeyConstraint(
            ["owner_id", "user_movie_id"],
            ["user_movies.owner_id", "user_movies.id"],
            ondelete="CASCADE",
            name="fk_user_note_emb_owner_movie",
        ),
        Index("idx_user_note_emb_owner", "owner_id"),
    )

    user_movie_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(768), nullable=False)
    model_id: Mapped[str] = mapped_column(String(64), nullable=False)
    dimensions: Mapped[int] = mapped_column(Integer, nullable=False, default=768)
    purpose: Mapped[str] = mapped_column(String(32), nullable=False, default="user_note_semantic")
    note_revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    template_version: Mapped[str] = mapped_column(String(16), nullable=False, default="v1")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class Folder(Base):
    __tablename__ = "folders"
    __table_args__ = (
        UniqueConstraint("owner_id", "id", name="uq_folders_owner_id"),
        Index("idx_folders_owner_rule", "owner_id", "auto_rule_key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, index=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    origin: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    auto_rule_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    manual_renamed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    collapsed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pos_x: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    pos_y: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    width: Mapped[float] = mapped_column(Float, nullable=False, default=560.0)
    height: Mapped[float] = mapped_column(Float, nullable=False, default=360.0)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class FolderItem(Base):
    __tablename__ = "folder_items"
    __table_args__ = (
        UniqueConstraint("folder_id", "user_movie_id", name="uq_folder_items_folder_movie"),
        ForeignKeyConstraint(
            ["owner_id", "folder_id"],
            ["folders.owner_id", "folders.id"],
            ondelete="CASCADE",
            name="fk_folder_items_owner_folder",
        ),
        ForeignKeyConstraint(
            ["owner_id", "user_movie_id"],
            ["user_movies.owner_id", "user_movies.id"],
            ondelete="CASCADE",
            name="fk_folder_items_owner_movie",
        ),
        Index("idx_folder_items_owner", "owner_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    folder_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_movie_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="auto")
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    pos_x: Mapped[float] = mapped_column(Float, nullable=False, default=24.0)
    pos_y: Mapped[float] = mapped_column(Float, nullable=False, default=56.0)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class FolderExclusion(Base):
    __tablename__ = "folder_exclusions"
    __table_args__ = (
        ForeignKeyConstraint(
            ["owner_id", "folder_id"],
            ["folders.owner_id", "folders.id"],
            ondelete="CASCADE",
            name="fk_folder_excl_owner_folder",
        ),
        ForeignKeyConstraint(
            ["owner_id", "user_movie_id"],
            ["user_movies.owner_id", "user_movies.id"],
            ondelete="CASCADE",
            name="fk_folder_excl_owner_movie",
        ),
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    folder_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    user_movie_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class DeletedAutoFolder(Base):
    __tablename__ = "deleted_auto_folders"

    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    auto_rule_key: Mapped[str] = mapped_column(String(128), primary_key=True)
    deleted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class MovieLink(Base):
    __tablename__ = "movie_links"
    __table_args__ = (
        UniqueConstraint(
            "owner_id",
            "source_user_movie_id",
            "target_user_movie_id",
            "link_source",
            name="uq_movie_links_owner_pair_source",
        ),
        ForeignKeyConstraint(
            ["owner_id", "source_user_movie_id"],
            ["user_movies.owner_id", "user_movies.id"],
            ondelete="CASCADE",
            name="fk_movie_links_owner_source",
        ),
        ForeignKeyConstraint(
            ["owner_id", "target_user_movie_id"],
            ["user_movies.owner_id", "user_movies.id"],
            ondelete="CASCADE",
            name="fk_movie_links_owner_target",
        ),
        Index("idx_movie_links_owner", "owner_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    source_user_movie_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    target_user_movie_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    link_source: Mapped[str] = mapped_column(String(24), nullable=False)  # metadata | user_note | ai_inferred
    label: Mapped[str] = mapped_column(Text, nullable=False)
    evidence: Mapped[str | None] = mapped_column(Text, nullable=True)
    hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class MovieCanvasBlock(Base):
    __tablename__ = "movie_canvas_blocks"
    __table_args__ = (
        ForeignKeyConstraint(
            ["owner_id", "user_movie_id"],
            ["user_movies.owner_id", "user_movies.id"],
            ondelete="CASCADE",
            name="fk_movie_blocks_owner_movie",
        ),
        Index("idx_movie_blocks_owner_movie", "owner_id", "user_movie_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_movie_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    block_type: Mapped[str] = mapped_column(String(24), nullable=False, default="note")
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    linked_user_movie_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    pos_x: Mapped[float] = mapped_column(Float, nullable=False, default=32.0)
    pos_y: Mapped[float] = mapped_column(Float, nullable=False, default=32.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class ImportPendingItem(Base):
    __tablename__ = "import_pending_items"
    __table_args__ = (Index("idx_import_pending_owner", "owner_id", "resolved"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    raw_input: Mapped[str] = mapped_column(Text, nullable=False)
    target_status: Mapped[str] = mapped_column(String(16), nullable=False, default="watched")
    rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    watched_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    discovery_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    candidates_json: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class CanvasState(Base):
    __tablename__ = "canvas_state"

    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)


class AiActionLog(Base):
    __tablename__ = "ai_action_logs"
    __table_args__ = (
        UniqueConstraint("owner_id", "idempotency_key", name="uq_ai_action_logs_owner_idem"),
        Index("idx_ai_action_logs_owner", "owner_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    scope: Mapped[str] = mapped_column(String(24), nullable=False, default="library")
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    model_used: Mapped[str] = mapped_column(String(64), nullable=False)
    base_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    applied_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    operations_json: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    inverse_ops_json: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    affected_entities_json: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
