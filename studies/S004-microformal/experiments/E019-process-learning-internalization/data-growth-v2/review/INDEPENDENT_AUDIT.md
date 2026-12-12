# E019-DG-2 — independent audit (fresh-eyes review)

Reviewer: `dg2-reviewer`. This review was performed independently of the DG-2
generator: **nothing under `data-growth-v2/src/` was read or executed**, and the
Lead's audit reports were not used as evidence. The checker is re-implemented
from `PROTOCOL-V2.md` + `SCHEMA-V2.md` only (v1 hash recipes re-implemented from
`SCHEMA-V2.md` §3). Data and specs were not modified by this review.

Corpus audited: the **post-fix** freeze (commit `8905cb9`), combined
`data/pool/train-65536.jsonl.gz` sha256
`1bffd16e8857012bc961dd5533aa47159c7a074ca46816800cac61fb1a8353b3`,
JSONL row-stream sha256
`fa6b624fe9cea2d4097db6fc82de04a1aa28b7e5a1f65d51b2692be5a326375d` (the
independently recomputed decompressed concatenation of the 8 round shards equals
this value, and equals the solidified determinism record).

## Verdict: **PASS** (all correctness/uniqueness/leakage/variant/adapter checks pass; definitional notes only)

| quantity | independent result |
|---|---|
| rows fully verified (all files, after fix) | **197,888 / 197,888**, 0 failures |
| core pool | 65,536 / 65,536 pass |
| dev / diag / variants / adapter | 512/512 · 768/768 (3×256) · 65,536/65,536 (4×16,384) · 65,536/65,536 |
| duplicate row ids (core) | **0** (distinct ids 65,536, max multiplicity 1) |
| duplicate row_keys / exact duplicate rows | 0 / 0 |
| 8 round shards → combined | byte-identical; content sha256 `fa6b624f…`; combined `.gz` `1bffd16e…` matches `FINAL-CORPUS.json` |
| AX1 X structure families | atom 1,536 · single 1,840 · left 4,232 · right 4,232 · balanced 1,696 · mixed 2,848 |
| AX1 X length 3 (single-imp) | 1,840 rows |
| cells / minimum cell | 47 / 680 rows |
| I-containing operand rows (X or Y) | COPY 6,560 · REPEAT 6,560 · CONCAT 6,528 · AX1 16,284 |
| CONCAT relations | 2,736 / 2,728 / 2,728 / 2,736 / 2,728 / 2,728 |
| distinct X content ids / rows | 43,330 (reuse 1.5125) |
| declared anchors present / in all 4 tasks | 1,630; pool cardinalities exactly 10/100/100/100/11×120; **1,630/1,630** (token-string identity) |
| alpha-normalised families (declared recipe) | **41,124** (claim reproduced exactly) |
| leakage | 0 exact row_key duplicates across splits; dev 93/512 rows share an X token string with train (matches the audit's own note); diag X overlap 0 |
| variants | all four conditions hold; 16,384 rows / 4,096 per task each |
| adapter | 65,536/65,536 pass; operands, targets, ids and source hashes unchanged from DG-1 |
| DG-1 pool integrity | 8/8 shard shas + combined sha match `data-growth/data/manifests/FINAL-CORPUS.json` |

## Commands actually run

```
py -3 review/checker.py selftest
    -> selftest: 58/58 checks passed
py -3 review/checker.py verify --input data/pool/train-65536.jsonl.gz --kind core        --report review/core-verify.json
    -> train-65536.jsonl.gz: checked=65536 passed=65536 failed=0
py -3 review/checker.py review --data-root data --report review/review-report.json
    -> verdict PASS; hard_failures = []; discrepancies = []
```

`review/checker.py` is the independent implementation (`verify` CLI takes
`--input`/`--report`; `review` re-runs every check over the shipped tree;
`selftest` builds hand-made rows and corrupts one field at a time, asserting each
corruption is rejected). Machine-readable results: `review/review-report.json`.

## Defect found before the fix (and verified fixed)

The first independent run over the pre-fix pool found a **row-identity defect
that the pre-fix audit did not report**: every cell restarted the id counter at
`dg2-r<round>-000001`, so ids collided across the 47 cells (each round had only
512 distinct ids). Row content was sound and `row_sha256` covers the id, so a
correct fix required regenerating ids and hashes.

| pre-fix (evidence: `review/before-fix-fingerprints.json`, `review/core-verify.json`) | post-fix |
|---|---|
| 65,536 rows / 65,536 pass (0 row-level errors) | 65,536 / 65,536 pass |
| **4,096 distinct ids; 61,440 duplicate-id rows; max multiplicity 47** | **65,536 distinct ids; 0 duplicate-id rows; max multiplicity 1** |
| example: `dg2-r01-000001` appeared 47× | one occurrence per id |
| 0 duplicate row_keys, 0 exact duplicate rows | 0 / 0 |
| all distribution counts identical to post-fix | unchanged (verified) |

Fix commit: `8905cb9`; the audit now includes the duplicate-id check. All
post-fix numbers in this report were recomputed from scratch on the regenerated
files (pre-fix rows were not reused as evidence).

## 1. Row correctness

Every row was checked token-for-token against the contract:

- observation: marker at index 0, task-determined template tokens, `SEP` +
  region label `x` (+ `SEP y` for CONCAT/AX1), exact operand extraction,
  `layout` object equality (`x_start/x_len/y_start/y_len`), protocol vocabulary,
  no `<pad>`/`<eos>`, observation caps (28/29/56/58);
- operand domain/caps: non-empty, ≤24 tokens, content + `I` only; AX1 operands
  must parse as exactly one prefix formula `F ::= atom | I F F` (≤23 tokens,
  ≤12 atoms);
- target: exact recomputation from §4 (`X`, `XX`, `XYX`, `IXIYX`), exactly one
  trailing `<eos>`, no padding, target caps, `len_out`;
- features: kind, formula class (bottom-up `spineLeft/spineRight/balanced`
  flags; precedence atom > chain_right > chain_left > balanced > mixed),
  structure family from class+length, sequence class (uniform/periodic/
  repeated/primitive), CONCAT relation (v1 precedence incl. `mixed_overlap`
  exclusion), template, `structure_class`, bands, lengths, exposure **set**,
  cell, `row_key`;
- hashes: `input_sha256`/`target_sha256` (`U+001F` join), `row_sha256`
  (canonical compact sorted-key JSON without `hashes`), content ids
  (`fml-`/`seq-` + concatenated tokens);
- ids: `dg2-r<round:02>-<index:06>` with the id round matching the row round.

Result: **197,888/197,888 rows pass, 0 failures** (65,536 core + 512 dev +
3×256 diag + 4×16,384 variants + 65,536 adapter).

## 2. Uniqueness and shard assembly

- core: 65,536 rows, 65,536 distinct `row_key`s, 0 duplicate keys, 0 exact
  duplicate rows, 65,536 distinct ids (max multiplicity 1); every round 8,192
  distinct ids.
- dev 512 distinct ids; each diag panel 256; each variant 16,384; adapter
  65,536 distinct DG-1 ids, 1:1 with the DG-1 pool.
- the 8 shards (`data/pool/round-01..08.jsonl.gz`, shas
  `9c9cf1eb…, c83b7d26…, 69c22811…, 2e4917ed…, a99fb0f7…, d633f5cf…, 534d509b…,
  f1ebba15…`) decompress to **exactly** the combined file: content sha256
  `fa6b624f…` = combined JSONL sha256; combined `.gz` sha256 `1bffd16e…` =
  `data/manifests/FINAL-CORPUS.json` value.

## 3. Distributions (recounted from the data, not from manifests)

| measure | value |
|---|---|
| rows per task | COPY 16,384 · REPEAT 16,384 · CONCAT 16,384 · AX1 16,384 |
| cells / min cell | 47 / 680 (CONCAT/L/contained_xy etc.) |
| AX1 X families | atom 1,536 (9.4%) · single 1,840 (11.2%) · left 4,232 (25.8%) · right 4,232 (25.8%) · balanced 1,696 (10.4%) · mixed 2,848 (17.4%) |
| AX1 X bands | S 6,144 · M 3,392 · L 3,392 · XL 3,456 |
| AX1 X lengths | 1:1,536 3:1,840 5:2,768 7:2,121 9:1,271 11:854 13:886 15:1,652 17:921 19:907 21:857 23:771 |
| AX1 M/L/XL per family | 848 (M,L each family) · 1,152 (XL left/right/mixed) |
| CONCAT relations | equal 2,736 · contained_xy 2,736 · contained_yx 2,728 · overlap_prefix 2,728 · overlap_suffix 2,728 · disjoint 2,728 |
| X kind | formula 36,032 / sequence 29,504 |
| X-formula rows | COPY 6,560 · REPEAT 6,560 · CONCAT 6,528 · AX1 16,384 |
| I-in-X rows | COPY 6,560 · REPEAT 6,560 · CONCAT 6,528 · AX1 14,848 |
| I-anywhere (X or Y) | COPY 6,560 · REPEAT 6,560 · CONCAT 6,528 · AX1 16,284 (the 100 a–a witness rows carry no I) |
| distinct X content ids | 43,330 (rows/ids 1.5125); distinct X token strings 43,320 |
| alpha-normalised families (declared recipe) | **41,124** — reproduced exactly |
| alternative normalisation (symbol-multiset reading of sequences) | 32,439 (a different metric, recorded for transparency) |

Every final-audit count compared (tasks, cells, by-band, structure, relations,
kinds, formula_rows, anchor_rows, distinct_x_content_ids, reuse_ratio,
duplicate_row_keys, by_cell_min) **matches the independent recount exactly**.
The only label issue is `i_operand_rows` (see Notes).

## 4. Cross-task sharing and the anchor set

- Declared anchor pools (config `design-v2.json`): 10 atom · 100 single ·
  100 S-left · 100 S-right · 120 each for M/L {left,right,balanced,mixed} and
  XL {left,right,mixed} = **1,630**. Independent recount of declared anchor
  instances gives **exactly** these cardinalities for all 15 groups.
- Coverage (operand token-string identity, i.e. content-addressing):
  **1,630/1,630 anchors appear in all four tasks** (histogram `{4: 1630}`).
  By kind-prefixed formula content id the atom pool is AX1-only, so the id-level
  histogram is `{4: 1620, 1: 10}` — both reported.
- Anchor share of X-formula rows: COPY 1,620/6,560 = **24.7%**, REPEAT same,
  CONCAT 4,048/6,528 = 62.0%, AX1 9,880/16,384 = 60.3% — exactly the corrected
  `PROTOCOL-V2` §5.3 statement (~25% for COPY/REPEAT, ~60-62% for AX1/CONCAT).
- Data-only sharing over all 43,320 distinct X token strings: task-coverage
  histogram `{1: 38,767; 2: 1,410; 3: 1,349; 4: 1,794}` (1,794 = 1,630 anchors
  + 164 coincidental), mean tasks/instance 1.219. Deep-family X instances only:
  `{1: 14,404; 2: 613; 3: 701; 4: 1,684}` of 17,402 distinct deep instances.

## 5. Leakage (exact duplicates forbidden; content overlap measured & reported)

| file | rows | exact row_key overlap | X token-string overlap | content-id overlap (distinct) |
|---|---|---|---|---|
| dev-512 | 512 | 0 | 93 rows (86 also in the same task) | 150 ids (77 X ids) |
| diag right-nested | 256 | 0 | **0** | 68 ids (0 X ids) |
| diag balanced | 256 | 0 | **0** | 76 ids (0 X ids) |
| diag deep-left | 256 | 0 | **0** | 63 ids (0 X ids) |

**0 exact duplicate rows/row_keys across splits.** The dev overlap (93/512)
reproduces the final audit's own informational note. The diag panels conform to
their stated `heldout_rule` ("X token string absent from all training pool rows"):
X overlap 0; their content-id overlap is entirely Y-side (reported, not
forbidden). All panels are **public correlated diagnostics** — there is no
sealed test set.

## 6. Transfer variants (all 16,384 rows, 4,096 per task, all rows pass)

| variant | withheld condition | independent evidence |
|---|---|---|
| `no-cross-task-formula` | formula operands only in AX1 | non-AX1 I-operand rows 0; non-AX1 X formula 0; non-AX1 Y formula 0; AX1 X formula 4,096 |
| `ax1-no-right-nesting` | AX1 right family excluded | AX1 X structure right = **0**; other tasks keep 1,470 right-family X rows; AX1 Y operands may still be right (1,053 rows, informational) |
| `ax1-withhold-single` | AX1 single family excluded | AX1 X structure single = **0**; other tasks keep 344 single-family X rows |
| `no-cross-task-sharing` | no anchor pools / task-local streams | mean tasks per X instance 1.099 vs core 1.219; instances in all 4 tasks 104 vs core 1,794 (94% lower); 13,885 distinct X instances |

Each variant file sha256 matches its `variant-manifest.json`; each has 16,384
rows / 4,096 per task and 47 populated cells.

## 7. DG-1 template adapter (`data/adapters/dg1-template-view.jsonl.gz`)

- DG-1 frozen pool is **unmodified**: 8/8 shard sha256 + combined sha256
  (`504620dd…`) match `../data-growth/data/manifests/FINAL-CORPUS.json`.
- adapter: 65,536/65,536 rows pass the same checks; 65,536 distinct DG-1 ids,
  1:1 coverage of all DG-1 rows, 0 missing/duplicate sources.
- vs DG-1 source rows: X operand mismatches 0, Y operand mismatches 0, target
  mismatches 0, observation-transform mismatches 0 (template inserted after the
  marker; AX1 already carried its template and is unchanged), source row_sha256
  mismatches 0, source observation sha256 mismatches 0, task/id mismatches 0,
  cell mismatches 0. So targets and operands are provably unchanged.
- adapter file sha256 matches `adapter-manifest.json`; its listed source-shard
  shas match the DG-1 chain.

## 8. Twelve real rows (expected output derived independently from §4 and compared token-for-token)

1. `dg2-r01-000001` COPY/L formula X (left, len 15) — X = `I I I I I I I h h b a b i j i`; COPY ⇒ X + `<eos>`; target exactly that. ✓
2. `dg2-r01-001230` COPY/S sequence X (repeated, len 3) — X = `e e b`; output `e e b <eos>`. ✓
3. `dg2-r01-001742` COPY/XL sequence X (repeated, len 23) — X copied once, 23 tokens + `<eos>`. ✓
4. `dg2-r01-002049` REPEAT/L formula X (left, len 15) — output = X X + `<eos>` (30 tokens). ✓
5. `dg2-r01-003278` REPEAT/S sequence X (primitive, `f b`) — output `f b f b <eos>`. ✓
6. `dg2-r01-003790` REPEAT/XL sequence X (repeated, len 19) — output = X X (38 tokens) + `<eos>`. ✓
7. `dg2-r01-004097` CONCAT/L/contained_xy **formula-X** row — X = 15 tokens (left), Y = `I`; Y ⊂ X ⇒ contained_xy; output = X Y X + `<eos>` (31 tokens). ✓
8. `dg2-r01-004131` CONCAT/L/contained_xy sequence X (periodic len 12) — X = `i d b g f i d b g f i d`, Y = `d b` (Y ⊂ X); output X Y X. ✓
9. `dg2-r01-004352` CONCAT/L/equal formula X=Y (both 15) — output X X X + `<eos>` (45 tokens). ✓
10. `dg2-r01-006145` AX1/L/balanced — X and Y both balanced 15-token formulas; output = `I X I Y X` = 47 tokens + `<eos>`. ✓
11. `dg2-r01-007531` **AX1/S/single-imp** — X = `I a a` (len 3), Y = `I b I c I j a` (right, len 7); schema instance `X→(Y→X)` ⇒ `I I a a I (I b I c I j a) I a a <eos>`, exactly the target. ✓
12. `dg2-r01-007905` AX1/XL/mixed — X = 19-token mixed formula, Y = `I a e` (single); output `I X I Y X` = 43 tokens + `<eos>`. ✓

## 9. Notes, limitations and things I could not verify

Definitional notes (no data discrepancy; all counts above pass):

1. **`i_operand_rows` label.** The final audit's per-task counts (AX1 14,848)
   count rows whose **X** contains `I`; the "any operand" reading (X or Y)
   gives AX1 **16,284**. Both are correct; the label should state which metric is
   used.
2. **Alpha-family metric** (now pinned by the Lead). The declared recipe
   `task + U+001E + alpha(X) + U+001E + alpha(Y)` (alpha = first-occurrence
   index for content tokens, `I` kept, alpha(Y) empty when Y absent) reproduces
   the claimed **41,124 exactly**. The 32,439 figure from the earlier
   symbol-multiset reading is a *different normalisation*, not the declared
   metric. Note: `SCHEMA-V2.md` as read at audit time still contains only the
   old `skeleton_key` wording in §9; the declared recipe should be landed in the
   schema text.
3. **Anchor share** (now documented correctly). Corrected `PROTOCOL-V2` §5.3
   states ~25% for COPY/REPEAT and ~60-62% for AX1/CONCAT; the independent values
   are 24.7% / 24.7% / 60.3% / 62.0%. The earlier "≥50% for every task" claim was
   arithmetically impossible for COPY/REPEAT (two rows with the same X there have
   identical observation and target, hence the same `row_key`), so the data
   achieve the feasible maximum.

Informational:

- anchor coverage is 1,630/1,630 by operand token string but 1,620/1,630 by
  kind-prefixed formula id outside AX1: the 10 atom-pool instances appear as
  length-1 **sequence** operands in COPY/REPEAT/CONCAT (their `fml-` ids occur
  only in AX1).
- 20 instances carry both `content_anchors.x=true` and `=false` in different
  rows: generator-internal local/anchor collisions in the hash-derived deep pools;
  `content_anchors` is row-level ("drawn from the pool"), not content-addressed.
- adapter rows carry `content_anchors.y=false` even where no Y exists; harmless
  metadata (anchor flags are explicitly not a correctness check, SCHEMA §1).

Could not verify (honest limits):

- byte-identical *regeneration* by re-running the generator (forbidden by the
  independence rule); instead the frozen determinism row-stream sha256 was
  compared with my independently computed concatenation sha256 of the shipped
  shards/combined file (match).
- generation-seed provenance (`rng_stream` labels are not independently
  recomputable).
- membership rules of the *deep* anchor pools (hash-derived, generator-internal);
  only pool cardinality + cross-task coverage from the declared flags/data.
- hash-recipe equivalence with the JS implementation beyond the fact that all
  197,888 shipped rows reproduce their recorded hashes.

## 10. Non-claims

DG-2 is a training condition, not a result. This audit makes no claim about
learning value, transfer, or any model behaviour. Dev/diag panels are public
correlated diagnostics and cannot substitute for an independent/sealed
confirmation set. The corpus is still not bit-exact D3-compatible (token ids,
padding and original schedules are unrecoverable), as `PROTOCOL-V2.md` states.
