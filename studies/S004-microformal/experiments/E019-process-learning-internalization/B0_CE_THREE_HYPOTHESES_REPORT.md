# C/E three hypotheses — matched exploratory controls (2026-12-07 Beijing time)

Owner asked to test architecture bias, data distribution and computational-role confusion hypotheses following paired C/E audit (74ba502). Frozen source C-GradNorm64 and ERel32 archives and CE diagnostic archive outer SHA256 and internal member manifests verified: d7627fc1d5d000f317f65b86cbe9bcc8ddcc1badd806be69153b974a854ea4ee, 1bae62abe03d755a74a35d25ea642e07a0447e8507a4d1978c6f294d12dd2e42, 71d05c579a4f0908ed80e33320d0d872109c3a5fa531f622d8e8e9a820aa5079. Historical checkpoints untouched. New fresh four-arm controls for each family, seed42, 16 epochs/512 updates each, original D3 data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e, identical source rows and order within family, batch32, AdamW .001 wd .01 clip1. C retains original adapted GradNorm controller (98055 network+4 logits=98059); E retains original ERel controller and soft stack (92370). Deterministic PyTorch2.10.0+cpu Python3.13.5, AMD EPYC 9V74, cgroup 4 CPU-equivalent/4 GiB. Four single-thread arms parallel per family, C then E, unequal CPU costs, no full FLOP audit. Within-family initial parameter tensor hashes equal: C de9a9703cbbf4a229d21802a162c22abc4f29957a8e1e3ca3ed548be214f1562, E 6e9893cdf0f152f4ab6da4eaf4ead01bd91e3406e357b08183d19333ef39f4d1. All eight completed and reloaded; all1920 target-free predictions equal final saved predictions per arm. C and E baseline public metrics reproduce historical sampled epochs1/4/8/12/16; E epoch16 detailed predictions equal prior ERel. No historical C epoch16 per-row record available in C-D5 archive, so only metric replay claimed.

## Interventions (one change per family)
- Base: original respective objective/architecture.
- NoStay: forward hook masks movement gate logit for Stay to -1e4 on all steps; Global/Left/Right remain. Same registered parameters including inactive Stay output. This tests removal of explicit stay operator, not removal of ability to reread same address via Global or mixtures.
- Balanced: only AX1 row losses weighted 128/86 (atomic X) and 128/170 (compound X), total dataset mass128 per group, other tasks weight1. Same 1024 unique rows and order. C additionally computes GradNorm initial and per-batch within-task losses using these weights; effective task weights change via controller. This is loss reweighting, not a new/resampled corpus; batch-normalized objective and different row lengths affect actual gradient mass.
- Role: fixed +/-0.25 vectors added to encoder memory after encoding (initial decoder state unchanged). Code is determined by cumulative count of input SEP (0/1/2, clipped at2). First code constant +.25, second alternating signs, third alternates pairs; all padded tokens unchanged. Separators are assigned to following region; markers and operand symbols in same region. No new parameters; host supplies explicit source-region distinction derived solely from existing input, not output roles, canonical pointers, answer or task-specific symbolic calculation. A generic fixed-feature perturbation control has not yet been run, so improvements cannot be exclusively attributed to semantic role representation.

## Final outcomes
Train counts /256 per task; new content /64 per task; structure, control, long each /64.
|Arm|Train COPY/REPEAT/CONCAT/AX1|New content|New shape|Shape control|Long COPY/REPEAT/CONCAT/AX1|Train seconds|Wall seconds|
|---|---|---|---:|---:|---|---:|---:|
|C-base|256/256/192/170|64/64/43/44|9|55|12/0/0/0|20.481|24.527|
|C-nostay|256/241/74/5|64/60/15/0|0|0|8/0/0/0|19.738|24.878|
|C-balanced|256/256/190/250|64/64/28/58|0|49|41/10/0/0|20.021|24.097|
|C-role|256/256/196/170|64/64/39/44|47|55|16/1/0/0|20.188|25.278|
|E-base|256/256/121/164|64/64/22/44|49|55|10/0/0/1|18.965|23.688|
|E-nostay|256/256/116/242|64/64/22/63|44|60|11/3/0/3|19.518|24.859|
|E-balanced|256/256/125/170|64/64/26/44|55|55|11/4/0/5|19.107|24.122|
|E-role|256/256/115/256|64/64/21/64|61|64|12/1/0/23|18.791|24.155|
Very-long COPY C-base2/C-balanced2, all other very-long entries zero. Timing fields use archived runners and include concurrency; no same-time superiority claim.
|Arm|Atomic/compound AX1 train|Atomic/compound new content|Atomic/compound new structure|
|---|---|---|---|
|C-base|0/86,170/170|0/20,44/44|0/9,9/55|
|C-nostay|0/86,5/170|0/20,0/44|0/9,0/55|
|C-balanced|86/86,164/170|20/20,38/44|0/9,0/55|
|C-role|0/86,170/170|0/20,44/44|0/9,47/55|
|E-base|1/86,163/170|0/20,44/44|0/9,49/55|
|E-nostay|86/86,156/170|20/20,43/44|9/9,35/55|
|E-balanced|0/86,170/170|0/20,44/44|0/9,55/55|
|E-role|86/86,170/170|20/20,44/44|8/9,53/55|

