# S004 — MicroFormal

**Research question:** Can a small learned policy organize formal computations across explicitly supplied rule systems, rather than memorize one system's solutions?

Phase 1 is symbolic infrastructure only. The selected P0 environments are classical propositional Hilbert calculus, pure equational logic with configurable signatures and axiom schemas, and Tarski relation algebra built on equational logic. SK combinators are excluded by the owner; lambda calculus, sequent calculus and richer foundations are deferred.

- [E013 — MicroProofGen V2 infrastructure](experiments/E013-microproofgen-v2/README.md): first bounded proof kernels, certificates and goal/discovery generation.
- Shared implementation: [src/microproofgen-v2](../../src/microproofgen-v2/).

Keep formal execution, external search, learned policy and evaluation separate. No model is selected or trained until baseline difficulty and independent evaluation are established. The programme ceiling remains 50,000 trainable neural parameters, not a target. Historical S001/S002 runs remain immutable. Future transfer tests must vary supplied axioms and hold out structure, not merely rename tokens.
