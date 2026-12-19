# E019 data-growth — final data audit (65,536 rows)

Status: **pass** (0 errors, 0 warnings, 6 informational). Machine-readable
report: data/manifests/final-audit.json. Freeze manifest: data/manifests/FINAL-CORPUS.json.

## 1. Corpus

| Item | Value |
|---|---|
| Accepted rows | 65,536 (8 rounds × 8,192, exactly the first-batch target) |
| Protocol | E019-DG-1 (reconstructed compatibility protocol, PROTOCOL.md) |
| Tasks | COPY 16,384 / REPEAT 16,384 / CONCAT 16,384 / AX1 16,384 |
| Combined shard | data/pool/train-65536.jsonl.gz sha256 504620dd67d9858957a77e8be77c55eccd2f0901b41567fc10bdd542b121609c |
| Content sha256 | ea8b2e9a06a1a08f805b201cb4f3b04875b819c4c4506e497a092b278b6d6553 |
| Independent verification | 65,536 checked / 65,536 passed / 0 failed (src/verify/verify_pool.py) |
| Determinism | all 8 rounds regenerate byte-identically from generation-time snapshots (rounds 8/8) |
| Duplicates | 0 exact duplicate rows, 0 row_key duplicates |
| Coverage | 42/42 cells populated; min cell 67 rows (AX1/S/a-a) |
| Forbidden rows | 0 CONCAT mixed_overlap rows; 0 invalid rows |

## 2. Distribution

| Band (X length) | Rows | Share |
|---|---:|---:|
| S (1-5) | 17,792 | 0.271 |
| M (6-10) | 14,144 | 0.216 |
| L (11-16) | 13,887 | 0.212 |
| XL (17-24) | 19,713 | 0.301 |

CONCAT relation counts: equal 2,000 / contained_xy 3,030 / contained_yx 3,007 /
overlap_prefix 2,802 / overlap_suffix 2,801 / disjoint 2,744 (each 12.2%-18.5%).
AX1 atomic-X rows 6,094 (37.2%); AX1 shapes a-a 67 / a-c 6,027 / c-a 5,152 / c-c 5,138.
Strategy rows: DG-S01 7,702 / DG-S02 5,749 / DG-S03 5,184 / DG-S04 16,290 /
DG-S05 11,111 / DG-S06 6,318 / DG-S07 4,112 / DG-S08 6,664 / DG-S09 2,406.

## 3. Leakage and split isolation

- dev 512 rows and diag 1,500 rows are materialised by the independent eval
  materializer (src/eval/synth.mjs, not the training generator).
- Cross-split **exact row** collisions: 0. Cross-split **content-id** collisions: 0.
- Cross-split operand-content-key overlaps: 298 keys (reported as info, not a
  forbidden violation): dev/diag are declared public correlated diagnostics
  (SCHEMA section 6), not a sealed test. No sealed final test set exists.
- Structural skeleton overlap: 291 shared skeleton keys (32.1% of dev/diag skeletons);
  disclosed as a correlated-diagnostic risk and not treated as independence.
- Split groups: 8 prefix rules verified; no group crosses splits.

## 4. Shortcut baselines (zero-parameter heuristics; not model capabilities)

| Policy | COPY | REPEAT | CONCAT | AX1 |
|---|---:|---:|---:|---:|
| unigram (content-blind, length-aware) | 0.0001 | 0.0001 | 0.0000 | 0.0000 |
| copy_shift (aligned fixed-offset copy) | 1.0000 | 0.0000 | 0.0000 | 0.0000 |
| copy_shift_blind (blind shift 0) | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| first_match (copy first plausible window) | 1.0000 | 1.0000 | 0.3533 | 0.1107 |
| length_only (correct length, pad content) | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| symbolic_reference (host parser; reported separately) | 1.0000 | 1.0000 | 1.0000 | 1.0000 |

copy_shift.COPY = 1.0 and first_match.COPY/REPEAT = 1.0 are inherent to the
aligned-copy definitions (copying is literally the COPY/REPEAT operator), not
data defects. The informative numbers are the CONCAT/AX1 baselines: content-blind
policies score ~0 and first-match copying is only partially correct on CONCAT
(0.353, driven by contained/prefix relations) and AX1 (0.111).

