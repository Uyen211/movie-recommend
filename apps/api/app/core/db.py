from __future__ import annotations

from collections.abc import Generator
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import create_engine, select
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def _make_engine(url: str):
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
        connect_args={"prepare_threshold": None},
    )


_engine = None
_SessionLocal = None


def get_engine():
    global _engine, _SessionLocal
    if _engine is None:
        settings = get_settings()
        if not settings.sqlalchemy_database_url:
            raise RuntimeError("DATABASE_URL / DIRECT_URL is not configured")
        _engine = _make_engine(settings.sqlalchemy_database_url)
        _SessionLocal = sessionmaker(bind=_engine, autocommit=False, autoflush=False)
    return _engine


def get_db() -> Generator[Session, None, None]:
    if _SessionLocal is None:
        get_engine()
    assert _SessionLocal is not None
    db = _SessionLocal()
    try:
        yield db
    finally:
        db.close()


def lock_and_bump_canvas_revision(db: Session, owner_id: UUID) -> int:
    """Acquire row lock on canvas_state for owner_id and increment revision atomically."""
    from app.models.schema import CanvasState

    now = datetime.now(UTC)
    row = db.execute(
        select(CanvasState).where(CanvasState.owner_id == owner_id).with_for_update()
    ).scalar_one_or_none()
    if row is None:
        row = CanvasState(owner_id=owner_id, revision=1, updated_at=now)
        db.add(row)
        db.flush()
        return 1
    row.revision += 1
    row.updated_at = now
    db.flush()
    return row.revision


def get_canvas_revision(db: Session, owner_id: UUID, *, for_update: bool = False) -> int:
    from app.models.schema import CanvasState

    stmt = select(CanvasState).where(CanvasState.owner_id == owner_id)
    if for_update:
        stmt = stmt.with_for_update()
    row = db.execute(stmt).scalar_one_or_none()
    if row is None:
        if not for_update:
            return 1  # Pure read-only GET: never hold uncommitted INSERT lock on canvas_state!
        now = datetime.now(UTC)
        row = CanvasState(owner_id=owner_id, revision=1, updated_at=now)
        db.add(row)
        db.flush()
        return 1
    return row.revision
