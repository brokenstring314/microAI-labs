# DG-2 handoff — frozen corpus, evidence and caveats

Status: **frozen**. This is the second E019 data-design iteration, built in response
to the independent review of E019-DG-1. DG-1 and its assets are untouched.

## Freeze snapshot

| Artifact | Path | Rows | SHA256 |
|---|---|---:|---|
| Combined training file | `data/pool/train-65536.jsonl.gz` | 65,536 | `a0691839c25251d474c2164e6514e1869758682d809431f0e528b5d1455bf71b` |
| Round 01 shard | `data/pool/round-01.jsonl.gz` | 8,192 | `186265eba2cf14ba93ad061d4d4965ce4ccb03f0bd64047d6ae0e3bdbfd8a040` |
| Round 02 shard | `data/pool/round-02.jsonl.gz` | 8,192 | `770a771593638635bf360b1ae465addbf84af038796017aa4fe9a1b50bf8013f` |
| Round 03 shard | `data/pool/round-03.jsonl.gz` | 8,192 | `123a82e6fe23537d39f61448fe6af4961af8b7d2eefac78e93710e4740b85373` |
| Round 04 shard | `data/pool/round-04.jsonl.gz` | 8,192 | `e1e3016e9661bd0fe0eda3324ae2cd7f51a92e9e91068bfe94299a24a959e7ed` |
| Round 05 shard | `data/pool/round-05.jsonl.gz` | 8,192 | `af2c5eb61365c0ad53a72c09715e968b0a1e0fc7383b0f2766bcd9405821dc01` |
| Round 06 shard | `data/pool/round-06.jsonl.gz` | 8,192 | `1266ac8c1e39dfe70153c2ff3ef26d0cd05b34184ad294c7cb2e461100224793` |
| Round 07 shard | `data/pool/round-07.jsonl.gz` | 8,192 | `77d2f2202c850e48d3cbef0915c83f35ef329c0225bf84d981aeb1874096efb2` |
| Round 08 shard | `data/pool/round-08.jsonl.gz` | 8,192 | `1dcfac2ab04621ad7ac3b6b52d721acccdc0e48c02c25ce33061ba1721f414b6` |
| Inference view | `data/pool/exports/inference-view.jsonl.gz` | 65,536 | `0fb52d6abe86d15b...` (see EXPORT-MANIFEST) |
| DG-1 template view | `data/adapters/dg1-template-view.jsonl.gz` | 65,536 | `132db34d3dafab744c0b3a78c33eefbf0f0ba57ff8cae54d43a65939e1acf803` |
| Dev panel | `data/dev/dev-512.jsonl.gz` | 512 | `1c02150e8a33...` |
| Diagnostics | `data/diagnostics/*.jsonl.gz` | 256 × 3 | see per-file manifests |
| Transfer variants | `data/variants/<id>/train-16384.jsonl.gz` | 16,384 each | see variant manifests |

Machine-readable freeze: `data/manifests/FINAL-CORPUS.json`,
`data/manifests/final-audit.json`, `data/manifests/final-verification.json`,
`data/manifests/reproduce-check.json`.

## Verification evidence

- Independent Python verifier (`src/verify/verify_pool_v2.py`, written from
  PROTOCOL-V2/SCHEMA-V2 only): **65,536/65,536 rows pass** on the combined file;
  every round and every artifact also passes; selftest **129/129**.
- Final audit (second, different JS implementation): status **pass**, 0 errors,
  0 warnings; 1 info (dev panel content overlap, expected for a public diagnostic).
- Determinism: regeneration from config + accumulated keys produces byte-identical
  JSONL (`data/manifests/reproduce-check.json`, status `match`; SHA256
  `686b5fede69a6fd84b967c2a3a99e65aaa4f7a1654b5ab1434db920672e29d14`).
- Coverage: 47/47 cells ≥ 680 rows; AX1 structure floors met; every one of the
  1,630 declared anchors appears in all four tasks.
- Leakage: train↔dev exact row_key overlap 0; train↔diag 0. Dev shares X token
  strings with train on 93/512 rows — declared public correlated diagnostic.
- No duplicate row keys, no duplicate rows, no duplicate ids in the pool.

## What DG-2 fixes (per the independent review)

| Review finding | DG-2 evidence |
|---|---|
| AX1 single-implication X starved (11 rows) | **1,840** rows (11.2%), incl 230 in round 1 alone |
| AX1 right-nested length-5 only 203 | **4,232** right-family rows overall |
| `I` only in AX1 operands | COPY 6,560 / REPEAT 6,560 / CONCAT 6,528 I-containing rows |
| Original templates dropped | template-restored layouts; DG-1 adapter re-encodes 65,536/65,536 rows, targets unchanged |
| No transfer variants | 4 registered 16,384-row variants + structure-OOD panels |

## Known limitations and caveats (read before training)

1. **Deliberate operand reuse.** Rows are unique by `row_key`; operand instances
   may repeat with different contexts. Content reuse is a design variable, not an
   accident (`provenance.content_anchors` marks anchor rows).
2. **Cross-task anchor sharing is deliberate.** 1,630 anchored operand instances
   appear in all four tasks. This is intended transfer material; it also couples
   tasks. The `no-cross-task-sharing` variant exists to measure the coupling.
3. **AX1 band mix changed.** S 37.5% / M 20.7% / L 20.7% / XL 21.1% (DG-1 had
   S 27.1% / XL 30.1%). Report band-conditional results.
4. **AX1 cell ids differ from DG-1.** DG-2 cells use the structure-family rule
   (S: atom/single/left/right; M/L: +balanced; XL: left/right/mixed), not DG-1's
   a-a/a-c/c-a/c-c shapes. The adapter re-derives cells for DG-1 rows.
5. **COPY/REPEAT single-family rows are capacity-capped at 100 per task**
   (only 100 length-3 instances exist and a COPY row is unique iff X is unique).
   That is why the I-operand count is 6,560 rather than 6,553.
6. **CONCAT relations are token-string relations** (DG-1 semantics) and formula
   operands are admitted; `equal` cells force Y=X, which is why those cells
   enforce unique X. Relation cells are balanced (2,728-2,736 each).
7. **Config annotation.** `config/design-v2.json` carries post-freeze annotations
   (cell count and audit floors only). Generation-relevant sections are unchanged;
   the reproduce check regenerates byte-identical rows from the annotated config.
   The build-time config sha is recorded in `state/growth-state.json`.
8. **Candidate files are gzipped.** The repository stores
   `data/candidates/round-XX.candidates.jsonl.gz`; the sha256 of the raw
   (pre-compression) candidate stream is recorded in each round manifest and in
   the verifier reports. `data/manifests/reproduce-check.json` regenerates the
   same rows.
9. **No sealed test.** Dev/diag are public; do not report them as independent
   confirmation. A sealed set must be generated and frozen by an independent
   custodian.
9. **No training has been run.** Any statement about learning value requires a
   separate registered run; DG-2 itself is a data condition.

## Suggested next use

- Reproduce the audit yourself (`py -3 src/verify/verify_pool_v2.py ...`, then
  `node src/tools/reproduce2.mjs`).
- For the planned 1M-parameter D run, keep DG-1 as the first condition; DG-2 is a
  second condition with restored templates and cross-task logic operands. Both
  corpora are available and frozen.
- For D-D5/D-D6-style studies use `data/variants/` (training conditions) plus
  `data/diagnostics/` (structure-OOD probes); see `reports/TRANSFER_VARIANTS.md`.
- Read `review/INDEPENDENT_AUDIT.md` (fresh reviewer) before trusting the numbers
  in this handoff.
