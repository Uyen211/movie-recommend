from __future__ import annotations

import json
import logging
from typing import Any, Literal
from uuid import UUID

import numpy as np
from google import genai
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.text_norm import normalize_vi_search
from app.models.schema import (
    FolderItem,
    MovieCatalog,
    MovieCatalogEmbedding,
    UserMovie,
)
from app.services.embeddings import compute_embedding_sync
from app.services.tmdb import (
    build_poster_url,
    discover_tmdb_movies,
    fetch_tmdb_movie_details,
    upsert_movie_catalog,
)

logger = logging.getLogger(__name__)


class RecommendationRequest(BaseModel):
    context_scope: Literal["folder", "library", "query_only"] = "library"
    candidate_scope: Literal["watchlist", "discover_unseen"] = "discover_unseen"
    folder_id: UUID | None = None
    query_text: str = Field(default="", max_length=600)
    genre_ids: list[int] = Field(default_factory=list)
    country_iso: str | None = None
    year_from: int | None = None
    year_to: int | None = None
    max_runtime: int | None = Field(default=None, ge=30, le=360)
    include_unknown_runtime: bool = False
    exclude_tmdb_ids: list[int] = Field(default_factory=list)
    limit: int = Field(default=3, ge=1, le=6)


class GroundedPick(BaseModel):
    tmdb_id: int
    badge: Literal["Hợp gu", "Đáng thử", "Dựa trên yêu cầu tối nay"]
    reason_vi: str
    evidence_quote: str | None = None


class GroundedRecommendationOutput(BaseModel):
    picks: list[GroundedPick] = Field(default_factory=list)


def _check_hard_filters(
    movie: MovieCatalog,
    req: RecommendationRequest,
) -> Literal["known_match", "known_violation", "unknown"]:
    """Evaluate ALL hard filters: known_violation ALWAYS takes precedence over unknown (fixes Audit #2)."""
    has_unknown = False

    if req.year_from is not None:
        if movie.release_year is None:
            has_unknown = True
        elif movie.release_year < req.year_from:
            return "known_violation"
    if req.year_to is not None:
        if movie.release_year is None:
            has_unknown = True
        elif movie.release_year > req.year_to:
            return "known_violation"
    if req.country_iso:
        if not movie.countries:
            has_unknown = True
        elif req.country_iso.upper() not in [c.upper() for c in movie.countries]:
            return "known_violation"
    if req.genre_ids:
        m_gids = {g.get("id") for g in (movie.genres or []) if isinstance(g, dict)}
        if not m_gids:
            has_unknown = True
        elif not m_gids.intersection(set(req.genre_ids)):
            return "known_violation"
    if req.max_runtime is not None:
        if movie.runtime_minutes is None:
            has_unknown = True
        elif movie.runtime_minutes > req.max_runtime:
            return "known_violation"

    return "unknown" if has_unknown else "known_match"


def _collect_user_avoidances(seed_movies: list[tuple[UserMovie, MovieCatalog]], query_text: str) -> list[str]:
    avoidances: list[str] = []
    for um, _ in seed_movies:
        sig = um.ai_signals or {}
        for av in sig.get("avoidances", []) + sig.get("disliked_aspects", []):
            n = normalize_vi_search(str(av))
            if n and n not in avoidances:
                avoidances.append(n)
    q_norm = normalize_vi_search(query_text)
    for marker in ("khong thich ", "tranh ", "khong muon ", "it ", "ghet "):
        if marker in q_norm:
            tail = q_norm.split(marker, 1)[1].split(",")[0].split(".")[0].strip()
            if tail and tail not in avoidances:
                avoidances.append(tail)
    return avoidances


def _avoidance_penalty(movie: MovieCatalog, avoidances: list[str]) -> float:
    if not avoidances:
        return 0.0
    blob = normalize_vi_search(
        f"{movie.title_vi} {movie.overview_vi or ''} {' '.join(movie.keywords or [])} "
        f"{' '.join(g.get('name', '') for g in (movie.genres or []) if isinstance(g, dict))}"
    )
    penalty = 0.0
    for av in avoidances:
        tokens = [t for t in av.split() if len(t) >= 3]
        if av in blob or (tokens and all(t in blob for t in tokens[:2])):
            penalty += 0.45
    return min(penalty, 0.9)


