from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from google import genai
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_canvas_revision, lock_and_bump_canvas_revision
from app.core.text_norm import sha256_text
from app.models.schema import (
    AiActionLog,
    Folder,
    FolderExclusion,
    FolderItem,
    MovieCatalog,
    MovieLink,
    UserMovie,
)

logger = logging.getLogger(__name__)
MAX_OPS_PER_PATCH = 25


class PatchOp(BaseModel):
    op: Literal[
        "CreateGroup",
        "RenameGroup",
        "AddMembership",
        "RemoveMembership",
        "PinNode",
        "AddEdge",
        "HideEdge",
        "UpdateNote",
    ]
    folder_id: str | None = None
    folder_name: str | None = None
    description: str | None = None
    user_movie_id: str | None = None
    target_user_movie_id: str | None = None
    label: str | None = None
    evidence: str | None = None
    pinned: bool | None = None
    note_text: str | None = None


class GeneratedPatchPlan(BaseModel):
    summary_vi: str
    operations: list[PatchOp] = Field(default_factory=list, max_length=MAX_OPS_PER_PATCH)


def _generate_patch_from_llm(prompt_text: str, context_summary: dict[str, Any]) -> tuple[GeneratedPatchPlan, str]:
    settings = get_settings()
    if not settings.gemini_api:
        return GeneratedPatchPlan(
            summary_vi="AI hiện đang ngoại tuyến (Degraded Mode). Bạn vẫn có thể chỉnh sửa thủ công.",
            operations=[],
        ), "degraded_fallback"

    system_instruction = (
        "Bạn là trợ lý chỉnh sửa bản đồ phim. Bạn CHỈ được trả về JSON gồm danh sách lệnh nghiệp vụ hợp lệ:\n"
        "CreateGroup (folder_name, description?), RenameGroup (folder_id, folder_name), "
        "AddMembership (folder_id hoặc folder_name vừa tạo, user_movie_id), "
        "RemoveMembership (folder_id, user_movie_id), PinNode (folder_id, user_movie_id, pinned), "
        "AddEdge (user_movie_id, target_user_movie_id, label, evidence?), "
        "HideEdge (user_movie_id, target_user_movie_id), UpdateNote (user_movie_id, note_text).\n"
        "TUYỆT ĐỐI CHỈ dùng các ID có thật trong NGỮ CẢNH bên dưới. Không bịa ID.\n"
        f"NGỮ CẢNH THƯ VIỆN:\n{json.dumps(context_summary, ensure_ascii=False)}\n"
        f"YÊU CẦU NGƯỜI DÙNG:\n<USER_REQUEST>\n{prompt_text[:1000]}\n</USER_REQUEST>"
    )

    client = genai.Client(api_key=settings.gemini_api)
    for model_name in (settings.gemini_main_model, settings.gemini_escalate_model):
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=system_instruction,
                config={
                    "response_mime_type": "application/json",
                    "response_schema": GeneratedPatchPlan,
                },
            )
            plan = GeneratedPatchPlan.model_validate_json(res.text or "{}")
            return plan, model_name
        except Exception as exc:
            logger.warning("AI patch model %s failed (%s), escalating/fallback", model_name, type(exc).__name__)
    return GeneratedPatchPlan(
        summary_vi="Không thể phân tích yêu cầu AI lúc này. Hãy thử diễn đạt ngắn gọn hơn hoặc chỉnh tay.",
        operations=[],
    ), "fallback"


