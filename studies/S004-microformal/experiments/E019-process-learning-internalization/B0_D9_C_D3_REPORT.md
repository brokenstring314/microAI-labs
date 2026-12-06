# D9 C-D3 — mixed-task loss weighting (2026-12-06)
Following C-D1 (71a4bb8) and C-D2 (b5e3638), normalized sample-weighted row NLL with AX1 weight4, all other tasks weight1. Same C100 98,055 registered/76,719 active params, seed42, original 1024 rows, original data SHA256, batch32, AdamW .001 wd .01 clip1, deterministic CPU single thread. Resume arm starts original epoch48 weights/optimizer/RNG, 512 added updates; matched D1 mixed control. Fresh weighted arm from original initialization procedure, 1536 updates/48 epochs, matched original historical C100 updates and row exposure (12288 per task). Weight chosen as exploratory control, not optimal claim; one seed and public panels.

| Arm | Train COPY/REPEAT/CONCAT/AX1 /256 | New content /64 | New shape | Long AX1 | Training seconds |
|---|---|---|---:|---:|---:|
| Original C48 |256/256/256/5|64/64/64/0|0|0| historical |
| Resume weighted +512 |256/256/256/5|64/64/64/0|0|0|8.169|
| Fresh weighted 512 |256/251/230/256|64/61/52/64|0|0|8.160|
| Fresh weighted 1536 |256/256/256/256|64/64/58/64|0|0|24.641|

Fresh weighted AX1 train scores at steps64/128/256/384/512/768/1024/1280/1536: 0/6/206/236/256/256/256/256/256. New content AX1 0/1/50/55/64/64/64/64/64. Final long COPY27/64; other long and very-long zero; shape control64/64. No structural OOD breakthrough. Last weighted loss .00289357. Resume weighted remained AX1 5/256 and 0/64 at all sampled checkpoints. Fresh 48 epochs training and final checkpoint save completed; original execution call timed out after final counts logged, before final verification/result write. Reloaded saved epoch48 weights, optimizer/RNG; all 1920 regenerated counts matched logged counts and two independent checkpoint loads agreed on label-free full predictions. No added updates. Original in-memory per-case predictions and complete wall/eval timing unavailable; regenerated details explicitly marked; training elapsed retained from history. Resume weighted reload matched its original full predictions.

## Mechanism comparison (frozen, teacher forcing)
AX1 training mean per-row NLL original .50135, fresh single-task .003609, fresh weighted .000702. Mean right/global movement weights by role:
| Role | Original right/global | Fresh AX-only right/global | Fresh weighted right/global |
|---|---|---|---|
| X1 |.83351/.08355|.00111/.99870|.00014/.99985|
| I2 |.76967/.23033|.00072/.99883|.00004/.99996|
| Y |.99756/.00244|.00261/.99731|.00046/.99951|
| X2 |.66896/.33104|.00206/.99779|.00079/.99917|

I1 first-step attention is global regardless of movement gate. Correct I outputs need not copy canonical template address (emission and identical tokens). Successful AX1 solutions strongly favor global attention rather than using repeated relative movement; this supports path-dependent strategy selection and earlier boundary failure diagnosis, not a causal claim about all tasks. No architectural change required to fit current four tasks; C-D4–D6 deferred for now because initial diagnostic objective achieved. Weighting fixed-content success does not resolve structure/length extrapolation or prove absence of architecture bias. Keep original C100 baseline, new branch a distinct exploratory candidate; no blanket replacement or formal H1 claim. Next proposed: multi-seed fresh weighted/unweighted controls, role/gate comparison on all tasks, fresh OOD diagnostics, then bounded ablations if needed. Do not automatically scale or reopen H/I.

Archive E019-D9-C-D3.zip SHA256 bd90c0db536834a4492b1a3d7d96e5154b3871248481899e4dd5112d0a30d540 (15,339,864 bytes); internal checksums and ZIP integrity verified. Contains base and fresh AX-only checkpoints, source/data, 5 resume-weighted and 9 fresh-weighted checkpoints with optimizer/RNG, history/logs, regenerated final full predictions, verify_cd3.py, compare_gate.py and JSON/log. External attachment, not binary published. Extract disposable copy; sha256sum -c SHA256SUMS; python run_cd.py resume_weighted; python run_cd3.py fresh_weighted; python verify_cd3.py (separate reload after timeout if needed); python compare_gate.py. No changes to D/E/F/G or original C weights.
