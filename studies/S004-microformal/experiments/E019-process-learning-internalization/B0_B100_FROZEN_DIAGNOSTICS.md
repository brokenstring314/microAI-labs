# B100 frozen addressing and termination diagnosis (2026-12-07)
Owner corrected F to B and requested deeper inspection. No new training, no weights changed. Original D6 ABC100 archive recovered from Library, SHA256 4c7cbe23e65f8c1f539b166b8b0132bcf925879466145f5a59d3b47668b8b8f6; internal SHA256SUMS checked with no errors. B100 epoch48 restored, 97715 registered trainable params (21336 unused MP, 76379 active in these tasks). Regenerated data equals archived D3 data. All 1920 label-free free-running predictions exactly match archived result. Instrumented teacher-forced output log probabilities exactly equal original Wide.output for every batch. Reference source indices verified against target tokens. 
## Architecture
42-dimensional embedding, 84-dimensional GRU encoder/decoder, decoder initialized by last valid encoder state. Decoder sees previous output token; no explicit previous address, relative movement, attention context or stack feedback. Global content attention from decoder state, vocabulary/copy mixture. Distinguish absence of explicit pointer from absence of implicit position information.
## Results
Train all1024; new content COPY/REPEAT/CONCAT/AX1 64/64/57/64, shape control64, new shape4 (X-change0/32,Y-change4/32), long20/2/0/0, very-long all0. Teacher-forced exact counts equal free-running aggregate counts on all panels; no paired identity claim. 
|Task/role|Short new-content address hits|Long|Very-long|
|---|---:|---:|---:|
|COPY X1|236/236|428/527|361/984|
|REPEAT X1|240/240|368/524|394/985|
|REPEAT X2|240/240|165/524|0/985|
|CONCAT X1|237/237|340/510|315/963|
|CONCAT Y|226/231|0/517|0/1002|
|CONCAT X2|211/237|2/510|2/963|
|AX1 X1|181/190|253/536|236/1014|
|AX1 Y|198/198|92/582|56/1014|
|AX1 X2|190/190|164/536|163/1014|
These are canonical operand-address argmax counts, not token correctness. Template symbols can come from alternative equivalent addresses. On all 448 short AX1 rows (train/content/shape/control), first template I is read from source index3 (second template I), never canonical index1, never same argmax as first X. Unlike the C/E shared first-two-address shortcut. 
Shape split under TF: X-change X1 token127/160, Y90/92, X2 114/160, true EOS0/32; Y-change X1 99/100, Y113/160, X2 73/100, EOS30/32. Matching control all roles correct. New shape premature EOS23/64. Long TF premature EOS COPY/REPEAT/CONCAT/AX1 0/60/64/53; very-long46/64/64/56. Long true EOS correct23/64/64/27; very-long51/64/64/23. True EOS correctness is not first termination correctness.
## Oracle interventions
Teacher forcing used only for trace. Oracle free-running uses reference output schedule and known source positions to replace attention distribution with one-hot; recomputes context, copy and emission gate; model feeds resulting argmax token back. Operand-only corrects X1/Y/X2, leaves I and EOS untouched. EOS oracle suppresses premature EOS and forces EOS at true length; otherwise no token forced. Combined is explicitly evaluator-assisted, not autonomous performance. Unmodified oracle runner matches historical AX1 outputs on all four tested panels. Canonical all-address override including template I damages shape-control64→9; operand-only preserves64, new shape4→30, combined EOS→56. Single-role shape overrides X1/Y/X2 yield4/5/7; no assertion of isolated causal contribution.
|Panel/task|Native|Operand address oracle|EOS only|Both|
|---|---:|---:|---:|---:|
|new shape AX1|4|30|4|56|
|shape control AX1|64|64|64|64|
|long COPY|20|23|23|64|
|long REPEAT|2|64|5|64|
|long CONCAT|0|0|0|64|
|long AX1|0|8|0|61|
|very-long COPY|0|51|0|64|
|very-long REPEAT|0|0|0|64|
|very-long CONCAT|0|0|0|64|
|very-long AX1|0|2|0|58|
Strong evidence for coupled addressing and termination failures; correct operand addresses alone suffice for long REPEAT under intervention, not long CONCAT or very-long REPEAT. Both corrections nearly suffice for AX1 but do not demonstrate autonomous algorithm or prove architecture incapable. Canonical template correction is off-distribution and may alter emission mixture. No independent seed/test, no formal E019 H1.
## Proposed next (not authorized)
B-D1 frozen matched input perturbations and state probes for position vs content and phase/EOS, including encoder-memory vs decoder query comparison; B-D2 fresh matched B and B with read-context feedback, same width/data/optimizer/seed and <100K registered params (use small projection or parameter-neutral residual instead of expanding GRU input unchecked). B-D3 separate termination control; no evaluator-known boundaries at inference. Existing C offers related relative-pointer contrast but does not isolate context feedback; avoid bundling changes. Preserve original B48.
## Recovery
External E019-B100-frozen-diagnostics.zip SHA256 6fedf5d6e6289c7e8c9cd62c91d0e78a45a33f50a77a567cac06234eb3b41d07; ZIP CRC checked, includes bdiag.py, bdiag_extra.py, b-summary.json, b-extra.json, b-traces.json, two logs, member SHA256SUMS. Requires original D6 ABC100 archive. Verify both, copy scripts to disposable extracted e019_d6_abc100 directory and execute OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python bdiag.py and python bdiag_extra.py. Binary not Git-published. No model selection or training authorization.