def preview_ai_canvas_patch(db: Session, owner_id: UUID, prompt_text: str) -> dict[str, Any]:
    """Generate a server-validated Preview Diff with warnings for pinned/manual_renamed items."""
    base_revision = get_canvas_revision(db, owner_id)
    folders = db.execute(select(Folder).where(Folder.owner_id == owner_id)).scalars().all()
    movies = db.execute(
        select(UserMovie, MovieCatalog)
        .join(MovieCatalog, UserMovie.movie_id == MovieCatalog.id)
        .where(UserMovie.owner_id == owner_id)
    ).all()

    valid_folder_ids = {str(f.id): f for f in folders}
    valid_movie_ids = {str(um.id): (um, m) for um, m in movies}

    context_summary = {
        "folders": [{"id": str(f.id), "name": f.name, "pinned": f.pinned} for f in folders[:30]],
        "movies": [
            {
                "user_movie_id": str(um.id),
                "title_vi": m.title_vi,
                "original_title": m.original_title,
                "year": m.release_year,
                "directors": m.directors,
                "note": (um.quick_note or "")[:120],
            }
            for um, m in movies[:60]
        ],
    }

    plan, model_used = _generate_patch_from_llm(prompt_text, context_summary)
    validated_ops: list[dict[str, Any]] = []
    warnings: list[str] = []
    created_names: set[str] = set()

    for op in plan.operations[:MAX_OPS_PER_PATCH]:
        if op.op == "CreateGroup":
            if not op.folder_name or not op.folder_name.strip():
                continue
            created_names.add(op.folder_name.strip())
            validated_ops.append(op.model_dump())
        elif op.op == "RenameGroup":
            if op.folder_id not in valid_folder_ids or not op.folder_name:
                continue
            f = valid_folder_ids[op.folder_id]
            if f.manual_renamed:
                warnings.append(f"Thư mục '{f.name}' đã được bạn đặt tên thủ công trước đó.")
            validated_ops.append(op.model_dump())
        elif op.op in ("AddMembership", "RemoveMembership", "PinNode"):
            if op.user_movie_id not in valid_movie_ids:
                continue
            if op.folder_id and op.folder_id not in valid_folder_ids:
                continue
            if not op.folder_id and (not op.folder_name or op.folder_name.strip() not in created_names):
                continue
            validated_ops.append(op.model_dump())
        elif op.op in ("AddEdge", "HideEdge"):
            if op.user_movie_id not in valid_movie_ids or op.target_user_movie_id not in valid_movie_ids:
                continue
            if op.user_movie_id == op.target_user_movie_id:
                continue
            validated_ops.append(op.model_dump())
        elif op.op == "UpdateNote":
            if op.user_movie_id not in valid_movie_ids or op.note_text is None:
                continue
            validated_ops.append(op.model_dump())

    return {
        "base_revision": base_revision,
        "model_used": model_used,
        "summary_vi": plan.summary_vi,
        "operations": validated_ops,
        "warnings": warnings,
    }


