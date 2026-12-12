# Transfer / withholding variants and structure-OOD diagnostics

Four registered training conditions were generated from the same DG-2 protocol
and generator, 16,384 rows each (4,096 per task). They are **separate corpora**:
never mixed into the core pool, never concatenated, each with its own manifest
and independent verification.

| variant id | withheld condition | rows | SHA256 (file) | verifier |
|---|---|---:|---|---|
| `no-cross-task-formula` | formula operands only in AX1; COPY/REPEAT/CONCAT are sequence-only | 16,384 | `e79b6d250d8b...` | pass |
| `ax1-no-right-nesting` | AX1 right family removed; other tasks keep right-nested formulas | 16,384 | `1a098980a75c...` | pass |
| `ax1-withhold-single` | AX1 single family removed; other tasks keep length-3 formulas | 16,384 | `60fe524e99f5...` | pass |
| `no-cross-task-sharing` | no anchor pools; each task draws from its own content stream | 16,384 | `d798d319b1be...` | pass |

Condition checks from the data (recomputed, not from manifests):

- `no-cross-task-formula`: non-AX1 formula rows **0**; AX1 formula rows 4,096.
  Cross-task X sharing collapses to 10 all-four-task strings (atoms/uniform).
- `ax1-no-right-nesting`: AX1 rows with X structure right **0**; non-AX1 formula
  rows 4,912 (right-nested formulas still present outside AX1).
- `ax1-withhold-single`: AX1 rows with X structure single **0**; non-AX1 formula
  rows 4,912.
- `no-cross-task-sharing`: cross-task X sharing 884 (≥2 tasks) / 104 (all four)
  versus 4,553 / 1,794 in the full core (scale-adjusted expectation ~1,138 / 448).

## Structure-OOD diagnostic panels (`data/diagnostics/`, split `diag`)

| panel | rows | held-out rule | SHA256 |
|---|---:|---|---|
| `ax1-right-nested-heldout` | 256 | X token string absent from all training rows | `5c8dbf1e7a14...` |
| `ax1-balanced-heldout` | 256 | same | `ef0a19dd9b52...` |
| `ax1-deep-left-heldout` | 256 | same | `78fe7ba483b3...` |

Verified: 768/768 pass; X token-string overlap with train = 0; exact row overlap = 0.

## How to use them for D-D5/D-D6-style studies

1. Train matched models on the core condition and on one variant, same
   architecture/optimizer/seed protocol, same update budget.
2. Evaluate on the structure-OOD panels. The interesting cases:
   - `ax1-no-right-nesting` + right-heldout panel: does right-nesting learned
     outside AX1 transfer back into AX1?
   - `ax1-withhold-single` + a length-3 probe: does single-implication learned
     in COPY/REPEAT/CONCAT transfer?
   - `no-cross-task-formula` vs core: does cross-task formula exposure matter?
   - `no-cross-task-sharing` vs core: is any benefit due to shared instances?
3. Report per-cell and per-structure metrics; aggregate accuracy hides the
   conditions.

These variants are experimental material. They are not evidence that any effect
exists, and they are not a sealed test set.
