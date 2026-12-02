# R006 — Frozen R004 mechanistic diagnostics

Exploratory analysis of M002 (9,937 parameters), parent R004. No weight updates. All nine original artifact blobs were verified against local Git hashes before commit. The exact R004 training script and checkpoint are preserved here as dependencies, not retrained models.

- [Report](R006_mechanism/README.md)
- [Raw metrics](R006_mechanism/metrics.json)
- [All 48 ablations](R006_mechanism/ablation.csv)
- [40 random patch controls](R006_mechanism/patch_controls.csv)
- [Execution log](R006_mechanism/run.log)
- [Analysis source](R006_mechanism/experiment.py)
- [Checksums](R006_mechanism/SHA256SUMS)

From this directory, verify with `sha256sum -c R006_mechanism/SHA256SUMS`. To reproduce, copy the run directory to a writable scratch directory and execute `python R006_mechanism/experiment.py` there; the script rewrites its output metrics. Do not run in-place on the immutable archive.

Previous frozen diagnostics from the conversation are background context; this run contains the new probe, patch, ablation, gate, and candidate-path experiments.
