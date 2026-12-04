# E016 — completed Hilbert transfer pilot

## Protocol
Locally frozen before execution: protocol.json SHA256 e67f50a8a32a67a6acb9319a6617a8c60bc8cef5c7dfba7f16821b23cfe23a03; pilot.py SHA256 9b18b0fc435f11acd7a5787797e30e0bb131ab8a9dde0b05229e4385155c85f3; data.json SHA256 f8b4f255c1ac8dd70ab11d511875f6254d078638aa7dd08939900aa0c30bccb2. Historical B archive SHA256 14a2d3c923cd09b65e7e7ec2dea6be65aa04e163b7ffa1220d9a66ebad947d0a. No pre-execution Git source commit; immutable local artifacts included in external ZIP. GRU transfer tensor equality, frozen core equality, matched freshly initialized interfaces, and final resume/checkpoint equality verified.

128/24/32/32 paired ledgers (train/validation/test/deeper OOD); 432 goals, 384 training decision states (256 initial, 128 teacher continuations). Split by alpha-normalized goal shape hash, with zero cross-split goal classes, initial unordered ledgers or teacher contexts under the specified audits. Independent checks: 1,296 axiom instances, 27,648 truth assignments, 28,944 MP operations, 432 optimal first-action sets. No sealed test or overlap audit against earlier public benchmarks.

All arms serialize axiom schemas, goal, then ledger; candidate tokens encode the MP instruction and two premise addresses. B residual gain 0.5 after each address token, not MP/END. Shared 24-token vocabulary size, new symbol meanings. 12 runs x 12 epochs, 288 optimizer updates and 185,856 candidate scores per run; total 3,456 updates, 2,230,272 scores, 20,289,024 unpadded token positions, 199.924 summed per-run seconds (not elapsed or FLOP-matched compute). PyTorch 2.10.0 CPU, one thread/run, four concurrent processes.

## Results (three seeds summed)
| Arm | Test first /192 | Test legal /192 | Test full proof /192 | OOD first /192 | OOD legal /192 | OOD full proof /192 |
|---|---:|---:|---:|---:|---:|---:|
| H-A |10|20|7|13|26|10|
| H-B |11|22|8|11|22|6|
| H-BT |8|16|4|6|12|4|
| H-BF |4|8|1|6|12|3|

All arms 0/96 test pairs and 0/96 OOD pairs both optimal; all paired proof success zero. No positive weight transfer. Uniform random expected first 1.7778/64 and proof 0.9070/64; first legal 32/64 and 16/64; legal edit-distance greedy 64/64 test, 61/64 OOD, 32/32 and 29/32 paired. Symbolic baselines use explicit successor computation, not the same action interface or compute. Tasks do not establish difficult planning.

## Post hoc diagnostic
Across 384 test and 384 OOD paired comparisons (12 trained models x 32 pairs), goal switching never changes argmax. Mean L2 delta between hidden states immediately after goal versus final context, test (three seeds, 32 pairs each):
| Arm | After goal | Final |
|---|---:|---:|
| H-A |1.95889|3.76166e-5|
| H-B |1.74775|2.43139e-6|
| H-BT |2.14526|3.34400e-7|
| H-BF |2.36054|2.00220e-7|

This is consistent with attenuation of goal information over the shared ledger suffix. B reinjects the already compressed context, not the initial goal. Not a causal intervention; no retraining with late goal or separate state was executed. Failure is specific to the current encoding, task and budget, not universal proof that B cannot transfer or that the underlying original B model has lost Peano competence. Need retain original weights and separately evaluate goal conditioning, premise lookup and actual planning.

## Artifact status
External verified archive microformal_E016_hilbert_pilot.zip, SHA256 6d34a7a029a425c9eca122b19d5baacf94087d9a7695f434954eedc33a6d0256. Includes source, config, data, per-run logs and metrics, checkpoints, resume states, symbolic audit and hidden-state traces. GitHub contains documentation only; no claim that binaries or source are uploaded here. Full individual run records are named HA/HB/HBT/HBF_42/43/44 in the archive. No new R IDs allocated in this pilot. No modification to B005/B006 or prior runs.
