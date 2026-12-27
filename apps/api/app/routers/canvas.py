from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser, get_current_user
from app.core.db import get_canvas_revision, get_db, lock_and_bump_canvas_revision
from app.core.text_norm import validate_safe_http_url
from app.models.schema import (
    DeletedAutoFolder,
    Folder,
    FolderExclusion,
    FolderItem,
    MovieCanvasBlock,
    MovieCatalog,
    MovieLink,
    UserMovie,
)
from app.routers.movies import serialize_user_movie
from app.schemas.dto import CanvasBlockOut, FolderItemOut, FolderOut, MovieLinkOut
from app.services.auto_organize import run_auto_organize

router = APIRouter(prefix="/api", tags=["canvas"])


class CreateFolderRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class UpdateFolderRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    collapsed: bool | None = None
    pos_x: float | None = None
    pos_y: float | None = None
    width: float | None = None
    height: float | None = None
    pinned: bool | None = None
    reset_auto_management: bool = False


class AddFolderItemRequest(BaseModel):
    user_movie_id: UUID
    reason: str | None = Field(default=None, max_length=240)


class UpdateFolderItemRequest(BaseModel):
    pos_x: float | None = None
    pos_y: float | None = None
    pinned: bool | None = None


class CreateLinkRequest(BaseModel):
    source_user_movie_id: UUID
    target_user_movie_id: UUID
    label: str = Field(min_length=1, max_length=120)
    evidence: str | None = Field(default=None, max_length=400)


class CreateBlockRequest(BaseModel):
    block_type: str = Field(default="note", pattern="^(note|scene|link|movie_ref|quote)$")
    title: str | None = Field(default=None, max_length=160)
    content: str = Field(min_length=1, max_length=4000)
    linked_user_movie_id: UUID | None = None
    pos_x: float = 40.0
    pos_y: float = 40.0


class UpdateBlockRequest(BaseModel):
    title: str | None = Field(default=None, max_length=160)
    content: str | None = Field(default=None, min_length=1, max_length=4000)
    pos_x: float | None = None
    pos_y: float | None = None


