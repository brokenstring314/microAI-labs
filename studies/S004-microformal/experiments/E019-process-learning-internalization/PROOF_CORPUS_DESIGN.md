# E019 — Proof-first corpus design recommendations

**Status: owner-approved direction; proposed implementation, not a frozen training protocol.** This supplement to [DESIGN.md](DESIGN.md) records the owner's priority decision: proof acquisition is more urgent than learning low-level computation. Keep the original hypotheses H1–H3 and the 50,000 trainable-parameter ceiling. No neural training is authorized by this document.

## 1. Scope and priority

The immediate objective is to learn to construct valid, compositional Hilbert proofs, not to imitate every internal operation of the symbolic teacher. Use the existing AX1/AX2/AX3 and MP system and E013 verifier.

Prioritize complete proofs, varied proof skeletons, multiple derivations, invalid proof detection and repair, controlled counterfactuals, and matched supervision views. Explicit axiom substitutions and MP dependencies remain part of proof-level records. Existing primitive-task data may be retained as a diagnostic/control, but do not spend the next phase generating new traces of pointer movement, subtree traversal, copying, elementary comparison, or individual unification operations. These are deferred, not rejected; revisit if proof-level experiments identify a specific bottleneck.

## 2. Starting assets and provenance

Prior conversation pilots reported 320 exploratory trajectories and a larger 20,800-record candidate corpus (16,000 train plus 1,600 each validation/test/OOD). A separate pmGenerator import pilot reported 1,000/1,000 certificates replayed by the E013 kernel, 679 distinct axiom-label-erased tree shapes, 27,794 AX/MP lines and 61,851 expanded steps (including substitutions). Only the first 50 imported traces were exported locally in that pilot. These are historical conversation results, not a newly reproduced or repository-frozen corpus. Recover the archives and verify their checksums before reuse; regenerate where necessary.

