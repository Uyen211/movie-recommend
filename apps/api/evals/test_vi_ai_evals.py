from __future__ import annotations

import uuid

from app.models.schema import MovieCatalog
from app.services.capture import _is_ambiguous_match
from app.services.diary_ai import deterministic_vi_signal_fallback
from app.services.recommendations import _generate_grounded_explanations


def test_eval_vi_negation_and_double_negation():
    # Case 1: Direct negation ("ghét kết buồn") -> must appear in avoidances
    s1 = deterministic_vi_signal_fallback("Diễn viên hay nhưng nửa đầu hơi lê thê, mình ghét kết buồn lắm.")
    assert any("ket buon" in av for av in s1.avoidances)
    assert any("le the" in d for d in s1.disliked_aspects)

    # Case 2: Double negation ("không phải mình ghét kết buồn") -> MUST NOT become avoidance
    s2 = deterministic_vi_signal_fallback("Không phải mình ghét kết buồn, chỉ là phim này hơi chậm.")
    assert not any("ket buon" in av for av in s2.avoidances)


def test_eval_remake_disambiguation():
    candidates = [
        {"tmdb_id": 670, "title_vi": "Oldboy", "original_title": "올드보이", "release_year": 2003},
        {"tmdb_id": 87516, "title_vi": "Oldboy", "original_title": "Oldboy", "release_year": 2013},
    ]
    assert _is_ambiguous_match("Oldboy", None, candidates) is True
    assert _is_ambiguous_match("Oldboy", 2003, candidates) is False


def test_eval_cold_start_never_fabricates_personal_history(monkeypatch):
    # Force deterministic fallback (simulating Gemini 429 / offline Degraded Mode)
    monkeypatch.setenv("GEMINI_API", "")
    from app.core.config import get_settings

    get_settings.cache_clear()
    m = MovieCatalog(
        id=uuid.uuid4(),
        tmdb_id=666277,
        media_type="movie",
        title_vi="Muôn Kiếp Nhân Duyên",
        original_title="Past Lives",
        search_text_norm="muon kiep nhan duyen past lives",
        release_year=2023,
        runtime_minutes=106,
        genres=[{"id": 18, "name": "Chính Kịch"}],
    )
    picks, model_used = _generate_grounded_explanations(
        [(m, 0.85)], seed_evidence=[], query_text="phim nhẹ nhàng", has_personal_history=False
    )
    assert model_used == "deterministic_fallback"
    assert len(picks) == 1
    assert picks[0]["tmdb_id"] == 666277
    assert picks[0]["badge"] == "Dựa trên yêu cầu tối nay"
    assert "vì bạn thích" not in picks[0]["reason_vi"].lower()
    get_settings.cache_clear()
