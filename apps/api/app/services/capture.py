from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from datetime import UTC, date, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import lock_and_bump_canvas_revision
from app.core.text_norm import normalize_vi_search, validate_safe_http_url
from app.models.schema import ImportPendingItem, MovieCatalog, UserMovie
from app.services.tmdb import fetch_tmdb_movie_details, search_tmdb_movies, upsert_movie_catalog


@dataclass(frozen=True, slots=True)
class ParsedImportRow:
    raw_input: str
    title: str | None = None
    year: int | None = None
    tmdb_id: int | None = None
    status: str = "watched"
    rating: float | None = None
    watched_at: date | None = None
    discovery_url: str | None = None


_YEAR_TAIL_RE = re.compile(r"^(.*?)\s*[\(\[]?((?:19|20)\d{2})[\)\]]?\s*$")
_URL_RE = re.compile(r"^https?://\S+$", re.IGNORECASE)


def parse_bulk_paste_lines(raw_text: str, default_status: str = "watched") -> list[ParsedImportRow]:
    rows: list[ParsedImportRow] = []
    for raw_line in raw_text.splitlines():
        line = re.sub(r"^(?:[-•*]\s+|\d+[.)]\s+)", "", raw_line.strip()).strip()
        if not line:
            continue
        if _URL_RE.match(line):
            safe_url = validate_safe_http_url(line)
            rows.append(
                ParsedImportRow(
                    raw_input=line,
                    title=None,
                    status="watchlist",  # Link from article defaults to watchlist, never assumes watched
                    discovery_url=safe_url,
                )
            )
            continue

        year = None
        title = line
        m = _YEAR_TAIL_RE.match(line)
        if m and m.group(1).strip():
            title = m.group(1).strip()
            year = int(m.group(2))
        rows.append(ParsedImportRow(raw_input=line, title=title, year=year, status=default_status))
    return rows


def parse_csv_rows(csv_text: str, default_status: str = "watched") -> list[ParsedImportRow]:
    cleaned = csv_text.lstrip("\ufeff")
    reader = csv.DictReader(io.StringIO(cleaned))
    if not reader.fieldnames:
        return []
    field_lower = {f.strip().lower() for f in reader.fieldnames if f}
    is_letterboxd_scale = "letterboxd uri" in field_lower
    rows: list[ParsedImportRow] = []
    for rec in reader:
        norm_rec = {k.strip().lower(): (v or "").strip() for k, v in rec.items() if k}
        title = norm_rec.get("name") or norm_rec.get("title") or norm_rec.get("movie") or ""
        year_str = norm_rec.get("year") or ""
        year = int(year_str) if year_str.isdigit() else None
        tmdb_str = norm_rec.get("tmdb_id") or norm_rec.get("tmdb id") or ""
        tmdb_id = int(tmdb_str) if tmdb_str.isdigit() else None
        rating_str = norm_rec.get("rating") or ""
        rating = None
        if rating_str:
            try:
                r_val = float(rating_str)
                if 0.0 <= r_val <= 10.0:
                    # Normalize 5-star Letterboxd ratings to 10-point scale so taste scoring isn't skewed (Audit #6)
                    if is_letterboxd_scale and r_val <= 5.0:
                        r_val = round(r_val * 2.0, 1)
                    rating = r_val
            except ValueError:
                rating = None
        date_str = norm_rec.get("watched date") or norm_rec.get("watched_at") or norm_rec.get("date") or ""
        watched_at = None
        if date_str:
            for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"):
                try:
                    watched_at = datetime.strptime(date_str[:10], fmt).date()
                    break
                except ValueError:
                    continue
        if not title and tmdb_id is None:
            continue
        rows.append(
            ParsedImportRow(
                raw_input=f"{title} ({year})" if year else title or f"tmdb:{tmdb_id}",
                title=title or None,
                year=year,
                tmdb_id=tmdb_id,
                status=default_status,
                rating=rating,
                watched_at=watched_at,
            )
        )
    return rows


