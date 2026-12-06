# E-D1–D3 — addressing, stack depth, and relative pointer (2026-12-06)

Owner approved the three-stage E study after frozen E100 diagnosis (f496d8c). Original E100 epoch48 unchanged. Bounded fresh 16-epoch controls, not a replacement or H1 result. All experiments single seed42 on repeatedly inspected public diagnostic panels.

## D1: frozen role/position trace
Restored exact E100 epoch48 from Library D8 ZIP SHA256 754421dcb8438564f2741258d030f00eee80feeef066e4d75d31a5be53f8287b; all internal hashes pass. Prior frozen diagnosis ZIP hash cf07c11b82ce30a5c5f647a2c4a898690b5f334b3cb1986d286e9cdad9a25bbc and member hashes pass. Teacher forcing used ONLY for diagnostic, reference positions computed offline, never supplied as inputs. Correct address defined as attention argmax at canonical source occurrence, not output correctness or proof of causal necessity; repeated tokens may permit alternative addresses. Per-step full traces retained.

| Task/role | Short new-content address correct | Long address correct |
|---|---:|---:|
| COPY X1 |236/236|500/527|
| REPEAT X1 |240/240|514/524|
| REPEAT X2 |240/240|179/524|
| CONCAT X1 |237/237|430/510|
| CONCAT Y |231/231|46/517|
| CONCAT X2 |237/237|75/510|
| AX1 X1 |190/190|306/536|
| AX1 Y |198/198|151/582|
| AX1 X2 |190/190|93/536|

Long COPY true EOS correct 2/64, mean EOS probability .025. Long REPEAT first X token correct515/524 vs second192/524, premature predicted EOS on61/64 reference trajectories; long CONCAT Y95/517 and X2 16/510 token correct, premature EOS64/64. AX1 new shape X1 address247/260, Y178/252, X2 164/260, vs matched control all exact. These show coupled addressing/phase transitions/termination failures, not merely autoregressive accumulation or stack capacity. Correctly produced I tokens need not copy reference template positions.

## D2 and D3
E1 depth1 vs E8 depth8, identical architecture/92078 registered trainable params and original shared initialization. ERel depth8 plus learned 72→4 movement gate (292 parameters), previous soft address state; mixture of global content attention, stay, left and right, mask and normalize; first step global. No task-specific boundary, answer, repeat/concat operation or oracle input. All original 1024 training rows regenerated identically, data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e; seed42, batch32, AdamW lr .001 wd .01 clip1; deterministic single-thread CPU. Same shuffle/512 updates, unequal compute. E1/E8 parallel separate processes, ERel after both. Verified shared initialization tensors equal across all three candidates and historical architecture, E8 initial ten steps exactly match original implementation. Current machine AMD EPYC 9V74, 4 CPU-equivalent, 4GiB, Python3.13.5. E8 fresh run differs from historical D7 epoch16 counts; no claim of bitwise reproduction of historical training. All 1920 final predictions reproduced on reloaded checkpoints without targets.

| Arm | Params | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content (/64) | New structure AX1 | Long COPY/REPEAT/CONCAT/AX1 | Train s | Wall s |
|---|---:|---|---|---:|---|---:|---:|
| E1 |92078|256/256/129/238|64/64/21/57|1|6/0/0/0|14.038|18.580|
| E8 |92078|256/256/134/246|64/64/23/62|0|5/0/0/0|14.449|19.011|
| ERel |92370|256/256/121/164|64/64/22/44|49|10/0/0/1|16.503|20.913|

All very-long scores zero. Shape-control AX1 E1/E8/ERel 52/57/55. D2 suggests similar learning at tested budget and is consistent with previous frozen shallow-depth sufficiency; both incomplete fit, cannot prove depth unnecessary in training or other tasks. ERel sampled new shape ep1/4/8/12/16 = 0/0/12/0/49; long COPY 8/34/18/10/10, REPEAT 0/0/9/14/0, AX1 0/0/0/6/1. ERel structure improvement accompanies worse AX1 short fit, no stable length breakthrough. Earlier checkpoint preservation critical. Possible learned strategy change, not confirmed mechanism. Timing is measured for these runs with evaluation and reload included in wall; concurrency prevents interpreting small runtime differences as isolated hardware benchmarks.

## Recovery
E019-E-D1-D3-epoch16.zip SHA256 7ba05384477033b34c704c4870ed95d10f4fba696398ca879a3797fcb5bd6f2f. External attachment, not binary-published in Git. ZIP test and member SHA256SUMS pass. Contains e_d1.py, e_d1-summary.json, e_d1-traces.json, e_d1.log, e_train.py, archived model source/data, all 15 checkpoints (ep1/4/8/12/16 each) with model/optimizer/RNG, logs/history/full prediction results. Extract in disposable directory, sha256sum -c SHA256SUMS. D1: OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python e_d1.py /path/to/extracted/D8-E100. D2/D3: OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python e_train.py E1 (repeat E8 and ERel), in disposable copy; default fresh 16 epochs, NOT a resume script. Do not overwrite archived checkpoints. Next proposed: matched 16→32 exact continuation of all three with full state restoration, plus frozen movement-gate/role/termination comparison across ERel checkpoints; replicate seeds and fresh length/shape diagnostics before generalization claims. No further training authorized, original E100 remains main arm.
