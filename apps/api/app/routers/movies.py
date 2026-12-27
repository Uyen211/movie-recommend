from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser, get_current_user
from app.core.db import get_db, lock_and_bump_canvas_revision
from app.core.text_norm import normalize_vi_search, validate_safe_http_url
from app.models.schema import ImportPendingItem, MovieCatalog, UserMovie
from app.schemas.dto import (
    BulkPasteRequest,
    CaptureMovieRequest,
    CsvImportRequest,
    MovieCatalogOut,
    ResolvePendingRequest,
    UpdateUserMovieRequest,
    UserMovieOut,
)
from app.services.capture import (
    merge_user_movie,
    parse_bulk_paste_lines,
    parse_csv_rows,
    resolve_and_import_rows,
)
from app.services.embeddings import ensure_catalog_embedding
from app.services.tmdb import (
    build_backdrop_url,
    build_poster_url,
    fetch_tmdb_movie_details,
    search_tmdb_movies,
    upsert_movie_catalog,
)

router = APIRouter(prefix="/api", tags=["movies"])


def serialize_movie_catalog(m: MovieCatalog) -> MovieCatalogOut:
    return MovieCatalogOut(
        id=m.id,
        tmdb_id=m.tmdb_id,
        media_type=m.media_type,
        title_vi=m.title_vi,
        original_title=m.original_title,
        release_year=m.release_year,
        runtime_minutes=m.runtime_minutes,
        overview_vi=m.overview_vi,
        poster_url=build_poster_url(m.poster_path),
        backdrop_url=build_backdrop_url(m.backdrop_path),
        genres=m.genres or [],
        countries=m.countries or [],
        directors=m.directors or [],
        cast_top=m.cast_top or [],
        keywords=m.keywords or [],
        collection_id=m.collection_id,
        collection_name=m.collection_name,
        vote_average=m.vote_average,
    )


def serialize_user_movie(um: UserMovie, m: MovieCatalog) -> UserMovieOut:
    return UserMovieOut(
        id=um.id,
        movie_id=um.movie_id,
        status=um.status,  # type: ignore[arg-type]
        rating=um.rating,
        watched_at=um.watched_at,
        quick_note=um.quick_note,
        discovery_url=um.discovery_url,
        watch_url=um.watch_url,
        ai_signals=um.ai_signals or {},
        note_revision=um.note_revision,
        created_at=um.created_at,
        updated_at=um.updated_at,
        movie=serialize_movie_catalog(m),
    )


@router.get("/tmdb/search")
async def tmdb_search(
    q: str = Query(min_length=1, max_length=120),
    year: int | None = Query(default=None, ge=1888, le=2100),
    _user: CurrentUser = Depends(get_current_user),
):
    try:
        results = await search_tmdb_movies(q, year=year, limit=8)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Dịch vụ TMDB tạm thời không phản hồi ({type(exc).__name__}). Vui lòng thử lại.",
        ) from exc
    return {"results": results}


@router.get("/movies", response_model=list[UserMovieOut])
def list_user_movies(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=120),
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(UserMovie, MovieCatalog)
        .join(MovieCatalog, UserMovie.movie_id == MovieCatalog.id)
        .where(UserMovie.owner_id == user.id)
        .order_by(UserMovie.updated_at.desc())
    )
    if status_filter in ("watched", "watchlist"):
        stmt = stmt.where(UserMovie.status == status_filter)
    rows = db.execute(stmt).all()
    if q and q.strip():
        q_norm = normalize_vi_search(q)
        rows = [
            (um, m)
            for um, m in rows
            if q_norm in m.search_text_norm or q_norm in normalize_vi_search(um.quick_note or "")
        ]
    return [serialize_user_movie(um, m) for um, m in rows]


