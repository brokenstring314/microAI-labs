# D9 — C100 frozen pointer diagnostics (2026-12-06)

Owner requested diagnosis of C before further training. Source: exact D6 archive SHA256 4c7cbe23e65f8c1f539b166b8b0132bcf925879466145f5a59d3b47668b8b8f6, internal SHA256SUMS verified. CPU AMD EPYC 9V74, PyTorch 2.10.0+cpu, one thread. All 1,920 original C100 epoch48 predictions reproduced with target removed. No optimizer steps, checkpoint modifications, or architecture changes. Single seed, public diagnostic; not H1.

## Mechanism
C adds 340 parameters (Linear(84,4)) to B; four-way softmax mixes global attention, previous attention, left shift, right shift; mask and renormalization applied. First step is global only. Decoder GRU reads previous output token, not previous context or pointer directly (also true of B). C learned COPY/REPEAT/CONCAT 256/256 train and 64/64 new content, but AX1 5/256 train, 0/64 new content. Per-row teacher-forced AX1 NLL at epochs 4/8/16/32/48: .9611/.6801/.5638/.5291/.5014; final COPY .00052, REPEAT .00152, CONCAT .02580; B48 AX1 .0028. Thus gradual loss reduction but no exact improvement; teacher forcing alone does not rescue C.

AX1 roles (epoch48, teacher-forced train; first I, first X, second I, Y, second X, EOS): token accuracy 77.0%, 77.7%, 33.2%, 60.2%, 100%, 100%; mean right weights first X .83351, second I .76967, Y .99756, second X .66896; Y global .00244. Copy/generate gate strongly favors copy for non-EOS, but B also copies, so generation suppression is not sufficient explanation. C uses global mode on CONCAT Y and second X (mean .99751/.99810); no hard prohibition of jumps. First-step pointer may select I in X instead of template I; identical emitted tokens conceal distinct internal addresses.

Trace: X=Ibd, Y=Iab, target IIbdIIabIbd. In correct-prefix diagnostic pointer top positions (zero-based) 8,8,9,10,11,12,13,14,8,9,10,...; source positions 11=SEP,12=y,13=I. At second I emitted SEP, then y instead of I; eventually correctly returns to X. REPEAT X=cda: first copy pointer 5,6,7; at repeat boundary global weight .000104 but local right exits input; pre-normalization mass .0001042, so global dominates after renormalization and pointer returns to 5. This is a concrete boundary-dependent shortcut, not evidence every REPEAT case uses it.

## Frozen causal interventions
Teacher-forced and free-running over evaluator-known target length, checking every token INCLUDING EOS. Boundary and oracle schedules use reference output roles/lengths, not a valid autonomous inference interface. Oracle boundary resets attention to one-hot canonical source index at role start: template I1 index1, I2 index3, X/Y operand starts. No weights changed; no output repair; partial interventions may disrupt existing strategy. Normal generation separately verified with standard 80-token cap, target removed.

| Intervention | Train exact /256 | New content /64 |
|---|---:|---:|
| normal | 5 | 0 |
| global only | 0 | 0 |
| global only on role boundaries | 0 | 0 |
| oracle Y start only | 58 | 13 |
| oracle I2 and Y starts | 141 | 37 |
| oracle I1/X1/I2/Y starts | 256 | 64 |
| oracle all role starts | 256 | 64 |
| oracle every non-EOS token address | 256 | 64 |

Teacher-forced mean row NLL .5014 normal -> .0018 oracle boundaries train; new .5173 -> .0018. This supports boundary/address selection as an important causal bottleneck in frozen checkpoint, not a proof of autonomous AX1 or a universal architecture defect. Removing movement at inference alone cannot rescue learned global address distribution. Single-role interventions sometimes worsen loss: interacting trajectories.

Gradients computed on per-task entire train groups, no step. At C48 AX1 L2 move .031678, query .026466, gate .003486, out .000043, dec .068891, enc .063397; no global zero-gradient issue. At C4 AX1 move .246495 vs REPEAT 1.286665, CONCAT .982426; task gradients differ, no causal evidence of gradient conflict. Overall loss equal-weight per row, token average; AX1 not absent or underrepresented in examples. Mixed-task bias, softmax saturation, insufficient address-specific supervision, optimization/seed and controller interface remain plausible; no LR failure or capacity threshold established.

## Next proposed, not authorized
First matched short diagnostic continuations with exact state and original ceiling: AX1-only vs original mixed, optional task reweighting; matched updates/compute, retain historical controls and report sequence retention. Fresh C seeds and AX1-only fresh training distinguish path dependence from learning feasibility. If fails, controlled reset/movement bias or temperature, explicit auxiliary pointer alignment supervision derived from training only, and separate bounded architecture change (context/pointer feedback, independently gated emission and movement) with owner approval. No automatic oracle at test. Do not assert parameter shortage, impossibility, or generalization from these tests. D/E/F/G latest D8 checkpoints unaffected.

## Assets
External diagnostic archive E019-D9-C100-frozen-diagnostic.zip SHA256 4fe7347d9c77f09261d2447e6934a2443cef8ad51caaae8710dfe8f2b1fedc51; contains diagnose_c.py, c_probe_results.json, c_probe.log, extra_c.py, extra_c.log, DIAGNOSTIC_SHA256SUMS. Extract into a disposable copy of D6 root e019_d6_abc100; check sha256sum -c DIAGNOSTIC_SHA256SUMS; python diagnose_c.py and python extra_c.py reproduce. Original D6 required. Diagnostic script SHA256 6d4cf456e74370c9774256fa039ed6dd2572a49d99f584f835f933eda090204d; raw JSON SHA256 897719617e4abf57cf99c2cfcb0f0f12c8590da98d4c4f5fe6cab45b1f733c18. ZIP integrity passed; binary not published in git. This is an exploratory frozen diagnosis, no new trained run.
