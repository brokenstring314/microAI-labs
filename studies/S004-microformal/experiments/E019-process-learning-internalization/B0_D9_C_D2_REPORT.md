# D9 C-D2 — fresh AX1-only (2026-12-06)
Following C-D1 (71a4bb8), fresh C100 seed42, identical initialization procedure, architecture 98,055 registered/76,719 active params, same original data and optimizer settings (AdamW .001 wd .01 clip1 batch32), only 256 AX1 train rows, deterministic CPU one thread. 512 updates, 64 subset epochs, 16,384 AX1 row exposures. No oracle at inference; final reloaded label-free predictions all match. Same data SHA256 as D1. Training 7.9975s, evaluation 2.5162s, elapsed including verification 10.9320s.
| Updates | AX1 train /256 | New content /64 |
|---:|---:|---:|
|64|0|0|
|128|104|29|
|256|244|59|
|384|256|64|
|512|256|64|

At 512 updates shape control 64/64, new structure 0/64, long and very-long AX1 0/64. Final subset epoch loss .00370661. Other tasks not trained: train COPY6/256, REPEAT/CONCAT zero, all three new-content zero. Original mixed C100 at 512 updates (epoch16) AX1 5/256, and even after 1536 updates remains 5/256. C-D1 from epoch48 with identical AX-only updates/exposures stayed 5/256. Thus original C architecture and parameter budget sufficient for fixed AX1 content learning; strong evidence of path dependence conditional on training distribution, but cannot isolate early task interference from optimizer state, unequal task exposure, or other factors. No structural OOD success or simultaneous multi-task acquisition shown. One seed public diagnostics only. Next C-D3 mixed loss reweighting, no need to presume architectural redesign.

Archive E019-D9-C-D2.zip SHA256 b5c1cc96a07b2dd087db067fad10d8d769bc453048b6043622de576d2e52e96f (4,800,636 bytes). ZIP integrity passed, source/data, five checkpoint/optimizer/RNG sets, histories, results, logs and SHA256SUMS. External attachment, not binary published. Reproduce in disposable extracted copy with sha256sum -c SHA256SUMS; python run_cd.py fresh_ax.
