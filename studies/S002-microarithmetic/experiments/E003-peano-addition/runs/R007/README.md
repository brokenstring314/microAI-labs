# R007 — Frozen state-space dynamics

Exploratory diagnostics of M002/R004 and M001/V3, following R006. No optimizer updates.

- [Detailed report](R007_dynamics/README.md)
- [Summary metrics](R007_dynamics/summary.json)
- [Full raw results and logs](R007_dynamics/raw-results.zip)
- [Fixed-point and Jacobian experiment](R007_dynamics/experiment.py)
- [Native FP32 100,000-step test and state-space slice](R007_dynamics/long_test.py)

Exact R004 pilot source and checkpoint and original V3 archive are included as dependencies. All five new analysis payload blobs and the original V3 ZIP were verified against local Git hashes before commit. Parent blobs are reused unchanged from R006.

Reproduce on a writable copy of this directory (not in-place in the immutable record). Unzip R007_dynamics/raw-results.zip into R007_dynamics/ to restore the original full metrics, logs and SHA256SUMS; copy R007_dynamics/SHA256SUMS to the run root, then execute sha256sum -c SHA256SUMS there. Run the two Python scripts as documented in the detailed report. Scripts overwrite their generated output JSON; preserve the archived results separately.

The root search is empirical, not a proof of global attractor count or basin topology. Seed 43's 11 input is unresolved. The first local execution completed computations but failed JSON serialization; after fixing NumPy integer serialization it was rerun. Successful logs are archived.
