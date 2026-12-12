# E019-DG-2 — design rationale and plan (second data-design iteration)

Status: **design freeze** (2026-12-13). This document records *why* DG-2 exists,
what it changes against the frozen E019-DG-1 corpus, and what the resulting
corpus is expected to contain. It is engineering rationale, not a result: no
learning-value claim is made anywhere in this directory.

## 1. The independent review of E019-DG-1

E019-DG-1 (65,536 rows, 16,384 per task) was independently audited by reading the
GitHub branch, decompressing the eight pool shards and re-checking all 65,536
rows with an independently written checker. That audit found:

- correctness: 65,536/65,536 rows valid, 0 wrong labels, 0 duplicate inputs,
  8/8 shard CRC checks pass — the corpus is sound and stays frozen as condition
  **DG-1**;
- diversity: 39,152 alpha-normalised families among 65,536 rows; ~40.3% of rows
  are variable-renaming equivalents of an earlier family;
- **basic structure collapse**: AX1 X operand shapes in DG-1 vs the original
  1K D3 corpus:

| X shape | D3 1K (256 AX1 rows) | DG-1 (16,384 AX1 rows) |
|---|---:|---:|
| atom | 86 | 6,094 |
| single implication (len 3) | 85 | **11** |
| left-nested (len 5) | 85 | 250 |
| right-nested (len 5) | 0 | 203 |
| deeper compound | 0 | 9,826 |

- **cross-task logic material absent**: rows whose operand contains the logic
  operator `I`: COPY 0, REPEAT 0, CONCAT 0, AX1 16,317;
- **protocol compatibility gap**: the reconstructed DG-1 layouts replaced the
  original computation templates with task markers for COPY/REPEAT/CONCAT
  (original templates recovered from saved D-D6 code: `x`, `xx`, `xyx`);
- **no transfer-withholding variants** for D-D5/D-D6 style cross-role studies.

The reviewer's recommendation: keep the 65K corpus frozen, and run one targeted
design iteration fixing (a) basic-expression coverage, (b) cross-task logical
operand sharing, (c) original template compatibility, (d) transfer/blanking
variants. DG-2 is that iteration.

## 2. Design principles

1. **Separate corpus, same shape.** DG-2 is a new protocol/corpus with the same
   token vocabulary, semantics, hash recipes and 65,536-row / 16,384-per-task
   shape, so it can be compared with DG-1 as a training condition. DG-1 data,
   manifests and reports are untouched.
2. **One frozen design point.** Unlike DG-1's 8-round AI review/strategy-evolution
   loop (which changed the strategy library at rounds 1-2), DG-2 is generated
   under a single frozen design so the data-design effect is not confounded with
   mid-corpus reweighting. Design records are therefore one design review +
   per-round growth metrics, not per-round proposal/adjudication chains.
3. **Operand reuse is a feature, not a defect.** Row uniqueness is defined by
   `row_key` (task + observation + target). The same operand instance may appear
   in many rows with different context (different Y, task or template). This is
   the direct fix for the length-3 formula starvation: only 100 length-3
   instances exist, but each can support hundreds of distinct rows.
4. **Shared operand population.** All four tasks draw formula operands from the
   same family/instance pools and a declared **anchor set**, so that "same X,
   different computation" pairs exist by construction — the material D-D5/D-D6
   needed and DG-1 did not provide.
5. **Templates restored.** Marker + template (`x`/`xx`/`xyx`/`IxIyx`), with
   AX1 byte-identical to DG-1. DG-1 rows can be re-encoded into this layout by a
   pure adapter (no operand regeneration).

## 3. Plan arithmetic (why the anchors fit)

Rows per task = 16,384; 8 rounds x 2,048 per task per round.

AX1 structure plan: S band 6,144 (atom 1,536; single 1,840; left 1,384;
right 1,384), M 3,392, L 3,392, XL 3,456. M and L are split equally across
left/right/balanced/mixed (848 each); XL has no balanced family (a perfectly
balanced formula needs 4 or 8 atoms, i.e. lengths 7 or 15), so XL splits equally
across left/right/mixed (1,152 each). Totals: left/right 4,232, balanced 1,696,
mixed 2,848. This yields 16,384 AX1 rows and satisfies the floors in section 5.

Formula rows in the other tasks: 40% of COPY/REPEAT/CONCAT rows = 6,528-6,560
per task (about 1,638 per band). S-band formula rows per task: 1,638 x
{single 35% = 573, left 32.5% = 532, right 32.5% = 533}. Deep (M/L/XL) formula
rows per band per task: 1,638 x 25% = 410 per family. In COPY/REPEAT the
single-family S-band quota is capped at 100 rows per task (only 100 length-3
instances exist and a COPY row is unique iff its X is unique), with the surplus
moved to left/right.