## 5. Content reuse and novelty

- Distinct content ids: 66,243; 56,535 ids occur once; 9,708 ids are reused.
- 15,878 rows (24.2%) reuse shared operand content; the reuse is dominated by
  AX1 atomic content ("fml:d" ×647, "fml:g" ×629, ...) which is a **declared
  consequence** of the atomic-X design and the capacity-limited atom space
  (10 atoms). No exact row duplicates exist.
- Known structural limitations (disclosed, not defects): **CORRECTED 2026-12-20 —**
  the original text said AX1 token length 3 (node2 formulas) is absent from the
  corpus. That is false at aggregate level: the independent lead audit counts
  11 AX1 X and 111 AX1 Y length-3 occurrences (X only in round 1, Y in every
  round). Only 100 distinct node2 formulas exist corpus-wide (capacity repair,
  library v2 history). CONCAT x-length 1 is structurally impossible/rare and is
  excluded from the length floor; AX1/S/a-a is capacity-starved by design
  (67 rows total).

## 6. Dev / diagnostic panels

- dev-512.jsonl.gz: 512 rows, 128 per task, split=dev,
  sha256 f6433e045fd2172e51c47eee34edd5912d4bdf15c36918a378c6a9890587fc44.
- diagnostics: length-ood 180 rows (DGX-LEN-OOD, extension-only),
  structure-ood 360, shape-control 600 (300 matched pairs), template-collision
  360 (180 matched pairs). All are protocol-valid public diagnostics under their
  own registration; the OOD rows exceed core caps by design and are never
  training or verifier-acceptance rows.

## 7. Non-claims

- Passing this audit is not evidence that the corpus improves model capability;
  it certifies correctness, uniqueness, coverage, split bookkeeping and
  shortcut-baseline exposure only.
- The protocol is a declared compatibility reconstruction, not a bit-exact
  reproduction of the external D3 corpus; token IDs may differ.
- dev/diag are public correlated diagnostics, not independent confirmation.
- No sealed final evaluation set exists for this round.

## 8. Frozen-manifest reconciliation (auto-checked)

- total_rows: 65536
- combined shard sha256: 504620dd67d9858957a77e8be77c55eccd2f0901b41567fc10bdd542b121609c
- content sha256: ea8b2e9a06a1a08f805b201cb4f3b04875b819c4c4506e497a092b278b6d6553
- verification: 65536 checked / 65536 passed / 0 failed
- determinism all_match: true (rounds 8/8)
- band shares: {"L":0.211899,"M":0.21582,"S":0.271484,"XL":0.300797}
- relations: {"contained_xy":3030,"contained_yx":3007,"disjoint":2744,"equal":2000,"overlap_prefix":2802,"overlap_suffix":2801}
- AX1 atomic: 6094 (0.371948)
- cell coverage: 42/42, min 67
- strategy rows: {"DG-S01":7702,"DG-S02":5749,"DG-S03":5184,"DG-S04":16290,"DG-S05":11111,"DG-S06":6318,"DG-S07":4112,"DG-S08":6664,"DG-S09":2406}
- baselines: {"copy_shift":{"COPY":1,"REPEAT":0,"CONCAT":0,"AX1":0},"copy_shift_blind":{"COPY":0,"REPEAT":0,"CONCAT":0,"AX1":0},"first_match":{"COPY":1,"REPEAT":1,"CONCAT":0.353271,"AX1":0.110657},"length_only":{"COPY":0,"REPEAT":0,"CONCAT":0,"AX1":0},"unigram":{"COPY":0.000122,"REPEAT":0.000122,"CONCAT":0,"AX1":0}}
- dev/diag rows: 512/1500
- leakage exact/content/skeleton: 0/298/291
- content reuse: 15878 rows (0.242279) sharing 49658 distinct X keys
- distinct content ids: 66243 (56535 occurring once, 9708 reused)