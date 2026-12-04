# A4 — Counterfactual premise and goal-conditioned proof tasks

Status: exploratory candidate quarantine; generation and verification complete, no frozen training data or neural training. A1–A3 preserved. See [generator](build-proof-counterfactuals.mjs), [statistics](proof-counterfactuals-summary.json) and [design](PROOF_CORPUS_DESIGN.md).

## Scope and method

A4 deliberately changes the mathematical task condition, rather than corrupting a submitted proof as in A3. The initial implementation has two task families. Configurable axiom-system switches, additional substitution-conditioned tasks and richer multi-step goal-conditioned search are deferred; the owner requested proof-first work. All formulas use the existing Hilbert signature and AX1/AX2/AX3, MP. No bottom-level computation traces.

### Premise entailment

For each chain length 2–9, each of four formula styles (atom, negated atom, guarded atom, guarded negated atom), and each of three edit kinds (start, middle antecedent, middle consequent), construct a panel with:
- Original assumptions and a verified MP chain deriving the goal.
- Exactly one premise changed to break the chain, holding goal and all other assumptions fixed. Replace with a variable already present in an irrelevant assumption. Formula shape and variable vocabulary preserved. Independently evaluate a concrete Boolean countermodel: all changed assumptions true, goal false.
- Exactly one irrelevant assumption changed, holding the goal fixed; same valid MP chain remains usable.

The positive witnesses are premise-relative, not theorem certificates from an empty ledger. Initial formulas are explicit assumptions, syntax-checked, and subsequent actions are verified with trusted E013 derive; no assumption is passed off as an unconditional theorem. Negatives have genuine semantic countermodels.

### Certified goal switch

Choose up to 128 evenly spaced representatives of distinct alpha endpoints, sorted by source proof length then ID, from the 1,072 eligible MP-derived A1/A2 targets (max 64 endpoint AST nodes). Given a certified theorem T, append two AX1 instances T -> (X -> T), T -> (Y -> T) and one distractor W -> (Z -> W), where X,Y,W,Z are fresh atoms. Cycle through six permutations of appended axiom lines.

Hold the prefix fixed and request X -> T, Y -> T or W -> T. Enumerate every ordered pair of prior ledger lines, check matching MP candidates with E013, and retain the entire witnessed goal-specific action set. X and Y each have a unique legal goal-reaching action; sets disjoint. W is visible in the context, but no one-MP action reaches W -> T. Verify that W -> T is nevertheless a theorem by adding its own AX1 instance and applying MP. Thus the negative label is only unreachable in one MP with this ledger, not non-theoremhood.

For both reachable goals, change only the distractor AX1 substitution and verify the legal goal-action sets remain identical. The goal is an input; the supervised target is the action/reachability, not copying the goal formula. Prefix is supplied context, not teacher future lines.

## Results

224 panels, 928 rows: 96 premise panels (192 positive rows, 96 negative; 96 label flips and 96 label-preserving pairs) and 128 goal panels (512 reachable rows, 128 unreachable-in-one-MP; 128 disjoint action pairs and 256 label-preserving pairs). These are correlated views with deliberate controls, not balanced independent theorems. A balanced primary flip view can select the original positive/negative pair per premise panel and one reachable/one unreachable task per goal panel; keep goal-to-goal action pairs as separate evaluation.

- 192 premise witnesses, 1,056 verified MP steps, 96 countermodels satisfying all 720 checked premises and falsifying the respective goal.
- 256 certified contexts; 249,674 ordered MP pair inspections, 3,870 legal MP pairs; 640 complete extended certificates replayed, including all 128 global theorem witnesses for bounded negatives. All 512 reachable observations have exactly one valid goal-reaching MP.
- All 96 premise flip panels retain variable vocabulary; all 128 bounded negative goal atoms appear in their prefix. Correct implication-reference positions among the last three appended lines: 170 / 170 / 172.
- 928 unique join IDs, 800 exact distinct observations; 128 redundant positive rows due to three premise-edit variants sharing original and irrelevant-change controls. No exact conflicting labels. Do not count repeats as independent cases.

## Reproduce

Node >=18, standard library. Use the pinned pmGenerator checkout from A1:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/build-proof-counterfactuals.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-proof-counterfactuals
(cd /tmp/e019-proof-counterfactuals && sha256sum -c SHA256SUMS)
```

The CLI requires a new output directory and checks upstream, E013, A1 and A2 Git blob hashes. It regenerates A1/A2, exports observations, labels and private metadata JSONL, panel manifest, summary and checksums. Keep IDs, panel/source metadata, countermodels and future witness steps out of inference inputs. Final generator retrieved at 7f1797af366ab882ac20e0d78bfbaf9e294fda28, executed twice in connector V8 against pinned sources; all records, panels and summary serialized identically. Native Node filesystem wrapper not executed here. No upstream data vendored.

## Limits and next stage

Premise chains are only 32 length/style families, with strongly related edit variants. Goal-switch panels are one construction family with a common known premise T and the candidate implication among the final three lines. Although vocabulary and reference position shortcuts are reduced, structural shortcuts remain; a direct exact MP baseline should be trivial, and this does not establish general proof search. Additional axiom-definition switches, substitution-conditioned proof tasks and broader branching contexts remain deferred. All panels and their controls must stay together with parent lineage and synthetic families; no split or augmentation done. Audit B005/B006 and exact/alpha/substitution overlap at A7. No permanent D/R IDs or neural training.

Next A5: define aligned endpoint-only, AX/MP process and explicit substitution supervision views on genuinely answer-withheld tasks; avoid training a model to copy a supplied goal. Keep A3 error labels and A4 premise vs bounded-action labels semantically separate. V3 computation-level traces remain deferred.
