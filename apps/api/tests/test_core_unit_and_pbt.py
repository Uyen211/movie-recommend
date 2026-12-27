from __future__ import annotations

import uuid

import numpy as np
import pytest
from hypothesis import given
from hypothesis import strategies as st

from app.core.text_norm import normalize_vi_search, validate_safe_http_url
from app.models.schema import MovieCatalog
from app.services.auto_organize import mutual_knn_clusters
from app.services.capture import parse_bulk_paste_lines, parse_csv_rows
from app.services.recommendations import (
    RecommendationRequest,
    _avoidance_penalty,
    _check_hard_filters,
)


@given(st.text(min_size=0, max_size=80))
def test_normalize_vi_search_idempotent(s: str):
    n1 = normalize_vi_search(s)
    n2 = normalize_vi_search(n1)
    assert n1 == n2
    assert n1 == n1.lower()


def test_normalize_vi_diacritics_and_d_stroke():
    assert normalize_vi_search("Đất Rừng Phương Nam") == "dat rung phuong nam"
    assert normalize_vi_search("Những thước phim khiến tôi day dứt — Nguyễn, Ỹ, Ễ, Ặ") == (
        "nhung thuoc phim khien toi day dut — nguyen, y, e, a"
    )


@pytest.mark.parametrize(
    "bad_url",
    [
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/passwd",
        "ftp://example.com/movie.mp4",
        "not-a-url",
    ],
)
def test_validate_safe_http_url_rejects_dangerous_schemes(bad_url: str):
    with pytest.raises(ValueError):
        validate_safe_http_url(bad_url)


def test_validate_safe_http_url_accepts_https():
    assert validate_safe_http_url("  https://letterboxd.com/film/past-lives/ ") == (
        "https://letterboxd.com/film/past-lives/"
    )
    assert validate_safe_http_url("") is None


def test_bulk_paste_parser_distinguishes_urls_and_years():
    raw = """
    - Chungking Express (1994)
    2. In the Mood for Love 2000
    12 Angry Men (1957)
    1917
    https://voz.vn/t/review-past-lives.123/
    """
    rows = parse_bulk_paste_lines(raw, default_status="watched")
    assert len(rows) == 5
    assert rows[0].title == "Chungking Express" and rows[0].year == 1994 and rows[0].status == "watched"
    assert rows[1].title == "In the Mood for Love" and rows[1].year == 2000
    assert rows[2].title == "12 Angry Men" and rows[2].year == 1957
    assert rows[3].title == "1917" and rows[3].year is None
    # Pasted article URL must default to watchlist, never assume watched
    assert rows[4].discovery_url == "https://voz.vn/t/review-past-lives.123/"
    assert rows[4].status == "watchlist"


def test_csv_parser_handles_bom_and_letterboxd_columns():
    csv_data = "\ufeffName,Year,Rating,Watched Date,TMDB ID\nPast Lives,2023,4.5,2026-05-01,666277\nOldboy,2003,,2025-11-12,\n"
    rows = parse_csv_rows(csv_data)
    assert len(rows) == 2
    assert rows[0].tmdb_id == 666277 and rows[0].rating == 4.5
    assert rows[1].title == "Oldboy" and rows[1].year == 2003 and rows[1].rating is None


def test_mutual_knn_clusters_prevents_chaining_across_distinct_clusters():
    # Two orthogonal clusters (3 items each) should NOT merge into 1 giant cluster
    rng = np.random.default_rng(42)
    c1_base = np.zeros(32, dtype=np.float32)
    c1_base[:8] = 1.0
    c2_base = np.zeros(32, dtype=np.float32)
    c2_base[16:24] = 1.0

    vecs = {}
    c1_ids = [uuid.uuid4() for _ in range(3)]
    c2_ids = [uuid.uuid4() for _ in range(3)]
    outlier = uuid.uuid4()
    for uid in c1_ids:
        vecs[uid] = c1_base + rng.normal(0, 0.03, size=32).astype(np.float32)
    for uid in c2_ids:
        vecs[uid] = c2_base + rng.normal(0, 0.03, size=32).astype(np.float32)
    vecs[outlier] = np.concatenate([np.zeros(24), np.ones(8)]).astype(np.float32)

    clusters, _ = mutual_knn_clusters(vecs, k=3, tau=0.7)
    assert len(clusters) == 2
    flattened = {u for cl in clusters for u in cl}
    assert outlier not in flattened


def test_hard_filters_three_state_unknown_runtime_not_silently_matched():
    m_missing_rt = MovieCatalog(
        id=uuid.uuid4(),
        tmdb_id=1,
        media_type="movie",
        title_vi="Phim chưa rõ thời lượng",
        original_title="Unknown RT",
        search_text_norm="phim chua ro thoi luong",
        release_year=2022,
        runtime_minutes=None,
        genres=[{"id": 18, "name": "Chính Kịch"}],
        countries=["KR"],
    )
    req = RecommendationRequest(max_runtime=100)
    assert _check_hard_filters(m_missing_rt, req) == "unknown"

    m_long = MovieCatalog(
        id=uuid.uuid4(),
        tmdb_id=2,
        media_type="movie",
        title_vi="Phim dài",
        original_title="Long",
        search_text_norm="phim dai",
        release_year=2022,
        runtime_minutes=150,
    )
    assert _check_hard_filters(m_long, req) == "known_violation"


def test_avoidance_penalty_penalizes_sad_ending():
    m_sad = MovieCatalog(
        id=uuid.uuid4(),
        tmdb_id=3,
        media_type="movie",
        title_vi="Bi kịch cuối đời",
        original_title="Tragedy",
        search_text_norm="bi kich",
        overview_vi="Một câu chuyện có kết buồn đầy ám ảnh và chia ly.",
        keywords=["sad ending"],
    )
    pen = _avoidance_penalty(m_sad, ["ket buon"])
    assert pen >= 0.45