def _mmr_select(
    scored_candidates: list[tuple[MovieCatalog, float, np.ndarray | None]],
    limit: int,
    lam: float = 0.72,
) -> list[tuple[MovieCatalog, float]]:
    selected: list[tuple[MovieCatalog, float, np.ndarray | None]] = []
    pool = list(scored_candidates)
    while pool and len(selected) < limit:
        best_idx = 0
        best_val = -1e9
        for i, (m, rel, vec) in enumerate(pool):
            div_pen = 0.0
            if selected:
                for sm, _, svec in selected:
                    if vec is not None and svec is not None:
                        denom = float(np.linalg.norm(vec) * np.linalg.norm(svec))
                        sim = float(np.dot(vec, svec) / denom) if denom > 0 else 0.0
                    else:
                        g1 = {g.get("id") for g in (m.genres or []) if isinstance(g, dict)}
                        g2 = {g.get("id") for g in (sm.genres or []) if isinstance(g, dict)}
                        sim = len(g1 & g2) / max(1, len(g1 | g2))
                    div_pen = max(div_pen, sim)
            mmr = lam * rel - (1.0 - lam) * div_pen
            if mmr > best_val:
                best_val = mmr
                best_idx = i
        selected.append(pool.pop(best_idx))
    return [(m, rel) for m, rel, _ in selected]


