# E012 — Report

Status: exploratory; partial pilot completed 2026-12-03. Original DESIGN.md and pilot-config.yaml remain unchanged. Stages 0, 1.1 (B2), 1.2 (B4 plus extra fixed-gain B025 control) and a post-hoc frozen B mechanism audit have been executed. B5/B6/B7 not yet trained. No PeanoPolicy V3 release. All results below are exploratory/public, not sealed confirmation. Run IDs are pending individual registration; full source, data, logs, weights and resume states are retained in the named external ZIP archives, not committed as binary blobs.

## Artifact manifest

All four ZIPs passed `unzip -tq` and their SHA256 digests were recomputed from actual files at report archival. Archive contents include individual manifests and detailed README reports. Keep the original archives immutable; use extracted disposable copies for reproduction.

| Archive | SHA256 |
|---|---|
| e012_stage0_frozen_scan.zip | d5083a2334db4bf7508251533c92c53347846479d16c93b7caa2e53dc54f3ccd |
| e012_stage1_b2.zip | fcbbd6f82b64f35f8a478ca73246250e3733d76232348351806d202d9b52e31e |
| e012_stage1_b4.zip | f52448abf1a9c0f5b6efea1ec2a19bd73e0f147e936371f0ab8c7204a4eaaa47 |
| e012_B_mechanism_audit.zip | 20f3183cd5f47b54add1664e18014504d63e0777d5bab5a5e50df6898d4eefa3 |

Original parent archive: peano_attention_abcd_epoch32.zip, SHA256 14a2d3c923cd09b65e7e7ec2dea6be65aa04e163b7ffa1220d9a66ebad947d0a. Frozen B seed42/43/44 are R037/R038/R039. Original B43 also matches R046 checkpoint. Archived source/data/checkpoints verified; D005 unpack checks canonical Git blob hashes. CPU FP32 PyTorch 2.10.0+cpu, one thread per process. No external LLM teacher, no legality mask. Symbolic verifier is external to the neural policy.

## Stage 0 — frozen fusion scan

84 configurations (three seeds x four fusion types x seven gains 0,.05,.1,.25,.5,.75,1). No updates. Original additive .5 baseline reproduced, local validation/test score difference exactly zero, all historical aggregate counts and RIGHT pair margins within 1e-5. First sweep interrupted by execution timeout and restarted skipping completed configurations; all 84 completed. Orthogonal fusion and 336 finite perturbation trajectories are exploratory additions. Historical old proof cap 512 retained.

Three-seed aggregates at gain .5 (local/300, proof/72, old flat/192, RIGHT/42):
| Fusion | Local | Proof | Old flat | RIGHT | max path norm on RIGHT probes |
|---|---:|---:|---:|---:|---:|
| additive |267|61|184|26|226.20|
| tanh |180|22|0|9|4.99|
| convex |142|0|0|5|4.34|
| orthogonal |96|0|0|10|17.12|

Additive .25 and .75 both 0/192 old flat. Orthogonal gain1: 217/300,23/72,0/192,19/42. Tanh/orthogonal gain zero still transform state; additive/convex zero coincide. Orthogonal near-zero memory guard uses identity. B43 n=128,b=0 terminal-left END norm 128.998, parallel magnitude 59.989, perpendicular norm 114.201 (~78.4% squared norm). Growth is not confined to memory direction. Some perturbations merge numerically under bounded alternatives. Frozen changes are out-of-distribution interventions, not estimates of retrained architecture quality.

Reproduce from Stage 0 ZIP in fresh copy: cd e012_work; `python scan.py 43 --baseline-only`; `python scan.py 42`, `python scan.py 43`, `python scan.py 44`, `python perturb.py`. Archive includes full JSON results, summary CSV, original checkpoints, logs and code.

## Stage 1.1 and 1.2 — nine training executions

Shared Embedding(24,16), GRU(16,48), Linear(48,1), 9,937 trainable parameters. Identical original D005 405 groups, batch16, 32 epochs, AdamW lr=.001 weight_decay=0, grad clip1 and multi-positive set loss. Each seed/arm: 832 updates, 572,096 candidate scores, 5,232,384 eligible path-token fusion events. Total nine fresh executions: 7,488 updates, 5,148,864 candidate entries. Matched initial tensors and batch orders verified. RULE/END unchanged. B2 fixed convex g=.5, B025 fixed convex g=.25, B4 stochastic convex g=.5z with Bernoulli(.5) per expression/depth shared over candidates; independent CPU torch RNG seed 100000+model seed. B4 deterministic primary evaluation g=.25. B4 realized event-weighted mean gains .2494675/.2497106/.2498339; 197,504 draws per run, masks reconstructed in audit. B025 is an additional mean-strength control, not an originally registered arm.

