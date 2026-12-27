from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.auth import CurrentUser, get_current_user
from app.core.db import get_engine
from app.main import create_app
from app.models.schema import (
    AiActionLog,
    CanvasState,
    DeletedAutoFolder,
    Folder,
    FolderExclusion,
    FolderItem,
    MovieCatalog,
    MovieLink,
    UserMovie,
)
from app.services.auto_organize import run_auto_organize


def _make_test_client(user_id: uuid.UUID) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id=user_id, email="test@local")
    return TestClient(app)


def _cleanup_user(engine, owner_id: uuid.UUID) -> None:
    with Session(engine) as s:
        s.execute(delete(AiActionLog).where(AiActionLog.owner_id == owner_id))
        s.execute(delete(MovieLink).where(MovieLink.owner_id == owner_id))
        s.execute(delete(FolderExclusion).where(FolderExclusion.owner_id == owner_id))
        s.execute(delete(FolderItem).where(FolderItem.owner_id == owner_id))
        s.execute(delete(Folder).where(Folder.owner_id == owner_id))
        s.execute(delete(DeletedAutoFolder).where(DeletedAutoFolder.owner_id == owner_id))
        s.execute(delete(UserMovie).where(UserMovie.owner_id == owner_id))
        s.execute(delete(CanvasState).where(CanvasState.owner_id == owner_id))
        s.commit()


