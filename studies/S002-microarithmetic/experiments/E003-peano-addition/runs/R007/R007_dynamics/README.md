# R007 — Frozen-state dynamics of PeanoPolicy and MicroAdder V3

Exploratory analysis, 2026-12-02, S002/E003, parent R006, M002 parent training R004. No optimizer updates. Models are frozen. Exact dependencies included in archive. Hypotheses: repeated path tokens contract PeanoPolicy state differences; MicroAdder seed-specific carry retention corresponds to differing driven dynamics. These are post-hoc diagnostics, not a preregistered proof of global topology.

## Reproduce on a writable copy

Python 3.13.5, PyTorch 2.10.0+cpu, NumPy 2.3.5, SciPy 1.17.0. One CPU thread, FP64 analytic state map/roots and native PyTorch FP32 for long propagation. From archive root:

```
sha256sum -c SHA256SUMS
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python R007_dynamics/experiment.py
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python R007_dynamics/long_test.py
```

The first invocation had a NumPy int64 JSON serialization error after computation; fixed serialization and reran the same deterministic experiment. Successful runtime 14.76 s and 19.06 s, respectively. Output logs are from successful executions. Root solve residual threshold 1e-8, cluster radius 1e-5, endpoint-near radius 1e-5. Root assignment means numerical refinement, not basin membership. No global root count claim. FP32 one-step comparison and finite-difference Jacobian checks passed for tested points. Peak memory and FLOPs not measured.

## Observations

- PeanoPolicy: 128 starts per token (64 expression-conditioned, 64 uniform random in [-1,1]^48), 2048 transitions. All reached a single sampled root per each of INNER, LEFT, RIGHT, SUCC, ZERO. Spectral radii .9214489051, .9663123085, .9666052326, .8949737539, .8850324305. INNER diameter shrank from 9.06654 at t=8 to 1.49748e-9 at t=256. Local maximal singular value .9287831443. Not proof of unique global attractor.
- V3: for each seed, 256 reachable states from 32 random binary pairs; roots sampled with 128 reachable plus 64 random starts. Seed 43 under 01 and 10 had two numerical roots each, with spectral radii <1 and opposite output logits. Carry 0/1 refinement assignments segregated 65/63. Some endpoints had not converged within threshold after 2048 steps. Seed 43 11 root search inconclusive (189/192 unassigned; three near-neutral approximate roots must not be interpreted as three distinct attractors). Seed 44 01 root with negative logit had rho=1.0117208, locally unstable. Other nonconvergent endpoints and near-neutral roots remain unresolved.
- Native FP32: 16 balanced reachable initial states per seed, 100000 propagation steps per condition (01,10,alternating), all output bits checked. Seed 42: 8/16,16/16,8/16. Seed 43:16/16,16/16,16/16. Seed 44:8/16,8/16,8/16. 14.4 million checked bits. Tests are finite and use 16 initial states per seed; no formal all-sequence guarantee.
- One-dimensional slice between empirical carry centroids, 101 points: under 01 after 4096 iterations, seed 42 all positive logits, seed 43 one boundary in [0.32,0.33], seed 44 two sign boundaries [0.11,0.12] and [0.61,0.62] at sampled time. This is output-sign geometry, not global basin topology; seed 44 remains transient/possibly recurrent and requires further investigation.

## Files

`experiment.py`, `long_test.py` exact analysis code; `metrics.json` full roots, eigenvalues, assignments and trajectories; `long_metrics.json` native FP32 trajectories and first failure indices, 101-point line slice; `summary.json` compact metrics; logs and SHA256SUMS. Both original checkpoints unchanged. The original V3 ZIP contains training code and all three seeds. 
