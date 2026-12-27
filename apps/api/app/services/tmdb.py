from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.text_norm import normalize_vi_search
from app.models.schema import MovieCatalog

TMDB_BASE = "https://api.themoviedb.org/3"
TMDB_IMG_BASE = "https://image.tmdb.org/t/p"


def build_poster_url(poster_path: str | None, size: str = "w342") -> str | None:
    if not poster_path:
        return None
    return f"{TMDB_IMG_BASE}/{size}{poster_path}"


def build_backdrop_url(backdrop_path: str | None, size: str = "w1280") -> str | None:
    if not backdrop_path:
        return None
    return f"{TMDB_IMG_BASE}/{size}{backdrop_path}"


def _tmdb_headers() -> dict[str, str]:
    settings = get_settings()
    if not settings.tmdb_api_read:
        raise RuntimeError("TMDB_API_Read is not configured")
    return {
        "Authorization": f"Bearer {settings.tmdb_api_read}",
        "Accept": "application/json",
    }


async def search_tmdb_movies(
    query: str,
    *,
    year: int | None = None,
    limit: int = 8,
) -> list[dict[str, Any]]:
    params: dict[str, Any] = {
        "query": query.strip(),
        "language": "vi-VN",
        "include_adult": "false",
    }
    if year is not None:
        params["year"] = year

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(f"{TMDB_BASE}/search/movie", params=params, headers=_tmdb_headers())
        resp.raise_for_status()
        results = resp.json().get("results", [])

    cleaned: list[dict[str, Any]] = []
    for item in results[:limit]:
        release_date = item.get("release_date") or ""
        rel_year = int(release_date[:4]) if len(release_date) >= 4 and release_date[:4].isdigit() else None
        cleaned.append(
            {
                "tmdb_id": int(item["id"]),
                "media_type": "movie",
                "title_vi": item.get("title") or item.get("original_title") or "Không rõ tên",
                "original_title": item.get("original_title") or item.get("title") or "",
                "release_year": rel_year,
                "overview_vi": item.get("overview") or "",
                "poster_path": item.get("poster_path"),
                "poster_url": build_poster_url(item.get("poster_path")),
                "backdrop_path": item.get("backdrop_path"),
                "vote_average": item.get("vote_average"),
            }
        )
    return cleaned


async def fetch_tmdb_movie_details(tmdb_id: int) -> dict[str, Any]:
    """Fetch TMDB movie details in vi-VN with explicit field-level fallback to en-US (outside DB tx)."""
    headers = _tmdb_headers()
    async with httpx.AsyncClient(timeout=12.0) as client:
        r_vi = await client.get(
            f"{TMDB_BASE}/movie/{tmdb_id}",
            params={
                "language": "vi-VN",
                "append_to_response": "credits,keywords,recommendations",
            },
            headers=headers,
        )
        r_vi.raise_for_status()
        vi_data = r_vi.json()

        # Fallback field-level to en-US if overview or title is missing
        en_data: dict[str, Any] = {}
        if not (vi_data.get("overview") or "").strip():
            r_en = await client.get(
                f"{TMDB_BASE}/movie/{tmdb_id}",
                params={"language": "en-US"},
                headers=headers,
            )
            if r_en.status_code == 200:
                en_data = r_en.json()

    release_date = vi_data.get("release_date") or en_data.get("release_date") or ""
    release_year = int(release_date[:4]) if len(release_date) >= 4 and release_date[:4].isdigit() else None

    crew = (vi_data.get("credits") or {}).get("crew") or []
    directors = [c["name"] for c in crew if c.get("job") == "Director" and c.get("name")][:3]
    cast = (vi_data.get("credits") or {}).get("cast") or []
    cast_top = [c["name"] for c in cast if c.get("name")][:5]
    kw_list = (vi_data.get("keywords") or {}).get("keywords") or []
    keywords = [k["name"] for k in kw_list if k.get("name")][:15]
    genres = [{"id": g["id"], "name": g["name"]} for g in (vi_data.get("genres") or []) if g.get("name")]
    countries = [
        c.get("iso_3166_1") or c.get("name")
        for c in (vi_data.get("production_countries") or [])
        if c.get("iso_3166_1") or c.get("name")
    ]
    collection = vi_data.get("belongs_to_collection") or {}

    title_vi = (vi_data.get("title") or en_data.get("title") or vi_data.get("original_title") or "").strip()
    original_title = (vi_data.get("original_title") or title_vi).strip()
    overview_vi = (vi_data.get("overview") or en_data.get("overview") or "").strip() or None

    rec_results = (vi_data.get("recommendations") or {}).get("results") or []

    return {
        "tmdb_id": int(vi_data["id"]),
        "media_type": "movie",
        "imdb_id": vi_data.get("imdb_id"),
        "title_vi": title_vi or "Không rõ tên",
        "original_title": original_title or title_vi or "Unknown",
        "release_year": release_year,
        "runtime_minutes": vi_data.get("runtime") or None,
        "overview_vi": overview_vi,
        "poster_path": vi_data.get("poster_path") or en_data.get("poster_path"),
        "backdrop_path": vi_data.get("backdrop_path") or en_data.get("backdrop_path"),
        "genres": genres,
        "countries": countries,
        "directors": directors,
        "cast_top": cast_top,
        "keywords": keywords,
        "collection_id": collection.get("id"),
        "collection_name": collection.get("name"),
        "vote_average": vi_data.get("vote_average"),
        "tmdb_recommendations": rec_results[:12],
    }


