# E019 D-D1 — frozen head ablation and source-token counterfactual patching (2026-12-06)
Owner authorized D-D1 only. No training or parameter changes. Verified all 19 D8 members and three prior frozen-audit members. D100 epoch48 checkpoint SHA256 65c3fdffbd031410ff46d24bdd4c7144cc2c0280f1345947cdb58b0af8adaf4a; data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e. PyTorch 2.10.0+cpu, deterministic one thread, CPU quota 4, memory limit 4 GiB. All 1920 original target-free predictions reproduced after removal of interventions. 21.788s elapsed including load, audit and replay; process peak RSS 363004 KiB. Single seed42, reused public panels; not independent evidence or H1.
## Ablation
Zero one head's SDPA output before output projection (bias retained), each layer's four heads, and both cross layers. All 16 decoder heads individually tested under teacher forcing on 896 nontrain rows; cross ablations additionally tested free-running on 256 short new-content rows. Self-attention incremental path bypasses this hook, so no self-attention free-running ablation reported. Layer/head labels below one-indexed; script zero-indexed.
| Cross head removed | COPY | REPEAT | CONCAT | AX1 |
|---|---:|---:|---:|---:|
| none |63|53|40|48|
| L1-H1 |60|45|33|47|
| L1-H2 |2|14|23|9|
| L1-H3 |13|36|25|29|
| L1-H4 |59|44|31|35|
| L2-H1 |58|32|18|27|
| L2-H2 |62|28|25|34|
| L2-H3 |59|36|9|21|
| L2-H4 |63|27|17|17|
| L1 all |0|1|1|0|
| L2 all |19|0|0|0|
| both all |0|0|0|0|
Single-head L1-H2 ablation particularly disruptive (204→48/256); removing all cross heads leaves zero exact. Self L1-H4 TF counts 51/28/7/9, self L2-H4 59/30/9/30; all L1 self heads zero exact, all L2 self heads 52/3/0/0. Zero ablation is potentially off-distribution and not a clean measure of exclusive computation. Long baseline token accuracy 49.07%; zero L2-H3 41.20%, zero L1-H2 42.49%. No cross single-head ablation improves long full exact over baseline 9/256.
## Counterfactual and activation patch
For every nonempty operand, change its middle leaf atom to next symbol cyclically in abcdefghij; same lengths and structure. Evaluate first affected output token under identical correct prefixes (valid for both inputs). 1408 pairs across short/long/very-long (384 each) and new structure/shape control (128 each). Both-correct counts 373/384,109/384,19/384,100/128,112/128 respectively; preceding argmax changes 9/1236,223/2975,574/5332,51/751,4/751. These are local teacher-forced counterfactuals, not autonomous output or independent held-out confirmation; altered rows may coincide with existing rows, no disjointness audit. 
Margin = log P(new atom) - log P(old atom). Patch SDPA output of one head (or all four heads in a layer) at first affected query only, between clean and perturbed input runs, both directions, fixed prefix. Measure mean of forward margin increase and reverse margin decrease, in natural log units. Same-position activation donors, no label vectors injected. Target-selected query is diagnostic only; no intervention during reported normal inference. All head outputs, controls and paired details archived. 
| Panel | Total input effect | L1-H2 | L2-H1 | L2-H3 | L2 all |
|---|---:|---:|---:|---:|---:|
| short |22.063|0.579|4.032|10.444|18.512|
| long |10.190|0.417|2.023|4.841|7.829|
| very long |4.276|0.204|0.695|2.026|3.112|
| new structure |19.267|0.523|3.021|9.483|16.155|
| shape control |20.031|0.434|3.643|9.900|16.836|
L2-H3 strongest single-head local source-atom mediator overall; L1-H2 largest short exact ablation impact but smaller local patch effect. This suggests functional differentiation between upstream context/coordination and direct readout, not proven division of labor; downstream attention changes may mediate L1 effect, single-query patch does not capture effects propagated across positions. L1 self patch is exactly zero at identical prefix because it precedes cross input; L2 self patch may carry indirect source effect (all heads 1.124 short). Effects nonlinear/nonadditive, do not call ratios unique explained variance. Long CONCAT Y L2-H3 patch 1.00 vs short 10.46; long AX1 Y is weak overall (6/64 both-correct); long AX1 X 9.75. Source sensitivity and localization degrade, especially later operand roles. Not proof that absolute positional encoding is cause. 
## Next
D-D2 proposed exact 48→64 continuation, no authorization implied by this experiment. Retain D100 architecture/data/optimizer/RNG; compare frozen diagnostics across checkpoints. No extra training performed. D-D3 relative-position controls need separate approval.
## Recovery
E019-D-D1-frozen-causal.zip, 494291 bytes, SHA256 2485a401620d9bc2e91e983367348812545139b0834e56aee45b3af78fd22f4d, ZIP integrity passed. Contains d_d1.py, log, D-D1-results.json, D-D1-pairs.json, D-D1-SHA256SUMS. External attachment, not binary-published. Requires verified D8 D100 archive. Extract both into disposable directory, verify SHA256SUMS and D-D1-SHA256SUMS; OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python d_d1.py. Preserve original checkpoint.
