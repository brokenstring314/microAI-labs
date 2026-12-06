# E019 B0-D6 — A/B/C near-100K, epoch48 (2026-12-06)

Owner explicitly changed the exploratory model ceiling to strictly fewer than 100,000 trainable parameters. Historical <=50K models and protocols remain intact. No implication that H1 native acceptance or independent seal is complete.

Width-only D3 family: embedding 24→42, hidden 48→84; attention scaling follows width. Total/active parameters A100 97,546/76,210, B100 97,715/76,379, C100 98,055/76,719 (21,336 unused MP parameters each). Data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e, regenerated data exactly equal to original 1,024 rows. Seed42, batch32, AdamW lr .001 wd .01 clip1, PyTorch 2.10.0+cpu, deterministic algorithms, one thread/arm, at most three concurrent. Each 48 epochs/1536 updates. A/C fresh, B restored original D5 epoch32 checkpoint with optimizer and both RNG states; all restored predictions identical. C interrupted after epoch39, restored complete epoch36 state, replayed 37–39 with bit-identical losses and completed 48; no double-counted epochs. All final checkpoints reloaded and predictions reproduced with target fields removed.

| Arm | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content COPY/REPEAT/CONCAT/AX1 (/64) | New shape /64 | Shape control /64 | Long COPY/REPEAT/CONCAT/AX1 (/64) | Loss ep48 |
|---|---|---|---:|---:|---|---:|
| A100 | 256/256/256/256 | 63/44/23/57 | 4 | 52 | 5/2/0/0 | 0.001810 |
| B100 | 256/256/256/256 | 64/64/57/64 | 4 | 64 | 20/2/0/0 | 0.002969 |
| C100 | 256/256/256/5 | 64/64/64/0 | 0 | 0 | 34/4/0/0 | 0.133083 |

All very-long tasks 0/64 at ep48. Matched epoch32 A100 AX1 new content 56/64 vs small A 41/64; C100 CONCAT 54/64 vs small C 32/64. B100 new shape 9/64 ep28 → 7 ep32 → 4 ep48 despite perfect train fit. C100 long COPY 63/64 ep8 → 34/64 ep48; very-long COPY 8/64 ep12 → 0/64 ep48. C100 train AX1 5/256 at epochs16,32,48. Equal updates, unequal FLOPs, one seed, fixed public diagnostic; do not infer impossibility or pure capacity causality. F100 historical ep32 new shape 64/64 used different tree primitives, not a matched neural interface. No new tasks or formal proof training.

## External archive

E019-B0-D6-ABC100-epoch48.zip, 37,000,170 bytes, SHA256 4c7cbe23e65f8c1f539b166b8b0132bcf925879466145f5a59d3b47668b8b8f6. ZIP integrity and internal SHA256SUMS checked. Includes d6.py, exact original d3.py/original_model.py, data, all 39 checkpoints (ep1 and every fourth epoch), optimizers, RNG, logs, histories, per-case predictions, summary. Binary archive still external conversation attachment, not published in git. Extract into disposable copy and check SHA256SUMS. Fresh A/C: python d6.py A or C. B continuation: copy B100-epoch32-original-history.json to B100-history.json and B100-epoch32-original-result.json to B100-result.json, then python d6.py B. C resume after interruption: copy C100-first-segment-history.json to C100-history.json, python d6.py C --resume36.

Next not executed: investigate C per-task loss, emission vs copy and relative-address behavior; compare structure generalization with F100 while acknowledging external interfaces; evaluate broadened shape/template distribution separately. No permanent architecture eliminations. All three stop at epoch48.
