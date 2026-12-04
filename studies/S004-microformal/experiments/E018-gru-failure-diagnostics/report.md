# E018 — P0/P1 results, stop at epoch 64

Completed as requested. All training stopped. No P2–P8, no epoch128, no changes to architecture, loss, learning rate or data in continuation, no historical B changes. CPU PyTorch 2.10.0, one thread/process, three concurrent seeds. Source E017 archive verified SHA256 61688fa7eb5622041c6c9662e7f05bf63d72e7f8f5400f88a6a395a14ffcd9bd; original data/source/config hashes verified.

## P0 finite-subset fit

Nested subsets 16/64/256 from original train, fixed shuffle 20261204. Original seed-specific initial Global weights, fresh AdamW .003 wd0, BCE, clip1, batch64 pairs, cap512 updates; strict fit means all pairs correct and eval BCE <= .05 at predetermined checkpoints. In-sample only.

| Pairs | Seed | Updates | Both correct | Eval BCE |
|---:|---:|---:|---:|---:|
|16|42|256|16/16|.002398|
|16|43|128|16/16|.002347|
|16|44|128|16/16|.001606|
|64|42|256|64/64|.001609|
|64|43|128|64/64|.009333|
|64|44|256|64/64|.001178|
|256|42|512|238/256|.105555|
|256|43|512|244/256|.073954|
|256|44|512|254/256|.024975|

All seeds pass strict criterion at 16/64; none at 256. Aggregate 736/768 paired evaluations at 256. Demonstrates small finite-subset fitting, not general rule learning.

## P1 original GRU continuation

Original 6017 params, unchanged E017 dataset/tokenization/model, restore epoch12 weights, AdamW and Python/Torch RNG. Advance shared Python RNG by the original local-branch sampling calls before each global shuffle, without training the independent local branch. Original epoch12 classifications reproduced exactly on every split/seed. 19 updates/epoch; 988 new updates per seed, 1216 cumulative at 64. Save 32/64 model/optimizer/RNG; verified epoch permutation and optimizer step counts.

| Split | Epoch12 both | Epoch32 both | Epoch64 both | Eval BCE12 | Eval BCE32 | Eval BCE64 |
|---|---:|---:|---:|---:|---:|---:|
|train|537/3600|1383/3600|2359/3600|.678731|.563272|.355794|
|val|67/540|140/540|154/540|.688397|.652527|.974467|
|test|90/720|165/720|163/720|.687230|.675232|1.025707|
|deep|23/720|68/720|77/720|.701271|.847815|1.200881|
|novel|58/720|82/720|94/720|.697447|.847828|1.412589|

Epoch64 per-seed paired results (42/43/44): train 834/774/751 of1200; val45/49/60 of180; test50/54/59 of240; deep15/32/30 of240; novel28/33/33 of240. Aggregate binary accuracy train .819306, val .612963, test .581250, deep .526389, novel .519444.

|Epoch|Mean online train BCE|Mean validation BCE|
|---:|---:|---:|
|12|.681773|.688397|
|16|.669573|.677859|
|24|.619854|.667261|
|32|.575965|.652527|
|40|.527824|.691438|
|48|.465439|.769277|
|56|.424096|.846522|
|64|.371915|.974467|

Online training mini-batch loss and fixed checkpoint eval BCE are distinct statistics. P0: 2688 new updates across nine fresh fits. P1: 2964 new updates across three continuations. Sum per-run seconds 60.033 and 93.847 respectively, not wall clock. Training budget clearly contributed to epoch12 underfitting; further training improves fitting but not systematic matching. Training/validation loss divergence after32, ordinary pair score stalls/slightly falls 165->163, OOD binary accuracy near chance. Evidence of a generalization gap with incomplete training fit, not proof of GRU impossibility or a diagnosed hidden-state mechanism. One subset draw; same examples across seeds; repeated public evaluation, no sealed holdout. No P2+.

## Artifacts

External conversation archive microformal_E018_gru_P0_P1_epoch64.zip, 2523205 bytes, SHA256 66302ae95e58fc49fc1c65da354073c6f2d7ecf2a1dd582ce835d50f37cd56e9. ZIP and included digests checked. Contains original E017 archive and extracted inputs, run.py (SHA256 dbd7ef9fd85ea112c92829644672f8f00a080fa41fdcfcaec0b8ce6551889d5f), protocol.json (fc9460ec32712cc159a8a08640d99cc48a7f6816e5481b1ab725faddeee36480), nine P0 checkpoints, six P1 checkpoints, metrics/curves, orders, logs, report and manifests. No new R IDs assigned. Binary/source bundle is external, not uploaded to GitHub. Reproduce from extracted archive in disposable copy via run.py p0 SEED then run.py p1 SEED, clearing prior output directories only in that copy. All training stopped.
