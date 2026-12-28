# Latest Automated Test Evidence (`LATEST.md`)

- **Suite:** Test Suite
- **Command:** `npm run typecheck && npm test && npm run build`
- **Working Dir:** `D:\Projects_Code\Web_App_Software\MovieRecommendation\apps\web`
- **Started (UTC):** `2026-12-28T09:38:36.871787+00:00` | **Finished (UTC):** `2026-12-28T09:39:30.751094+00:00`
- **Exit Code:** `0`
- **Deterministic Verdict:** **`[PASS]`**

## Raw Output Tail (Last 40 Lines)
```text
> movie-recommend-web@0.1.0 typecheck
> tsc --noEmit


> movie-recommend-web@0.1.0 test
> vitest run


[1m[46m RUN [49m[22m [36mv3.2.7 [39m[90mD:/Projects_Code/Web_App_Software/MovieRecommendation/apps/web[39m

 [32m✓[39m src/lib/viText.test.ts [2m([22m[2m2 tests[22m[2m)[22m[32m 19[2mms[22m[39m

[2m Test Files [22m [1m[32m1 passed[39m[22m[90m (1)[39m
[2m      Tests [22m [1m[32m2 passed[39m[22m[90m (2)[39m
[2m   Start at [22m 16:38:57
[2m   Duration [22m 3.74s[2m (transform 250ms, setup 0ms, collect 225ms, tests 19ms, environment 1ms, prepare 1.24s)[22m


> movie-recommend-web@0.1.0 build
> tsc -b && vite build

[36mvite v6.4.6 [32mbuilding for production...[36m[39m
transforming...
[32m✓[39m 563 modules transformed.
rendering chunks...
computing gzip size...
[2mdist/[22m[32mindex.html                 [39m[1m[2m  0.81 kB[22m[1m[22m[2m │ gzip:   0.48 kB[22m
[2mdist/[22m[35massets/index-DaHk1O69.css  [39m[1m[2m 29.22 kB[22m[1m[22m[2m │ gzip:   6.00 kB[22m
[2mdist/[22m[36massets/index-ByxKAFTf.js   [39m[1m[33m818.45 kB[39m[22m[2m │ gzip: 249.89 kB[22m
[32m✓ built in 11.99s[39m

[33m
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.[39m
```
