from __future__ import annotations

import uuid
import pytest
from fastapi import HTTPException

from app.core.rate_limit import SlidingWindowRateLimiter
from app.models.schema import MovieCatalog
from app.services.capture import parse_csv_rows
from app.services.recommendations import RecommendationRequest, _check_hard_filters


def test_confirmation_hard_filter_violation_beats_unknown():
    """Audit #2: Missing release_year (unknown) + runtime > max_runtime (violation) MUST return known_violation."""
    m = MovieCatalog(
        id=uuid.uuid4(),
        tmdb_id=999001,
        media_type="movie",
        title_vi="Phim dài thiếu năm",
        original_title="Long Missing Year",
        search_text_norm="phim dai thieu nam",
        release_year=None,
        runtime_minutes=145,
        genres=[{"id": 18, "name": "Chính kịch"}],
        countries=[],
    )
    req = RecommendationRequest(year_from=2000, max_runtime=100, include_unknown_runtime=True)
    assert _check_hard_filters(m, req) == "known_violation"


def test_confirmation_letterboxd_5star_rating_normalized_to_10():
    """Audit #6: Letterboxd 4.5/5 rating must normalize to 9.0/10 so taste scoring isn't skewed."""
    csv_data = "Date,Name,Year,Letterboxd URI,Rating\n2026-05-01,Past Lives,2023,https://boxd.it/xyz,4.5\n"
    rows = parse_csv_rows(csv_data)
    assert len(rows) == 1
    assert rows[0].rating == 9.0


def test_confirmation_ai_rate_limiter_enforces_429():
    """Audit #5: Per-user sliding window rate limiter returns 429 with Retry-After on burst."""
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("user-1")
    limiter.check("user-1")
    with pytest.raises(HTTPException) as exc_info:
        limiter.check("user-1")
    assert exc_info.value.status_code == 429
    assert "Retry-After" in (exc_info.value.headers or {})
    # Different user is unaffected
    limiter.check("user-2")
