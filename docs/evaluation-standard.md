# Evaluation standard

## 1. Separate data roles

Use explicit splits: train, validation, test, OOD/generalization and public smoke test. Public smoke tests are for debugging only, never evidence of generalization.

For theorem discovery, also distinguish axioms/rules, candidate-generation space, training feedback, public targets, hidden targets and proof certificates. Do not expose target identities or target-specific hints to the policy.

## 2. Correctness and novelty

A theorem counts only if its proof certificate replays in the trusted kernel. Report separately:
- axiom instances;
- unique conclusions derived by inference;
- duplicate conclusions;
- theorem schemas versus concrete variable instances;
- proof length and proof DAG size;
- independently verified target hits.

Do not count direct axiom instantiation as a newly derived theorem. Do not count variable-renamed instances as distinct schemas unless the benchmark explicitly asks for instances.

## 3. Baselines

Compare neural policies with random, deterministic enumeration, simple heuristics, bounded BFS/DFS or other appropriate symbolic search, and neural ablations. All policies must receive the same observations and legal actions. Document symbolic indexes, masks and unification as priors.

## 4. Fair budgets

Report environment steps, candidate inspections/scoring, symbolic-kernel calls, wall time, memory, neural FLOPs/forward passes and external tool calls as applicable. Equal action counts do not imply equal compute.

## 5. Generalization

Use held-out tests that vary structure: unseen symbols/renamings, longer proof depth, larger expressions, new rule compositions and related but unseen axiomatic systems. Report per-split metrics and multiple seeds.

## 6. Claims about emergence

Before using "emergence", define the capability and threshold, sweep scale or training, report seeds/uncertainty, control data/compute/evaluation artifacts and compare non-neural and smaller/larger baselines. Distinguish capability acquisition, OOD generalization, grokking, scaling behavior and mechanistic interpretability.
