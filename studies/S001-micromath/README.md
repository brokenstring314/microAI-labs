# S001 — MicroMath: formal reasoning in tiny models

**Status:** Active research programme  
**Primary constraints:** at most 50,000 trainable neural parameters; CPU-first and low-resource by default.

## Motivation

Use formal mathematics as a controlled environment to study how small neural networks acquire, generalize and internally implement reasoning procedures. The goal is not merely to build a theorem prover. The goal is to separate learned policy capability from the formal kernel, search procedure and external memory.

## Research questions

- **RQ1 — Minimum scale:** What is the minimum parameter count at which a neural policy can learn a specified formal reasoning capability under controlled budgets?
- **RQ2 — Transfer:** Can a policy learned in one formal system transfer to a new axiomatic system with weights frozen?
- **RQ3 — Mechanism:** What internal representations and causal circuits implement the learned reasoning policy?

## Scope

- Initial formal system: classical propositional Hilbert calculus.
- Initial axioms: AX1, AX2, AX3.
- Initial inference rule: Modus Ponens.
- Initial model budget: no more than 50,000 trainable neural parameters.
- Initial data policy: no human-written mathematical proof corpus.
- Correctness: every claimed theorem must have a replayable proof certificate.
- Search, memory, kernel calls and external tools must be separately accounted.

## Experiments

| ID | Experiment | Status |
|---|---|---|
| E001 | Bounded propositional Hilbert-system baseline | Completed |
| E002 | Dynamic expression pool and theorem schemas | Planned |
| E003 | Neural policy interface and fair symbolic baselines | Planned |
| E004 | Minimum-scale sweep | Planned |
| E005 | Frozen-weight cross-system transfer | Planned |
| E006 | Internal mechanism and causal interventions | Planned |

## Current state

E001 migrates MicroMath v0.1. It is a zero-parameter symbolic-search baseline and infrastructure test. It does **not** demonstrate that a neural network learned reasoning or that intelligence emerged.

See [E001 report](experiments/E001-hilbert-baseline/report.md) and [E001 source](experiments/E001-hilbert-baseline/).