def merge_user_movie(
    db: Session,
    owner_id: UUID,
    movie: MovieCatalog,
    *,
    status: str = "watched",
    rating: float | None = None,
    watched_at: date | None = None,
    quick_note: str | None = None,
    discovery_url: str | None = None,
    watch_url: str | None = None,
) -> tuple[UserMovie, bool]:
    """Idempotent merge policy (H9): NULL never overwrites, watched never auto-downgrades to watchlist."""
    safe_disc = validate_safe_http_url(discovery_url)
    safe_watch = validate_safe_http_url(watch_url)
    now = datetime.now(UTC)

    # Acquire canvas_state lock FIRST for consistent lock ordering across all write paths
    lock_and_bump_canvas_revision(db, owner_id)

    existing = db.execute(
        select(UserMovie).where(UserMovie.owner_id == owner_id, UserMovie.movie_id == movie.id)
    ).scalar_one_or_none()

    if existing is None:
        um = UserMovie(
            owner_id=owner_id,
            movie_id=movie.id,
            status=status,
            rating=rating,
            watched_at=watched_at,
            quick_note=quick_note.strip() if quick_note and quick_note.strip() else None,
            discovery_url=safe_disc,
            watch_url=safe_watch,
            ai_signals={},
            note_revision=1,
            created_at=now,
            updated_at=now,
        )
        db.add(um)
        db.flush()
        return um, True

    # Never downgrade watched -> watchlist during merge/import
    if existing.status == "watchlist" and status == "watched":
        existing.status = "watched"
    if rating is not None and existing.rating is None:
        existing.rating = rating
    if watched_at is not None and existing.watched_at is None:
        existing.watched_at = watched_at
    if quick_note and quick_note.strip() and not existing.quick_note:
        existing.quick_note = quick_note.strip()
        existing.note_revision += 1
    if safe_disc and not existing.discovery_url:
        existing.discovery_url = safe_disc
    if safe_watch and not existing.watch_url:
        existing.watch_url = safe_watch
    existing.updated_at = now
    db.flush()
    return existing, False


def _is_ambiguous_match(query_title: str, query_year: int | None, candidates: list[dict]) -> bool:
    if len(candidates) <= 1:
        return False
    if query_year is not None:
        exact_year = [c for c in candidates if c.get("release_year") == query_year]
        if len(exact_year) == 1:
            return False
    q_norm = normalize_vi_search(query_title)
    exact_title_matches = [
        c
        for c in candidates[:5]
        if normalize_vi_search(c.get("title_vi", "")) == q_norm
        or normalize_vi_search(c.get("original_title", "")) == q_norm
    ]
    return len(exact_title_matches) > 1


async def resolve_and_import_rows(
    db: Session,
    owner_id: UUID,
    rows: list[ParsedImportRow],
) -> dict[str, object]:
    """Resolve rows via TMDB outside DB locks, persist resolved movies & queue ambiguous rows."""
    resolved_items: list[dict[str, object]] = []
    pending_items: list[dict[str, object]] = []
    failed_items: list[dict[str, str]] = []

    max_batch = 200
    truncated_count = max(0, len(rows) - max_batch)
    for row in rows[:max_batch]:
        try:
            if row.tmdb_id is not None:
                details = await fetch_tmdb_movie_details(row.tmdb_id)
                movie = upsert_movie_catalog(db, details)
                um, created = merge_user_movie(
                    db,
                    owner_id,
                    movie,
                    status=row.status,
                    rating=row.rating,
                    watched_at=row.watched_at,
                    discovery_url=row.discovery_url,
                )
                db.commit()
                resolved_items.append(
                    {"user_movie_id": str(um.id), "title_vi": movie.title_vi, "created": created}
                )
                continue

            if row.discovery_url and not row.title:
                pending = ImportPendingItem(
                    owner_id=owner_id,
                    raw_input=row.raw_input,
                    target_status="watchlist",
                    discovery_url=row.discovery_url,
                    candidates_json=[],
                )
                db.add(pending)
                db.commit()
                pending_items.append(
                    {"pending_id": str(pending.id), "raw_input": row.raw_input, "reason": "url_needs_movie_pick"}
                )
                continue

            assert row.title is not None
            candidates = await search_tmdb_movies(row.title, year=row.year, limit=5)
            if not candidates:
                failed_items.append({"raw_input": row.raw_input, "reason": "Không tìm thấy phim trên TMDB"})
                continue

            if _is_ambiguous_match(row.title, row.year, candidates):
                pending = ImportPendingItem(
                    owner_id=owner_id,
                    raw_input=row.raw_input,
                    target_status=row.status,
                    rating=row.rating,
                    watched_at=row.watched_at,
                    discovery_url=row.discovery_url,
                    candidates_json=candidates[:5],
                )
                db.add(pending)
                db.commit()
                pending_items.append(
                    {
                        "pending_id": str(pending.id),
                        "raw_input": row.raw_input,
                        "reason": "ambiguous_remake",
                        "candidates": candidates[:5],
                    }
                )
                continue

            top_id = int(candidates[0]["tmdb_id"])
            details = await fetch_tmdb_movie_details(top_id)
            movie = upsert_movie_catalog(db, details)
            um, created = merge_user_movie(
                db,
                owner_id,
                movie,
                status=row.status,
                rating=row.rating,
                watched_at=row.watched_at,
                discovery_url=row.discovery_url,
            )
            db.commit()
            resolved_items.append(
                {"user_movie_id": str(um.id), "title_vi": movie.title_vi, "created": created}
            )
        except Exception as exc:
            db.rollback()
            failed_items.append({"raw_input": row.raw_input, "reason": f"{type(exc).__name__}"})

    return {
        "resolved_count": len(resolved_items),
        "pending_count": len(pending_items),
        "failed_count": len(failed_items),
        "truncated_count": truncated_count,
        "resolved": resolved_items,
        "pending": pending_items,
        "failed": failed_items,
    }
