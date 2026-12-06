# D13 — F-Path100 frozen boundary/address diagnostics (2026-12-06)

Owner approved frozen investigation only. Verified D12 ZIP SHA256 b621b99174a001b7fe195787e0bffc1606d0068e13cc583c089b03fc720459c5 and internal SHA256SUMS. AMD EPYC 9V74, PyTorch 2.10.0+cpu, one thread. Original ep16 and ep32 weights, 93,497 params; all 1920 target-free predictions reproduced per checkpoint. No training, no weights modified. Single public seed42, not H1 or independent confirmation.

## Conditional path audit
Follow reference number of right-CONS steps, overriding early stop; left leaves still use original greedy decisions. At true boundary inspect normal greedy decision and best copy candidate. Final oracle-X condition forces the final subtree only, not earlier leaves. All use evaluator-known boundaries, not valid autonomous inference. Exact iff prefix and suffix both correct.

| Epoch/panel | Prefix exact /64 | Greedy final X at true boundary | Best copy X | Force continuation only exact | Force boundary + copy exact | Force boundary + X exact |
|---|---:|---:|---:|---:|---:|---:|
|16 long REPEAT|0|22|22|0|0|0|
|32 long REPEAT|0|34|34|0|0|0|
|16 long CONCAT|0|0|0|0|0|0|
|32 long CONCAT|0|37|37|0|0|0|
|16/32 very-long REPEAT or CONCAT (each)|0|0|0|0|0|0|

CONCAT here XYX. Both epochs all 64+64 long/very-long REPEAT first non-CONS depth5; CONCAT depth10. Short REPEAT prefix/final exact 64/64 at both epochs; short CONCAT prefix 34→64, final copy 64→64. Ep32 long REPEAT character position accuracy: 64/64,64/64,64/64,64/64,62/64,10/64,8/53,5/42,2/30,3/15. Example adajig forced prefix adajii, final copy adajig. Correcting termination alone fails.

## Mechanism
Root controller computed before positional residual is added to memory; only four bottom-up rounds. Right-CONS recurrence consumes previous state, fixed CONS label embedding and branch embedding, not attention context, selected address or sibling output. Matched REPEAT inputs abcda, abcdab, abcdabc, abcdabcd, abcdabcde, abcdabcdef, abcdabcdefghij, abcdabcdefghijabcd have bit-identical root vector within each checkpoint (max abs difference 0). Same conditional states/queries at same depth; attention contexts and output probabilities can still differ across memories. No claim that all length information is absent from model.

Ep32 long REPEAT mean P(CONS) depth4 .99705, depth5 .00303 (ep16 .9797/.0105); CONCAT depth9 .9721, depth10 .0009. Actual X NIL attention negligible. Short lengths 2–5 do stop correctly; outside training support fixed-depth shortcut. Ep32 long REPEAT position6 61/64 copy X position5 and 3/64 position6; position7 46/53 and position8 42/42 copy X position5. Very-long position5 copies X positions5/11/17 in 26/18/20 cases, not proof of periodic aliasing alone.

Additional oracle context-only intervention replaces attention context at gate/output head with true X suffix node at current depth (NIL at end), does not change pointer distribution or state. On long REPEAT depth5 (all still have chars), mean P(CONS) .00303→.00655, still low; true boundary .00007→.00004. This oracle intervention insufficient and possibly off-distribution, does not rule out retraining. Coupled leaf addressing, controller/boundary and final subtree selection limitations, not simply stop failure or proof of capacity impossibility.

## Next proposals (not authorized)
Generic read-context/pointer feedback to recursive controller, separate relative/local address control, same interface/data and <100K weights; then consider variable-length curriculum, preserve independent lengths. Equal updates and CPU budget; no host repeat/concat or oracle boundary in real inference. Preserve earlier checkpoints; no additional training approved.

## Assets
E019-D13-FPath100-boundary-diagnostic.zip (1,156,808 bytes) SHA256 2fee409d188cc0fb2992a4f584e397e84444b31272cd54e9c54afaf6d16b5e54. ZIP integrity and internal SHA256SUMS passed. Contains diagnose_boundary.py, inspect_addresses.py, summary.json, traces.json, address_summary.json, address_traces.json and logs. Requires verified D12; extract separately, sha256sum -c SHA256SUMS, run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python diagnose_boundary.py /path/to/extracted/D12 and python inspect_addresses.py /path/to/extracted/D12. External attachment, not binary-published. No changes to C or other arms.
