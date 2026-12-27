from __future__ import annotations

import logging
from collections import defaultdict
from datetime import UTC, datetime
from uuid import UUID

import numpy as np
from google import genai
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import lock_and_bump_canvas_revision
from app.models.schema import (
    DeletedAutoFolder,
    Folder,
    FolderExclusion,
    FolderItem,
    MovieCatalog,
    MovieCatalogEmbedding,
    MovieLink,
    UserMovie,
    UserNoteEmbedding,
)

logger = logging.getLogger(__name__)


class ClusterLabel(BaseModel):
    name: str
    description: str


def mutual_knn_clusters(
    vectors: dict[UUID, np.ndarray],
    *,
    k: int = 3,
    tau: float = 0.62,
    max_cluster_size: int = 8,
) -> tuple[list[list[UUID]], list[tuple[UUID, UUID, float]]]:
    """
    Lightweight NumPy mutual-kNN cosine clustering (0 scikit-learn RAM overhead).
    - Keeps edges ONLY when (u in top-k(v) AND v in top-k(u) AND sim >= tau).
    - Prevents chaining by greedily forming cohesive clusters where each member has avg sim >= tau to cluster.
    Returns (clusters_of_size_ge_2, semantic_edges).
    """
    ids = list(vectors.keys())
    n = len(ids)
    if n < 2:
        return [], []

    mat = np.stack([vectors[uid] for uid in ids]).astype(np.float32)
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    norms = np.where(norms == 0, 1.0, norms)
    normed = mat / norms
    sim = normed @ normed.T
    np.fill_diagonal(sim, -1.0)

    top_k_sets: list[set[int]] = []
    eff_k = min(k, n - 1)
    for i in range(n):
        idx = np.argpartition(-sim[i], eff_k)[:eff_k]
        top_k_sets.append({int(j) for j in idx if sim[i, j] >= tau})

    mutual_adj: dict[int, list[tuple[int, float]]] = defaultdict(list)
    semantic_edges: list[tuple[UUID, UUID, float]] = []
    for i in range(n):
        for j in top_k_sets[i]:
            if j > i and i in top_k_sets[j]:
                score = float(sim[i, j])
                mutual_adj[i].append((j, score))
                mutual_adj[j].append((i, score))
                semantic_edges.append((ids[i], ids[j], score))

    # Cohesive greedy clustering to prevent connected-component chaining (M4)
    visited: set[int] = set()
    clusters: list[list[UUID]] = []
    order = sorted(range(n), key=lambda idx: len(mutual_adj[idx]), reverse=True)
    for seed in order:
        if seed in visited or not mutual_adj[seed]:
            continue
        cluster_idx = [seed]
        visited.add(seed)
        candidates = sorted(mutual_adj[seed], key=lambda x: x[1], reverse=True)
        for nbr, _ in candidates:
            if nbr in visited or len(cluster_idx) >= max_cluster_size:
                continue
            avg_sim = float(np.mean([sim[nbr, c] for c in cluster_idx]))
            if avg_sim >= tau:
                cluster_idx.append(nbr)
                visited.add(nbr)
        if len(cluster_idx) >= 2:
            clusters.append([ids[i] for i in cluster_idx])

    return clusters, semantic_edges


