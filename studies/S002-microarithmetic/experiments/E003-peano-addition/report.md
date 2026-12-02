# E003 report

Status: planned; no training run has been executed.

The initial scaffold contains:
- a Peano term AST and recursive rewrite kernel
- certificate generation and independent replay
- unfiltered rule/path candidate enumeration
- axiom-conditioned candidate serialization
- a 9,937-parameter GRU scorer
- deterministic train/validation/test/OOD split generation
- a training script that refuses to overwrite existing run directories
- unit tests for rewrite validity, certificate replay and the parameter budget

Do not report accuracy, convergence or transfer results until a real R### run has completed and its artifacts have been checked.