def test_integration_bola_auto_organize_and_safe_undo():
    engine = get_engine()
    user_a = uuid.uuid4()
    user_b = uuid.uuid4()
    client_a = _make_test_client(user_a)
    client_b = _make_test_client(user_b)

    try:
        # Seed 2 movies by the same director in movies_catalog
        with Session(engine) as s:
            m1 = s.execute(select(MovieCatalog).where(MovieCatalog.tmdb_id == 843)).scalar_one_or_none()
            if m1 is None:
                m1 = MovieCatalog(
                    tmdb_id=843,
                    media_type="movie",
                    title_vi="Tâm Trạng Khi Yêu",
                    original_title="In the Mood for Love",
                    search_text_norm="tam trang khi yeu in the mood for love wong kar-wai",
                    release_year=2000,
                    runtime_minutes=98,
                    directors=["Wong Kar-wai"],
                    genres=[{"id": 18, "name": "Chính Kịch"}],
                )
                s.add(m1)
            m2 = s.execute(select(MovieCatalog).where(MovieCatalog.tmdb_id == 11104)).scalar_one_or_none()
            if m2 is None:
                m2 = MovieCatalog(
                    tmdb_id=11104,
                    media_type="movie",
                    title_vi="Trùng Khánh Sâm Lâm",
                    original_title="Chungking Express",
                    search_text_norm="trung khanh sam lam chungking express wong kar-wai",
                    release_year=1994,
                    runtime_minutes=102,
                    directors=["Wong Kar-wai"],
                    genres=[{"id": 18, "name": "Chính Kịch"}],
                )
                s.add(m2)
            s.flush()
            um1 = UserMovie(owner_id=user_a, movie_id=m1.id, status="watched")
            um2 = UserMovie(owner_id=user_a, movie_id=m2.id, status="watched")
            s.add_all([um1, um2])
            s.commit()
            um1_id = str(um1.id)
            um2_id = str(um2.id)

        # 1. Auto-organize creates Wong Kar-wai folder & metadata link
        r_auto = client_a.post("/api/canvas/auto-organize")
        assert r_auto.status_code == 200
        assert r_auto.json()["folders_created"] >= 1

        canvas_a = client_a.get("/api/canvas/library").json()
        wkw_folder = next(
            (f for f in canvas_a["folders"] if "wong kar" in f["name"].lower()),
            canvas_a["folders"][0],
        )
        folder_id = wkw_folder["id"]

        # 2. BOLA check: User B MUST NOT read/edit/delete User A's folder or movie
        assert client_b.patch(f"/api/folders/{folder_id}", json={"name": "Hacked"}).status_code == 404
        assert client_b.delete(f"/api/folders/{folder_id}").status_code == 404
        assert client_b.patch(f"/api/movies/{um1_id}", json={"quick_note": "Hacked"}).status_code == 404
        assert client_b.get("/api/canvas/library").json()["folders"] == []

        # 3. Human Override Invariant: Rename folder + remove um1 -> re-run auto-organize -> MUST preserve both!
        r_ren = client_a.patch(f"/api/folders/{folder_id}", json={"name": "Góc Vương Gia Vệ của mình"})
        assert r_ren.status_code == 200
        assert client_a.delete(f"/api/folders/{folder_id}/items/{um1_id}").status_code == 204

        with Session(engine) as s:
            run_auto_organize(s, user_a)

        canvas_after = client_a.get("/api/canvas/library").json()
        wkw_after = next(f for f in canvas_after["folders"] if f["id"] == folder_id)
        assert wkw_after["name"] == "Góc Vương Gia Vệ của mình"
        wkw_items = [fi["user_movie_id"] for fi in canvas_after["folder_items"] if fi["folder_id"] == folder_id]
        assert um1_id not in wkw_items  # Exclusion respected!

        # 4. AI Patch Apply + Idempotent Replay + Undo + Newer-Edit Conflict (C2)
        rev = canvas_after["revision"]
        idem_key = f"test-apply-{uuid.uuid4()}"
        patch_payload = {
            "prompt": "Tạo thư mục Đêm Mưa và thêm phim",
            "model_used": "gemini-helium",
            "base_revision": rev,
            "idempotency_key": idem_key,
            "operations": [
                {"op": "CreateGroup", "folder_name": "Đêm Mưa", "description": "Phim xem trời mưa"},
                {"op": "AddMembership", "folder_name": "Đêm Mưa", "user_movie_id": um2_id},
            ],
        }
        r_apply = client_a.post("/api/ai/canvas/apply", json=patch_payload)
        assert r_apply.status_code == 200
        log_id = r_apply.json()["action_log_id"]

        # Idempotent replay returns same action_log_id without duplicating
        r_replay = client_a.post("/api/ai/canvas/apply", json=patch_payload)
        assert r_replay.status_code == 200
        assert r_replay.json()["idempotent_replay"] is True

        # User B trying to undo User A's action MUST fail with 404
        assert client_b.post(f"/api/ai/canvas/undo/{log_id}").status_code == 404

        # User A makes a newer manual edit -> Undo MUST return 409 Conflict instead of wiping manual edit!
        r_note = client_a.patch(f"/api/movies/{um2_id}", json={"quick_note": "Nhật ký mới sau AI apply"})
        assert r_note.status_code == 200
        r_undo_conflict = client_a.post(f"/api/ai/canvas/undo/{log_id}")
        assert r_undo_conflict.status_code == 409

        # Clean Apply -> Immediate Undo succeeds cleanly
        rev2 = client_a.get("/api/canvas/library").json()["revision"]
        patch2 = {
            "prompt": "Tạo nhóm thử Undo",
            "model_used": "gemini-helium",
            "base_revision": rev2,
            "idempotency_key": f"test-undo-{uuid.uuid4()}",
            "operations": [{"op": "CreateGroup", "folder_name": "Nhóm Tạm"}],
        }
        r_apply2 = client_a.post("/api/ai/canvas/apply", json=patch2)
        assert r_apply2.status_code == 200
        log_id2 = r_apply2.json()["action_log_id"]
        r_undo_ok = client_a.post(f"/api/ai/canvas/undo/{log_id2}")
        assert r_undo_ok.status_code == 200
        names = [f["name"] for f in client_a.get("/api/canvas/library").json()["folders"]]
        assert "Nhóm Tạm" not in names
    finally:
        _cleanup_user(engine, user_a)
        _cleanup_user(engine, user_b)
