# E018 — Final report: why the Global GRU failed to learn schema matching

Closed 2026-12-04 at the owner's direction. Scientific outcome: negative result with mechanistic evidence; the completed investigation did not produce a systematically generalizing matcher. P0, P1 (through epoch64) and P2 (including structural follow-up) are complete. P3–P8 are deferred, not failed. E019 is a new hypothesis, not a continuation checkpoint or a result of P3.

## 1. Question and scope

Can the original E017 Global GRU acquire a reusable Hilbert schema-matching algorithm by final binary supervision? If not, does additional training or an observed representation bottleneck explain the failure? The 6,017-parameter model independently encodes raw prefix schema and formula with a shared 32-hidden GRU, concatenates final states and classifies with an MLP. Original E017: 1,200 train / 180 validation / 240 test / 240 deep / 240 novel pairs; positives and matched single-leaf negatives. All three Hilbert axiom schemas represented in training; novel patterns test generic matching, not new mathematical axioms. All historical models, data and protocol preserved. E018 does not study actual MP or theorem discovery.

## 2. Execution record

| Stage | Action | Status |
|---|---|---|
| P0 | 16/64/256-pair nested subset fits, seeds 42/43/44, at most 512 updates each | complete |
| P1 | Exact epoch12 model/optimizer/RNG continuation to epoch64; same model, BCE, AdamW .003, data | complete |
| P2a | Frozen states at epochs12/32/64, perturbation propagation, matched error relocation, threshold and ridge controls | complete |
| P2b | Frozen initialization plus epochs12/32/64, boundaries, addresses, equality, swap and renaming controls | complete |
| P3–P8 | loss, conditioning, readout, capacity, curriculum, intermediate supervision | deferred, unexecuted |

P0 9 fits/2,688 updates; P1 3 continuations/2,964 new updates; 5,652 new optimizer updates total. CPU PyTorch 2.10.0. P2a 18,900 pair traces, 7,389 relocation evaluations; P2b 8,266 boundary queries, 9,688 retrieval queries, 4,433 equality pairs derived from existing examples. P2 used closed-form diagnostic readouts but no recurrent/neural weight updates. Query counts are not independent theorem counts. No epoch128 or new R IDs assigned; historical record organization retained.

## 3. Outcomes

P0: all seeds fit 16 and 64 pairs perfectly under the predefined BCE <= .05 criterion. At 256 pairs, 238/256, 244/256, 254/256 after512 updates, total736/768; none met strict criterion. Finite memorization is possible, no proof of algorithm learning or exact capacity limit.

P1 (both members of pair correct, pooled repeated seeds):

| Split | Epoch12 | Epoch32 | Epoch64 |
|---|---:|---:|---:|
| train |537/3600|1383/3600|2359/3600|
| validation |67/540|140/540|154/540|
| test |90/720|165/720|163/720|
| deep |23/720|68/720|77/720|
| novel |58/720|82/720|94/720|

Mean online training BCE .681773 -> .575965 -> .371915; validation BCE .688397 -> .652527 -> .974467. At epoch64 test/deep/novel binary accuracy 58.125%/52.639%/51.944%. More training improved fit but held-out ordinary pair accuracy stalled after epoch32; validation/test loss deteriorated. Incomplete fit and generalization gap coexist.

P2a: ordinary final/change perturbation-distance median .15335 -> .32240 -> .43338; deep .03198 -> .10654 -> .16937. This is sensitivity, not percentage of semantic information retained. For deep matched relocation at epoch64, late change produces larger median final L2 (.61706 vs .34293) but not better paired accuracy (60/651 vs 62/651). Validation-selected threshold changes test163 ->165/720; linear ridge readout yields22.92% test paired. Neither rescues matching. Late token identity linearly decodable far better than early token identity; length/subtree-length extrapolation poor. These observations do not establish a causal mechanism.

P2b (ordinary held-out, 3-seed means):

