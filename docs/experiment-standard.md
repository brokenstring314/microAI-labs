# Experiment and run standard

## 1. Three distinct objects

- **Study (S###):** long-lived research programme.
- **Experiment (E###):** falsifiable hypothesis and predeclared method.
- **Run (R###):** one execution with a specific config, seed and source revision.

A new seed is normally a new run. A materially different hypothesis or evaluation design is a new experiment.

## 2. Experiment definition

Every experiment directory contains:
- `experiment.yaml` — machine-readable identity, hypothesis, facets, model/data/benchmark references and resource budget;
- `README.md` — setup and execution;
- `report.md` — interpretation, limitations and conclusion;
- `runs/R###/` — immutable execution records.

Define the hypothesis and primary outcome before running. If metrics change after seeing results, mark the analysis exploratory.

## 3. Run definition

Record unique run ID, experiment ID, UTC timestamp, source commit, dirty-tree status, config hash, random seed, Python/framework versions, hardware, precision, parameter counts, data/benchmark versions, steps/tokens/search operations, wall time, metrics, artifact paths/checksums and status.

A run record is append-only. If invalidated, preserve it and explain why.

## 4. Reproducibility

A seed alone is not enough. Store code, config, data specification and evaluation procedure. For synthetic data, record generator version, seed, generation parameters and split rules. For external data, record source/version, license and preprocessing.

## 5. Resource accounting

Separate trainable/frozen neural parameters, external learned components, symbolic rules/engine, search/verification calls, memory, CPU/GPU allocation and wall time. Report FLOPs where possible. If unavailable, report an explicit proxy; do not compare unlike proxies as equivalent.

## 6. Status values

Allowed values: `planned`, `completed`, `failed`, `interrupted`, `invalidated`, `exploratory`. A failed or interrupted run is still a run and remains in history.
