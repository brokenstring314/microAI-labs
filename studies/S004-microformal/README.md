# S004 — MicroFormal

**Research question:** Can a small learned policy organize formal computations across explicitly supplied rule systems, rather than memorize one system's solutions?

Phase 1 established symbolic infrastructure; E016 begins exploratory neural policy training. The selected P0 environments are classical propositional Hilbert calculus, pure equational logic with configurable signatures and axiom schemas, and Tarski relation algebra built on equational logic. SK combinators are excluded by the owner; lambda calculus, sequent calculus and richer foundations are deferred.

- [E013 — MicroProofGen V2 infrastructure](experiments/E013-microproofgen-v2/README.md): first bounded proof kernels, certificates and goal/discovery generation.
- [E014 — Three-system difficulty and deduction pilot](experiments/E014-formal-difficulty-pilot/README.md): B005 public calibration; 30 proven targets, 9 countermodels, 3 goal/axiom-conditioned pairs and 240 baseline runs (R050).
- [E015 — Expanded formal capability benchmark](experiments/E015-formal-benchmark-expansion/README.md): B006 v0.2, 2120 public tasks across nine task types, 560 verified positive witnesses, R051.
- [E016 — Hilbert transfer pilot](experiments/E016-hilbert-transfer-pilot/README.md): 12 trained runs, no observed goal-conditioned transfer; preserved as a negative result.
- [E017 — Stage-one schema primitives](experiments/E017-hilbert-schema-primitives/README.md): raw GRU matching negative result; factored token comparator/dispatcher sanity control, not autonomous binding.
- [E018 — Global GRU failure diagnostics](experiments/E018-gru-failure-diagnostics/README.md): completed negative-result investigation; P0/P1/P2 done, P3–P8 deferred. [Final report](experiments/E018-gru-failure-diagnostics/FINAL_REPORT.md).
- [E019 — Process learning and reasoning internalization](experiments/E019-process-learning-internalization/README.md): planned; active design focus, no training started. Hypothesis: verified process supervision can induce transferable computation; later test latent internalization.
- Shared implementation: [src/microproofgen-v2](../../src/microproofgen-v2/).

Keep formal execution, external search, learned policy and evaluation separate. E016 is a bounded independent-split pilot, not a sealed evaluation or evidence of difficult mathematical planning. The programme ceiling remains 50,000 trainable neural parameters, not a target. Historical S001/S002 runs remain immutable. Future transfer tests must vary supplied axioms and hold out structure, not merely rename tokens.
