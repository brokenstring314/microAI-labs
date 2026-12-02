# B001 — Seven public propositional-logic smoke-test targets

**Status:** Exploratory/debugging only. These targets are public and must not be used as hidden generalization evidence.

The evaluator checks whether the proof library contains these exact formula instances:
1. p → p
2. q → q
3. p → ¬¬p
4. ¬¬p → p
5. ⊥ → p
6. (p → q) → (¬q → ¬p)
7. (p → (q → p)) → (q → (p → p))

A hit is accepted only when the stored proof certificate replays in the trusted kernel. The policy does not receive the target list; evaluation occurs after the run.

Limitations: seven fixed public targets; concrete instances rather than theorem-schema discovery; possible memorization if reused in policy development; reachability constrained by the current fixed candidate pool and budget. This is a smoke test, not a generalization benchmark.
