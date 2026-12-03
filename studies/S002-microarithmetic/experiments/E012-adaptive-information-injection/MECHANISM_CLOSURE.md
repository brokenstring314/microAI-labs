# E012 — Closing mechanistic audit of residual B / 残差计算机制阶段性结案

Status: exploratory, frozen-model tracing completed 2026-12-04. This closes the B44 tracing branch, not the whole E012 research programme. Follow-up to [report.md](report.md). No new training, architecture release, or individual run ID in this documentation commit. Preserve original DESIGN.md and pilot-config.yaml; B5/B6/B7 remain unexecuted.

## Artifact manifest and reproducibility

All four original ZIPs were present in the working environment at archival. Each passed `unzip -tq`; SHA256 was recomputed on the actual archive bytes:

| Archive | SHA256 |
|---|---|
| e012_accumulator_ablation.zip | ef8291f1cf66739b21530aa0c07fbe7b8d1771f4c757699f8689b9d9c2fc94d1 |
| e012_B44_edge_circuit.zip | ec432f6af047b21e9016ff2919e090bec821b117efeca3fbb8ec58b50144f2d3 |
| e012_B44_downstream_circuit.zip | b1a4118f60ee964a95cc0ead57f9a965f1a610988bc7a7c2123662db9e35af1a |
| e012_B44_final_audit.zip | 8c00fcb5c974ddf58a258b43012fd309cc8c662c11bf486192e39fe90434baba |

Binary checkpoints, original source, per-case scores, logs, complete README reports and internal SHA256SUMS remain in these external conversation archives, not committed to Git. Extract disposable copies; preserve original results. The underlying experiments use frozen E011 R037/R038/R039 epoch32 (B42/43/44), 9,937 original trainable parameters, CPU PyTorch 2.10.0+cpu FP32, one thread per process. B44 checkpoint SHA256 5b95b8a3f945f047cecd2f5c7e018fbccc45ed54af915f888fddca4144473126; original parent epoch32 ZIP digest in report.md. D005 canonical blob hashes checked by archived unpack code. Unmasked candidates and independent symbolic verification retained. No optimizer updates. All coordinate numbers below are one-based; archived arrays are zero-based. Original local scores reproduced exactly in the baseline audits.

## 1. Targeted accumulator ablation (2026-12-03)

129 main configs across three seeds, 5,328 structural ranking evaluations, 648 restoration rankings, additional proof/dose/single-coordinate and paired tests. Calibration uses eight distinct S^96(Add(a,b)) terms (a=5,9,17,23; b=0,1). Last32 injected states: |m_i|>.2, mean z_i>.99, |mean delta_i-.5m_i|<.01. Select eight coordinates by frequency then slope error. B44 selected all eight at frequency 1; B42 last two never meet criterion, so label top-ranked rather than eight verified accumulators. Five independently seeded random masks and attempted amplitude-matched low-frequency control. Mean late absolute amplitudes top/matched B42 7.847/4.999, B43 12.037/4.182, B44 36.867/1.049: poor common support, not genuinely matched.

| seed | local baseline/removal /100 | INNER baseline/removal /32 | old flat baseline/removal /64 | low-frequency removal /64 | random0 removal /64 |
|---|---|---|---|---|---|
|42|89/76|16/22|64/0|0|0|
|43|89/57|24/5|64/0|0|0|
|44|89/90|16/22|56/0|0|48|

Four of five B44 random masks also produce old flat 0/64. No unique causal specificity of high-frequency accumulators established. New RIGHT panel baseline floor0/16 across seeds. B44 top eight injection-dose beta 0,.25,.5,.75,1 yields old flat [0,0,63,64,56]/64; proof [19,19,19,23,22]/24; INNER [22,26,23,18,16]/32. beta=.75 means selected-coordinate gain .375 instead of .5, not validated optimum.

B44 top coordinates [39,23,20,6,7,42,22,17]; individual injection removal old outcomes [64,64,56,64,1,0,56,56]/64. Prior observed accumulator45 (not independently selected here) removal gives64/64. Accumulation/decodability is not evidence of causal use as a counter.

| B44 pair intervention | proof /24 | old /64 |
|---|---:|---:|
| baseline |22|56|
| remove injection on7/42 |4|0|
| retain7/42, remove other six top coordinates |7|0|
| remove39/23 injection |17|64|
| clip7/42 to +/-1 at path steps |5|0|
| clip7/42 at END readout only |20|60|
| zero7/42 at END readout only |20|60|

