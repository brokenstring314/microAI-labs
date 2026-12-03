# Research roadmap

## Programme goals

Study capability formation in small models, initially capped at 50,000 trainable neural parameters.

### RQ1 — Minimum scale
What is the smallest trainable model that learns a specified reasoning capability under controlled data, compute and evaluation budgets? Does capability change smoothly or show a reproducible threshold?

### RQ2 — Transfer
Can a learned reasoning policy transfer to a new formal system with weights frozen? Which representations and action semantics must remain invariant?

### RQ3 — Internal mechanism
Which representations and causal computational circuits implement the learned capability? Are decodable variables actually used?

## Initial sequence

1. Establish a trusted minimal formal environment.
2. Validate proof checking and certificate replay.
3. Build strong, resource-accounted symbolic baselines.
4. Define a fixed observation/action interface for learned policies.
5. Establish independent train/validation/test and OOD suites.
6. Run small parameter sweeps with multiple seeds.
7. Study transfer with frozen weights.
8. Inspect training checkpoints and perform causal interventions.

## S001 MicroMath

Start with classical propositional Hilbert calculus. v0.1 is a bounded proof-search smoke test. Immediate engineering work: dynamic but bounded expression generation, reusable theorem schemas/macros, canonicalization and an observation interface.

Do not begin a scale sweep until symbolic baselines are stronger and fairly budgeted, targets are isolated, theorem schemas are distinguished from instances, and search/verification costs are measured.

## Future studies

Potential topics include tiny language models, algorithmic reasoning, continual learning, modular architectures, world models and micro-evaluation. Create a new S### only when a coherent research question exists.

## MicroProofGen

See [design and roadmap](microproofgen-roadmap.md). E006/R010 provides a generic rewrite generator pilot. Move to shared src only when a second study uses it. Next: controlled V2 dataset and frozen confirmatory evaluation; later goal relabeling and lemma reuse.

## Future verified LLM distillation

See [MicroProofGen roadmap](microproofgen-roadmap.md#deferred-capability-distillation). Deferred until additional capabilities require richer teachers; current Peano work remains symbolic-only.

## Adaptive information injection / prospective MicroDynamics

[E012](../studies/S002-microarithmetic/experiments/E012-adaptive-information-injection/README.md) studies adaptive memory read timing, strength, recurrent state bounds and generalization within S002. Initial evidence must come from frozen interventions and matched multi-seed training, not correlation of gates with tokens. If transfer to Recursive Matcher and MicroAdder is demonstrated, consider a separate MicroDynamics study on stable recurrent computation. No new study ID allocated.
