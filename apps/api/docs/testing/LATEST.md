# Latest Automated Test Evidence (`LATEST.md`)

- **Suite:** Test Suite
- **Command:** `uv run pytest -v`
- **Working Dir:** `D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\api`
- **Started (UTC):** `2026-12-27T16:11:43.173657+00:00` | **Finished (UTC):** `2026-12-27T16:12:45.731395+00:00`
- **Exit Code:** `0`
- **Deterministic Verdict:** **`[PASS]`**

## Raw Output Tail (Last 40 Lines)
```text
============================= test session starts =============================
platform win32 -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0 -- D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\api\.venv\Scripts\python.exe
cachedir: .pytest_cache
hypothesis profile 'default'
rootdir: D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\api
configfile: pyproject.toml
testpaths: tests, evals
plugins: anyio-4.16.0, hypothesis-6.179.0, asyncio-1.5.0
asyncio: mode=Mode.STRICT, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=function
collecting ... collected 20 items

tests/test_confirmation_iteration1.py::test_confirmation_hard_filter_violation_beats_unknown PASSED [  5%]
tests/test_confirmation_iteration1.py::test_confirmation_letterboxd_5star_rating_normalized_to_10 PASSED [ 10%]
tests/test_confirmation_iteration1.py::test_confirmation_ai_rate_limiter_enforces_429 PASSED [ 15%]
tests/test_core_unit_and_pbt.py::test_normalize_vi_search_idempotent PASSED [ 20%]
tests/test_core_unit_and_pbt.py::test_normalize_vi_diacritics_and_d_stroke PASSED [ 25%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[javascript:alert(1)] PASSED [ 30%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[data:text/html,<script>alert(1)</script>] PASSED [ 35%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[file:///etc/passwd] PASSED [ 40%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[ftp://example.com/movie.mp4] PASSED [ 45%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[not-a-url] PASSED [ 50%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_accepts_https PASSED [ 55%]
tests/test_core_unit_and_pbt.py::test_bulk_paste_parser_distinguishes_urls_and_years PASSED [ 60%]
tests/test_core_unit_and_pbt.py::test_csv_parser_handles_bom_and_letterboxd_columns PASSED [ 65%]
tests/test_core_unit_and_pbt.py::test_mutual_knn_clusters_prevents_chaining_across_distinct_clusters PASSED [ 70%]
tests/test_core_unit_and_pbt.py::test_hard_filters_three_state_unknown_runtime_not_silently_matched PASSED [ 75%]
tests/test_core_unit_and_pbt.py::test_avoidance_penalty_penalizes_sad_ending PASSED [ 80%]
tests/test_integration_bola_and_undo.py::test_integration_bola_auto_organize_and_safe_undo PASSED [ 85%]
evals/test_vi_ai_evals.py::test_eval_vi_negation_and_double_negation PASSED [ 90%]
evals/test_vi_ai_evals.py::test_eval_remake_disambiguation PASSED        [ 95%]
evals/test_vi_ai_evals.py::test_eval_cold_start_never_fabricates_personal_history PASSED [100%]

======================== 20 passed in 60.04s (0:01:00) ========================

D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\api\.venv\Lib\site-packages\pytest_asyncio\plugin.py:306: PytestDeprecationWarning: The configuration option "asyncio_default_fixture_loop_scope" is unset.
The event loop scope for asynchronous fixtures will default to the fixture scope. Future versions of pytest-asyncio will default the loop scope for asynchronous fixtures to "function" scope. Set the default fixture loop scope explicitly in order to avoid unexpected behavior in the future. Valid fixture loop scopes are: "function", "class", "module", "package", "session". Set it to "fixture-scope" to keep the current behavior.

  warnings.warn(PytestDeprecationWarning(_DEFAULT_FIXTURE_LOOP_SCOPE_UNSET))
```