| Arm | Seed | Local/100 | Proof/24 | Old flat/64 | RIGHT/14 |
|---|---:|---:|---:|---:|---:|
| B historical |42|89|17|64|14|
| B historical |43|89|22|64|2|
| B historical |44|89|22|56|10|
| B2 |42|82|8|24|0|
| B2 |43|75|5|0|1|
| B2 |44|81|9|0|2|
| B025 |42|76|7|64|0|
| B025 |43|85|14|53|3|
| B025 |44|83|3|0|5|
| B4 |42|82|3|0|4|
| B4 |43|84|8|3|1|
| B4 |44|79|3|0|14|

| Arm | Local/300 | Proof/72 | Old/192 | RIGHT/42 |
|---|---:|---:|---:|---:|
| B |267|61|184|26|
| B2 |238|22|24|3|
| B025 |244|24|117|8|
| B4 |245|14|3|19|

B2/B025/B4 all obey convex recurrence coordinate bounds; sampled max norms 6.33579/6.33530/6.03103 vs B 1159.2333 on expanded panel. B2 improves flat single-step legality but loses long proof/RIGHT performance; weak fixed mixing recovers part of old flat generalization; stochastic training improves RIGHT relative to fixed convex arms but not overall proof/length performance. None beats historical B on the joint outcomes. No claim that all bounded recurrences or adaptive injection fail.

### Locked public structural diagnostics

73 cases per seed locked before B2 training; diagnostic digest e41141a4eb9c52efe5af973b1edff654d97a0705ee77e4f5808d5c6fb28c1a38. 25 flat (operands up to 512), 18 RIGHT interference (left length up to 512), 16 INNER (depth up to128), 14 mixed paths. 43 shorter cases per seed have verified rollout budget set to ground-term rewrite potential; longest cases single-step only. Exact D005 term overlap zero, historical RIGHT overlap14 and old flat overlap1; 58 nonhistorical cases per seed. Abstract pattern overlap not independently audited. All candidates unmasked; target-specific rank distinct from all-legal rank.

| Panel | B | B2 | B025 | B4 |
|---|---:|---:|---:|---:|
| Flat legal/75 |68|75|60|68|
| INNER legal/48 |33|26|24|28|
| Mixed legal/42 |27|23|24|22|
| RIGHT legal/54 |30|3|12|25|
| All legal/219 |158|127|120|143|
| Proof/129 |70|51|46|43|

RIGHT same-node rule ordering 54/54 in all four arms; this does not imply navigation. B4 seed44 RIGHT 18/18 single-step but 0/10 RIGHT rollout. B025 seed42 old 64/64 yet historical RIGHT0/14. B4 secondary stochastic inference 8 masks per case: 928/1752 legal vs deterministic143/219; RIGHT162/432 vs25/54. Repeated masks are not independent expressions; no stochastic rollout measured.

Numerical audit: original batch scorer used for historical primary metrics. Shared-prefix scorer used on expanded panel; B2 seed42 three argmax changes in 58 short cross-checks, both winners illegal and margins <=9.54e-7. B4 seed42 max score difference .06130075 exceeded .002 audit threshold; first diagnostic stopped, then retry explicitly retained warning with no training change, no argmax differences among 58 short cross-checks. Seven argmax changes across other B4/B025 runs, both illegal with margins <=1.91e-6. Long cases/rollouts not proven numerically equivalent; preserve raw logs. No sealed test.

Reproduction: extract B2 or B4 archive; verify manifests. B2: cd e012_b2, `python diagnostics.py`, `OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 python train_b2.py B2 --seed 42 --epochs 32 --evaluate` for each seed; `python eval_diagnostics.py B 42` and B2 for each seed, then `python audit_numeric.py`, `python analyze.py`. B4/B025: cd e012_b4; `OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 python train_b4.py B4 --seed 42 --epochs 32 --evaluate` for both arms and all seeds; `python eval_diagnostics.py B4 42` for all; `python stochastic_eval.py 42` for each B4 seed; `python analyze.py`. Use fresh output paths; exact continuation uses --resume and saved optimizer/RNG states. Checkpoints epochs0/4/8/16/32 included. Full archive READMEs give detailed manifests, hardware, timings and commands.

## Exploratory frozen B mechanism audit

