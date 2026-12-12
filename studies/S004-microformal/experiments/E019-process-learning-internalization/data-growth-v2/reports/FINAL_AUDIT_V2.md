# E019-DG-2 — final audit (frozen corpus)

Status: **pass** — 0 errors, 0 warnings, 1 info. Rows 65,536. Protocol E019-DG-2.

Two independent implementations back this report:

1. `src/verify/verify_pool_v2.py` — Python verifier written from
   `PROTOCOL-V2.md` + `SCHEMA-V2.md` only (separate author/context, no
   generator code): **65,536/65,536 rows pass**, 0 failures.
2. `src/audit2.mjs` — a second JS implementation of the same documented rules
   plus distribution/coverage checks: status pass; see
   `data/manifests/final-audit.json`.

Determinism: regenerating all 8 rounds from config + accumulated keys yields
byte-identical JSONL (`data/manifests/reproduce-check.json`, status `match`;
row-stream SHA256 `fa6b624fe9cea2d4097db6fc82de04a1aa28b7e5a1f65d51b2692be5a326375d`;
combined gzip SHA256 `1bffd16e8857012bc961dd5533aa47159c7a074ca46816800cac61fb1a8353b3`).

## Corpus composition

| Measure | Value |
|---|---:|
| rows | 65,536 |
| rows per task | 16,384 (COPY / REPEAT / CONCAT / AX1) |
| rounds | 8 × 8,192 |
| cells | 47 (min 680 rows, floor 500) |
| duplicate row keys / duplicate rows / duplicate ids | 0 / 0 / 0 |

### AX1 X structure family

| family | rows | share |
|---|---:|---:|
| atom | 1,536 | 9.4% |
| single (length 3) | 1,840 | 11.2% |
| left | 4,232 | 25.8% |
| right | 4,232 | 25.8% |
| balanced | 1,696 | 10.4% |
| mixed | 2,848 | 17.4% |

AX1 bands: S 6,144 (37.5%) / M 3,392 (20.7%) / L 3,392 (20.7%) / XL 3,456 (21.1%).

### Task cells

- COPY, REPEAT: four band cells, 4,096 rows each.
- CONCAT: 24 relation×band cells; cells 2,728–2,736 rows; relations: equal 2,736,
  contained_xy 2,736, contained_yx 2,728, overlap_prefix 2,728,
  overlap_suffix 2,728, disjoint 2,728.
- AX1: 15 structure×band cells: S/atom 1,536; S/single 1,840; S/left 1,384;
  S/right 1,384; M and L left/right/balanced/mixed 848 each;
  XL left/right/mixed 1,152 each (XL has no perfectly balanced formula: that
  needs 4 or 8 atoms = lengths 7 or 15).

### Operand kinds and cross-task material

| task | formula-operand rows | rows with `I` in any operand |
|---|---:|---:|
| COPY | 6,560 | 6,560 |
| REPEAT | 6,560 | 6,560 |
| CONCAT | 6,528 | 6,528 |
| AX1 | 16,384 | 16,284 (14,848 have `I` in X itself; the other 1,436 atomic-X rows have a compound Y containing `I`; 100 atomic-atomic witness rows have no `I`) |

Kinds: formula 36,032 / sequence 29,504. Distinct X content ids: 43,330
(rows per distinct id 1.5125 — operand reuse is deliberate; see DESIGN).
Alpha-normalised families: **41,124** (rows per family 1.594).

### Cross-task anchor sharing

1,630 declared anchors, **1,630 appear in all four tasks** (0 in fewer).
Anchor-marked rows per task across the corpus: COPY 1,620, REPEAT 1,620,
CONCAT 4,048, AX1 9,880. 4,553 distinct X token strings appear in ≥2 tasks,
3,143 in ≥3, 1,794 in all four.

### Split isolation / leakage

| split | rows | exact row_key overlap with train | X token-string overlap |
|---|---:|---:|---:|
| dev | 512 | 0 | 93 (18.2%) |
| diag | 768 | 0 | 0 |

Dev overlap is expected and declared: dev is a **public correlated diagnostic**,
not an independent confirmation set. No sealed test exists.

### Baselines (zero-parameter, token accuracy)

| baseline | COPY | REPEAT | CONCAT | AX1 |
|---|---:|---:|---:|---:|
| unigram (most frequent target token) | 0.1821 | 0.1821 | 0.1581 | 0.4845 |
| position-copy | 0.1697 | 0.1109 | 0.1394 | 0.1817 |

Only AX1's unigram baseline is high, because AX1 targets contain many `I`
tokens by construction; this is a token-frequency ceiling, not a shortcut that
solves the task. COPY/REPEAT position-copy is structurally weak.

## Revision note

An earlier build had duplicate row ids (per-cell id counter); the independent
reviewer caught it, the generator was fixed to use a corpus-global counter, and
the corpus was fully regenerated. This report describes the corrected build:
65,536 distinct row ids, 0 duplicates; every other metric above is unchanged.
The pre-fix build remains in git history and is superseded.

## Checks performed by the audit

Per row: protocol/split/task, observation layout (marker, template tokens,
SEP/region labels, layout object), operand token domain and caps, AX1 formula
well-formedness and formula caps, target recomputation with exactly one EOS,
all feature fields, exposures set, cell, input/target/row hashes, row_key,
content ids; uniqueness and exact duplicates; corpus-scope coverage floors and
structure/band floors; I-operand floors; anchor coverage; dev/diag leakage;
baselines.

## Info items

- `cross_split_content_overlap: dev 93/512 rows share an X token string with
  train (public correlated diagnostic)`.

## Caveats recorded with this pass

- Operand reuse and cross-task anchor sharing are deliberate design variables;
  the `no-cross-task-sharing` variant exists to measure their effect.
- CONCAT relations are token-string relations over content+`I` operands;
  formula X in non-`equal` cells can make some relation probes partially
  degenerate. Reported, not hidden.
- AX1 band mix differs from DG-1 (see DESIGN section 5).
- `config/design-v2.json` has post-freeze annotations (cell count, audit floors);
  generation-relevant fields are unchanged and the reproduce check matches.