def apply_ai_canvas_patch(
    db: Session,
    owner_id: UUID,
    *,
    prompt: str,
    model_used: str,
    base_revision: int,
    idempotency_key: str,
    operations: list[PatchOp],
) -> dict[str, Any]:
    """
    Atomically apply validated AI canvas patch with:
      - Owner verification on EVERY referenced ID
      - Optimistic lock on canvas_state.revision (SELECT ... FOR UPDATE)
      - Idempotency key + payload hash check (C2)
      - Inverse operations recorded for safe 1-click Undo (never wipes newer manual edits!)
    """
    payload_canonical = json.dumps([op.model_dump() for op in operations], sort_keys=True, ensure_ascii=False)
    p_hash = sha256_text(payload_canonical)

    current_rev = get_canvas_revision(db, owner_id, for_update=True)

    # Re-check idempotency AFTER acquiring canvas_state lock (fixes Medium #7 race)
    existing_log = db.execute(
        select(AiActionLog).where(
            AiActionLog.owner_id == owner_id,
            AiActionLog.idempotency_key == idempotency_key,
        )
    ).scalar_one_or_none()
    if existing_log is not None:
        if existing_log.payload_hash != p_hash:
            raise ValueError("CONFLICT_IDEMPOTENCY: Cùng idempotency_key nhưng payload khác nhau")
        return {
            "action_log_id": str(existing_log.id),
            "applied_revision": existing_log.applied_revision,
            "applied_count": len(existing_log.operations_json),
            "idempotent_replay": True,
        }

    if current_rev != base_revision:
        raise ValueError(
            f"CONFLICT_REVISION: Bản đồ đã thay đổi (revision hiện tại {current_rev} != {base_revision}). Hãy xem trước lại."
        )

    inverse_ops: list[dict[str, Any]] = []
    affected_entities: list[str] = []
    created_folder_map: dict[str, Folder] = {}
    now = datetime.now(UTC)

    for op in operations[:MAX_OPS_PER_PATCH]:
        if op.op == "CreateGroup" and op.folder_name:
            f = Folder(
                owner_id=owner_id,
                name=op.folder_name.strip(),
                description=op.description,
                origin="ai_patch",
                manual_renamed=True,  # User-approved AI edits enjoy manual protection (H2)
                pos_x=100.0,
                pos_y=100.0,
                width=580.0,
                height=360.0,
                pinned=False,
                created_at=now,
                updated_at=now,
            )
            db.add(f)
            db.flush()
            created_folder_map[op.folder_name.strip()] = f
            affected_entities.append(f"folder:{f.id}")
            inverse_ops.append({"op": "DeleteGroup", "folder_id": str(f.id)})

        elif op.op == "RenameGroup" and op.folder_id and op.folder_name:
            f = db.execute(
                select(Folder).where(Folder.owner_id == owner_id, Folder.id == UUID(op.folder_id))
            ).scalar_one_or_none()
            if f is None:
                raise PermissionError("Folder không tồn tại hoặc không thuộc quyền sở hữu")
            prev_name = f.name
            prev_renamed = f.manual_renamed
            f.name = op.folder_name.strip()
            f.manual_renamed = True
            f.updated_at = now
            affected_entities.append(f"folder:{f.id}")
            inverse_ops.append(
                {"op": "RestoreGroupName", "folder_id": str(f.id), "name": prev_name, "manual_renamed": prev_renamed}
            )

        elif op.op == "AddMembership" and op.user_movie_id:
            um = db.execute(
                select(UserMovie).where(UserMovie.owner_id == owner_id, UserMovie.id == UUID(op.user_movie_id))
            ).scalar_one_or_none()
            if um is None:
                raise PermissionError("Phim không thuộc quyền sở hữu")
            f = None
            if op.folder_id:
                f = db.execute(
                    select(Folder).where(Folder.owner_id == owner_id, Folder.id == UUID(op.folder_id))
                ).scalar_one_or_none()
            elif op.folder_name and op.folder_name.strip() in created_folder_map:
                f = created_folder_map[op.folder_name.strip()]
            if f is None:
                raise PermissionError("Thư mục đích không hợp lệ")

            existing_item = db.execute(
                select(FolderItem).where(
                    FolderItem.owner_id == owner_id,
                    FolderItem.folder_id == f.id,
                    FolderItem.user_movie_id == um.id,
                )
            ).scalar_one_or_none()
            if existing_item is None:
                fi = FolderItem(
                    owner_id=owner_id,
                    folder_id=f.id,
                    user_movie_id=um.id,
                    source="ai_patch",
                    reason="Thêm theo yêu cầu AI bạn đã duyệt",
                    pos_x=32.0,
                    pos_y=64.0,
                    pinned=False,
                )
                db.add(fi)
                db.flush()
                affected_entities.append(f"folder_item:{fi.id}")
                inverse_ops.append({"op": "DeleteFolderItem", "folder_item_id": str(fi.id)})

        elif op.op == "RemoveMembership" and op.folder_id and op.user_movie_id:
            fi = db.execute(
                select(FolderItem).where(
                    FolderItem.owner_id == owner_id,
                    FolderItem.folder_id == UUID(op.folder_id),
                    FolderItem.user_movie_id == UUID(op.user_movie_id),
                )
            ).scalar_one_or_none()
            if fi is not None:
                inverse_ops.append(
                    {
                        "op": "RestoreFolderItem",
                        "folder_id": str(fi.folder_id),
                        "user_movie_id": str(fi.user_movie_id),
                        "source": fi.source,
                        "reason": fi.reason,
                        "pos_x": fi.pos_x,
                        "pos_y": fi.pos_y,
                        "pinned": fi.pinned,
                    }
                )
                affected_entities.append(f"folder_item:{fi.id}")
                db.delete(fi)
                # Record exclusion so auto-organize won't re-add
                excl = db.execute(
                    select(FolderExclusion).where(
                        FolderExclusion.owner_id == owner_id,
                        FolderExclusion.folder_id == UUID(op.folder_id),
                        FolderExclusion.user_movie_id == UUID(op.user_movie_id),
                    )
                ).scalar_one_or_none()
                if excl is None:
                    db.add(
                        FolderExclusion(
                            owner_id=owner_id,
                            folder_id=UUID(op.folder_id),
                            user_movie_id=UUID(op.user_movie_id),
                        )
                    )

        elif op.op == "PinNode" and op.folder_id and op.user_movie_id:
            fi = db.execute(
                select(FolderItem).where(
                    FolderItem.owner_id == owner_id,
                    FolderItem.folder_id == UUID(op.folder_id),
                    FolderItem.user_movie_id == UUID(op.user_movie_id),
                )
            ).scalar_one_or_none()
            if fi is None:
                raise PermissionError("Thẻ phim trong thư mục không thuộc quyền sở hữu")
            prev_pinned = fi.pinned
            fi.pinned = True if op.pinned is None else bool(op.pinned)
            affected_entities.append(f"folder_item:{fi.id}")
            inverse_ops.append({"op": "RestorePinNode", "folder_item_id": str(fi.id), "pinned": prev_pinned})

        elif op.op == "AddEdge" and op.user_movie_id and op.target_user_movie_id:
            u1, u2 = UUID(op.user_movie_id), UUID(op.target_user_movie_id)
            cnt = len(
                db.execute(
                    select(UserMovie.id).where(UserMovie.owner_id == owner_id, UserMovie.id.in_([u1, u2]))
                ).all()
            )
            if cnt != 2:
                raise PermissionError("Một trong hai phim không thuộc quyền sở hữu")
            s_id, t_id = (u1, u2) if str(u1) < str(u2) else (u2, u1)
            existing = db.execute(
                select(MovieLink).where(
                    MovieLink.owner_id == owner_id,
                    MovieLink.source_user_movie_id == s_id,
                    MovieLink.target_user_movie_id == t_id,
                    MovieLink.link_source == "ai_inferred",
                )
            ).scalar_one_or_none()
            if existing is None:
                link = MovieLink(
                    owner_id=owner_id,
                    source_user_movie_id=s_id,
                    target_user_movie_id=t_id,
                    link_source="ai_inferred",
                    label=(op.label or "Liên kết AI bạn đã duyệt")[:120],
                    evidence=op.evidence,
                    hidden=False,
                )
                db.add(link)
                db.flush()
                affected_entities.append(f"link:{link.id}")
                inverse_ops.append({"op": "DeleteLink", "link_id": str(link.id)})

        elif op.op == "HideEdge" and op.user_movie_id and op.target_user_movie_id:
            u1, u2 = UUID(op.user_movie_id), UUID(op.target_user_movie_id)
            s_id, t_id = (u1, u2) if str(u1) < str(u2) else (u2, u1)
            links = db.execute(
                select(MovieLink).where(
                    MovieLink.owner_id == owner_id,
                    MovieLink.source_user_movie_id == s_id,
                    MovieLink.target_user_movie_id == t_id,
                )
            ).scalars().all()
            for lk in links:
                if not lk.hidden:
                    lk.hidden = True
                    affected_entities.append(f"link:{lk.id}")
                    inverse_ops.append({"op": "UnhideLink", "link_id": str(lk.id)})

        elif op.op == "UpdateNote" and op.user_movie_id and op.note_text is not None:
            um = db.execute(
                select(UserMovie).where(UserMovie.owner_id == owner_id, UserMovie.id == UUID(op.user_movie_id))
            ).scalar_one_or_none()
            if um is None:
                raise PermissionError("Phim không thuộc quyền sở hữu")
            prev_note = um.quick_note
            um.quick_note = op.note_text.strip() or None
            um.note_revision += 1
            um.updated_at = now
            affected_entities.append(f"user_movie:{um.id}")
            inverse_ops.append({"op": "RestoreNote", "user_movie_id": str(um.id), "quick_note": prev_note})

    new_rev = lock_and_bump_canvas_revision(db, owner_id)
    log = AiActionLog(
        owner_id=owner_id,
        idempotency_key=idempotency_key,
        payload_hash=p_hash,
        scope="library",
        prompt=prompt[:1000],
        model_used=model_used,
        base_revision=base_revision,
        applied_revision=new_rev,
        operations_json=[op.model_dump() for op in operations],
        inverse_ops_json=list(reversed(inverse_ops)),
        affected_entities_json=affected_entities,
        created_at=now,
    )
    db.add(log)
    db.commit()
    return {
        "action_log_id": str(log.id),
        "applied_revision": new_rev,
        "applied_count": len(operations),
        "idempotent_replay": False,
    }