Counter shift test: at eighth INNER token add .5*shift*m to selected coords, shifts -8,-4,+4,+8; mean peak movement B42 top [.67,.67,-4.29,-11.04], low-frequency [6.38,4.12,-8.50,-13.75]; B43 top [-.12,.04,-3.17,-27.71], random0 [.88,.71,-4.88,-26.46]; B44 top all zero, peak often boundary. One-time restoration after early injection suppression reduces B44 top margin error 1.22908 to .08997, random0 1.09657 to .14103; aggregate correctness not improved (top base/early/restore8/24). No precise counter semantics.

Reproduce from accumulator ZIP, cd e012_ablation: `python ablate.py 42` and `python restore.py 42` (repeat43/44); `python rollout_extra.py 42 cross`, `python rollout_extra.py 43 cross`, `python rollout_extra.py 44 dose`, `python rollout_extra.py 44 single`, `python pair.py`. Use archive README for exact settings.

## 2. B44 recurrent-edge audit (2026-12-03)

16 new S^k(Add(a,b)) contexts, legal and one-step-shallower same-rule illegal candidate, 752 active path states. Native/manual gate decomposition max difference 1.91e-6. Test all 6,912 recurrent edges at fixed original inputs/state; 288 outgoing from7/42. Top conditional single-edge effects all candidate-state (n):

| edge | weight (rounded) | mean abs destination q change |
|---|---:|---:|
|42->34|-0.176|.6881|
|42->29|+.194|.6686|
|7->29|-.120|.5783|
|7->34|+.119|.5355|

51 edge-mask configurations (30+21 including repeated baselines) and 6 signal-restoration configs. Mask recurrent affine contributions during specified suffix steps only, not expression encoding. Retain residual injection; no new trained parameters.

| mask | local /100 | proof /24 | old /64 |
|---|---:|---:|---:|
| base |89|22|56|
| pair r |90|23|25|
| pair z |88|24|59|
| pair n |69|2|0|
| pair all |57|1|0|
| pair self affine edges |89|22|56|
| pair cross affine edges |89|22|56|
| pair -> remaining46 |58|1|0|
| remaining46 -> pair |78|6|0|
| top4 all suffix |90|18|0|
| top4 path only |90|18|11|
| top4 END only |89|22|56|
| keep top4 n, cut other pair n |83|11|0|
| 29/34 outgoing n |88|22|0|

Removing individual top four edges yields48,56,56,56/64; both to29 yields48; both to34 yields39. Three random8 masks preserve56/64, count-matched not effect-matched. Self-edge ablation leaves intrinsic z*h carry intact.

Oracle restoration: clean reference stream supplies selected recurrent contributions to corrupt stream (injection7/42 suppressed); n patched before reset multiplication. No extra trainable params, but requires clean reference computation, not an inference solution.

| restore | local/100 | proof/24 | old/64 | new flat/16 |
|---|---:|---:|---:|---:|
| suppressed |73|4|0|0|
| four control n edges |75|4|0|0|
| four n into29/34 |86|9|0|1|
| all pair n |90|23|43|16|
| all pair r/z/n |88|20|60|16|
| both complete source activations |89|22|56|16|

Complete activation patch reproduces original local scores. On legal (not globally successful) S^128(Add(13,1)) path, h7/h42 at32=-16.153/15.845 and at128=-63.228/62.778; h29/h34 at32=.684/-.975 and at128=1.391/-1.403. Sources accumulate opposite signed states, but cooperate in signed recurrent contributions to targets. Integration-like signal may bias nonlinear state transitions; no precise comparison algorithm demonstrated.

Reproduce from edge ZIP, cd e012_edges: `OMP_NUM_THREADS=1 python edges.py cal`; `python edges.py 0 4` repeat worker1,2,3; `python follow.py 0 4` repeat1,2,3; `python rescue.py suppressed` repeat four_n,all_n,all_edges,pair_activation,control_four; `python trace.py`. Original scorer unmasked; follow-up new flat panel chosen after seeing floor in earlier panel.

## 3. Downstream, token and branch audit (2026-12-03/04)

