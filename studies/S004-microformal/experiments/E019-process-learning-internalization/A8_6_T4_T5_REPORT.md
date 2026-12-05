# A8.6 completion of initial public T4/T5 evaluation infrastructure

Status: public development pilots executed; no neural training, no independent seal, no evidence yet for H1/H2/H3. This report supersedes the pending T5 status in earlier design drafts. A7-R and earlier artifacts unchanged.

## T4: cross-family goal-only search

Select 2 retained targets per existing generator family (minimum and maximum reference line count among eligible <=256 lines, <=512 max formula nodes, <=64 formula depth; deterministic ID tie-break). 15 families, 30 distinct targets: 16 ND, 12 classical target-first, 2 closed-lemma composition. This is a small stratified diagnostic, not a representative random sample or independent-family holdout. No new target generation. Search receives only goal, trusted system and alphabet/bounds. Reference lengths are private selection metadata.

| Panel | Previous inverse AX path | New intuitionistic subgoal | New classical subgoal |
|---|---:|---:|---:|
| Existing B005 positives | 5/10 | 9/10 | 10/10 |
| Existing chains | 24/24 | 0/24 | 24/24 |
| New ND | 0/16 | 16/16 | 16/16 |
| New classical target-first | 0/12 | 0/12 | 10/12 |
| New lemma composition | 0/2 | 0/2 | 1/2 |
| Total positive | 29/64 | 25/64 | 61/64 |

Existing inverse scores from previous pinned pilot, new 30 fixed/goal inverse runs 0/30 each. New subgoal solver uses explicit symbolic backward implication introduction, context applications, AX matching, optional AX3 contraposition from context or goal transformation (one recursive goal transformation per path), deduction theorem with eta reduction; not a neural policy. Both arms charge search checks, compiler nodes and output instructions, max 4096 proposal attempts and derive calls, search depth cap 24, final AX/MP proof <=256 lines; independent certificate replay separately counted. Proposal semantics and external computation differ across methods; no wall-clock or FLOP parity. All accepted proofs replayed against E013; 0/3 negative false positives for subgoal arms. Search failures never treated as nonderivability. H09 composition 161-line witness -> 15-line generated proof, H10 double negation introduction 35 -> 13. No minimal-proof claim.

For 30 cross-family targets, classical solver found high-level proof terms for all 30, compiled 27 within bounds. The three rejected high-level proofs have 515, 846, 405 output lines, versus reference 53, 239, 127. Separate 512-line diagnostic solves only 405-line case; other two remain over budget. Keep strict primary result 27/30; proof found in an intermediate calculus is not accepted until valid AX/MP replay. Further compiler optimization is not needed to start A8.7; retain this as a diagnostic. Do not silently repair or substitute teacher proof. Replayed all 67 original+cross rows and metrics exactly and recorded noncryptographic program fingerprints; hard H09/H10 programs included.

Artifacts: run-t4-subgoal-pilot.mjs, a8-t4-cross-family-results.json, a8-t4-compiler-limit-diagnostic.json. Programs reproducible by pinned solver; original T4 37 goals unchanged.

## T5: relation and rule-conditioned transfer pilot

Initial v1 140 observations/70 pairs. Preserve v1. Length-only entailment heuristic scored 16/24 (8/12 pairs). Refined v2 replaces its semantic pairs with harder matched examples (24 equivalence +24 directional entailment); keeps 64 schema and 28 step observations, adds 12 equational axiom-ablation observations. Refined v2 152 rows/76 pairs. Independent observation-only symbolic baseline 152/152, all pairs correct, 32/32 positive bindings exact. Constant yes/index-0 and length heuristic each 76/152, 0/76 pairs; length-only entails now 12/24, 0/12 pairs. Missing predictions zero correct. No claim that all shortcuts eliminated. Synthetic examples and visible shared primitive rules are public calibration.

| Task | H | E | R | Total rows |
|---|---:|---:|---:|---:|
| schema_match + positive binding extraction | 24 | 24 | 16 | 64 |
| equivalent | 24 | 0 | 0 | 24 |
| entails | 24 | 0 | 0 | 24 |
| rule_conditioned_step | 4 | 12 | 12 | 28 |
| equality_entailment, empty reduced system | 0 | 12 | 0 | 12 |
| equality_entailment, nonempty reduced system | 0 | 10 | 0 | 10 |
| Total refined + supplement | 76 | 58 | 28 | 162 |

