from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser, get_current_user
from app.core.db import get_db
from app.core.rate_limit import enforce_ai_rate_limit
from app.models.schema import AiActionLog
from app.services.ai_patch import (
    PatchOp,
    apply_ai_canvas_patch,
    preview_ai_canvas_patch,
    undo_ai_canvas_patch,
)
from app.services.recommendations import RecommendationRequest, recommend_movies_tonight

router = APIRouter(prefix="/api/ai", tags=["ai"])


class PatchPreviewRequest(BaseModel):
    prompt: str = Field(min_length=2, max_length=1000)


class PatchApplyRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=1000)
    model_used: str = Field(default="gemini-helium", max_length=64)
    base_revision: int = Field(ge=1)
    idempotency_key: str = Field(min_length=4, max_length=128)
    operations: list[PatchOp] = Field(min_length=1, max_length=25)


@router.post("/canvas/preview")
def ai_canvas_preview(
    payload: PatchPreviewRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enforce_ai_rate_limit(user.id)
    return preview_ai_canvas_patch(db, user.id, payload.prompt)


@router.post("/canvas/apply")
def ai_canvas_apply(
    payload: PatchApplyRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return apply_ai_canvas_patch(
            db,
            user.id,
            prompt=payload.prompt,
            model_used=payload.model_used,
            base_revision=payload.base_revision,
            idempotency_key=payload.idempotency_key,
            operations=payload.operations,
        )
    except PermissionError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        db.rollback()
        msg = str(exc)
        if msg.startswith("CONFLICT_"):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc


@router.post("/canvas/undo/{action_log_id}")
def ai_canvas_undo(
    action_log_id: UUID,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return undo_ai_canvas_patch(db, user.id, action_log_id)
    except PermissionError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        db.rollback()
        if str(exc).startswith("CONFLICT_"):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/canvas/history")
def ai_canvas_history(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    logs = db.execute(
        select(AiActionLog)
        .where(AiActionLog.owner_id == user.id)
        .order_by(AiActionLog.created_at.desc())
        .limit(10)
    ).scalars().all()
    return [
        {
            "id": str(lg.id),
            "prompt": lg.prompt,
            "model_used": lg.model_used,
            "applied_revision": lg.applied_revision,
            "op_count": len(lg.operations_json),
            "undone_at": lg.undone_at.isoformat() if lg.undone_at else None,
            "created_at": lg.created_at.isoformat(),
        }
        for lg in logs
    ]


@router.post("/recommendations")
async def ai_recommendations(
    payload: RecommendationRequest,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enforce_ai_rate_limit(user.id)
    return await recommend_movies_tonight(db, user.id, payload)