Anchor pools: atom 10; single 100; S left 100; S right 100; deep: M/L
4 families x 120 = 960, XL 3 families x 120 = 360. Total **1,630 anchors**.
All anchors appear in all four tasks. Anchor-row shares differ by task: COPY/
REPEAT about 25% of formula rows (their rows need unique X, so anchors are
consumed early and local instances follow), AX1/CONCAT about 60%.

Coverage arithmetic (anchor + local alternation, 50% anchor share):
- AX1: single 1,840 rows -> anchor rows 1,840 (whole pool is anchors; 18x reuse);
  S left 1,384 -> ~692 anchor rows >= 100; S right same; M/L/XL family 848/864
  -> ~424-432 anchor rows >= 120 each.
- COPY/REPEAT per task: single 573 -> >=100 every instance; S left 532 -> 266
  anchor rows >= 100; deep family 410 -> 205 anchor rows >= 120.
- CONCAT per task: same per-band totals as COPY (the relation splits do not
  change family totals): single 573, S left 532, deep 410.
Families are spread across the six relation cells of a CONCAT band by per-cell
anchor offsets, so the union of the six cells covers the whole anchor pool.
Therefore **every one of the 1,630 anchors appears in all four tasks**; this is
measured in the final audit (final result: 1,630/1,630).

## 4. What changes against DG-1 (per audit finding)

| finding | DG-2 change | expected metric |
|---|---|---|
| single-imp X starved (11) | S-band structure quotas + operand reuse; **1,840** single rows = 11.2% of AX1 (D3: 33% of 256; DG-1: 0.07%) | > 1,700 rows (met) |
| right-nested len-5 only 203 | explicit right family in S/M/L/XL; **4,232** right rows | > 3,900 rows (met) |
| no `I` in COPY/REPEAT/CONCAT | formula operands in all tasks (40% of rows), shared family mix | > 6,000 I-operand rows per non-AX1 task (actual 6,528-6,560) |
| templates dropped | template-restored layouts + DG-1 adapter | adapter 65,536/65,536 verified |
| no transfer variants | 4 registered 16,384-row variants | manifests + verifier pass |
| operand uniqueness too strict | row-level uniqueness + anchor/local pools | 41,124 alpha families (DG-1 39,152), rows/family 1.59 vs 1.67 |

Deliberate trade-off: DG-2's AX1 band mix is S 37.5% / M 20.7% / L 20.7% /
XL 21.1% (DG-1 was S 27.1% / M 21.6% / L 21.2% / XL 30.1%). Length diversity
remains (each non-S band >= 3,392 rows), but the basic-structure coverage
requirement necessarily moves mass into the S band. This is a declared design
choice, not an improvement claim.

## 5. Frozen coverage floors (final audit gates)

- every one of the 47 cells >= 500 rows (actual min 680);
- AX1 structure: atom >= 1,400; single >= 1,700; left >= 4,100; right >= 4,100;
  balanced >= 1,600; mixed >= 2,750 (actual: 1,536 / 1,840 / 4,232 / 4,232 /
  1,696 / 2,848);
- AX1 band floors: S >= 6,000; M/L/XL >= 3,300 each (actual 6,144 / 3,392 / 3,392 / 3,456);
- I-containing operand rows: COPY, REPEAT, CONCAT each >= 6,000;
- anchor coverage: all 1,630 anchors appear in all 4 tasks (actual 1,630/1,630);
- duplicate row_keys 0; exact duplicate rows 0; cross-split exact duplicates 0.

## 6. Transfer variants (registered separately)

| variant id | rows | condition |
|---|---:|---|
| `no-cross-task-formula` | 16,384 | formula operands only in AX1 (non-AX1 sequence-only); direct D-D5-style withholding |
| `ax1-no-right-nesting` | 16,384 | AX1 right family removed; other tasks keep right-nested formulas |
| `ax1-withhold-single` | 16,384 | AX1 single family removed; other tasks keep it |
| `no-cross-task-sharing` | 16,384 | no anchors; task-local content streams |

A structure-OOD diagnostic panel (split `diag`) holds out AX1 right-nested /
balanced / deepest instances from all training streams, so the variants can be
evaluated on structure never seen in AX1 training. Panels are public correlated
diagnostics; a sealed set does not exist.

## 7. Non-claims and open risks

- No learning-value claim: DG-2 is a training condition to be tested.
- No claim that template restoration makes DG-2 bit-exact D3: token IDs,
  padding and exact schedules remain unrecoverable.
- Known risk: anchor sharing is deliberate and may correlate tasks; the
  `no-cross-task-sharing` variant exists precisely to measure that effect.
- Known risk: the AX1 S-band proportion is higher than DG-1; length-generalisation
  comparisons must report the band mix explicitly.
- Known risk: formula operands in CONCAT interact with the six token-level
  relations; relation cells remain balanced but a formula X can make the relation
  probe partially degenerate (e.g. equal with a formula Y). Reported per cell.
- AI review records for DG-2 are engineering QA, not capability evidence.