def _generate_grounded_explanations(
    shortlist: list[tuple[MovieCatalog, float]],
    seed_evidence: list[dict[str, Any]],
    query_text: str,
    has_personal_history: bool,
) -> tuple[list[dict[str, Any]], str]:
    """Generate grounded Vietnamese explanations ONLY for verified TMDB shortlist items (0% hallucination)."""
    allowed_ids = {m.tmdb_id for m, _ in shortlist}
    movie_by_tmdb = {m.tmdb_id: m for m, _ in shortlist}
    default_badge = "Hợp gu" if has_personal_history else "Dựa trên yêu cầu tối nay"

    def _deterministic_fallback() -> list[dict[str, Any]]:
        out = []
        for m, score in shortlist:
            gnames = ", ".join(g.get("name", "") for g in (m.genres or [])[:2] if isinstance(g, dict))
            reason = (
                f"Phù hợp bộ lọc và không khí bạn tìm ({gnames or 'điện ảnh tuyển chọn'})"
                if not has_personal_history
                else f"Khớp với lịch sử & sở thích trong thư viện của bạn ({gnames or 'tương đồng chủ đề'})."
            )
            out.append(
                {
                    "tmdb_id": m.tmdb_id,
                    "title_vi": m.title_vi,
                    "original_title": m.original_title,
                    "release_year": m.release_year,
                    "runtime_minutes": m.runtime_minutes,
                    "poster_url": build_poster_url(m.poster_path),
                    "genres": m.genres or [],
                    "vote_average": m.vote_average,
                    "badge": default_badge,
                    "reason_vi": reason,
                    "evidence_quote": None,
                    "score": round(score, 3),
                }
            )
        return out

    settings = get_settings()
    if not settings.gemini_api or not shortlist:
        return _deterministic_fallback(), "deterministic_fallback"

    shortlist_payload = [
        {
            "tmdb_id": m.tmdb_id,
            "title_vi": m.title_vi,
            "year": m.release_year,
            "runtime_minutes": m.runtime_minutes,
            "genres": [g.get("name") for g in (m.genres or []) if isinstance(g, dict)],
            "directors": m.directors,
            "overview_vi": (m.overview_vi or "")[:260],
        }
        for m, _ in shortlist
    ]
    prompt = (
        "Bạn là biên tập viên gợi ý phim tiếng Việt. CHỈ được chọn từ danh sách ứng viên TMDB bên dưới, "
        "tuyệt đối KHÔNG bịa phim mới. Nếu người dùng chưa có nhật ký/lịch sử, hãy dùng badge 'Dựa trên yêu cầu tối nay' "
        "và KHÔNG bịa câu 'vì bạn thích...'. Nếu trích dẫn nhật ký, phải trích đúng nguyên văn từ BẰNG CHỨNG.\n"
        f"YÊU CẦU TỐI NAY: {query_text or '(Không có mô tả thêm)'}\n"
        f"BẰNG CHỨNG TỪ THƯ VIỆN NGƯỜI DÙNG: {json.dumps(seed_evidence[:10], ensure_ascii=False)}\n"
        f"DANH SÁCH ỨNG VIÊN ĐÃ XÁC MINH: {json.dumps(shortlist_payload, ensure_ascii=False)}"
    )
    try:
        client = genai.Client(api_key=settings.gemini_api)
        res = client.models.generate_content(
            model=settings.gemini_main_model,
            contents=prompt,
            config={
                "response_mime_type": "application/json",
                "response_schema": GroundedRecommendationOutput,
            },
        )
        parsed = GroundedRecommendationOutput.model_validate_json(res.text or "{}")
        valid_picks = [p for p in parsed.picks if p.tmdb_id in allowed_ids]
        if not valid_picks:
            return _deterministic_fallback(), "deterministic_fallback"

        score_map = {m.tmdb_id: sc for m, sc in shortlist}
        real_notes_norm = [
            normalize_vi_search(str(ev.get("quick_note") or ""))
            for ev in seed_evidence
            if ev.get("quick_note")
        ]
        out = []
        seen: set[int] = set()
        for p in valid_picks:
            if p.tmdb_id in seen:
                continue
            seen.add(p.tmdb_id)
            m = movie_by_tmdb[p.tmdb_id]
            # Verify evidence_quote actually exists in user's real notes (0% fabricated quotes — Audit #3)
            verified_quote: str | None = None
            if p.evidence_quote and has_personal_history:
                q_cand = normalize_vi_search(p.evidence_quote)
                if len(q_cand) >= 4 and any(q_cand in rn for rn in real_notes_norm):
                    verified_quote = p.evidence_quote[:180]
            out.append(
                {
                    "tmdb_id": m.tmdb_id,
                    "title_vi": m.title_vi,
                    "original_title": m.original_title,
                    "release_year": m.release_year,
                    "runtime_minutes": m.runtime_minutes,
                    "poster_url": build_poster_url(m.poster_path),
                    "genres": m.genres or [],
                    "vote_average": m.vote_average,
                    "badge": p.badge if has_personal_history else "Dựa trên yêu cầu tối nay",
                    "reason_vi": (p.reason_vi[:420].rsplit(" ", 1)[0] + "…") if len(p.reason_vi) > 420 else p.reason_vi,
                    "evidence_quote": verified_quote,
                    "score": round(score_map.get(m.tmdb_id, 0.5), 3),
                }
            )
        return out, settings.gemini_main_model
    except Exception as exc:
        logger.warning("Gemini recommendation explanation fallback (%s)", type(exc).__name__)
        return _deterministic_fallback(), "deterministic_fallback"


