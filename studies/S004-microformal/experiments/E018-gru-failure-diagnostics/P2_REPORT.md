# E018 P2 — Frozen-state diagnostic, 2026-12-04

Completed P2 only. No neural weight updates, optimizer calls, architectural changes, or P3–P8. Original E017/E018 checkpoints and data unchanged. Closed-form ridge readouts and validation-selected scalar thresholds are diagnostic fits, not new neural training.

## Verification

E018 source archive SHA256 66302ae95e58fc49fc1c65da354073c6f2d7ecf2a1dd582ce835d50f37cd56e9. Nine checkpoints (42/43/44 × epoch12/32/64), SHA256 and tensor equality verified before/after. 18,900 trace pairs (2,100 source pairs ×9); all 45 split/checkpoint historical class counts and BCE reproduced within 1e-5, and instrumented logits matched ordinary forward. Not a comparison against individually archived historical predictions. CPU PyTorch 2.10.0, one thread. Main diagnostic execution 12.975 seconds; no speed comparison.

## Perturbation retention

Ratio = L2 distance between positive and one-token-negative states at final token divided by distance immediately after changed token. Pooled medians across seeds. This measures sensitivity, not semantic information percentage, and can exceed 1.

| Split | Epoch12 | Epoch32 | Epoch64 |
|---|---:|---:|---:|
| Train | .17979 | .37849 | .57976 |
| Test | .15335 | .32240 | .43338 |
| Deep | .03198 | .10654 | .16937 |
| Novel | .11069 | .25611 | .35913 |

At epoch64, deep lag 0–3 vs 64–127: median .6897 vs .0605; paired correctness 16.67% vs 4.84% (90/186 repeated seed observations). Correlation of lag and log10 retention: train -.432, test -.523, deep -.567, novel -.537. Cross-sectional lag bins confounded by formula size/schema.

## Matched relocation

821 held-out cases (val/test/deep/novel 162/210/217/232), 7,389 checkpoint evaluations. Same positive/pattern, same leaf replacement at the same relative offset in earliest vs latest occurrence of repeated slot; both negatives verified. Equal length, but surrounding tokens/states differ: input contrast, not isolated state intervention.

Epoch64 deep (651 comparisons): median early/late lag 65/8, final L2 .34293/.61706. Later error yields larger distance 420/651, larger signed correct margin 318/651. Correct pairs 62/651 early vs 60/651 late. Test (630 comparisons): lag 21/3, final L2 1.18319/1.54299, correct 132/630 vs 158/630. More visible difference does not guarantee correct classification.

## Head and decodability

Strict positive-score > negative-score, not threshold paired accuracy:
| Split | Epoch12 | Epoch32 | Epoch64 |
|---|---:|---:|---:|
| Train |63.69%|78.44%|89.25%|
| Test |60.14%|65.28%|63.33%|
| Deep |51.53%|58.06%|57.50%|
| Novel |56.11%|57.22%|55.42%|

Post-hoc one global threshold per checkpoint chosen on validation, unchanged on held-out tests: at epoch64 test 163→165/720, deep 77→74/720, novel 94→94/720. Cannot fix misranking by threshold alone.

Closed-form standardized ridge (alpha=1) on concatenated frozen pattern/formula final state (64 features); original train labels only, no tuning. Epoch64 means across seeds:

| Target | Test | Deep | Novel |
|---|---:|---:|---:|
| First leaf identity (5-way) |36.67%|24.93%|34.65%|
| Last leaf identity (5-way) |97.22%|92.92%|96.53%|
| log(1+length) R² |.607|-.862|.314|
| log(1+root-left length) R² |.657|-.175|.081|
| Match binary |57.50%|52.08%|51.81%|
| Match paired |22.92%|10.83%|13.19%|

Recent token identity is more linearly decodable; coarse structure generalizes poorly. Linear diagnostic readout does not rescue matching. Negative R² worse than target-test-mean squared error; does not establish absence of nonlinear information. Token-summary baseline and per-seed tables in archive.

## Interpretation

Temporal attenuation exists; training improves perturbation retention but not held-out rule-consistent interpretation. Not sufficient evidence that memory loss alone explains failure; does not distinguish capacity, data, supervision, or pattern conditioning conclusively. Repeated public splits and reused pairs, not sealed evaluation. Next predeclared P3 objective comparison should control architecture, training data and update budget; P4 later tests pattern conditioning. No P3+ executed.

## Artifact

External archive microformal_E018_P2_diagnostics.zip, 2,995,432 bytes, SHA256 28eb880113af9325364e23708b814180064125b421f713dacd799ede877ba860. Summary JSON SHA256 cd359a1c6cafecee3c87baa251123e2c64fc665ec98355a2a1523ef912d69dd1. ZIP and member digests verified. Includes protocol, source, per-pair and relocation records, checkpoint statistics, summary and logs. Full per-token traces reproducible but not stored. Extract alongside previous P0/P1 bundle, run diagnose.py then summarize.py. External archive not uploaded to GitHub. No new R IDs assigned. Original P0/P1 report immutable.
