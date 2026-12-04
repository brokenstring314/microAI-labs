# microAI-labs

**A long-term laboratory for small-model research.**

This repository studies how small neural networks acquire capabilities, how those capabilities generalize, and what internal mechanisms implement them. It is organized around research questions and reproducible experiments—not around a single model family, task, modality or parameter band.

## Start here

- [Taxonomy and controlled vocabulary](docs/taxonomy.md)
- [Experiment and run standard](docs/experiment-standard.md)
- [Evaluation standard](docs/evaluation-standard.md)
- [Research roadmap](docs/research-roadmap.md)
- [Agent handoff](AGENTS.md)
- [Contribution guide](CONTRIBUTING.md)

## Current studies

| ID | Study | Status |
|---|---|---|
| S001 | [MicroMath — formal reasoning in tiny models](studies/S001-micromath/README.md) | Active |
| S002 | [MicroArithmetic — axiom-conditioned arithmetic in tiny models](studies/S002-microarithmetic/README.md) | Active |
| S003 | [MicroGo — general versus specialized Go intelligence](studies/S003-microgo/README.md) | Active |
| S004 | [MicroFormal — cross-system formal reasoning in tiny models](studies/S004-microformal/README.md) | Active |

## Repository map

| Path | Purpose |
|---|---|
| `studies/` | Long-lived research questions (S###) and their experiments |
| `src/` | Shared reusable infrastructure, promoted only when multiple studies need it |
| `models/` | Model registry guidance; metadata is indexed in `registry/models.yaml` |
| `datasets/` | Dataset registry guidance and provenance policy |
| `benchmarks/` | Versioned evaluation suites (B###) |
| `registry/` | Machine-readable indexes for studies, experiments, models, datasets and benchmarks |
| `templates/` | Templates for new research objects |
| `docs/` | Laboratory-wide standards |

Experiment-specific code stays with its experiment until it is genuinely reused by multiple studies. This keeps each experiment self-contained and makes historical runs easier to reproduce.

## Core principles

1. **Research question first.** A study groups related questions; an experiment tests a falsifiable hypothesis.
2. **Runs are immutable.** Never overwrite a completed run; create a new R###.
3. **Faceted metadata, not folder explosion.** Domain, task, capability, modality, architecture, training method and scale are independent labels.
4. **Count all parameters honestly.** Include embeddings, heads, adapters and normalization parameters.
5. **Account for the whole system.** Report symbolic engines, search, memory, external tools and compute separately from neural parameter count.
6. **Evaluation must be independent.** Keep training, validation, public smoke tests, hidden tests and OOD tests distinct.
7. **Negative results matter.** Preserve failed runs and explain what they falsify.
8. **Reproducibility over screenshots.** Record code revision, config, seed, environment, metrics and artifact checksums.

## Parameter-budget policy

The current small-model programme uses **50,000 trainable neural parameters as a research ceiling**, not as a claim that all experiments must use exactly that size. Zero-parameter symbolic baselines are allowed and must be labelled as such. Non-neural compute, external tools, search, memory and datasets must be reported separately; they are not free merely because they are outside the neural parameter count.

## Permanent IDs

- S### — Study / research programme
- E### — Experiment / falsifiable hypothesis
- R### — Run / exact execution
- M### — Model definition or checkpoint family
- D### — Dataset specification
- B### — Benchmark/evaluation suite

IDs are permanent and never reused. Human-readable slugs may change; IDs do not. E002 remains reserved for the planned S001 dynamic-expression experiment; S002 therefore starts at E003.

## First experiment

S001/E001 migrates the MicroMath v0.1 formal propositional-logic testbed. It contains a trusted proof kernel, proof-certificate replay, three zero-parameter policies, four unit tests and compact run records. This is infrastructure validation—not evidence of neural reasoning or emergent intelligence.
