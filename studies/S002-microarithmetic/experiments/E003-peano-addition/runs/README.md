# Runs

No E003 runs exist yet. The first actual training execution should use a fresh R001 directory and preserve its config, checkpoint, metrics, source revision and environment record. Never overwrite a completed run.

- [R004](R004/README.md): exploratory 8-epoch pilot, seed 42. R001–R003 were already allocated globally to E001; R004 is the first S002 run. The 100-epoch protocol has not yet been executed.

- [R006](R006/README.md): frozen R004 mechanism diagnostics (linear probes, all 48 single-unit ablations, matched activation patches, repeated-token GRU gate dynamics). Exact parent checkpoint and scripts archived; no optimizer updates. Exploratory, not a new training run.

- [R007](R007/README.md): frozen state-space dynamics, numerical fixed points and Jacobian spectra; three V3 seeds tested on 100,000-step propagation and one-dimensional state-space slices. Complete source, dependencies, raw metrics and logs archived.
