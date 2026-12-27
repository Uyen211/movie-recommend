from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field


class MovieCatalogOut(BaseModel):
    id: UUID
    tmdb_id: int
    media_type: str
    title_vi: str
    original_title: str
    release_year: int | None = None
    runtime_minutes: int | None = None
    overview_vi: str | None = None
    poster_url: str | None = None
    backdrop_url: str | None = None
    genres: list[dict[str, Any]] = Field(default_factory=list)
    countries: list[str] = Field(default_factory=list)
    directors: list[str] = Field(default_factory=list)
    cast_top: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    collection_id: int | None = None
    collection_name: str | None = None
    vote_average: float | None = None


class UserMovieOut(BaseModel):
    id: UUID
    movie_id: UUID
    status: Literal["watched", "watchlist"]
    rating: float | None = None
    watched_at: date | None = None
    quick_note: str | None = None
    discovery_url: str | None = None
    watch_url: str | None = None
    ai_signals: dict[str, Any] = Field(default_factory=dict)
    note_revision: int
    created_at: datetime
    updated_at: datetime
    movie: MovieCatalogOut


class CaptureMovieRequest(BaseModel):
    tmdb_id: int
    status: Literal["watched", "watchlist"] = "watched"
    rating: float | None = Field(default=None, ge=0.0, le=10.0)
    watched_at: date | None = None
    quick_note: str | None = Field(default=None, max_length=4000)
    discovery_url: str | None = Field(default=None, max_length=2048)
    watch_url: str | None = Field(default=None, max_length=2048)


class UpdateUserMovieRequest(BaseModel):
    status: Literal["watched", "watchlist"] | None = None
    rating: float | None = Field(default=None, ge=0.0, le=10.0)
    clear_rating: bool = False
    watched_at: date | None = None
    clear_watched_at: bool = False
    quick_note: str | None = Field(default=None, max_length=4000)
    discovery_url: str | None = Field(default=None, max_length=2048)
    watch_url: str | None = Field(default=None, max_length=2048)
    ai_signals: dict[str, Any] | None = None


class BulkPasteRequest(BaseModel):
    raw_text: str = Field(min_length=1, max_length=20000)
    default_status: Literal["watched", "watchlist"] = "watched"


class CsvImportRequest(BaseModel):
    csv_text: str = Field(min_length=1, max_length=100000)
    default_status: Literal["watched", "watchlist"] = "watched"


class ResolvePendingRequest(BaseModel):
    tmdb_id: int


class FolderOut(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    origin: str
    auto_rule_key: str | None = None
    manual_renamed: bool
    collapsed: bool
    pos_x: float
    pos_y: float
    width: float
    height: float
    pinned: bool


class FolderItemOut(BaseModel):
    id: UUID
    folder_id: UUID
    user_movie_id: UUID
    source: str
    reason: str | None = None
    pos_x: float
    pos_y: float
    pinned: bool


class MovieLinkOut(BaseModel):
    id: UUID
    source_user_movie_id: UUID
    target_user_movie_id: UUID
    link_source: str
    label: str
    evidence: str | None = None
    hidden: bool


class CanvasBlockOut(BaseModel):
    id: UUID
    user_movie_id: UUID
    block_type: str
    title: str | None = None
    content: str
    linked_user_movie_id: UUID | None = None
    pos_x: float
    pos_y: float
