# A8.6-T4-R — candidate-space diagnosis and dynamic AX proposals

Status: executed public diagnostic. No training, sealed confirmation, or T5 execution. Prior T4 artifacts and A7-R remain immutable. No new goals generated.

## 1. Frozen baseline and witness coverage

Replayed all 74 original fixed/goal searches on the same 37 unique goals and checked status, expansions, AX/MP expansions, proposal counts, duplicate/invalid counts and proof lengths against the saved baseline. 34 positives (10 B005, 24 chain); 3 B005 negatives. Original 4096-expansion limit, formula nodes 512, formula depth 64, proof lines 256; 18-entry goal-derived pool except where smaller finite pool.

Audit exact required AX binding roots and complete AX lines in each reference; both rebalanced references per chain are reconstructed and kernel replayed. The primary coverage aggregate uses B005 witness and shallow rebalanced chain witness. All 34 primary witnesses are admissible within the task alphabet and formula/line limits.

| Group | Covered distinct bindings (summed per goal) | Covered AX lines | Entire primary witness covered |
|---|---:|---:|---:|
| B005 positives | 38/108 | 43/132 | 7/10 |
| Chain | 277/771 | 119/780 | 0/24 |
| Total | 315/879 | 162/912 | 7/34 |

Missing reference bindings alone do not establish unreachability because alternative proofs may exist (H08 is a concrete example: solved with partial reference coverage). Test the actual original finite AX universe and its MP closure separately. All 26 initially unsolved positive goals reached a fixed point without the goal, in 6830–7376 AX/MP expansions, below the separately declared 100000 diagnostic cap. Thus increasing budget alone, while keeping the original finite AX proposal universe and kernel bounds fixed, cannot solve these goals via MP. Not a theoremhood claim for unrestricted Hilbert logic.

## 2. Privileged controls, not autonomous scores

For all positives, append missing primary-reference bindings to the original pool, then enumerate the full AX universe with the original fixed/goal-ranked scheduling and 4096 budget. Separately prepend only missing exact reference AX instances to the original proposals (sparse privileged injection), and replay the exact primary reference action sequence as oracle. Do not add these scores to the autonomous result.

| Control | All 34 positives | Original 26 failures |
|---|---:|---:|
| Original fixed or goal-ranked | 8 | 0 |
| Augmented pool, fixed | 7 | 0 |
| Augmented pool, goal-ranked | 8 | 0 |
| Sparse missing AX instances prioritized, fixed | 15 | 7 |
| Complete reference action oracle | 34 | 26 |

The augmented pool on the 26 failures has 25–74 entries and 16875–416176 AX candidates (chain 38115–83205); larger coverage does not imply usable scheduling. Sparse injection solves both B005 failures and 5 chain failures. The remaining failures do not establish that MP is the exclusive bottleneck: AX expansion scheduling, distractor count, and MP scheduling remain entangled. Complete oracle 1790 proposed actions total; proof replay charged separately.

Follow-up AX-only control: give only the distinct primary reference AX instances sorted canonically, remove all reference MP instructions, and run indexed FIFO MP closure; no witness order/parents/judgments supplied to closure. This is highly privileged and also removes distractors. All 34/34 solved (10/10 B005, 24/24 chain), 1815 expansions total (912 AX +903 MP), at most 181 per goal; 3280 separate reconstruction/replay calls. Chain expands 1536 actions total, at most 73 each. This demonstrates that simple MP closure suffices with a small curated useful AX set for this pilot, not that a learned model has MP competence or that MP scheduling cannot matter in a large distractor-rich space.

Artifacts: diagnose-t4-coverage.mjs, a8-t4-coverage-diagnostic.json, run-t4-ax-only-closure.mjs, a8-t4-ax-only-closure.json.

## 3. Goal-only inverse AX matching (restricted symbolic solver)

New baseline reads only published observation (goal, trusted AX schemas, allowed alphabet, bounds); labels used only after search. It matches the consequent of each trusted axiom schema against a desired formula, instantiates the antecedent, verifies the closed implication by E013, and searches backwards from B to A for a goal A->B. The found path is compiled by explicit AX1/AX2/MP transitivity; identity A->A uses a separate explicit five-line macro. Two orders: fixed FIFO, structural priority. No reference binding, chain, or proof supplied. Both enforce 4096 proposal attempts and search derive calls, including failed schema matches and compiled instructions; independently verify final certificate. Proposal semantics and external computation differ from prior forward search, so equal numerical caps do not imply compute matching. The mechanism is intentionally aligned with the publicly known chain construction and is not a general theorem prover.

| Panel | Previous goal-ranked | Inverse FIFO | Inverse structural priority |
|---|---:|---:|---:|
| B005 positives | 8/10 | 5/10 | 5/10 |
| Chain | 0/24 | 24/24 | 24/24 |
| Total positives | 8/34 | 29/34 | 29/34 |
| B005 negative false positives | 0/3 | 0/3 | 0/3 |

Chain FIFO 10548 proposal attempts, structural priority 2058 (52–148 each), ~80.5% reduction. All inverse chain witnesses replay, 31–67 lines, 1176 total versus 1536 for the paired supplied references, 23/24 strictly shorter. No minimum-proof claim; one chain family. Inverse solver misses H06–H10; previous forward solver solves H06–H08. Union 32/34 positives (H09/H10 unresolved) is an overlap analysis of separate runs, NOT a shared-budget portfolio score. The non-implicational negative HN1 is not applicable, not a proved negative by the inverse solver. No false positive.

Artifacts: run-t4-inverse-axiom-pilot.mjs, a8-t4-inverse-axiom-results.json.

## 4. Interpretation and next gates

Evidence for this public pilot: (i) exact finite-space insufficiency on all 26 failed positives; (ii) useful AX instance proposal and selection matters, not merely pool enlargement; (iii) with curated AX instances, conventional MP closure is enough; (iv) goal-conditioned structural proposals solve an entire aligned family without witness access, but miss five B005 positive cases. Do not infer general learned reasoning, model architecture sufficiency, or independent-family transfer.

Next A8.6: separate AX substitution construction, instance ranking, and MP dependency selection in the action interface; retain unrestricted scorer and count every external symbolic proposal/derive call. Evaluate the goal-only candidate generator on diverse already-existing public ND/classical targets (not new mass generation), then investigate hard H09/H10 via bounded goal-conditioned subgoal search. For T5 design a small matched relation/entailment/transfer pilot independent of the supplied-program task. No training until remaining benchmark/legacy audits, family split/seal, native replay/export and architecture/compute protocol gates. Avoid tuning and then claiming confirmation on these public targets.

All numerical results actually executed in connector V8 with pinned repository source, not native filesystem CLI. Native Node available but GitHub DNS still fails in container; native export remains unverified. Manifests store source pins, per-goal results and successful proof programs. No new benchmark/dataset registration or training run.