No training. 252 traces, 66 frozen intervention configurations (22/seed), 324 unmasked candidate-rank evaluations. Same R037/R038/R039 epoch32 parents. Native gate decomposition matched GRU q to max abs 3.815e-6 (single-candidate FP32); original batched scores reproduced exactly for local reference.

PyTorch GRU q=z*h+(1-z)*n with n=tanh(...). B uses h_new=q+.5*m. Therefore h_new-h=(1-z)*(n-h)+.5*m. If z approaches 1, a coordinate can integrate .5*m repeatedly. FP32 sigmoid may saturate exactly to 1, not true mathematical equality at finite logits. Convex mixing additionally attenuates the provisional state. This is a plausible mechanism, not a proven explanation of all of B's behavior.

Trace criterion (exploratory): last32 injected states at depth128, |m_i|>.2, mean z_i>.99, |mean increment-.5*m_i|<.01. Across six legal flat contexts per seed, accumulator counts B42 [4,10,11,11,11,11], B43 [8,23,3,24,3,24], B44 [12,14,12,14,12,14]. Invalid terminal-left paths also exhibit accumulation. Example B44 a=13,b=1, zero-based coordinate44 (one-based45): m=-.9981299, late mean gate=1 in FP32, slope=-.4990654; h at depth 1,8,16,32,64,96,128 = -.601,-3.798,-7.654,-15.583,-31.547,-47.518,-63.488.

Depth probe: leave one of six memory contexts out, ridge lambda1 fitted on depths1–8, tested9–128. MAE by 9–20/21–64/65–128: B42 .191/12.500/84.362; B43 3.152/13.433/59.824; B44 .186/.309/.968. B44 decodable depth is not evidence that the policy causally uses that depth or has a universal counter.

### Causal range interventions (original batched scorer)

| Intervention | Local/300 | Proof/72 | Old/192 | RIGHT/42 |
|---|---:|---:|---:|---:|
| Baseline |267|61|184|26|
| Path clip ±1 |206|28|0|16|
| Path clip ±2 |256|36|67|21|
| Path clip ±4 |261|32|152|26|
| Path clip ±8 |267|53|192|26|
| Path clip ±16 |267|61|184|26|
| END-only clip ±1 |261|40|128|26|
| END-only clip ±8 |267|58|192|26|
| END-only clip ±16 |267|61|184|26|
| Path radial cap sqrt(48) |226|25|0|21|
| Path radial cap12 |261|31|168|26|
| Path radial cap24 |266|49|152|26|
| Path radial cap48 |267|61|184|26|
| END radial cap sqrt(48) |227|13|8|26|
| END radial cap12 |237|21|8|26|
| END radial cap24 |266|49|152|26|
| END radial cap48 |267|61|184|26|

END-only positive uniform scaling .25/.5/2 preserves aggregate rankings as expected for affine linear scoring. Path vs END clipping supports a computational role for dynamic range, but clipping changes multiple representations simultaneously. It does not isolate accumulators. ±8 gains old flat at expense of proof; ±16 preserves historical aggregate outcomes. Caps are exploratory, not validated optimal values. Coordinate clipping after injected steps bounds subsequent states (assuming bounded initial state) but does not establish arbitrary-length correctness.

Depth addressing: 3 seeds x baseline/±8/±16 x six contexts (a=3,13,20; b=0,1) x depths1,8,16,32,64,128, unique legal target S^k(Add(a,b)). Correct totals per depth out of18: baseline [16,18,18,8,1,0]; ±8 [16,18,18,13,3,3]; ±16 [16,18,18,8,6,3]. For a=13,b=1,k=128, correct-rule INNER-only score peaks at24 (B42),48 (B43),128 (B44); B44 loses to a different LEFT-containing path. Decodable depth and correct global addressing dissociate.

Reproduce mechanism ZIP: cd e012_mechanism; `python mechanism.py 42` (repeat43/44), `python analyze.py`, `python ranks.py 42` (repeat43/44). Raw traces, interventions, ranks, logs and copied original source/checkpoints included. Original weights unchanged.

## Interpretation and next step

Residual injection may enable integration-like coordinates that convex mixing attenuates. Current evidence supports the existence of those coordinates and a role for sufficient state dynamic range, not a causal identification of a specific counter circuit. Next proposed step is a frozen accumulator-specific ablation with calibration-selected coordinates, matched random and non-accumulating controls, path-only versus END-only interventions, dose response, and restoration/patching tests. Keep public discovery separate from new held-out confirmation and preserve all failures. Do not tune on historical public test. Adaptive residual gating and bounded additive training remain proposed follow-up arms, not registered or executed here. Do not overwrite old runs or silently replace original E012 protocol.
