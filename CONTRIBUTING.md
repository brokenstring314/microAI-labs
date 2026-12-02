# Contributing to the laboratory

This is a research repository. Contributions should improve an experiment, shared tool, evaluation protocol or reproducibility.

## Before starting

- Identify the relevant S### study.
- Create a new E### for a new hypothesis or materially different method.
- Reuse an existing experiment only for controlled variations that preserve its core hypothesis.
- Allocate IDs from the registry. Never recycle an ID.

## Every experiment

Include a falsifiable hypothesis, controlled metadata facets, exact parameter accounting, resource budget, data-split/leakage policy, baselines, metrics, stopping criteria and a reproducible configuration.

## Every run

Record a unique R###, experiment ID, source revision, config hash, seed, environment, hardware, parameter counts, actual compute, metrics, artifact paths/checksums and status. Failed or interrupted runs remain in history.

## Code and artifacts

- Keep experiment-specific code inside its experiment.
- Move code to shared `src/` only when multiple studies need it.
- Do not commit caches, virtual environments or temporary checkpoints.
- Use Git LFS or external storage for large weights/datasets; keep manifests and checksums in Git.
- Never commit credentials, private data or secrets.

## Claims

Do not equate training accuracy with generalization, decodability with causal use, or parameter count with total system cost. Emergence claims require explicit criteria, multiple seeds, controls and training/scale analysis.
