# E019 R052–R053 — reconstructed 1M RelD pilots on DG-1 and DG-2 (2026-12-20)

Status: **exploratory, completed**. Two single-seed runs, R052 on frozen E019-DG-1 and
R053 on frozen E019-DG-2. This is the first neural training under E019 on the
data-growth corpora. It follows the owner's accepted sequence ("first train 1M-parameter
D on DG-1, then DG-2 as a second condition"), using the 1M capacity-control precedent
of D7.1 as an exploratory exception to the <=50K micro-model ceiling.

## Bottom line

- The **reconstructed** 1,040,022-parameter RelD-style encoder-decoder learns DG-1
  (dev-512 exact 159/512, TF token acc 0.8356), and learns DG-2 noticeably better under
  the same seed/budget (dev-512 exact 280/512, TF 0.9569).
- Structure-OOD transfer is weak on both: the best DG-1 structure panel is 35% exact
  (template-collision, S-band atomic/compound AX1), shape-control 1.7%, structure-ood 1.9%;
  DG-2 held-out structure panels are 19.5% balanced, 17.6% right-nested, 2.7% deep-left.
- These numbers are **not** comparable to historical D-D3/D7.1 numbers: the model is a
  parameter-count-matched reconstruction, not the recovered historical checkpoint/source.
- No sealed test, single seed, public correlated panels, different diagnostics per corpus:
  no H1 claim. DG-2's advantage is descriptive and confounded across corpus changes.

## Runs

| Run | Condition | Data sha256 | Exact dev | TF dev |
|---|---|---|---:|---:|
| R052 | DG-1 (65,536 frozen rows) | `504620dd…1609c` | 159/512 = 31.1% | 0.8356 |
| R053 | DG-2 (65,536 frozen rows) | `1bffd16e…53b3` | 280/512 = 54.7% | 0.9569 |

Common protocol: RelD reconstruction (width 160, FF 320, 4 heads, 2+2 layers, full
adjacent-pair RoPE base 10000, post-LN, GELU, 22-symbol vocab = 19 corpus tokens + pad/BOS/UNK),
seed 42, a 1024-row sample from the 65,536-row pool at the same sampled index positions,
batch 32, AdamW 1e-3 / wd 0.01 / clip 1, 512 updates = 16 epochs on those 1024 rows,
4 threads float32 CPU. Only the corpus (and its panels) differs.

## Caveats that must travel with any citation

1. **Reconstruction, not recovery.** Historical RelD source, D3 `data.json` sha
   `0c47c94d…b1e`, token-id mapping, init and checkpoints were not recovered. The
   reconstruction matches published width/FF/head/layer counts and both published parameter
   totals (1,040,022 and 96,982), which is necessary but not sufficient to identify the
   historical architecture. Token ids, BOS convention and init are this run's own.
2. **1024 of 65,536 rows per condition** — the historical D3-scale data budget, not a test
   of 1M on the full 65K corpus. The sample covers all 8 rounds and all four tasks.
3. **Public correlated panels, no sealed set.** dev-512 and all diagnostics were available
   to the designer; they are not independent confirmation.
4. **Single seed, exploratory.** No multi-seed replication, no interval estimates.
5. **Corpus comparison is confounded.** DG-1 vs DG-2 differ in template tokens, structure
   balance, cross-task formula operands, cell ids and band mix, and the diagnostic panels
   differ. The paired design controls only architecture/seed/sample indices/budget.
6. **1M is an exploratory capacity-control exception** (D7.1 precedent), not a change to the
   <=50K programme ceiling.
7. DG-2 transfer variants and the DG-1 template adapter were **not** trained; the DG-1
   diagnostics (length-ood, shape-control, structure-ood, template-collision) have no
   DG-2 counterpart in this run.

## Results tables (final update 512)

R052 / DG-1:
| Panel | Exact | TF tokens | TF acc |
|---|---:|---:|---:|
| dev-512 | 159/512 | 10617/12706 | 0.8356 |
| length-ood | 31/180 | 7246/9282 | 0.7807 |
| shape-control | 10/600 | 19847/23032 | 0.8617 |
| structure-ood | 7/360 | 11632/13850 | 0.8399 |
| template-collision | 126/360 | 6123/6528 | 0.9380 |

R053 / DG-2:
| Panel | Exact | TF tokens | TF acc |
|---|---:|---:|---:|
| dev-512 | 280/512 | 11914/12450 | 0.9569 |
| ax1-balanced-heldout | 50/256 | 8503/8988 | 0.9460 |
| ax1-deep-left-heldout | 7/256 | 12831/13950 | 0.9198 |
| ax1-right-nested-heldout | 45/256 | 9178/9742 | 0.9421 |

Per-task dev exact: R052 COPY 124, REPEAT 14, CONCAT 5, AX1 16 (of 128 each);
R053 COPY 128, REPEAT 55, CONCAT 50, AX1 47 (of 128 each).

Controls: protocol oracle (symbolic, uses task marker + layout) is 100% on every panel,
so the ceiling is 100%; untrained seed-42 init is 0/512 dev exact on both conditions;
fit to the 1024 training rows at update 512 is 494/1024 (R052) and 602/1024 (R053) greedy exact.
Repeat runs reproduced the final checkpoints bit-identically (R052 sha256 `1cef8632…dc58`,
R053 `3437c79d…05ba`).

## Files

- `runs/R052/README.md` + `config.json` + `src/` + `artifacts/` + `SHA256SUMS` (DG-1)
- `runs/R053/README.md` + `config.json` + `src/` + `artifacts/` + `SHA256SUMS` (DG-2)
- `runs/R052..R053/artifacts/*.pt` — 8 full checkpoints each (model+optimizer, 12.6 MB),
  git-ignored and local only; all code, config, metadata, logs and per-row predictions are tracked.
- `data-growth/research/lead_audit_v1_local_run_2026-12-20.json` — local execution of the
  lead's independent DG-1 audit port (matches the lead's report: rows 65536, bad 0,
  renaming classes 39152, operand contents 66233, cross-task contents 5865, formulas 0).

## What was not done

- Historical D3 `data.json` / vocabulary / loader / model source / checkpoint: not recovered.
- T0/COPY/REPEAT/CONCAT/Y/X matched transfer variants, dose-matched blanking, sealed test: not built/run.
- DG-2 four transfer variants and DG-1 template adapter: not trained.
- Multi-seed or compute-matched comparisons: not run.

## Suggested next steps

1. Decide whether this reconstructed model is the accepted D for further E019 comparisons, or
   whether historical assets must be obtained first (lead audit: acceptance withheld pending them).
2. If accepted: multi-seed replication, a common evaluation panel for both corpora,
   then DG-2 variants (no-cross-task-formula, ax1-no-right-nesting, ax1-withhold-single,
   no-cross-task-sharing) at the same budget, and DG-1 template-adapter condition.
3. Seal a confirmation set before any claim of generalization.