def _name_semantic_cluster(movies: list[MovieCatalog]) -> tuple[str, str]:
    """Use gemini-3.5-flash-lite ONLY to propose a concise Vietnamese name for an already-computed cluster."""
    genres_counter: dict[str, int] = defaultdict(int)
    for m in movies:
        for g in m.genres or []:
            if isinstance(g, dict) and g.get("name"):
                genres_counter[g["name"]] += 1
    top_genre = max(genres_counter.items(), key=lambda x: x[1])[0] if genres_counter else "Cùng không khí"
    fallback_name = f"Góc {top_genre}"
    fallback_desc = f"Nhóm {len(movies)} phim có không khí và chủ đề tương đồng."

    settings = get_settings()
    if not settings.gemini_api:
        return fallback_name, fallback_desc

    titles_summary = "; ".join(f"{m.title_vi} ({m.release_year or '?'})" for m in movies[:8])
    prompt = (
        "Đặt 1 tên thư mục phim ngắn gọn bằng tiếng Việt (3–6 từ, giàu cảm xúc) và 1 câu mô tả ngắn "
        "cho nhóm phim sau. Chỉ trả về JSON theo schema:\n"
        f"Phim: {titles_summary}"
    )
    try:
        client = genai.Client(api_key=settings.gemini_api)
        res = client.models.generate_content(
            model=settings.gemini_fast_model,
            contents=prompt,
            config={
                "response_mime_type": "application/json",
                "response_schema": ClusterLabel,
            },
        )
        parsed = ClusterLabel.model_validate_json(res.text or "{}")
        if parsed.name.strip():
            return parsed.name.strip()[:60], parsed.description.strip()[:200]
    except Exception as exc:
        logger.warning("Cluster naming fallback (%s)", type(exc).__name__)
    return fallback_name, fallback_desc