24 calibration terms S^k(Add(a,b)), a={10,12,22,26}, b={3,6}, k={0,5,17}; legal/highest illegal traces, 480 pre-transition states. Evaluate 288 outgoing recurrent edges from29/34. Top n edges 34->10 .0295,34->44 .0284,29->44 .0275,29->35 .0243,29->46 .0243,29->8 .0217,29->11 .0187,34->11 .0182 (mean abs delta q). 61 configuration entries including repeated baselines (26 broad,12 token,9 branch,5 proof,9 restoration). Initial timeout resumed without changes, all configurations present.

| mask | old full proofs /64 | new flat /16 |
|---|---:|---:|
| base |56|16|
| all n outgoing29/34 |0|0|
| path n |0|0|
| RULE n |56|16|
| END n |56|16|
| all r |53|16|
| all z |24|16|
| source29 n |20|14|
| source34 n |46|16|
| top4 n |56|16|
| top8 n |48|16|
| top8 path |56|16|
| retain top8 n |0|0|
| direct feedback29/34->7/42 |56|16|

All-n/path-n first actions invalid RIGHT-starting ADD_SUCC on 64 historical terms. First-step token masks ROOT/LEFT/RIGHT all64/64, INNER0/64, preserve only INNER64/64. Branch masks RIGHT-then-INNER0/64, LEFT-then-INNER64/64, INNER-first64/64. No tested isolated ordinal window reproduces full failure. Legal ROOT scores exactly unchanged (mean -2.81236); best illegal RIGHT mean -8.20215 -> -.75438, increase7.44777. This is a maximum over potentially different candidates.

| mask | proof /24 | old full /64 | new flat /16 | historical RIGHT /14 |
|---|---:|---:|---:|---:|
| base |22|56|16|10|
| cut RIGHT->INNER |22|0|11|10|
| keep only RIGHT->INNER |22|0|4|7|
| cut all INNER |22|0|4|7|
| keep all INNER |20|56|16|12|

Readout attribution on separate 12-context calibration: mean signed score contributions largest at42 1.9777,7 1.6602,45 1.1963,20 1.1145,17 1.0141,13 .9581,48 .9378,22 .8646. This is conditional on corrupted winner and not the prior test-set delta. Direct feedback mask has no aggregate effect; indirect interactions not localized. Restore top8 destination n connections first-step55/64, top16 64/64, random8 controls0/60/57. No unique minimal circuit; ranking not reliably superior to random. Do not generalize flat-panel suppression to all legal and illegal paths.

Reproduce downstream ZIP from e012_edges: `OMP_NUM_THREADS=1 python downstream.py cal`; `python downstream.py 0 4` repeat1,2,3; `python token_audit.py`; `python branch_audit.py`; `python confirm.py`; `python readout_audit.py`. Worker resumes by existing named JSON; redo on fresh copies only.

## 4. Final paired-context counterfactual audit (2026-12-04)

48 matched pairs (96 distinct terms), a={6,15,27}, b={5,12}, c={0,3}, k={1,4,12,24}. E_R=Add(S^k(a),S^k(Add(b,c))); E_L swaps subtrees. Same token multiset and identical candidate suffix for each side across contexts; designated rule applicable at exactly one target in pair. Both terms also have legal ROOT ADD_SUCC. Exact D005 start overlap zero; no pattern-disjoint or sealed benchmark; serialized-order heuristics not excluded. Compare raw scores and candidate-minus-ROOT margins across contexts. No full rollouts on this panel. 864 full candidate-ranking evaluations (9 configs x96 terms), 1,344 targeted signal transplant evaluations (7 x96 x2). Native/clean patch scores exact on192 targets; self patch max numerical deviation2.52724e-5.

| B44 condition | paired R /48 | paired L /48 | all legal top1 /96 | R legal mean | R illegal mean |
|---|---:|---:|---:|---:|---:|
| base |48|19|90|-7.053|-28.968|
| cut29/34 R-INNER |48|19|81|7.076|-22.574|
| cut29/34 L-INNER |48|15|90|-7.053|-28.968|
| cut29/34 both |48|15|81|7.076|-22.574|
| cut10/44 R |48|19|92|1.655|-26.723|
| cut7/42 R |48|19|55|21.494|-19.482|
| cut20/45 R |48|19|87|-9.002|-29.625|