async def discover_tmdb_movies(
    *,
    genre_ids: list[int] | None = None,
    year_from: int | None = None,
    year_to: int | None = None,
    country_iso: str | None = None,
    max_runtime: int | None = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    params: dict[str, Any] = {
        "language": "vi-VN",
        "include_adult": "false",
        "sort_by": "vote_average.desc",
        "vote_count.gte": 150,
    }
    if genre_ids:
        params["with_genres"] = ",".join(str(g) for g in genre_ids)
    if year_from:
        params["primary_release_date.gte"] = f"{year_from}-01-01"
    if year_to:
        params["primary_release_date.lte"] = f"{year_to}-12-31"
    if country_iso:
        params["with_origin_country"] = country_iso.upper()
    if max_runtime:
        params["with_runtime.lte"] = max_runtime

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(f"{TMDB_BASE}/discover/movie", params=params, headers=_tmdb_headers())
        resp.raise_for_status()
        return resp.json().get("results", [])[:limit]


def upsert_movie_catalog(db: Session, details: dict[str, Any]) -> MovieCatalog:
    existing = db.execute(
        select(MovieCatalog).where(
            MovieCatalog.tmdb_id == details["tmdb_id"],
            MovieCatalog.media_type == details.get("media_type", "movie"),
        )
    ).scalar_one_or_none()

    search_norm = normalize_vi_search(
        f"{details['title_vi']} {details['original_title']} {' '.join(details.get('directors', []))}"
    )
    now = datetime.now(UTC)

    if existing is None:
        movie = MovieCatalog(
            tmdb_id=details["tmdb_id"],
            media_type=details.get("media_type", "movie"),
            imdb_id=details.get("imdb_id"),
            title_vi=details["title_vi"],
            original_title=details["original_title"],
            search_text_norm=search_norm,
            release_year=details.get("release_year"),
            runtime_minutes=details.get("runtime_minutes"),
            overview_vi=details.get("overview_vi"),
            poster_path=details.get("poster_path"),
            backdrop_path=details.get("backdrop_path"),
            genres=details.get("genres", []),
            countries=details.get("countries", []),
            directors=details.get("directors", []),
            cast_top=details.get("cast_top", []),
            keywords=details.get("keywords", []),
            collection_id=details.get("collection_id"),
            collection_name=details.get("collection_name"),
            vote_average=details.get("vote_average"),
            raw_synced_at=now,
        )
        db.add(movie)
        db.flush()
        return movie

    existing.title_vi = details["title_vi"]
    existing.original_title = details["original_title"]
    existing.search_text_norm = search_norm
    existing.release_year = details.get("release_year") or existing.release_year
    existing.runtime_minutes = details.get("runtime_minutes") or existing.runtime_minutes
    existing.overview_vi = details.get("overview_vi") or existing.overview_vi
    existing.poster_path = details.get("poster_path") or existing.poster_path
    existing.backdrop_path = details.get("backdrop_path") or existing.backdrop_path
    if details.get("genres"):
        existing.genres = details["genres"]
    if details.get("countries"):
        existing.countries = details["countries"]
    if details.get("directors"):
        existing.directors = details["directors"]
    if details.get("cast_top"):
        existing.cast_top = details["cast_top"]
    if details.get("keywords"):
        existing.keywords = details["keywords"]
    existing.collection_id = details.get("collection_id") or existing.collection_id
    existing.collection_name = details.get("collection_name") or existing.collection_name
    existing.vote_average = details.get("vote_average") or existing.vote_average
    existing.raw_synced_at = now
    db.flush()
    return existing