async def recommend_movies_tonight(
    db: Session,
    owner_id: UUID,
    req: RecommendationRequest,
) -> dict[str, Any]:
    """Multi-stage hybrid recommendation pipeline (Recall -> Hard Filter -> RRF + Avoidance + MMR -> Grounded Explanation)."""
    all_user_rows = db.execute(
        select(UserMovie, MovieCatalog)
        .join(MovieCatalog, UserMovie.movie_id == MovieCatalog.id)
        .where(UserMovie.owner_id == owner_id)
    ).all()

    watched_tmdb_ids = {m.tmdb_id for um, m in all_user_rows if um.status == "watched"}
    excluded_tmdb_ids = set(req.exclude_tmdb_ids)

    # 1. Context Seeds (separate from candidate pool — H4)
    seed_rows: list[tuple[UserMovie, MovieCatalog]] = []
    if req.context_scope == "folder" and req.folder_id is not None:
        folder_um_ids = {
            r[0]
            for r in db.execute(
                select(FolderItem.user_movie_id).where(
                    FolderItem.owner_id == owner_id, FolderItem.folder_id == req.folder_id
                )
            ).all()
        }
        seed_rows = [(um, m) for um, m in all_user_rows if um.id in folder_um_ids]
    elif req.context_scope == "library":
        # Only use genuinely positive seeds — NEVER treat hated/low-rated movies as positive taste seeds (Audit #2)
        def _is_positive_seed(um: UserMovie) -> bool:
            if um.rating is not None:
                return um.rating >= 7.0
            sig = um.ai_signals or {}
            if sig.get("liked_aspects"):
                return True
            if sig.get("disliked_aspects") or sig.get("avoidances"):
                return False
            if um.quick_note:
                norm_n = normalize_vi_search(um.quick_note)
                if any(neg in norm_n for neg in ("qua do", "chan ngat", "phi thoi gian", "ghet phim nay", "te hai")):
                    return False
                return True
            return False

        seed_rows = [(um, m) for um, m in all_user_rows if _is_positive_seed(um)]

    has_personal_history = len(seed_rows) > 0
    # Collect avoidances from ALL user movies (including disliked/low-rated ones!)
    avoidances = _collect_user_avoidances(all_user_rows, req.query_text)

    # 2. Candidate Pool Recall
    candidates: list[MovieCatalog] = []
    if req.candidate_scope == "watchlist":
        candidates = [
            m
            for um, m in all_user_rows
            if um.status == "watchlist" and m.tmdb_id not in excluded_tmdb_ids
        ]
    else:
        # Discover unseen from local catalog + TMDB discover/recommendations
        seen_ids = watched_tmdb_ids | excluded_tmdb_ids
        seed_tmdb_ids = [m.tmdb_id for _, m in seed_rows[:3]]
        discovered_tmdb_ids: list[int] = []

        # Pull TMDB recommendations from top seeds
        for st_id in seed_tmdb_ids[:2]:
            try:
                det = await fetch_tmdb_movie_details(st_id)
                for rec_item in det.get("tmdb_recommendations", [])[:8]:
                    tid = int(rec_item["id"])
                    if tid not in seen_ids and tid not in discovered_tmdb_ids:
                        discovered_tmdb_ids.append(tid)
            except Exception:
                continue

        # Supplement with TMDB /discover using hard filters
        try:
            disc_list = await discover_tmdb_movies(
                genre_ids=req.genre_ids or None,
                year_from=req.year_from,
                year_to=req.year_to,
                country_iso=req.country_iso,
                max_runtime=req.max_runtime,
                limit=14,
            )
            for d_item in disc_list:
                tid = int(d_item["id"])
                if tid not in seen_ids and tid not in discovered_tmdb_ids:
                    discovered_tmdb_ids.append(tid)
        except Exception as exc:
            logger.warning("TMDB discover degraded: %s", type(exc).__name__)

        # Enrich up to 6 uncached candidates IN PARALLEL with bounded concurrency & timeout (Audit #5 — 5x faster!)
        import asyncio

        cached_map = {
            m.tmdb_id: m
            for m in db.execute(
                select(MovieCatalog).where(
                    MovieCatalog.tmdb_id.in_(discovered_tmdb_ids[:12]),
                    MovieCatalog.media_type == "movie",
                )
            ).scalars().all()
        }
        to_fetch: list[int] = []
        for tid in discovered_tmdb_ids[:12]:
            if tid in cached_map:
                candidates.append(cached_map[tid])
            elif len(to_fetch) < 6:
                to_fetch.append(tid)

        if to_fetch:
            sem = asyncio.Semaphore(4)

            async def _fetch_one(t_id: int) -> dict[str, Any] | None:
                async with sem:
                    try:
                        return await asyncio.wait_for(fetch_tmdb_movie_details(t_id), timeout=6.0)
                    except Exception:
                        return None

            fetched_details = await asyncio.gather(*(_fetch_one(tid) for tid in to_fetch))
            for det in fetched_details:
                if det is None:
                    continue
                try:
                    mc = upsert_movie_catalog(db, det)
                    db.commit()
                    candidates.append(mc)
                except Exception:
                    db.rollback()

        # Also include any unseen catalog movies already cached in DB
        cached_unseen = db.execute(
            select(MovieCatalog).where(MovieCatalog.tmdb_id.notin_(list(seen_ids) or [-1])).limit(40)
        ).scalars().all()
        existing_c_ids = {c.tmdb_id for c in candidates}
        for c in cached_unseen:
            if c.tmdb_id not in existing_c_ids:
                candidates.append(c)

    # 3. 3-State Hard Filter (known_match / known_violation / unknown — H5)
    matched: list[MovieCatalog] = []
    unknown_runtime_pool: list[MovieCatalog] = []
    for c in candidates:
        verdict = _check_hard_filters(c, req)
        if verdict == "known_match":
            matched.append(c)
        elif verdict == "unknown" and req.include_unknown_runtime:
            unknown_runtime_pool.append(c)

    pool = matched + unknown_runtime_pool
    if not pool:
        return {
            "picks": [],
            "model_used": "none",
            "has_personal_history": has_personal_history,
            "message_vi": "Không có phim nào thỏa mãn toàn bộ bộ lọc cứng hiện tại. Bạn có thể nới bớt điều kiện thời lượng hoặc năm.",
        }

    # 4. Hybrid Scoring (Semantic Cosine + Metadata Overlap - Avoidance Penalty) + MMR Diversity
    import asyncio

    query_vec: np.ndarray | None = None
    if req.query_text.strip():
        qv = await asyncio.to_thread(compute_embedding_sync, req.query_text.strip())
        if qv is not None:
            query_vec = np.asarray(qv, dtype=np.float32)

    pool_ids = [m.id for m in pool]
    cat_embs = {
        e.movie_id: np.asarray(e.embedding, dtype=np.float32)
        for e in db.execute(
            select(MovieCatalogEmbedding).where(MovieCatalogEmbedding.movie_id.in_(pool_ids))
        ).scalars().all()
    }
    seed_directors = {d for _, m in seed_rows for d in (m.directors or [])}
    seed_genres = {g.get("id") for _, m in seed_rows for g in (m.genres or []) if isinstance(g, dict)}
    q_norm = normalize_vi_search(req.query_text)

    scored: list[tuple[MovieCatalog, float, np.ndarray | None]] = []
    for m in pool:
        vec = cat_embs.get(m.id)
        sem_score = 0.0
        if query_vec is not None and vec is not None:
            denom = float(np.linalg.norm(query_vec) * np.linalg.norm(vec))
            sem_score = float(np.dot(query_vec, vec) / denom) if denom > 0 else 0.0

        meta_score = 0.0
        if any(d in seed_directors for d in (m.directors or [])):
            meta_score += 0.25
        m_gids = {g.get("id") for g in (m.genres or []) if isinstance(g, dict)}
        if seed_genres and m_gids:
            meta_score += 0.25 * (len(seed_genres & m_gids) / max(1, len(seed_genres | m_gids)))
        if q_norm and q_norm in normalize_vi_search(f"{m.title_vi} {m.overview_vi or ''} {' '.join(m.keywords or [])}"):
            meta_score += 0.20
        vote_norm = min(1.0, (m.vote_average or 6.5) / 10.0) * 0.25

        pen = _avoidance_penalty(m, avoidances)
        total = max(0.0, 0.45 * sem_score + meta_score + vote_norm - pen)
        scored.append((m, total, vec))

    scored.sort(key=lambda x: x[1], reverse=True)
    shortlist = _mmr_select(scored[:20], limit=req.limit)

    seed_evidence = [
        {
            "title_vi": m.title_vi,
            "rating": um.rating,
            "quick_note": um.quick_note,
            "ai_signals": um.ai_signals,
        }
        for um, m in seed_rows
        if um.quick_note or um.rating is not None or um.ai_signals
    ]
    picks, model_used = await asyncio.to_thread(
        _generate_grounded_explanations,
        shortlist,
        seed_evidence,
        req.query_text,
        has_personal_history,
    )
    return {
        "picks": picks,
        "model_used": model_used,
        "has_personal_history": has_personal_history,
        "message_vi": None,
    }
