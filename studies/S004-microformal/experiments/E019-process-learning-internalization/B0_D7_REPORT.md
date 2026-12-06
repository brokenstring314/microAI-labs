# E019-B0-D7 — E/G/H/I capacity controls, epoch 32 (2026-12-06)

All four remaining families expanded to strictly fewer than 100,000 trainable parameters, trained from scratch through 32 epochs (1024 updates). Original 1024-row D3 data exactly regenerated; seed42, batch32, AdamW .001, wd .01, clip1, deterministic PyTorch 2.10.0+cpu, one thread per arm, up to four concurrent jobs. Same training objectives; no symbolic inference repair. E width32→72, embedding24→54, stack slots16→36 (depth8 retained); G width32→72 (four graph rounds); H channels16→56 (three rows, sixteen convolution iterations); I state count/width32→76, embedding24→57, transition inner64→152. H is a gated convolutional canvas prototype, not faithful Neural GPU reproduction. All final checkpoint reloads reproduced full-panel predictions with target removed.

| Arm | Params | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content COPY/REPEAT/CONCAT/AX1 (/64) | New shape AX1 (/64) | Long COPY/REPEAT/CONCAT/AX1 (/64) | Epoch32 loss | Seconds incl verification |
|---|---:|---|---|---:|---|---:|---:|
| E100 | 92078 | 256/256/256/256 | 64/64/64/64 | 6 | 3/0/0/0 | .0066483 | 68.35 |
| G100 | 94055 | 256/253/227/256 | 60/41/10/61 | 0 | 13/4/0/0 | .0326597 | 41.18 |
| H100 | 87494 | 5/3/0/0 | 0/0/0/0 | 0 | 0/0/0/0 | 1.5668166 | 390.59 |
| I100 | 91113 | 122/0/0/0 | 32/0/0/0 | 0 | 0/0/0/0 | 1.1113265 | 71.34 |

Same-epoch comparison to D5 small arms: new content E 64/63/15/29→64/64/64/64; G 53/17/4/43→60/41/10/61; H 0/0/0/0→0/0/0/0; I 9/0/0/0→32/0/0/0. E new structure 0→6 (X-change 6/32, Y-change 0/32); others zero. E reached all 256 new-content examples at ep24 through ep32. G very-long COPY 3/64; all other very-long scores zero. H loss still decreasing, poor training fit. Do not permanently eliminate H/I. E demonstrated held-out content task learning, not systematic structure or length extrapolation. F100 remains uniquely successful on current shape contrast and uses distinct host tree primitives. Single seed, public diagnostics repeatedly consulted, different interfaces, no independent sealed test or H1 claim.

## Compute resources

Observed Intel Xeon Platinum 8573C, four CPU-equivalent quota, 4 GiB limit; cgroup peak 1,953,628,160 bytes across sandbox lifetime, not isolated arm. H100 took 390.59s versus G100 41.18s (~9.5x), despite fewer parameters. Wall time includes evaluation/verification and concurrent contention, not isolated training FLOPs. H repeats convolution state updates sixteen times per forward; parameter count does not measure compute. Future comparisons should record actual training time, evaluation time, CPU time, peak memory and update/operation counts; compare equal-update AND equal-compute budgets where feasible. Keep H's learning curve and checkpoints; optimization diagnosis before further costly scaling. No new training configuration authorized by this observation.

## Archive registry

E019-B0-D7-EGHI100-epoch32.zip, SHA256 e0f479f9d7b1be2a83f100628bb5230b68e210dace86a2aa3e1b6f7671c87417. External conversation attachment, not binary published in git. Data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e. Contains source, data, 36 checkpoints (epochs 1/4/8/12/16/20/24/28/32), optimizer/RNG, logs, histories, predictions, summary, SHA256SUMS. Extract into disposable copy, verify hashes. Reproduce: OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python d7.py E100 (repeat G100/H100/I100); --resume N restores saved checkpoint/history (not exercised here); python summarize.py regenerates matched comparison. bench_h.py is separate runtime benchmark.
