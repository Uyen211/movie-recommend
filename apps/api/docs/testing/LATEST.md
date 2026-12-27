# Latest Automated Test Evidence (`LATEST.md`)

- **Suite:** Test Suite
- **Command:** `uv run pytest -v`
- **Working Dir:** `D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\api`
- **Started (UTC):** `2026-12-27T15:40:38.411882+00:00` | **Finished (UTC):** `2026-12-27T15:41:51.211600+00:00`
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
collecting ... collected 17 items

tests/test_core_unit_and_pbt.py::test_normalize_vi_search_idempotent PASSED [  5%]
tests/test_core_unit_and_pbt.py::test_normalize_vi_diacritics_and_d_stroke PASSED [ 11%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[javascript:alert(1)] PASSED [ 17%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[data:text/html,<script>alert(1)</script>] PASSED [ 23%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[file:///etc/passwd] PASSED [ 29%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[ftp://example.com/movie.mp4] PASSED [ 35%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_rejects_dangerous_schemes[not-a-url] PASSED [ 41%]
tests/test_core_unit_and_pbt.py::test_validate_safe_http_url_accepts_https PASSED [ 47%]
tests/test_core_unit_and_pbt.py::test_bulk_paste_parser_distinguishes_urls_and_years PASSED [ 52%]
tests/test_core_unit_and_pbt.py::test_csv_parser_handles_bom_and_letterboxd_columns PASSED [ 58%]
tests/test_core_unit_and_pbt.py::test_mutual_knn_clusters_prevents_chaining_across_distinct_clusters PASSED [ 64%]
tests/test_core_unit_and_pbt.py::test_hard_filters_three_state_unknown_runtime_not_silently_matched PASSED [ 70%]
tests/test_core_unit_and_pbt.py::test_avoidance_penalty_penalizes_sad_ending PASSED [ 76%]
tests/test_integration_bola_and_undo.py::test_integration_bola_auto_organize_and_safe_undo PASSED [ 82%]
evals/test_vi_ai_evals.py::test_eval_vi_negation_and_double_negation PASSED [ 88%]
evals/test_vi_ai_evals.py::test_eval_remake_disambiguation PASSED        [ 94%]
evals/test_vi_ai_evals.py::test_eval_cold_start_never_fabricates_personal_history PASSED [100%]

======================== 17 passed in 67.84s (0:01:07) ========================

D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\api\.venv\Lib\site-packages\pytest_asyncio\plugin.py:306: PytestDeprecationWarning: The configuration option "asyncio_default_fixture_loop_scope" is unset.
The event loop scope for asynchronous fixtures will default to the fixture scope. Future versions of pytest-asyncio will default the loop scope for asynchronous fixtures to "function" scope. Set the default fixture loop scope explicitly in order to avoid unexpected behavior in the future. Valid fixture loop scopes are: "function", "class", "module", "package", "session". Set it to "fixture-scope" to keep the current behavior.

  warnings.warn(PytestDeprecationWarning(_DEFAULT_FIXTURE_LOOP_SCOPE_UNSET))
```