Schema match: equal tree shape and token bag positive/negative with repeated-variable inconsistency at a single occurrence; correct bool plus separate exact bindings. Distinguish schema nonmatch from semantic falsity. Equivalence: nonconstant Boolean functions; compare same-right-shape and same-right-bag positive/negative, evaluate full truth table. Entailment: directional strict entailment and its reverse negative, both entire formulas matched on size, shape and token bag. Explicit negative assignments. Refined label construction enumerated 1312 valuations; observation-only oracle used 818 with early counterexample stop. Rule-conditioned step: same goal, same candidate IDs, same visible system ID; permute supplied rule definitions, require different correct candidate index, 28 independent kernel witnesses. This tests rule conditioning under explicit schemas, not theorem nonderivability or cross-system learned transfer. Equality semantic ablations: exact goal unchanged, axiom set changes, positive replay and genuine finite-algebra countermodel for negative. Six initial pairs had empty reduced axiom sets; five additional pairs selected from B006 with nonempty retained laws (LD/RD, COMM/ASSOC, IDEM/COMM+ASSOC, RD/LD, ASSOC/COMM). Regenerated full B006 E archive and checked exact match; replayed all five positives and verified all retained axioms exhaustively in two-element countermodels (40 axiom valuations). Separate observation-only model enumeration plus bounded target-ordered rewrite search solved 10/10 supplement, 5/5 pairs; 740 axiom valuations,235 target valuations,139 rewrite expansions. Combined independent symbolic scores 162/162 and 81/81 pair-correct, all public. B006 overlap is deliberately calibration; no held-out independence claim. RA semantic axiom ablation not implemented, RA local step and schema panels only. No learned transfer or latent state experiments.

Score exact binary outputs/candidate index sets; missing wrong, unknown/duplicate ID rejected. Bindings exact per key for positive schema cases. Pair all-correct, task/system macro; no pooled iid inference. Observations separated from labels, source/proof metadata, pairs; remove join IDs before feeding any model. V2 shuffled order; supplement source IDs also private. For future sealed panels group matched siblings, source/theorem schema, generator motif, shared proofs; no use of public panels as hidden confirmation.

Artifacts: build-t5-transfer-pilot.mjs, a8-t5-public-observations.json, a8-t5-public-labels.json (historical v1); refine-t5-transfer-pilot.mjs, a8-t5-refined-observations.json, a8-t5-refined-results.json; build-t5-retained-axiom-pilot.mjs, a8-t5-retained-axiom-observations.json, a8-t5-retained-axiom-results.json.

## H2 downstream transfer protocol (design, not executed)

A8.6 defines usable public observation and scoring interfaces. Freeze the process-trained and endpoint-only matched core checkpoints (plus random-init control) under the same architecture, parameter ceiling <=50K including adapters and heads. Separate:
- frozen core + identical task readout architecture and common readout fitting examples/update budget;
- fine-tuned core + matched adaptation examples/update/compute budget;
- true zero-shot only if common task interface already supports outputs without fitting.

Use same serialized input representation and explicit supplied schemas on all arms; do not include teacher proof, target labels, source IDs or externally computed relation feature. Count symbolic parsing/matching/rewriting, search, memory and neural forwards separately. For schema measure exact match and binding accuracy; for semantics binary accuracy, calibration and pair both-correct; for rule-step exact candidate-set and paired switches. Evaluate per task/system, by source family, known and novel schema shape/held-out rule families. H2 primary comparison is process vs endpoint-only under matched readout; random core baseline measures learnability from readout alone. Freeze split, head parameter count, data and compute budget, primary acceptance thresholds and seeds before actual training. No use of public T5 rows for final claim. T5 latent rollout/interventions require competent trained checkpoints and remain deferred to H3 stage, not executable now. A8.7 must independently reserve and audit confirmation families; do not conflate rule-name remapping with actual cross-system transfer.

## Native reproduction and exit gate

All reported runs actually executed in connector V8 using pinned source. Native Node 22.16.0 present; current git ls-remote fails DNS github.com. Added replay-a8-6.mjs to reconstruct T4, both T5 versions and retained-axiom supplement, compare pinned blobs/manifests/metrics/fingerprints, emit separated JSONL and SHA256SUMS. Native wrapper authored but not executed in repository checkout; no claim of successful native export.

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/replay-a8-6.mjs /tmp/e019-a8-6
(cd /tmp/e019-a8-6 && sha256sum -c SHA256SUMS)
```

A8.6 initial public T4/T5 infrastructure is complete enough to enter A8.7; not a completed hidden benchmark or actual H2/H3 result. Remaining before training: remaining exposure/legacy/benchmark/new paired-family audits, independent seal and native replay, common architecture/supervision and compute protocol. A8.5 full independent matched quotas remain unmet; decide scope before freeze rather than unbounded expansion. No new D/B/M/R registration, no model trained.
