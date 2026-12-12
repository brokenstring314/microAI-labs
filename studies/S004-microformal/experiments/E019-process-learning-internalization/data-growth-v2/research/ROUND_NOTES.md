# DG-2 round notes (growth metrics only)

Eight deterministic rounds, one frozen design point. No mid-corpus reweighting:
each round uses the same plan recipe, so the rows differ by content and context,
not by design. Per-round artifacts are in `data/candidates/`, `data/pool/`,
`data/manifests/`; narrative reports in `reports/round-XX-growth-report.md`.

| round | rows | candidate sha256 (12) | pool sha256 (12) | verifier | audit | AX1 structure (atom/single/left/right/balanced/mixed) |
|---:|---:|---|---|---|---|---|
| 1 | 8,192 | `7ac9f1ee27f7` | `9c9cf1ebbf5b` | pass | pass | 192 / 230 / 529 / 529 / 212 / 356 |
| 2 | 8,192 | `4bdc86c64697` | `c83b7d264be6` | pass | pass | same recipe |
| 3 | 8,192 | `bc53c2465fb6` | `69c228113ff5` | pass | pass | same recipe |
| 4 | 8,192 | `5bc65bbf4a84` | `2e4917ed5348` | pass | pass | same recipe |
| 5 | 8,192 | `890bf76f810e` | `a99fb0f71f1e` | pass | pass | same recipe |
| 6 | 8,192 | `fea943c0e93d` | `d633f5cf92a3` | pass | pass | same recipe |
| 7 | 8,192 | `f07dbbeb1224` | `534d509bb911` | pass | pass | same recipe |
| 8 | 8,192 | `3e95e5e9bbef` | `f1ebba154a59` | pass | pass | same recipe |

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