## First-two-step autonomous traces (not teacher forced)
Reference labels only used offline. Actual predicted tokens fed back; instrumented first-two-token concatenations matched archived output prefixes across all four short AX1 panels. Token strings can have multiple characters (SEP etc.); initial diagnostic assertion erroneously sliced two characters, corrected to startswith of concatenated tokens before interpreting. For train atomic/compound groups:
|Arm|Same address count atomic/compound|First two tokens correct atomic/compound|Mean Stay second step atomic/compound|
|---|---|---|---|
|C-base|57/86,170/170|0/86,170/170|.6830/.9909|
|C-nostay|0/86,98/170|0/86,110/170|0/0|
|C-balanced|0/86,6/170|86/86,170/170|.0016/.0057|
|C-role|49/86,170/170|0/86,170/170|.4408/.9949|
|E-base|59/86,170/170|1/86,170/170|.6924/.9706|
|E-nostay|0/86,170/170|86/86,170/170|0/0|
|E-balanced|63/86,170/170|0/86,170/170|.7693/.9398|
|E-role|0/86,170/170|86/86,170/170|.2330/.7800|

E-NoStay still reuses the same address for all compound cases despite zero explicit Stay, supporting distinction between operator and behavior. E-role learns conditional reuse (compound) and address separation (atom), not necessarily canonical template/operand addressing: first-two canonical address pair (1,8) count zero for E-role train, C-balanced train and E-nostay train. Copy/generation probability sums can differ from argmax. Do not infer model understands template semantics from output accuracy. E-role code-only frozen interventions: remove encoding → train AX1 29/256 (all compound), new content12/64, new structure12/64, long0/64. Cyclically permute region code identities → all AX1 panels0. C-role remove encoding → train88/256 (all compound), permute→0/256. Both are off-distribution perturbations showing learned reliance, not proof semantic representation or isolated causal effect of role labels.

## Hypotheses
H1 architecture bias: shared stay/copy strategy observed, removing explicit Stay improves E but harms C at this budget; Stay is neither universally necessary for shortcut nor sole cause. C-NoStay incomplete fit; do not reject its architecture.
H2 data distribution: balancing row-loss mass solves C's atomic-X failure under GradNorm, not E's. C-balanced worsens structure generalization, remaining compound errors; controller coupling matters. Data/optimization sensitivity established under this seed, not a shared sufficient causal explanation.
H3 computational-role confusion: explicit input region distinction substantially improves shape both C (9→47) and E (49→61), rescues atom X only E. E-role most promising candidate, not a universal solution or proof of learned role semantics; code ablation sensitivity and alternative nonsemantic encoding control needed. No independent validation, no H1 formal E019 proof-execution result. All 8 are single-seed public exploration; seed42 and panels previously inspected.
Next proposed (not authorized): E-role exact continuation to32 (preserve 16 checkpoint) with paired E baseline references and role/no-role controlled seeds; for C compare balanced+role factorial control against single changes, consider fixed weighting vs GradNorm coupling. Include matched nonsemantic position/constant feature control and fresh independently reserved diagnostic lengths/shape, report compute and external region priors. No host answer generation. No replacement of original C/E main arms, no training beyond16 for these new arms.

## Recovery
External E019-CE-three-hypotheses-epoch16.zip SHA256 6aaf20c9927537f81cf0563561e8d75a6fea5ed31dcc53b7d1ebc94cbb326e6a. ZIP integrity and member SHA256SUMS passed; source/data, setup.py, run.sh, each family/variant hyp.py and original dependencies, five full checkpoints per arm (40 total, ep1/4/8/12/16), model/optimizer/RNG/controller when applicable, histories/results/logs and probe.py/per-row traces/ablation results. Extract into disposable working copies, verify sha256sum -c SHA256SUMS. For each C-variant dir run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python hyp.py gradnorm; E-variant python hyp.py ERel. From archive root run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python probe.py "$PWD/C-base" (repeat each variant). Scripts fixed fresh16, not an exact resume runner; do not overwrite frozen assets. setup.py and run.sh record original pilot orchestration using /tmp/ce/pilot and extracted original C/E dirs; per-arm scripts self-contained. Binary external, not Git-published.