def undo_ai_canvas_patch(db: Session, owner_id: UUID, action_log_id: UUID) -> dict[str, Any]:
    """
    Safe Undo via inverse operations:
      - Locks canvas_state and checks current_rev == log.applied_revision.
      - If user made newer manual edits after Apply, rejects with 409 CONFLICT so newer work is NEVER wiped (C2)!
    """
    current_rev = get_canvas_revision(db, owner_id, for_update=True)
    log = db.execute(
        select(AiActionLog)
        .where(AiActionLog.owner_id == owner_id, AiActionLog.id == action_log_id)
        .with_for_update()
    ).scalar_one_or_none()
    if log is None:
        raise PermissionError("Không tìm thấy lịch sử thao tác AI")
    if log.undone_at is not None:
        return {"undone": True, "already_undone": True, "revision": current_rev}
    if current_rev != log.applied_revision:
        raise ValueError(
            "CONFLICT_NEWER_EDITS: Bạn đã có chỉnh sửa mới hơn sau thao tác AI này. Không thể hoàn tác tự động để tránh làm mất chỉnh sửa mới."
        )

    for inv in log.inverse_ops_json:
        op_name = inv.get("op")
        if op_name == "DeleteGroup":
            f = db.execute(
                select(Folder).where(Folder.owner_id == owner_id, Folder.id == UUID(inv["folder_id"]))
            ).scalar_one_or_none()
            if f is not None:
                db.delete(f)
        elif op_name == "RestoreGroupName":
            f = db.execute(
                select(Folder).where(Folder.owner_id == owner_id, Folder.id == UUID(inv["folder_id"]))
            ).scalar_one_or_none()
            if f is not None:
                f.name = inv["name"]
                f.manual_renamed = bool(inv["manual_renamed"])
        elif op_name == "DeleteFolderItem":
            fi = db.execute(
                select(FolderItem).where(FolderItem.owner_id == owner_id, FolderItem.id == UUID(inv["folder_item_id"]))
            ).scalar_one_or_none()
            if fi is not None:
                db.delete(fi)
        elif op_name == "RestoreFolderItem":
            excl = db.execute(
                select(FolderExclusion).where(
                    FolderExclusion.owner_id == owner_id,
                    FolderExclusion.folder_id == UUID(inv["folder_id"]),
                    FolderExclusion.user_movie_id == UUID(inv["user_movie_id"]),
                )
            ).scalar_one_or_none()
            if excl is not None:
                db.delete(excl)
            db.add(
                FolderItem(
                    owner_id=owner_id,
                    folder_id=UUID(inv["folder_id"]),
                    user_movie_id=UUID(inv["user_movie_id"]),
                    source=inv["source"],
                    reason=inv.get("reason"),
                    pos_x=float(inv.get("pos_x", 24.0)),
                    pos_y=float(inv.get("pos_y", 64.0)),
                    pinned=bool(inv.get("pinned", False)),
                )
            )
        elif op_name == "RestorePinNode":
            fi = db.execute(
                select(FolderItem).where(FolderItem.owner_id == owner_id, FolderItem.id == UUID(inv["folder_item_id"]))
            ).scalar_one_or_none()
            if fi is not None:
                fi.pinned = bool(inv["pinned"])
        elif op_name == "DeleteLink":
            lk = db.execute(
                select(MovieLink).where(MovieLink.owner_id == owner_id, MovieLink.id == UUID(inv["link_id"]))
            ).scalar_one_or_none()
            if lk is not None:
                db.delete(lk)
        elif op_name == "UnhideLink":
            lk = db.execute(
                select(MovieLink).where(MovieLink.owner_id == owner_id, MovieLink.id == UUID(inv["link_id"]))
            ).scalar_one_or_none()
            if lk is not None:
                lk.hidden = False
        elif op_name == "RestoreNote":
            um = db.execute(
                select(UserMovie).where(UserMovie.owner_id == owner_id, UserMovie.id == UUID(inv["user_movie_id"]))
            ).scalar_one_or_none()
            if um is not None:
                um.quick_note = inv.get("quick_note")
                um.note_revision += 1

    new_rev = lock_and_bump_canvas_revision(db, owner_id)
    log.undone_at = datetime.now(UTC)
    db.commit()
    return {"undone": True, "already_undone": False, "revision": new_rev}