@router.post("/movies/capture", response_model=UserMovieOut, status_code=status.HTTP_201_CREATED)
async def capture_movie(
    payload: CaptureMovieRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        details = await fetch_tmdb_movie_details(payload.tmdb_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Không thể lấy thông tin phim từ TMDB: {type(exc).__name__}",
        ) from exc

    try:
        movie = upsert_movie_catalog(db, details)
        um, _ = merge_user_movie(
            db,
            user.id,
            movie,
            status=payload.status,
            rating=payload.rating,
            watched_at=payload.watched_at,
            quick_note=payload.quick_note,
            discovery_url=payload.discovery_url,
            watch_url=payload.watch_url,
        )
        db.commit()
        db.refresh(um)
        db.refresh(movie)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    # Background catalog embedding + automatic Auto-Organize so lazy users never have to click a button (Audit #7)
    movie_id_copy = movie.id
    owner_id_copy = user.id
    background_tasks.add_task(_bg_embed_and_organize, movie_id_copy, owner_id_copy)
    return serialize_user_movie(um, movie)


def _bg_embed_and_organize(movie_id: UUID, owner_id: UUID) -> None:
    from sqlalchemy.orm import Session as OrmSession

    from app.core.db import get_engine
    from app.services.auto_organize import run_auto_organize

    engine = get_engine()
    with OrmSession(engine) as s:
        m = s.execute(select(MovieCatalog).where(MovieCatalog.id == movie_id)).scalar_one_or_none()
        if m is not None and ensure_catalog_embedding(s, m):
            s.commit()
    with OrmSession(engine) as s:
        run_auto_organize(s, owner_id)


@router.patch("/movies/{user_movie_id}", response_model=UserMovieOut)
def update_user_movie(
    user_movie_id: UUID,
    payload: UpdateUserMovieRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.execute(
        select(UserMovie, MovieCatalog)
        .join(MovieCatalog, UserMovie.movie_id == MovieCatalog.id)
        .where(UserMovie.owner_id == user.id, UserMovie.id == user_movie_id)
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phim trong thư viện")

    um, movie = row
    note_changed = False
    try:
        if payload.status is not None:
            um.status = payload.status
        if payload.clear_rating:
            um.rating = None
        elif payload.rating is not None:
            um.rating = payload.rating
        if payload.clear_watched_at:
            um.watched_at = None
        elif payload.watched_at is not None:
            um.watched_at = payload.watched_at
        if payload.quick_note is not None:
            um.quick_note = payload.quick_note.strip() or None
            um.note_revision += 1
            note_changed = True
        if payload.discovery_url is not None:
            um.discovery_url = validate_safe_http_url(payload.discovery_url)
        if payload.watch_url is not None:
            um.watch_url = validate_safe_http_url(payload.watch_url)
        if payload.ai_signals is not None:
            um.ai_signals = payload.ai_signals
            um.note_revision += 1
        um.updated_at = datetime.now(UTC)
        lock_and_bump_canvas_revision(db, user.id)
        db.commit()
        db.refresh(um)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if note_changed:
        from app.services.diary_ai import run_diary_extraction_background

        background_tasks.add_task(
            run_diary_extraction_background, user.id, um.id, um.note_revision
        )
    return serialize_user_movie(um, movie)


@router.delete("/movies/{user_movie_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user_movie(
    user_movie_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    um = db.execute(
        select(UserMovie).where(UserMovie.owner_id == user.id, UserMovie.id == user_movie_id)
    ).scalar_one_or_none()
    if um is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phim")
    db.delete(um)
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()


@router.post("/import/bulk-paste")
async def import_bulk_paste(
    payload: BulkPasteRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        rows = parse_bulk_paste_lines(payload.raw_text, default_status=payload.default_status)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    res = await resolve_and_import_rows(db, user.id, rows)
    if res["resolved_count"] > 0:
        background_tasks.add_task(_bg_auto_organize_only, user.id)
    return res


@router.post("/import/csv")
async def import_csv(
    payload: CsvImportRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = parse_csv_rows(payload.csv_text, default_status=payload.default_status)
    res = await resolve_and_import_rows(db, user.id, rows)
    if res["resolved_count"] > 0:
        background_tasks.add_task(_bg_auto_organize_only, user.id)
    return res


def _bg_auto_organize_only(owner_id: UUID) -> None:
    from sqlalchemy.orm import Session as OrmSession

    from app.core.db import get_engine
    from app.services.auto_organize import run_auto_organize

    engine = get_engine()
    with OrmSession(engine) as s:
        run_auto_organize(s, owner_id)


@router.get("/import/pending")
def list_pending_imports(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.execute(
        select(ImportPendingItem)
        .where(ImportPendingItem.owner_id == user.id, ImportPendingItem.resolved.is_(False))
        .order_by(ImportPendingItem.created_at.desc())
    ).scalars().all()
    return [
        {
            "id": str(it.id),
            "raw_input": it.raw_input,
            "target_status": it.target_status,
            "discovery_url": it.discovery_url,
            "candidates": it.candidates_json,
        }
        for it in items
    ]


@router.post("/import/pending/{pending_id}/resolve", response_model=UserMovieOut)
async def resolve_pending_import(
    pending_id: UUID,
    payload: ResolvePendingRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pending = db.execute(
        select(ImportPendingItem).where(
            ImportPendingItem.owner_id == user.id,
            ImportPendingItem.id == pending_id,
            ImportPendingItem.resolved.is_(False),
        )
    ).scalar_one_or_none()
    if pending is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy mục đang chờ")

    details = await fetch_tmdb_movie_details(payload.tmdb_id)
    movie = upsert_movie_catalog(db, details)
    um, _ = merge_user_movie(
        db,
        user.id,
        movie,
        status=pending.target_status,
        rating=pending.rating,
        watched_at=pending.watched_at,
        discovery_url=pending.discovery_url,
    )
    pending.resolved = True
    db.commit()
    db.refresh(um)
    db.refresh(movie)
    return serialize_user_movie(um, movie)


@router.delete("/import/pending/{pending_id}", status_code=status.HTTP_204_NO_CONTENT)
def dismiss_pending_import(
    pending_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pending = db.execute(
        select(ImportPendingItem).where(
            ImportPendingItem.owner_id == user.id, ImportPendingItem.id == pending_id
        )
    ).scalar_one_or_none()
    if pending is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy mục đang chờ")
    db.delete(pending)
    db.commit()
