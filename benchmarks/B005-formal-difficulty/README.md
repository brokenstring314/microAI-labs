# B005 — MicroFormal difficulty and deduction benchmark v0.1

Status: exploratory public calibration, 2026-12-04. Not a sealed benchmark, training corpus, or comparison of general mathematical ability. Three environments: classical propositional Hilbert logic, configurable equational logic, and Tarski relation algebra (using the equality kernel). No SK combinators. The kernel's original E013 axioms are unchanged.

## Data and evaluation

The immutable R050 pilot fixtures are stored with [E014](../../studies/S004-microformal/experiments/E014-formal-difficulty-pilot/README.md):
- [Hilbert cases](../../studies/S004-microformal/experiments/E014-formal-difficulty-pilot/cases-H.jsonl)
- [Equational cases](../../studies/S004-microformal/experiments/E014-formal-difficulty-pilot/cases-E.jsonl)
- [Relation algebra cases](../../studies/S004-microformal/experiments/E014-formal-difficulty-pilot/cases-R.jsonl)
- [Metrics and paired optimal actions](../../studies/S004-microformal/experiments/E014-formal-difficulty-pilot/metrics.json)

Each system has 10 proven targets and 3 negative targets with explicit countermodels. A positive case has the independently supplied system specification, goal (and start term for equality), a replayable witness certificate and witnessSteps (not a claim of minimum proof length). A negative case has a countermodel. Three pairs have independently enumerated optimal first-action sets within the declared rewrite graph. These are public hand-designed/calibration cases, including some trivial controls; future train/validation/test must be newly generated and grouped by axiom family, proof structure, source and renaming orbit. Do not score the pilot as held-out generalization.

## Difficulty contract
Record separately:
1. Certificate length, primitive/macro distinction, term size/depth and rule composition. Hilbert AX/MP proof lines and equational rewrite steps are not equivalent units.
2. Search success curves and generated/inspected candidates, peak frontier, symbolic work, time/memory when measurable, budget truncation and pool exhaustion.
3. Goal- and axiom-conditioned paired correctness: require both cases to succeed, and record shortest-first-action correctness separately from final proof success.
4. Semantic negative controls: validate countermodels against the supplied axioms; do not label search failure as false.
5. Later, library reuse versus from-scratch proof, under matched total symbolic/learning budgets and without leaking target certificates.

For this pilot, 128/512/2048 selected-candidate budgets are per target. Hilbert is bounded finite pool forward search, using the ten shortest distinct goal subterms at most; candidate inspection counts accepted agenda pops. Equational and relation searches use bounded matched axiom rewrites (including both directions when variables can be bound), prefix token edit distance, and count processed yielded moves. These are different action interfaces, so compare policies only within a system/defined interface, not raw counts across systems. Candidate generation and rule matching are additional costs. Hardness is relative to policy and budget, not an intrinsic scalar.

A future benchmark release should include independent structural holdouts, cross-axiom switch pairs, stronger baselines and external compatible problem adapters. No automatic imported corpus or claim of general-purpose provability.
