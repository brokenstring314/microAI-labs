# Agent handoff — microAI-labs

Before making changes:
1. Read the root README and the relevant study README.
2. Read taxonomy, experiment and evaluation standards.
3. Inspect the current Git tree and existing run records.
4. Preserve completed experiments. Never rewrite a historical run.
5. Run relevant tests and record exact commands/results.

## Research intent

Study how small models acquire capabilities, generalize and internally implement reasoning. Current programme ceiling: 50,000 trainable neural parameters; CPU-first and low-resource by default.

Initial questions:
- **RQ1 — Minimum scale:** What is the smallest trainable model that learns a specified reasoning capability under controlled conditions?
- **RQ2 — Transfer:** Can a learned reasoning policy transfer to a new formal system with weights frozen?
- **RQ3 — Mechanism:** What representations and causal computational mechanisms implement the capability?

Do not assume a phase transition or claim "emergence" without operational criteria, multiple seeds and strong non-neural baselines.

## Research hygiene

- Keep task, capability, domain, modality, architecture and training method separate.
- Count embeddings, heads, adapters, normalization and every other trainable parameter.
- Report frozen parameters, external symbolic engines, search, memory, wall time and data separately.
- A symbolic engine doing the reasoning is not evidence that a neural policy learned to reason.
- Do not leak benchmark targets to policies.
- Distinguish concrete formula instances from theorem schemas, and axiom instances from derived conclusions.
- Preserve failed runs, seeds, configs and code revisions.
- Prefer small diagnostic experiments before scaling.

## Current state

S001 MicroMath is active. E001 migrates MicroMath v0.1: a bounded classical propositional Hilbert testbed with a trusted kernel, proof replay, three zero-parameter policies and four unit tests. Its fixed formula pool is a declared v0.1 restriction. Dynamic expression pools, theorem macros and a neural policy interface are not implemented. No neural model has been trained in MicroMath v0.1.

## Next steps

1. Validate this repository migration.
2. Design E002: dynamic bounded expression pool and reusable theorem schemas/macros.
3. Add a read-only observation/action interface for neural policies.
4. Build stronger symbolic baselines and fair cost accounting.
5. Only then design parameter sweeps, transfer tests and mechanistic analysis.