| Diagnostic | Initialization | Epoch64 |
|---|---:|---:|
| internal subtree-end rank |85.35%|81.32%|
| slot occurrence start top1 |30.09%|21.67%|
| contextual equality one-leaf rank |99.21%|83.17%|
| contextual equality count-preserving swap rank |99.78%|78.00%|
| contextual equality within-formula rank |94.36%|79.49%|

Deep slot retrieval falls23.60 ->13.30%; all-slot ordinary retrieval19 ->4/720. Boundary probe has strong position baseline; equality probe receives correct subtree spans. At epoch64 ordinary paired equality with continuous contextual features49.21/39.00/51.54%, independent reset-subtree encoding93.81/93.46/93.33%. Exact same inputs reset to same state by construction; sampled distance separation does not demonstrate neural matching or unbounded injectivity. Bilinear final-state/address probe on deep and novel near chance for all three equality types. Random states plus supervised probes can carry useful features without learned reasoning. One atom-renaming permutation does not establish invariance.

## 4. Evidence and conclusions

- Supported: original model can memorize small finite sets; added training addresses part of initial underfitting but does not establish systematic matching. Temporal attenuation occurs; greater retained perturbation does not guarantee better judgment. Certain structural features become less accessible to fixed probes after training, despite improved fit. Simple threshold/readout corrections insufficient.
- Not established: absence of semantic information in hidden states; that BCE alone causes degradation; that the model is fundamentally incapable of matching; that a larger model, better data, earlier conditioning, or a different optimizer cannot succeed. Probe results are correlational and dependent on query features and probe family.
- New hypothesis: final-label supervision may favor shortcuts rather than reusable computation. Training on verified intermediate transformations (substitution, binding, MP, then proof composition) may induce a more useful learned transition mechanism. At test time the mechanism should operate without teacher intermediates; explicit process success and latent reasoning are distinct outcomes. This is a hypothesis to test in E019, not an E018 conclusion. E018 did not run an objective or architecture ablation.
- Important distinction: schema matching is syntactic; derivability under premises is logical entailment; equivalence is mutual entailment (or identical truth functions in classical propositional logic). Train/evaluate separately. Two theorems can be logically equivalent without matching the same schema; noninstances can still be theorems.

## 5. Limits and preservation

Repeated public splits; derived queries correlated; same nested subset draw across seeds; no sealed evaluation. No causal intervention into states, no capacity sweep, no paired-loss training, no process training. Exact symbolic matcher remains zero-parameter correctness baseline. E017 factored comparator/dispatcher relies on symbolic alignment, copying, traversal and reduction, and is not proof of learned autonomous computation. No earlier B model is overwritten.

Original immutable reports:
- [P0/P1](report.md), initial stop protocol [PLAN](PLAN.md)
- [P2a](P2_REPORT.md)
- [P2b](P2_STRUCTURE_REPORT.md)
- [E017 failure](../E017-hilbert-schema-primitives/FAILURE.md)

External artifacts (historical verified hashes from reports; not rehashed or uploaded in this closeout):

| Archive | Bytes | SHA256 |
|---|---:|---|
| microformal_E017_schema_stage1.zip |494859|61688fa7eb5622041c6c9662e7f05bf63d72e7f8f5400f88a6a395a14ffcd9bd|
| microformal_E018_gru_P0_P1_epoch64.zip |2523205|66302ae95e58fc49fc1c65da354073c6f2d7ecf2a1dd582ce835d50f37cd56e9|
| microformal_E018_P2_diagnostics.zip |2995432|28eb880113af9325364e23708b814180064125b421f713dacd799ede877ba860|
| microformal_E018_P2_structure.zip |490299|0ccb0b84053c042eafc30de9234d192bfd18b2b51e1ee7beaf4d781e4432e5bc|

These are conversation attachments, not repository files. Their member manifests and reproduction commands are in original reports. No new execution or archive verification claimed in closeout.

## 6. Decision

E018 is administratively completed with a negative scientific outcome. Do not resume P3–P8 without explicit decision; they remain viable controls. Start [E019](../E019-process-learning-internalization/README.md) under S004. Reconsider trajectory data, process-aligned supervision and computation architecture together at design time; isolate their effects during experiments. No new training initiated by this closeout.
