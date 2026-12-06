# E019 D-D4.1 — frozen Q/K and rotary phase diagnosis
Owner approved frozen D-D4.1 only. No model training or changes to parameters/data. Source epoch32 positional and RoPE-X diagnostic ZIP outer SHA256 and both member manifests verified. Checkpoint c48226dfa5c599d6e07e52548ab969ddee92e64257f56de7ac40c5965b744cc2, data 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e. Deterministic PyTorch2.10.0+cpu one thread, 4 CPU-equivalent and 4 GiB. Replayed all1920 target-free predictions; reconstructed full logp matches original within1e-4 for all128 paired changed/control rows. Q/K patch 19200 local measurements, 11.680s incl replay, peak RSS350828 KiB. Final phase audit 6272 local measurements and 224 greedy intervention runs, 7.951s. No independent validation.
## Protocol
Use 32 matched X and 32 matched Y shape pairs (left IIabc versus right IaIbc, matched other operand). For L2 decoder cross attention, capture pre-rotation Q,K,V, post-rotation Q/K and pre-cross residual. Patch a single query at moved offsets1/2 (zero-based), keep all V and weights unchanged. Donor raw content uses matched semantic occurrence (swap offsets1/2 in source/target) and recipient physical rotation; donor_rot carries donor phase; donor_samepos uses physical indices, not semantic alignment. Phase-only q shifts by matched offset (+/-1), k exchanges rotation positions of the two moved source tokens, NOT the whole source. Shift signs follow actual offset for both rescue and reverse. Local output evaluated with correct prefix. All positions and donor correspondence evaluator-known; not a learned algorithm. Intervention off-distribution, no exclusive causal attribution.
## X1 first atom (L2-H2)
| Condition | Token correct /32 | Canonical argmax /32 | Mean correct-minus-competing attention logit | Output log P(atom)-log P(I) |
|---|---:|---:|---:|---:|
| baseline |3|1|-1.144|-3.404|
| donor Q raw |3|1|-1.32|-3.74|
| donor K raw |10|11|-.39|-1.44|
| donor Q/K raw |7|7|-.56|-1.90|
| Q phase only |3|0|-2.579|-4.758|
| K phase only |2|0|-3.644|-5.498|
| Q+K phase only |32|32|5.337|7.872|
| Q+K phase only band0 |32|32|5.340|7.793|
| Q+K phase only bands1–5 |3|0|-1.146|-3.381|
| donor Q/K rotated |32|32|6.05|7.97|
Band0 is first adjacent coordinate pair (1 rad/token, head dim12); any other single band yields3/32; leave-band0-out3/32, omit any other band32/32. Correct address mean score unchanged10.080279→10.080279; competitor following I11.224405→4.740627 under band0 intervention. Correct Q and K rotate by same amount, preserving their dot product; competing key receives opposite shift, decreasing its relative score. Thus this precise rescue suppresses the erroneous competitor rather than boosting the target itself. Physical-position donor K alone also32/32, but token alignment deliberately mismatched and not independent evidence of a K-content cause. Reverse on left control moved atom baseline32, Q phase4, K phase9, Q+K phase20; rescue is not symmetric or universal. Y right changed baseline32, Q phase4, K phase2, Q+K phase32: positional dependence also exists for successfully transferred Y; no claim that RoPE as a whole is defective.
## X2
Moved atom baseline4/32; H3 donor raw Q6, donor rotated Q31, Q phase alone31, with band0 alone24/band1 alone23; canonical argmax remains0/32 under H3 Q phase. Moved I baseline2/32; H3 donor rotated Q25, pure phase9, H1+H2+H3 donor rotated Q32 vs pure Q phase20. Suggests a different multihead computation; source readout or direct copying cannot be inferred from this phase rescue. At X1 correct target had preserved score; do not infer same mechanism at X2.
## Free-running phase-only
Predicted tokens fed back with incremental caches, native replay identical on all32 X-change rows. Evaluator selects known output positions, source positions and shift sign. No teacher tokens provided; nevertheless oracle-assisted and not autonomous. Intervention applied at X1 moved atom and/or X2 moved atom and I.
|Condition|X1 exact|X2 exact|Full AX1 exact|Y exact (all /32)|
|---|---:|---:|---:|---:|
|native|3|1|0|32|
|X1 H2 Q+K phase|32|1|1|32|
|X2 H3 Q phase|3|3|0|32|
|X2 H123 Q phase|3|11|2|32|
|both H2/H3|32|3|3|32|
|both H2/H123|32|12|12|32|
|both wrong-sign|10|0|0|32|
Thus targeted position-only changes suffice for X1, partly rescue X2, not entire mechanism. Earlier canonical one-hot L2 address intervention reached32/32 full; no contradiction because stronger intervention. Reason optimization chose role-dependent behavior remains unresolved. Recommend matched fresh site-specific rotary controls (cross-only vs self-only, or restrict high-frequency cross rotation), or separate data-role balance experiment with novel held-out shapes only upon owner approval. No training authorized here.
## Recovery
E019-D-D4-1-QK-phase-audit.zip SHA256 2b36a9afda00d42fad75d76862bd55d624d647dd92548dcf23e91b85c8ae756f, 1174733 bytes, ZIP test and all10 listed member hashes pass. Contains audit_qk.py, audit_phase.py, score_decomp.py, full local/paired/free-run results, logs and README. Requires epoch32 positional ZIP and prior RoPE-X diagnostic ZIP; extract into disposable directory, check manifests and run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python audit_qk.py; repeat audit_phase.py and score_decomp.py. Initial phase script timed out; partial log preserved, not final evidence. Final audit reduced frequency grid, used incremental self caches with native replay, corrected reverse-control phase sign and completed. Reported numbers from final verified audit. External attachment, binary not published to Git. Original weights unchanged.