@router.get("/canvas/library")
def get_library_canvas(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rev = get_canvas_revision(db, user.id)
    movies_rows = db.execute(
        select(UserMovie, MovieCatalog)
        .join(MovieCatalog, UserMovie.movie_id == MovieCatalog.id)
        .where(UserMovie.owner_id == user.id)
        .order_by(UserMovie.updated_at.desc())
    ).all()
    folders = db.execute(
        select(Folder).where(Folder.owner_id == user.id).order_by(Folder.created_at.asc())
    ).scalars().all()
    items = db.execute(select(FolderItem).where(FolderItem.owner_id == user.id)).scalars().all()
    links = db.execute(
        select(MovieLink).where(MovieLink.owner_id == user.id, MovieLink.hidden.is_(False))
    ).scalars().all()
    blocks = db.execute(
        select(MovieCanvasBlock.user_movie_id, MovieCanvasBlock.title, MovieCanvasBlock.content).where(
            MovieCanvasBlock.owner_id == user.id
        )
    ).all()
    blocks_by_movie: dict[str, list[str]] = {}
    for um_id, b_title, b_content in blocks:
        blocks_by_movie.setdefault(str(um_id), []).append(f"{b_title or ''} {b_content}")

    return {
        "revision": rev,
        "movies": [serialize_user_movie(um, m) for um, m in movies_rows],
        "folders": [FolderOut.model_validate(f, from_attributes=True) for f in folders],
        "folder_items": [FolderItemOut.model_validate(fi, from_attributes=True) for fi in items],
        "links": [MovieLinkOut.model_validate(lk, from_attributes=True) for lk in links],
        "blocks_search_index": {k: " ".join(v) for k, v in blocks_by_movie.items()},
    }


@router.post("/canvas/auto-organize")
def trigger_auto_organize(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return run_auto_organize(db, user.id)


@router.post("/folders", response_model=FolderOut, status_code=status.HTTP_201_CREATED)
def create_folder(
    payload: CreateFolderRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(UTC)
    cnt = len(db.execute(select(Folder.id).where(Folder.owner_id == user.id)).all())
    f = Folder(
        owner_id=user.id,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        origin="manual",
        manual_renamed=True,
        pos_x=float((cnt % 2) * 640 + 40),
        pos_y=float((cnt // 2) * 420 + 40),
        width=580.0,
        height=360.0,
        pinned=False,
        created_at=now,
        updated_at=now,
    )
    db.add(f)
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(f)
    return FolderOut.model_validate(f, from_attributes=True)


@router.patch("/folders/{folder_id}", response_model=FolderOut)
def update_folder(
    folder_id: UUID,
    payload: UpdateFolderRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    f = db.execute(
        select(Folder).where(Folder.owner_id == user.id, Folder.id == folder_id)
    ).scalar_one_or_none()
    if f is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thư mục")

    if payload.name is not None:
        f.name = payload.name.strip()
        f.manual_renamed = True
    if payload.description is not None:
        f.description = payload.description.strip() or None
    if payload.collapsed is not None:
        f.collapsed = payload.collapsed
    if payload.pos_x is not None:
        f.pos_x = payload.pos_x
        f.pinned = True
    if payload.pos_y is not None:
        f.pos_y = payload.pos_y
        f.pinned = True
    if payload.width is not None:
        f.width = payload.width
    if payload.height is not None:
        f.height = payload.height
    if payload.pinned is not None:
        f.pinned = payload.pinned
    if payload.reset_auto_management:
        f.manual_renamed = False
        f.pinned = False
    f.updated_at = datetime.now(UTC)
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(f)
    return FolderOut.model_validate(f, from_attributes=True)


@router.delete("/folders/{folder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_folder(
    folder_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    f = db.execute(
        select(Folder).where(Folder.owner_id == user.id, Folder.id == folder_id)
    ).scalar_one_or_none()
    if f is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thư mục")

    if f.auto_rule_key:
        existing_tomb = db.execute(
            select(DeletedAutoFolder).where(
                DeletedAutoFolder.owner_id == user.id,
                DeletedAutoFolder.auto_rule_key == f.auto_rule_key,
            )
        ).scalar_one_or_none()
        if existing_tomb is None:
            db.add(DeletedAutoFolder(owner_id=user.id, auto_rule_key=f.auto_rule_key))

    db.delete(f)
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()


@router.post("/folders/{folder_id}/items", response_model=FolderItemOut, status_code=status.HTTP_201_CREATED)
def add_folder_item(
    folder_id: UUID,
    payload: AddFolderItemRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    f = db.execute(
        select(Folder).where(Folder.owner_id == user.id, Folder.id == folder_id)
    ).scalar_one_or_none()
    um = db.execute(
        select(UserMovie).where(UserMovie.owner_id == user.id, UserMovie.id == payload.user_movie_id)
    ).scalar_one_or_none()
    if f is None or um is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thư mục hoặc phim không tồn tại")

    # Remove any prior exclusion if user manually adds movie back
    excl = db.execute(
        select(FolderExclusion).where(
            FolderExclusion.owner_id == user.id,
            FolderExclusion.folder_id == folder_id,
            FolderExclusion.user_movie_id == payload.user_movie_id,
        )
    ).scalar_one_or_none()
    if excl is not None:
        db.delete(excl)

    existing = db.execute(
        select(FolderItem).where(
            FolderItem.owner_id == user.id,
            FolderItem.folder_id == folder_id,
            FolderItem.user_movie_id == payload.user_movie_id,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return FolderItemOut.model_validate(existing, from_attributes=True)

    fi = FolderItem(
        owner_id=user.id,
        folder_id=folder_id,
        user_movie_id=payload.user_movie_id,
        source="manual",
        reason=payload.reason or "Bạn thêm thủ công",
        pos_x=32.0,
        pos_y=64.0,
        pinned=False,
    )
    db.add(fi)
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(fi)
    return FolderItemOut.model_validate(fi, from_attributes=True)


@router.patch("/folder-items/{item_id}", response_model=FolderItemOut)
def update_folder_item(
    item_id: UUID,
    payload: UpdateFolderItemRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fi = db.execute(
        select(FolderItem).where(FolderItem.owner_id == user.id, FolderItem.id == item_id)
    ).scalar_one_or_none()
    if fi is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thẻ phim trên bản đồ")
    if payload.pos_x is not None:
        fi.pos_x = payload.pos_x
        fi.pinned = True
    if payload.pos_y is not None:
        fi.pos_y = payload.pos_y
        fi.pinned = True
    if payload.pinned is not None:
        fi.pinned = payload.pinned
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(fi)
    return FolderItemOut.model_validate(fi, from_attributes=True)


@router.delete("/folders/{folder_id}/items/{user_movie_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_folder_item(
    folder_id: UUID,
    user_movie_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fi = db.execute(
        select(FolderItem).where(
            FolderItem.owner_id == user.id,
            FolderItem.folder_id == folder_id,
            FolderItem.user_movie_id == user_movie_id,
        )
    ).scalar_one_or_none()
    if fi is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Phim không có trong thư mục này")
    db.delete(fi)
    excl = db.execute(
        select(FolderExclusion).where(
            FolderExclusion.owner_id == user.id,
            FolderExclusion.folder_id == folder_id,
            FolderExclusion.user_movie_id == user_movie_id,
        )
    ).scalar_one_or_none()
    if excl is None:
        db.add(FolderExclusion(owner_id=user.id, folder_id=folder_id, user_movie_id=user_movie_id))
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()


@router.post("/links", response_model=MovieLinkOut, status_code=status.HTTP_201_CREATED)
def create_movie_link(
    payload: CreateLinkRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.source_user_movie_id == payload.target_user_movie_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Không thể nối một phim với chính nó")
    cnt = len(
        db.execute(
            select(UserMovie.id).where(
                UserMovie.owner_id == user.id,
                UserMovie.id.in_([payload.source_user_movie_id, payload.target_user_movie_id]),
            )
        ).all()
    )
    if cnt != 2:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phim thuộc quyền sở hữu")

    s_id, t_id = (
        (payload.source_user_movie_id, payload.target_user_movie_id)
        if str(payload.source_user_movie_id) < str(payload.target_user_movie_id)
        else (payload.target_user_movie_id, payload.source_user_movie_id)
    )
    existing = db.execute(
        select(MovieLink).where(
            MovieLink.owner_id == user.id,
            MovieLink.source_user_movie_id == s_id,
            MovieLink.target_user_movie_id == t_id,
            MovieLink.link_source == "user_note",
        )
    ).scalar_one_or_none()
    if existing is not None:
        existing.hidden = False
        existing.label = payload.label.strip()
        existing.evidence = payload.evidence
        lock_and_bump_canvas_revision(db, user.id)
        db.commit()
        db.refresh(existing)
        return MovieLinkOut.model_validate(existing, from_attributes=True)

    lk = MovieLink(
        owner_id=user.id,
        source_user_movie_id=s_id,
        target_user_movie_id=t_id,
        link_source="user_note",
        label=payload.label.strip(),
        evidence=payload.evidence,
        hidden=False,
    )
    db.add(lk)
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(lk)
    return MovieLinkOut.model_validate(lk, from_attributes=True)


@router.post("/links/{link_id}/hide", status_code=status.HTTP_204_NO_CONTENT)
def hide_movie_link(
    link_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lk = db.execute(
        select(MovieLink).where(MovieLink.owner_id == user.id, MovieLink.id == link_id)
    ).scalar_one_or_none()
    if lk is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy liên kết")
    lk.hidden = True
    lock_and_bump_canvas_revision(db, user.id)
    db.commit()


# --- Movie Detail Canvas Blocks (FR-04) ---


@router.get("/movies/{user_movie_id}/canvas", response_model=list[CanvasBlockOut])
def get_movie_canvas_blocks(
    user_movie_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    um = db.execute(
        select(UserMovie.id).where(UserMovie.owner_id == user.id, UserMovie.id == user_movie_id)
    ).scalar_one_or_none()
    if um is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phim")
    blocks = db.execute(
        select(MovieCanvasBlock)
        .where(MovieCanvasBlock.owner_id == user.id, MovieCanvasBlock.user_movie_id == user_movie_id)
        .order_by(MovieCanvasBlock.created_at.asc())
    ).scalars().all()
    return [CanvasBlockOut.model_validate(b, from_attributes=True) for b in blocks]


@router.post("/movies/{user_movie_id}/canvas/blocks", response_model=CanvasBlockOut, status_code=status.HTTP_201_CREATED)
def create_movie_canvas_block(
    user_movie_id: UUID,
    payload: CreateBlockRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    um = db.execute(
        select(UserMovie).where(UserMovie.owner_id == user.id, UserMovie.id == user_movie_id)
    ).scalar_one_or_none()
    if um is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phim")

    content = payload.content.strip()
    if payload.block_type == "link":
        try:
            content = validate_safe_http_url(content) or ""
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if payload.linked_user_movie_id is not None:
        target = db.execute(
            select(UserMovie.id).where(
                UserMovie.owner_id == user.id, UserMovie.id == payload.linked_user_movie_id
            )
        ).scalar_one_or_none()
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Phim được liên kết không tồn tại")

    now = datetime.now(UTC)
    block = MovieCanvasBlock(
        owner_id=user.id,
        user_movie_id=user_movie_id,
        block_type=payload.block_type,
        title=payload.title.strip() if payload.title else None,
        content=content,
        linked_user_movie_id=payload.linked_user_movie_id,
        pos_x=payload.pos_x,
        pos_y=payload.pos_y,
        created_at=now,
        updated_at=now,
    )
    db.add(block)
    um.note_revision += 1

    # Sync movie_ref block to Library Canvas edge (FR-04.2)
    if payload.linked_user_movie_id is not None and payload.linked_user_movie_id != user_movie_id:
        s_id, t_id = (
            (user_movie_id, payload.linked_user_movie_id)
            if str(user_movie_id) < str(payload.linked_user_movie_id)
            else (payload.linked_user_movie_id, user_movie_id)
        )
        existing_lk = db.execute(
            select(MovieLink).where(
                MovieLink.owner_id == user.id,
                MovieLink.source_user_movie_id == s_id,
                MovieLink.target_user_movie_id == t_id,
                MovieLink.link_source == "user_note",
            )
        ).scalar_one_or_none()
        if existing_lk is None:
            db.add(
                MovieLink(
                    owner_id=user.id,
                    source_user_movie_id=s_id,
                    target_user_movie_id=t_id,
                    link_source="user_note",
                    label=payload.title or "Bạn từng liên hệ trong canvas phim",
                    evidence=content[:240],
                    hidden=False,
                )
            )

    lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(block)

    if payload.block_type in ("note", "scene", "quote"):
        from app.services.diary_ai import run_diary_extraction_background

        background_tasks.add_task(run_diary_extraction_background, user.id, um.id, um.note_revision)

    return CanvasBlockOut.model_validate(block, from_attributes=True)


@router.patch("/movies/{user_movie_id}/canvas/blocks/{block_id}", response_model=CanvasBlockOut)
def update_movie_canvas_block(
    user_movie_id: UUID,
    block_id: UUID,
    payload: UpdateBlockRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    block = db.execute(
        select(MovieCanvasBlock).where(
            MovieCanvasBlock.owner_id == user.id,
            MovieCanvasBlock.user_movie_id == user_movie_id,
            MovieCanvasBlock.id == block_id,
        )
    ).scalar_one_or_none()
    if block is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thẻ")
    content_changed = False
    if payload.title is not None:
        block.title = payload.title.strip() or None
    if payload.content is not None:
        c = payload.content.strip()
        if block.block_type == "link":
            try:
                c = validate_safe_http_url(c) or ""
            except ValueError as exc:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        block.content = c
        content_changed = True
    if payload.pos_x is not None:
        block.pos_x = payload.pos_x
    if payload.pos_y is not None:
        block.pos_y = payload.pos_y
    block.updated_at = datetime.now(UTC)
    um = db.execute(
        select(UserMovie).where(UserMovie.owner_id == user.id, UserMovie.id == user_movie_id)
    ).scalar_one_or_none()
    if content_changed and um is not None:
        um.note_revision += 1
        lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    db.refresh(block)
    if content_changed and um is not None and block.block_type in ("note", "scene", "quote"):
        from app.services.diary_ai import run_diary_extraction_background

        background_tasks.add_task(run_diary_extraction_background, user.id, um.id, um.note_revision)
    return CanvasBlockOut.model_validate(block, from_attributes=True)


@router.delete("/movies/{user_movie_id}/canvas/blocks/{block_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_movie_canvas_block(
    user_movie_id: UUID,
    block_id: UUID,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    block = db.execute(
        select(MovieCanvasBlock).where(
            MovieCanvasBlock.owner_id == user.id,
            MovieCanvasBlock.user_movie_id == user_movie_id,
            MovieCanvasBlock.id == block_id,
        )
    ).scalar_one_or_none()
    if block is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy thẻ")
    b_type = block.block_type
    db.delete(block)
    um = db.execute(
        select(UserMovie).where(UserMovie.owner_id == user.id, UserMovie.id == user_movie_id)
    ).scalar_one_or_none()
    if um is not None:
        um.note_revision += 1
        lock_and_bump_canvas_revision(db, user.id)
    db.commit()
    if um is not None and b_type in ("note", "scene", "quote"):
        from app.services.diary_ai import run_diary_extraction_background

        background_tasks.add_task(run_diary_extraction_background, user.id, um.id, um.note_revision)