External source: [pmGenerator](https://github.com/xamidi/pmGenerator), [published proof list](https://github.com/xamidi/pmGenerator/blob/master/data/top1000SmallestConclusions_1to39Steps.txt). Record immutable upstream revision, source file hash, license and any modifications. Check redistribution terms before vendoring external material. The prior import used source blob f73bc8c59a71be1d84e97e8fb9af78971b49cbfa and E013 core blob d3600ec23b89358486f22786d744ebb6c649e779; recheck these when reproducing. Convert D-notation to explicit AX substitutions and MP references; translate negation to implication into falsity. Verify every expanded proof and its alpha-normalized endpoint against the independently trusted E013 system. Keep provenance separate from model observations. No external generator or source file is added by this planning change.

## 3. Work packages (in execution order)

### A1 — Complete proof bank and diversify skeletons

Persist or reproducibly regenerate all 1,000 imported proof skeletons and full verified certificates. Integrate the existing native proof generator as another source, not a replacement. Record unique labeled trees, unlabeled trees, dependency DAGs, distinct derived endpoints, shared subproofs, AX/MP counts, and depth. Uniformly substitute whole formulas throughout each proof to derive controlled variants only after assigning split groups. Do not count alpha renaming or substitution variants as independent skeletons.

### A2 — Multiple paths to the same conclusion

Generate alternative proofs using bounded symbolic enumeration, alternate derivation DAGs, or valid transformations. Target distinct dependency structures rather than merely permuting independent lines or adding unused premises. Retain several valid linearizations where useful, but mark them as the same DAG. Group all proofs of the same normalized endpoint, template variants and alternate paths within one split. Store witnessed legal alternatives where known; do not label unknown alternatives illegal. Evaluate free-running proofs by certificate validity and target equality, not exact reproduction of one reference trace. Report actual proof search budgets and failures.

### A3 — Invalid proofs, error localization and repair

Build matched corruptions of verified proofs: inconsistent axiom substitutions, mismatched MP antecedents, wrong dependencies and invalid claimed conclusions. Keep corruption metadata private; retain a valid prefix and verify the earliest invalid action or judgment. Include valid controls with similar length, formula shape and token distributions. For repair, require a verified corrected continuation, not necessarily the original teacher path. Distinguish invalid proof from false theorem; use semantic countermodels for negative theoremhood or entailment labels, never search timeout. Keep originals, corruptions and repairs together in one split.

### A4 — Counterfactual proof tasks

Hold the observable context fixed while changing a relevant premise, axiom substitution, dependency or goal. Verify whether legal actions or achievable goals change; balance paired examples and include label-preserving controls. Start with the existing Hilbert system. Configurable axiom-system counterfactuals may follow only with independently checked specifications and clear provenance; no broad cross-system corpus is required for the initial proof-first stage. Never infer global nonderivability merely from removal of a premise or a failed bounded search.

### A5 — Matched supervision views

Build one canonical source record and materialize aligned views rather than unrelated datasets:

| View | Teacher supervision |
|---|---|
| V0 | Endpoint only |
| V1 | Verified AX/MP proof sequence with dependencies |
| V2 | V1 plus explicit intermediate axiom substitutions and partial-template states |
| V3 (deferred) | V2 plus elementary unification/traversal/comparison traces |

Use identical source problems, group splits and test observations across the active views. If the goal is given as input, predicting the goal itself is not a meaningful endpoint-only control. For goal-conditioned proving use a nontrivial common endpoint (e.g. verified proof completion outcome under a fixed generation interface); for result prediction hide the endpoint. Specify the common interface and loss before training; otherwise restrict endpoint-only comparisons to tasks where the answer is genuinely withheld. Keep V3 for a later targeted ablation. Match parameter and inference budgets, record actual labeled tokens, updates and compute proxies, and consider an irrelevant-intermediate supervision control.

### A6 — Difficulty and scale

Proposed nested training sizes: 1K, 4K, 16K, 64K trajectories; 256K only if the learning curve warrants it. Start with a 100–500 record inspection sample and a 1K proof-focused pilot. Build a 16K candidate training set after the proof bank and audits are in place, not by automatically appending 16K variants to the earlier corpus. The 16K figure refers to train trajectories, not unique proofs or steps. Candidate proof depth buckets: shallow / medium / deep, with boundaries fixed from the generator distribution before model results. Cross difficulty with data size; report actual AX/MP length, DAG depth, branching, repeated references, expression size/depth, variables and substitution complexity separately. Keep a fixed independent evaluation panel across scale sweeps and a longer/deeper OOD panel. Report unique skeletons, endpoint families, trajectories, steps and serialized tokens; avoid treating related variants as independent examples. Actual quotas remain proposed until inspected.

### A7 — Split isolation, audits and freeze

Group before augmentation using source family, normalized endpoint, template/substitution lineage, context and proof DAG/tree identity; merge groups linked by alternate paths, paired counterfactuals or corruptions. Audit exact and alpha-equivalent inputs and endpoints, systematic substitution/instance relations, full skeleton overlap, shared subproofs and intermediate formula overlap. For structural OOD hold out skeleton families or composition motifs; do not require zero overlap of elementary shared AX/MP primitives. Report if group connectivity makes intended split sizes impossible; redesign or quarantine rather than silently splitting siblings. Audit B005/B006 targets and provenance; overlapping examples are calibration only and cannot establish independent confirmation. Public imported proofs are not sealed tests; generate a separate held-out confirmation corpus and keep its targets out of training and tuning.

## 4. Data format and acceptance gate

Keep canonical observations, teacher labels/certificates and private metadata separately joinable by opaque IDs. Store supplied axioms, initial state, optional goal, legal action interface and declared budgets in observations; never include hidden substitutions, target-dependent proof IDs, source tree strings or teacher future states unless the task explicitly supplies them. For each proof retain AX substitutions, MP references, derived formulas, dependencies and alternate witness IDs. Intermediate partial templates are not certified theorem lines.

Before selecting a model or starting training:
- Replay 100% of positive proof certificates with the trusted E013 kernel; verify each retained repair and each negative's claimed failure condition. Where relevant independently check semantic countermodels.
- Inspect representative samples from all sources, tasks and difficulty panels; include hard same-shape negatives and assess superficial shortcut features with simple baselines.
- Require no unintended exact/alpha-equivalent endpoint or lineage leakage across train and independent evaluation; report shared subproof statistics and structural overlap explicitly.
- Freeze source revisions, generator/config/seed, split manifest, observation schema, counts, checksums, evaluation metrics, budget and acceptance thresholds before training. Preserve historical archives and allocate permanent D/R IDs only when the corresponding versioned objects actually exist under lab standards.

## 5. Deferred work and decision record

The owner explicitly deprioritized bottom-level computational traces in favor of proof data. Do not block proof-bank construction on designing a universal computational instruction set or supervising unification internals. Retain this direction for a later experiment/ablation if proof-level evidence warrants it. H2 endpoint transfer and H3 latent internalization remain subsequent stages, not current accomplishments. This document adds design recommendations only; it does not claim a new corpus build, model run, sealed evaluation, or verified generalization.