Crucial correction to prior hypothesis: removal raises both legal (+14.128) and illegal (+6.394) R scores, legal more. R gap increases21.915->29.650, root-normalized gap25.336->33.070. This is NOT a universal illegal-only suppressor. All-legal top1 falls on L-oriented cases48->39/48 while R-oriented42/48 unchanged; R target top1 improves18->27/48, L target stays0/48.

Transplant exact paired donor clean pre-transition activation contributions into n affine term on each matching INNER step; other activations/memory unchanged at intervention point, downstream changes allowed. Not an autonomous algorithm.

| swapped source | mean R legal score delta | mean R illegal score delta | paired correct /48 |
|---|---:|---:|---:|
|29/34|-13.343|+.245|46|
|10/44|-8.580|+.192|48|
|7/42|+7.225|-.134|48|
|20/45|+3.482|+.248|48|

Both29/34 and control10/44 yield all48 legal scores decreasing and all48 illegal scores increasing. L effect of swap29/34 negligible (+.00650/-.02166). No unique legality flag; not effect-matched controls, contexts differ beyond legality itself. No global ranking under swap.

| seed | raw paired R/L /48 | ROOT-normalized R/L /48 | R/L exact target top1 /48 | any legal top1 /96 |
|---|---|---|---|---:|
|42|30/22|24/24|12/0|84|
|43|48/0|48/6|18/0|90|
|44|48/19|48/6|18/0|90|

All three seeds: all48 R-oriented cases legal R target outranks specified illegal L counterpart; all48 L-oriented cases legal L target loses to specified illegal R counterpart. This is pairwise comparison, not full ranking or all-legal classification. Correct rule at designated target R48/48 and L24/48 for each seed. High aggregate top1 hides structural asymmetry because ROOT is also legal. Do not transfer coordinate indices across seeds. Common behavioral bias in this panel does not imply identical circuits or a universal bias.

Reproduce final ZIP from e012_edges: `OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 python final_audit.py`, `python transplant.py`, `python cross_seed.py`, `python summarize.py` (same one-thread environment). Verify manifest on fresh extraction with `sha256sum -c SHA256SUMS`.

## 5. Synthesis: distributed learned computation, not established emergence

The user's interpretation is that the network exhibits an acquired whole-system ability not fully explained by individual neurons. This is a productive hypothesis: residual reinjection and GRU carry enable integration-like coordinates, their interaction with downstream nonlinear states causally affects scores, and joint interventions can have effects that single-edge interventions do not reproduce. The 7/42-to-29/34 pathways are informative local pieces, not a self-sufficient circuit. A linear depth probe, activation magnitude or an individual weight cannot by itself explain the algorithm. Important distinctions:

- **Observed:** real accumulator-like trajectories, dynamic-range dependence, causal sensitivity of recurrent communication, context-dependent scoring and shared RIGHT preference on a controlled panel.
- **Supported interpretation:** distributed recurrent computation with nonlinear interactions and partial functional organization. Whole-system behavior is not currently explained by the identified local components alone.
- **Not established:** precise counting semantics, a generic tree walker, a dedicated legality flag, unique minimal circuit, identical mechanisms across seeds, irreducibility to local rules, or an abrupt emergent capability/phase transition. Failure of a local explanation is not evidence of principled inexplicability. The training/scale sweep needed for an operational emergence claim has not been conducted. Oracle patching does not count as autonomous reasoning.

In a broad descriptive sense, capability can be learned from interacting simple units without an explicitly specified algorithm. Use 'distributed learned computation' or 'emergent-like organization' as a tentative interpretation, not a result label. A strong emergence claim would require a preregistered capability criterion, matched baselines, multiple seeds, training/scale sweeps and uncertainty, independent confirmation, and checks for metric/threshold artifacts. See laboratory evaluation standard.

## 6. Closing decision and handoff

Stop incremental B44 edge tracing because further post-hoc localization is unlikely to change the architectural decision at comparable cost. Main finding is not a newly discovered universal reasoning circuit: strong flat extrapolation can coexist with systematic structural failure. Next research should prioritize residual-preserving adaptive injection, separating memory injection strength from state attenuation, and controlled training/data interventions addressing symmetric global tree navigation. Use the paired diagnostic as public development feedback and generate an independent confirmation panel before claiming improvement. Do not silently change E012 preregistration; register any new arms and controls before training. B5/B6/B7 remain pending. No V3 naming, no new study or run IDs, no historical artifacts modified by this note.
