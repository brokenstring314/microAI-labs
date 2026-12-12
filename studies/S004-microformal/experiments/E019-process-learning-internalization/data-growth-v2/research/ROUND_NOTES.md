# DG-2 round notes (growth metrics only)

Eight deterministic rounds, one frozen design point. No mid-corpus reweighting:
each round uses the same plan recipe, so the rows differ by content and context,
not by design. Per-round artifacts are in `data/candidates/`, `data/pool/`,
`data/manifests/`; narrative reports in `reports/round-XX-growth-report.md`.

| round | rows | candidate sha256 (12) | pool sha256 (12) | verifier | audit | AX1 structure (atom/single/left/right/balanced/mixed) |
|---:|---:|---|---|---|---|---|
| 1 | 8,192 | `02e0da866534` | `186265eba2cf` | pass | pass | 192 / 230 / 529 / 529 / 212 / 356 |
| 2 | 8,192 | `c8b2a7f06013` | `770a77159363` | pass | pass | same recipe |
| 3 | 8,192 | `0a600ac4d8ee` | `123a82e6fe23` | pass | pass | same recipe |
| 4 | 8,192 | `a8bd40d6dbf6` | `e1e3016e9661` | pass | pass | same recipe |
| 5 | 8,192 | `94a299886be7` | `af2c5eb61365` | pass | pass | same recipe |
| 6 | 8,192 | `94c6992f1ff0` | `1266ac8c1e39` | pass | pass | same recipe |
| 7 | 8,192 | `697ce441333c` | `77d2f2202c85` | pass | pass | same recipe |
| 8 | 8,192 | `507079ee86f6` | `1dcfac2ab046` | pass | pass | same recipe |

Per round: 2,048 rows per task; formula rows COPY/REPEAT 820, CONCAT 816, AX1
2,048; I-containing operand rows same (CONCAT formula X all contain `I`).
Ax1 per-round structure is identical because cell quotas are fixed.
Anchor-marked rows per round: COPY/REPEAT 820, 586, 153, 13, 12, 12, 12, 12
(anchors exhaust early because a COPY row must have a unique X; later rows use
local instances). CONCAT ~486–526 per round (anchor cycling with per-cell
offsets). AX1 ~1,234–1,236 per round (anchors keep cycling with different Y).

Round-level checks: each candidate file verified 8,192/8,192 and audited before
acceptance; acceptance only used rows listed as passed. The combined freeze and
final audit are in `data/manifests/FINAL-CORPUS.json`, `final-audit.json`,
`final-verification.json`, `reproduce-check.json`.

Non-claims: these are construction metrics; no round shows learning progress.
