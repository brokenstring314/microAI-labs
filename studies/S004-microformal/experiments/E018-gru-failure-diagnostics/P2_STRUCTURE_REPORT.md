# P2 follow-up: frozen structural readouts

Completed. No P3 or neural training. Three seeds 42/43/44 at initialization and epochs 12/32/64: twelve frozen original 6,017-parameter GRUs. Original P0/P1 archive and its manifest verified; checkpoint bytes and tensors unchanged. Readout fits are closed-form standardized ridge (alpha=1) trained only on original train, separately per checkpoint. Source data reused; not sealed.

## Panels
Derived 8,266 internal nonroot subtree-end paired queries, 9,688 schema occurrence-to-formula-start retrieval queries (all prefix positions as candidates), 4,433 equality pairs (1,895 one-leaf, 1,311 count-preserving swaps, 1,227 same-formula distinct-address comparisons). Independent prefix open-slot parser validated spans; prefix tokens all start subtrees, so start classification is trivial. Train 4,722/5,600/2,445. Test/deep/novel alignment 1,120/1,120/1,008; equality leaf 210/217/232, swap 153/211/146, within 130/137/184. Swap negatives preserve tree shape and token multiset and are checked as noninstances. Same-formula panel compares equal vs unequal repeated-slot pairs in one identical formula. Atom permutation is a fixed cycle applied to held-out copies, not independent examples. No cross-split whole-formula alpha overlap introduced by swaps under original audited classes; subterms can overlap. Literal-only corruptions excluded from equality. Correct boundary not given to boundary probe, true slot address not given to retrieval; equality probes receive both exact subexpression addresses/boundaries. Position/length metadata supplied. Contextual features include endpoint/preceding states, fixed abs-difference/product features; reset encodings are external segmentation. No claim of autonomous parsing or learned equality.

## Results
Three-seed averages, percent. Boundary and equality: rank with half credit ties (not binary threshold accuracy). Alignment: strict unique top1. 

|Epoch|Boundary test/deep/novel|Alignment test/deep/novel|Contextual equality test leaf/swap/within|
|---:|---|---|---|
|0|85.35/84.86/85.14|30.09/23.60/32.87|99.21/99.78/94.36|
|12|83.21/82.29/84.53|25.57/16.07/24.77|88.25/87.36/86.92|
|32|83.14/81.81/82.83|21.70/15.09/20.40|84.76/82.35/83.59|
|64|81.32/78.85/82.57|21.67/13.30/21.20|83.17/78.00/79.49|

Boundary address-only rank 72.34/70.63/74.08. Alignment address-only 7.50/.27/15.18; uniform 3.37/1.41/3.94. All-slot retrieval test: initial 19/720, epoch64 4/720; deep epoch64 1/720. Contextual equality epoch64 deep rank 73.73/74.09/66.67, novel 80.46/79.68/71.74. Ordinary threshold paired accuracy initial 70.95/77.56/65.90, epoch64 49.21/39.00/51.54. Isolated-subtree readout epoch64 ordinary paired 93.81/93.46/93.33. Exact bag equality rank 100% on one-leaf, 50% on swaps. Isolated reset L2 <=1e-6 for all equal and >1e-6 for all unequal epoch64 across all panels; initial ordinary also 100%, initial deep unequal 95.85/98.89/94.89. Identical input reset states are identical by construction; externally given segmentation and distance comparison, no learned equality algorithm or collision-free guarantee.

Additional post-hoc bilinear final-state/address ridge controls additive-query limitation: epoch64 equality rank test 59.21/51.63/57.69, deep 52.23/51.34/51.58, novel 55.03/50.23/50.54. Renamed epoch64 deep alignment 13.51%, contextual swap rank72.99%; original classifier paired test/deep/novel 163/77/94 of720, renamed 199/82/119 of720. No robust invariance claim based on one permutation.

## Interpretation and reproducibility
Some contextual structural features are accessible already at random initialization and become less accessible under the original training and these probes, despite improved training fitting and perturbation retention. This does not prove structural information absent or random GRU actually reasons; fixed probes, position bias, known boundaries, correlated derived queries, repeated public evaluation, no causal isolation of architecture/parameters/learning objective. Isolated encodings improve. P3 remains next matched objective test, then P4. No P3–P8 executed.

External conversation archive microformal_E018_P2_structure.zip, 490299 bytes, SHA256 0ccb0b84053c042eafc30de9234d192bfd18b2b51e1ee7beaf4d781e4432e5bc; summary SHA256 a0a086f0a51f9441f2d956ecbeffa9700f7861d5860e986b58f0318fbe07cb2c; probe.py SHA256 b38137ae16a40aa9281c815d10b17f24c9e6aa105189b836e55ed76b45421af0. ZIP integrity and member manifest checked. Source, panels, all seed results, protocol, logs and aggregate summary included. Extract alongside P0/P1 bundle and run probe.py, extra.py, summarize.py. Sequential main ran seed42 and partial seed43; cached workers finished 43/44; three duplicate seed43 results exactly identical. Extra first attempt missing rename helper fixed and all 12 states completed. No ongoing processes. No new R IDs. Archive external, not GitHub file.
