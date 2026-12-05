# A5 — Aligned supervision views

Status: exploratory candidate corpus; generation and validation complete in connector V8. No training, frozen split, model architecture or loss weighting selected. A1–A4 preserved. See [generator](build-supervision-views.mjs), [statistics](supervision-views-summary.json), and [design](PROOF_CORPUS_DESIGN.md).

## Shared-input contract

Each canonical task has exactly one observation and one endpoint target, shared by all three supervision views. V0 = endpoint only; V1 = endpoint plus checked process labels; V2 = V1 plus proper partial AX template states where a new AX instantiation occurs. V3 (elementary computational traces) remains deferred. The source IDs, task ordering, metadata, candidate panel membership and teacher outputs are not observation features. A5 is data preparation; the final common model interface, actual tokenizer, losses, compute matching and independent evaluation are prerequisites for training.

### Primary task: execute a supplied proof program with hidden judgments

Use all 1,590 A1+A2 certificates. The observation is the trusted Hilbert system and a complete AX/MP instruction program (explicit AX substitutions and MP dependency references), not the instantiated judgments, goal, source proof tree, or theorem-family label. The endpoint is the exact final formula. V1 supervises all nonfinal formula judgments; the action sequence is supplied, so predicting/copying these action fields is not an additional target. V2 adds the proper partial schema states after each lexicographically ordered metavariable binding except the last; each binding replaces all occurrences uniformly. Final expansion must equal the E013-derived AX instance. Partial templates are not certified theorem lines.

This is **proof-program execution, not autonomous proof search**. Given AX/MP actions, the final formula is determined. The task is useful for isolating the acquisition of proof execution and intermediate representation, but cannot establish H1 free-running proof synthesis alone. A separate goal-conditioned generation test and common nontrivial endpoint are still required. Neither theoremhood nor the supplied goal should be a trivial output-copy objective.

Audit and preserve a diagnostic-only panel: exclude from the proposed primary core any record with the exact final formula in an AX binding/subtree, final AX (rather than MP), or earlier identical derived endpoint. Reasons overlap. 73 binding-copy cases, 2 final AX cases, 5 repeated-endpoint cases; union 75. Remaining 1,515 proposed primary-core records, not yet independent split members. No identical programs or conflicting endpoints in the primary bank. Audit covers exact copies only; other shortcuts may remain. Retain the excluded 75 for explicit diagnostics, not primary success claims.

### Auxiliary aligned tasks

- A3 proof verification: common endpoint is validity; the input already contains the claimed proof and goal. V1 provides checked-prefix verdicts and earliest-error / terminal status (expected formula only on a wrong claimed judgment). It stops at the first failure and never uses an untrusted suffix as a valid ledger. V2 adds proper partial AX templates for checked actions, including a legal AX whose claim is inconsistent. A3's repair and first-error evaluation remain separable; repair data is linked in private metadata, not part of the endpoint-only loss. Avoid double-counting terminal validity in V1/V2 loss. Do not treat classification as evidence of repair.
- A4 premise entailment: common endpoint is entailment. V1 provides a premise-relative proof or checked countermodel assignment and truth trace. Assumptions are not unconditional theorems. There are no new AX instantiations; V2 is identical to V1.
- A4 goal-conditioned MP: common endpoint is one-step reachability and the goal-specific action set, not the supplied formula. V1 provides all verified legal MP outcomes from the given ledger; filtering the outcomes by goal recovers the exact target action set. V2 is identical to V1 because the supplied context is already certified and no new AX instantiation is performed. One-MP unreachability is not non-theoremhood.

Auxiliary tasks must be reported separately. They have different observation/endpoint contracts. In particular A4 provides no V1-versus-V2 substitution contrast, and verification classification should not swamp the primary proof-execution task merely because it has more rows.

## Results and budgets

14,974 canonical rows; 44,922 aligned view rows (3 per canonical row). 1,590 primary proofs; 12,456 A3 verification observations (including repeated controls); 288 A4 premise observations; 640 A4 goal-conditioned MP observations. All 1,590 primary certificates verified, 44,634 nonfinal intermediate judgments, 32,700 proper partial templates in the full primary panel. Across all tasks: 259,410 partial templates checked and 188,070 final AX instances checked. All 12,456 A3 validity labels, 6,228 negative earliest-error/terminal labels, 6,228 repairs, 192 premise witnesses, 96 countermodels and 640 goal-specific action sets checked. Cached distinct A4 contexts account for 249,674 ordered MP pair inspections and 3,870 legal MP outcomes. 14,974 unique join IDs. Primary observations contain no goal or claimed proof steps.

Supervision sizes are measured in JSON lexical units (object keys, strings, numbers, literals and punctuation), not model tokens. For the full primary panel: V0 117,742; V1 8,438,330; V2 14,058,274. For the 1,515 core rows: V0 112,845; V1 7,792,017; V2 13,022,545. Such large label-size differences are an experimental confound, not equivalent training compute. Record actual tokenizer tokens and active loss targets, and compare both matched-source-example and compute-matched protocols where feasible. Same updates do not imply same compute. V1/V2 can use the same common endpoint loss plus separately normalized auxiliary losses; their weights and training/inference interfaces are not frozen by A5. Do not expose teacher intermediate states at evaluation unless explicitly measuring teacher forcing. Report autonomous rollout separately.

A3/A4 reuse and duplicate observations are inherited from their source banks; these row counts are not independent theorem counts. No new variable augmentation or independent held-out split. See the complete summary for per-task supervision counts, and keep duplicates/lineage together.

## Reproduce

Node >=18, standard library. Use pinned upstream source from A1. From repository root:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/build-supervision-views.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-supervision-views
(cd /tmp/e019-supervision-views && sha256sum -c SHA256SUMS)
```

A new output directory is required. The CLI checks pinned Git blob hashes of A1–A4 generators, E013 and upstream input. It streams observations.jsonl once, V0.jsonl, V1.jsonl, V2.jsonl, private-metadata.jsonl, summary.json and SHA256SUMS. Join by ID offline, strip ID and order before model input, and do not expose private metadata. The final committed generator (a2b6889ef4e6cb83303f73ed7cc43b058e26738d) was fetched and executed twice in connector V8; identical summary and FNV-1a streamed payload fingerprint f81fdf74. The fingerprint is a noncryptographic determinism check; CLI SHA-256 is the file integrity mechanism. Native Node CLI/full JSONL filesystem export remains unexecuted in this environment. No upstream corpus vendored.

## Next gate

A6: construct nested scale/difficulty candidates and report source families, exact duplicates, length/depth/branching, formula sizes, and actual token proxies separately. Do not augment before assigning preliminary family groups, and do not claim independent splits until A7 audits exact/alpha/substitution/family/skeleton relationships and B005/B006 overlap. Keep all three views of a canonical observation and its related controls together. A5 produces supervision candidates, not an approved training protocol. No permanent D/R/M IDs or training runs allocated.