def run_auto_organize(db: Session, owner_id: UUID) -> dict[str, object]:
    """
    Hybrid 3-Tier Auto-Organize:
      Tier 1: Deterministic Metadata (TMDB Collection, Same Director >=2, Genre fallback)
      Tier 2: NumPy Mutual-kNN Cosine Semantic Clustering (catalog + positive note embeddings)
      Tier 3: LLM Naming ONLY (decoupled from membership)
    Strictly preserves: manual_renamed, pinned positions, folder_exclusions, deleted_auto_folders, hidden edges.
    """
    rows = db.execute(
        select(UserMovie, MovieCatalog)
        .join(MovieCatalog, UserMovie.movie_id == MovieCatalog.id)
        .where(UserMovie.owner_id == owner_id)
    ).all()
    if not rows:
        return {"folders_created": 0, "items_added": 0, "links_added": 0}

    um_by_id = {um.id: (um, m) for um, m in rows}
    deleted_keys = {
        r[0]
        for r in db.execute(
            select(DeletedAutoFolder.auto_rule_key).where(DeletedAutoFolder.owner_id == owner_id)
        ).all()
    }
    exclusions = {
        (r[0], r[1])
        for r in db.execute(
            select(FolderExclusion.folder_id, FolderExclusion.user_movie_id).where(
                FolderExclusion.owner_id == owner_id
            )
        ).all()
    }
    existing_folders = db.execute(select(Folder).where(Folder.owner_id == owner_id)).scalars().all()
    folder_by_rule = {f.auto_rule_key: f for f in existing_folders if f.auto_rule_key}

    desired_groups: list[tuple[str, str, str, str, list[tuple[UUID, str]]]] = []
    # Tuple: (auto_rule_key, origin, name, description, [(user_movie_id, reason)])

    # Tier 1A: TMDB Collection (Series / Franchise)
    by_collection: dict[int, list[tuple[UserMovie, MovieCatalog]]] = defaultdict(list)
    for um, m in rows:
        if m.collection_id:
            by_collection[m.collection_id].append((um, m))
    for cid, grp in by_collection.items():
        if len(grp) >= 2:
            cname = grp[0][1].collection_name or f"Loạt phim #{cid}"
            desired_groups.append(
                (
                    f"collection:{cid}",
                    "auto_metadata",
                    cname,
                    "Tự động gom các phần thuộc cùng một loạt phim.",
                    [(um.id, f"Thuộc loạt phim {cname}") for um, _ in grp],
                )
            )

    # Tier 1B: Same Director (>= 2 movies)
    by_director: dict[str, list[tuple[UserMovie, MovieCatalog]]] = defaultdict(list)
    for um, m in rows:
        for d in (m.directors or [])[:1]:
            by_director[d].append((um, m))
    for director, grp in by_director.items():
        if len(grp) >= 2:
            desired_groups.append(
                (
                    f"director:{director.lower()}",
                    "auto_metadata",
                    f"Đạo diễn {director}",
                    f"Các bộ phim do {director} đạo diễn trong thư viện của bạn.",
                    [(um.id, f"Cùng đạo diễn {director}") for um, _ in grp],
                )
            )

    # Tier 1C: Primary Genre fallback (when library has >= 2 movies in a genre)
    by_genre: dict[str, list[tuple[UserMovie, MovieCatalog]]] = defaultdict(list)
    for um, m in rows:
        if m.genres and isinstance(m.genres[0], dict) and m.genres[0].get("name"):
            by_genre[m.genres[0]["name"]].append((um, m))
    for gname, grp in by_genre.items():
        if len(grp) >= 2:
            desired_groups.append(
                (
                    f"genre:{gname.lower()}",
                    "auto_metadata",
                    gname,
                    f"Nhóm tự động theo thể loại chính: {gname}.",
                    [(um.id, f"Thể loại {gname}") for um, _ in grp],
                )
            )

    # Tier 2: NumPy Mutual-kNN Semantic Clustering (using cached catalog + private note embeddings)
    movie_ids = [m.id for _, m in rows]
    cat_embs = {
        e.movie_id: np.asarray(e.embedding, dtype=np.float32)
        for e in db.execute(
            select(MovieCatalogEmbedding).where(MovieCatalogEmbedding.movie_id.in_(movie_ids))
        ).scalars().all()
    }
    note_embs = {
        e.user_movie_id: (e.note_revision, np.asarray(e.embedding, dtype=np.float32))
        for e in db.execute(
            select(UserNoteEmbedding).where(UserNoteEmbedding.owner_id == owner_id)
        ).scalars().all()
    }
    combined_vecs: dict[UUID, np.ndarray] = {}
    for um, m in rows:
        cv = cat_embs.get(m.id)
        nv_pair = note_embs.get(um.id)
        nv = nv_pair[1] if (nv_pair is not None and nv_pair[0] == um.note_revision) else None
        if cv is not None and nv is not None:
            combined_vecs[um.id] = 0.7 * cv + 0.3 * nv
        elif cv is not None:
            combined_vecs[um.id] = cv

    sem_clusters, sem_edges = mutual_knn_clusters(combined_vecs, k=3, tau=0.65)
    for idx, cluster_um_ids in enumerate(sem_clusters[:4]):
        # Stable rule key based on sorted member tmdb_ids hash prefix
        member_movies = [um_by_id[uid][1] for uid in cluster_um_ids]
        stable_sig = "-".join(str(x) for x in sorted(m.tmdb_id for m in member_movies)[:3])
        rule_key = f"semantic:{stable_sig}"
        if rule_key not in folder_by_rule and rule_key not in deleted_keys:
            name, desc = _name_semantic_cluster(member_movies)
        else:
            name = folder_by_rule[rule_key].name if rule_key in folder_by_rule else f"Cụm cảm xúc #{idx + 1}"
            desc = "Nhóm phim có không khí và chủ đề tương đồng theo vector ngữ nghĩa."
        desired_groups.append(
            (
                rule_key,
                "auto_semantic",
                name,
                desc,
                [(uid, "AI phát hiện cùng không khí / chủ đề") for uid in cluster_um_ids],
            )
        )

    # Acquire canvas_state lock FIRST, then re-read fresh overrides (tombstones/folders/exclusions) under lock (Audit #1)
    lock_and_bump_canvas_revision(db, owner_id)
    deleted_keys = {
        r[0]
        for r in db.execute(
            select(DeletedAutoFolder.auto_rule_key).where(DeletedAutoFolder.owner_id == owner_id)
        ).all()
    }
    exclusions = {
        (r[0], r[1])
        for r in db.execute(
            select(FolderExclusion.folder_id, FolderExclusion.user_movie_id).where(
                FolderExclusion.owner_id == owner_id
            )
        ).all()
    }
    existing_folders = db.execute(select(Folder).where(Folder.owner_id == owner_id)).scalars().all()
    folder_by_rule = {f.auto_rule_key: f for f in existing_folders if f.auto_rule_key}

    # Apply desired groups while strictly respecting tombstones, manual_renamed, pinned, and exclusions
    folders_created = 0
    items_added = 0
    now = datetime.now(UTC)
    next_grid_idx = len(existing_folders)

    for rule_key, origin, name, desc, members in desired_groups:
        if rule_key in deleted_keys:
            continue
        folder = folder_by_rule.get(rule_key)
        if folder is None:
            col = next_grid_idx % 2
            row_idx = next_grid_idx // 2
            folder = Folder(
                owner_id=owner_id,
                name=name,
                description=desc,
                origin=origin,
                auto_rule_key=rule_key,
                manual_renamed=False,
                collapsed=False,
                pos_x=float(col * 640 + 40),
                pos_y=float(row_idx * 420 + 40),
                width=580.0,
                height=360.0,
                pinned=False,
                created_at=now,
                updated_at=now,
            )
            db.add(folder)
            db.flush()
            folder_by_rule[rule_key] = folder
            folders_created += 1
            next_grid_idx += 1
        elif not folder.manual_renamed and origin == "auto_metadata":
            folder.name = name
            folder.updated_at = now

        existing_items = {
            fi.user_movie_id: fi
            for fi in db.execute(
                select(FolderItem).where(FolderItem.owner_id == owner_id, FolderItem.folder_id == folder.id)
            ).scalars().all()
        }
        item_pos_idx = len(existing_items)
        for um_id, reason in members:
            if (folder.id, um_id) in exclusions:
                continue  # Never re-add user-excluded movie (FR-03.5)
            if um_id in existing_items:
                continue  # Preserve existing item & its pinned position
            ix = float((item_pos_idx % 3) * 180 + 24)
            iy = float((item_pos_idx // 3) * 230 + 64)
            db.add(
                FolderItem(
                    owner_id=owner_id,
                    folder_id=folder.id,
                    user_movie_id=um_id,
                    source="auto",
                    reason=reason,
                    pos_x=ix,
                    pos_y=iy,
                    pinned=False,
                )
            )
            items_added += 1
            item_pos_idx += 1

    # Auto-create metadata & AI semantic links (respecting hidden edges)
    links_added = 0

    def _ensure_link(u1: UUID, u2: UUID, link_source: str, label: str, evidence: str) -> None:
        nonlocal links_added
        s_id, t_id = (u1, u2) if str(u1) < str(u2) else (u2, u1)
        existing = db.execute(
            select(MovieLink).where(
                MovieLink.owner_id == owner_id,
                MovieLink.source_user_movie_id == s_id,
                MovieLink.target_user_movie_id == t_id,
                MovieLink.link_source == link_source,
            )
        ).scalar_one_or_none()
        if existing is not None:
            return  # Preserves hidden=True and existing label
        db.add(
            MovieLink(
                owner_id=owner_id,
                source_user_movie_id=s_id,
                target_user_movie_id=t_id,
                link_source=link_source,
                label=label,
                evidence=evidence,
                hidden=False,
            )
        )
        links_added += 1

    for director, grp in by_director.items():
        if len(grp) >= 2:
            for i in range(len(grp) - 1):
                _ensure_link(
                    grp[i][0].id,
                    grp[i + 1][0].id,
                    "metadata",
                    f"Cùng đạo diễn {director}",
                    f"Cả hai phim đều do {director} đạo diễn.",
                )

    for cid, grp in by_collection.items():
        if len(grp) >= 2:
            cname = grp[0][1].collection_name or "Cùng loạt phim"
            for i in range(len(grp) - 1):
                _ensure_link(
                    grp[i][0].id,
                    grp[i + 1][0].id,
                    "metadata",
                    f"Cùng loạt phim {cname}",
                    f"Thuộc cùng bộ sưu tập {cname} trên TMDB.",
                )

    for u1, u2, sim_score in sem_edges[:15]:
        _ensure_link(
            u1,
            u2,
            "ai_inferred",
            "Có thể cùng không khí",
            f"Độ tương đồng ngữ nghĩa {sim_score:.2f} dựa trên chủ đề và cảm nhận.",
        )

    lock_and_bump_canvas_revision(db, owner_id)
    db.commit()
    return {
        "folders_created": folders_created,
        "items_added": items_added,
        "links_added": links_added,
    }
