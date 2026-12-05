# A8.4 — Classical target-first and closed-lemma public pilots

Status: executed public candidate generation and audit; no sealed test, final matched panels, frozen data, model training or benchmark registration. A7-R and A8 ND pilot remain unchanged.

## Methods

1. Sample an implicational target consisting of permuted literal/Horn premises and a target literal. Six motifs: chain, diamond, merge, layered, alternate, signed. A classical unary edge is supplied as not-B -> not-A; AX3 converts it to A -> B. The search parses supplied formulas against a declared finite literal set, derives available literals by least-cost fixed point, then extracts the target dependency plan. It does not receive a teacher path; the sampler deliberately constructs reachable goals. This is restricted goal-conditioned symbolic construction, not general classical theorem proving or a neural T4 test.
2. Compile the plan to a closed Hilbert proof by dependency-aware assumption discharge with eta optimization. Check every resulting certificate in E013. Each retained row contains actual AX3 use.
3. Construct a separate short closed-lemma library from newly proved target cases (including candidates rejected for scoring) and AX1–AX3. Choose two closed proofs, freshen variables, unify major endpoint with minor -> result using occurs check, uniformly instantiate both whole certificates, hash-cons identical actions/dependencies, then MP. Parent provenance recorded. This is a new lemma-level search strategy related to condensed detachment, not an unrelated formal calculus or independent family by definition.
4. Screen against all A1/A2, A7-R fresh and A8-ND endpoints and full unfolded shapes, B005/B006 derive targets, known source judgments, within-panel endpoint instances and copy risk. Limit formula endpoint to 129 AST nodes, certificates to 512 lines and E013 limits; reject rather than pad. No external proof data added to training.

## Executed results

Seed804; cap1600 target attempts and10000 lemma attempts; quota24 per motif and64 composition. 153 actual target attempts, no unproved target plan, 1 size/line limit. 1945 lemma attempts, 1034 unifications succeeded, 911 failed. 86 closed library rows. Shared audit counters include 21 known-goal,47 intra-panel goal,5 known-shape,30 panel-shape,869 copy-risk and6 AX3-free exclusions; these are stage counters, not independent failure counts. All 208 accepted proofs replayed and same manifest reproduced in a second execution.

| Mechanism | Rows | Lines | Min/max lines | Max depth | Max formula nodes | AX3 instances | Derived reuse |
|---|---:|---:|---|---:|---:|---:|---:|
| Target-first |144|20215|31/476|37|323|306|16|
| Lemma composition |64|5124|29/127|17|257|117|0|
| Total |208|25339|29/476|37|323|423|16|

All 208 passed independent classical truth-table evaluation (9368 valuations). Finite rooted Kripke chain of 2 worlds and fork of 3 worlds (217179 valuations tested) supplied explicit upward-closed root countermodels for 194 goals: 134/144 target-first and 60/64 lemma-composition. Thus these 194 are not intuitionistically valid; AX3 use alone does not establish that. Remaining 14 have no witness in the tested frames, not proven intuitionistic. Witness masks and frame definitions in a8-classical-semantic-audit.json.

## Isolation and scoring

Actual A7-R 16K stream replayed, fingerprint414827c6: 445637 nonfinal judgments,565615 AX binding roots,2351024 endpoint comparisons and4559756 forward intermediate-instance comparisons. Zero candidate hits in endpoint alpha/either-instance, intermediate alpha/forward-instance, binding-root alpha or complete unlabeled tree. B005/B006 170 Hilbert certificates (654 H benchmark rows regenerated and archive matched): zero hits, including reverse intermediate direction. Local legacy ZIP CRC and 34+11 SHA256 checks verified; 21170 metadata records,2714 proof certificates. Compact candidate transfer FNV32 f09bbf2f; 58 historical unlabeled shapes FNV32 6ba087e0. Zero exact metadata/endpoint/intermediate/binding matches, bidirectional endpoint/intermediate instances or complete unlabeled tree hits. All 208 retained as public candidates. Complete historical program/subterm comparisons and future auxiliary mixture audit are still outside executed scope. Not a semantic-equivalence exclusion.

Existing execution scorer: oracle208/208,25131/25131 nonfinal judgments, complete valid process208/208. Last binding, last AX formula and missing predictions each0/208. Symbolic controls only, not learned model scores.

## Correlation and difficulty

New raw length/depth panels:69 structural-boundary (<=73 lines and<=18 depth),121 long,0 deep-only,18 long+deep. These are boundary bins, not controlled matched tests. New within-batch large labeled-subtree components202/4/2. Recompute across *retained* ND248, target144, lemma64 and A7-R fresh90 (546 total):3257 related pairs,680 cross-source,13 components with sizes402/57/30/17/15/14/4/2/1/1/1/1/1. Largest includes ND200, target141, lemma61. A shared proper labeled unfolded subtree covering at least half the shorter unfolded proof triggers union; compiler commonality is not automatically full-task leakage. Source parent lineage may imply further grouping. This is not 546 independent families. Semantic coverage improved substantially; structural family independence remains unresolved.

Combined raw boundary bins:91 within training length/depth bounds,231 long,24 deep-only,200 long+deep. No matched factor controls or T1 expression-only panel achieved here. Do not count boundary rows as completed T2/T3 quotas.

## Next A8.5

Stop growing these correlated sources merely for sample count. Establish matched strata using measured DAG length/depth, formula nodes/depth, variable count, axiom composition and reuse. For T1/T3-F use deliberate same-program controlled formula transformations, label as instance generalization; for structural holdouts select whole source/lemma components and separate high-level motif lineage from compiler subtrees. Explicitly design short deep-only programs and alternative direct classical proof constructions without repeated deduction-theorem compilation. Report feasible cells, unmatched cases, and family-macro metrics. T4/T5 remain separate. Target1200/100 families not achieved, private custodian seal not created, native filesystem export unexecuted, training not authorized.

## Artifacts
- build-classical-test-pilot.mjs / a8-classical-pilot.json
- a8-classical-train-audit.json / a8-classical-benchmark-audit.json / a8-classical-legacy-audit.json
- a8-classical-semantic-audit.json
- a8-combined-correlation-audit.json

Executed generator, two deterministic replays, kernel, audit and scoring in connector V8; historical archive scan in local Python. Candidate manifest stores goal, metrics and provenance, not full certificate bytes; reproduce via pinned generator inputs. Native CLI export not verified. No new neural experiment.
