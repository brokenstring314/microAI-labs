# A3 — Invalid proof detection, first-error localization and verified repair

Status: exploratory, core generation and verification complete; public candidate quarantine. No neural training. A1/A2 preserved. See [generator](build-proof-errors.mjs), [statistics](proof-errors-summary.json), [proof-first design](PROOF_CORPUS_DESIGN.md).

## Method

Use all 1,590 A1+A2 proof records. Deterministically attempt one matched pair per parent and per family, keeping the goal, proof length and most visible content fixed where possible. The four families are:
- ax_binding_claim: change one AX substitution formula while retaining the original claimed judgment. The modified axiom instance is legal; the claim is not its result.
- mp_reference: replace exactly one MP reference with another in-range earlier line; reject candidates that still legally match. Prefer same-shaped and same-token-multiset referenced formulas.
- line_claim: change one claimed formula using a variable swap or replacement while keeping the action unchanged.
- goal_mismatch: globally rename two atoms to obtain a second provable goal; pair the renamed valid certificate with the original certificate under that same new goal. All original proof lines remain valid but the target is not reached. There is no erroneous line; the label is wrong_goal with null line index.

Budget: at most 16 positions per family, 24 formula-mutation candidates, 64 reference candidates per position. Deterministic FNV-1a rotation and candidate preference, no sampling seed. Use only existing variable names for leaf substitutions, or global renaming for the goal case. Preserve the complete original suffix; replay stops at the first error and does not trust subsequent claims. Every positive control and repaired certificate is verified against the independently trusted E013 system. Repairs restore one field for local errors or rename the certificate for wrong-goal cases, never change the requested goal. Where available, store an additional exact-goal, different-shape whole-proof witness; these are replacement proofs, not necessarily prefix-preserving repairs.

## Results

6,228 pairs, 12,456 observations, 6,228 primary repairs; all 1,590 source records covered. Family counts: 1,567 AX binding/claim, 1,588 MP reference, 1,567 incorrect line claim, 1,506 wrong goal. Skipped 132 family-parent attempts where no candidate was found under the generation rules. 2,514 pair records have an additional verified exact-goal alternative witness (702 distinct witness parents). No retained audit failures. Total checker passes: 18,684; successfully derived line checks: 482,455; positive certificate verification calls: 14,970, including controls, repairs, and alternative witnesses. Counts are correlated views, not independent proofs or theorems.

## Matching and shortcut risks

All local corrupted formulas preserve original tree shape; MP mutations leave formulas unchanged. Token multiset equality for altered AX-derived versus claimed formulas: 823/1,567; claimed formula mutations: 1,553/1,567. MP reference replacement matches the original referenced formula shape in 441/1,588 and token multiset in 461/1,588 (separate marginals). Goal formula multiset preserved in 865/1,506 global renamings. These metrics are not proof that shortcuts are absent.

First-error quartile counts (zero-based line index relative to proof length):
- AX: 695, 420, 305, 147.
- MP: 76, 246, 381, 885.
- line claim: 379, 421, 345, 422.
- wrong goal: no error line.

AX and MP error positions are skewed; later work should balance eligible positions or report stratified baselines and difficulty. Wrong-goal checks can be solved by exact endpoint comparison, so evaluate separately rather than treating them as evidence of proof reasoning. Restoring the original field is a teacher repair, not evidence of autonomous repair. Controls can repeat across families. Before freezing, audit exact duplicates, positional and token-frequency shortcuts, stronger same-shape/reference matched subsets, and B005/B006 overlap. All goals in A3 are provable; none of these negatives is a theoremhood negative or a semantic countermodel.

## Data format and reproduction

Use Node >=18 and the pinned pmGenerator source specified in A1. From repository root:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/build-proof-errors.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-proof-errors
(cd /tmp/e019-proof-errors && sha256sum -c SHA256SUMS)
```

New output directory required. The CLI checks pinned Git blob hashes for upstream, kernel, A1 and A2, regenerates both parent banks, then exports observations.jsonl (system, goal, claimed steps), labels.jsonl (validity, first error, verified repair and optional whole-proof alternative), private-pairs.jsonl (edits, parent IDs, provisional groups and provenance), summary.json and SHA256SUMS. Opaque join IDs and export order are deterministically permuted; strip IDs and order information before model input. Keep pair metadata and teacher labels out of observations. All 12,456 IDs unique. Alternative witnesses do not cross inherited provisional groups. No actual splits yet.

The exact committed generator at 821805df554d18b1a972a269993c73b06c87d807 was retrieved and run twice with the pinned A1, A2, upstream and kernel contents in connector V8. Pair records, summaries and export order serialized identically. Native Node CLI and full JSONL filesystem export remain unexecuted. No upstream data vendored. No permanent dataset ID assigned yet.

Next: A4 counterfactual proof tasks (matched changes in supplied premises, axiom substitutions, dependencies or goals, verified under the specified formal system). Keep A3 corruption families and A4 condition changes distinct; preserve lineage, do not infer nonderivability from bounded search, and defer low-level computation traces. A5 supervision views, A6 scale/difficulty and A7 final independence audits remain pending.
