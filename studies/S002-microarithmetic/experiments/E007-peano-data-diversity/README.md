# E007 — Peano data diversity (MicroProofGen v0.2)

Prepare and later train a 9,937-parameter R004-compatible GRU with diversified ground-addition states. No external LLM teacher. Dataset D005 is public exploratory data; no final blind test yet.

Generate or check from repository root (Node >=18):
```sh
node studies/S002-microarithmetic/experiments/E007-peano-data-diversity/generate.mjs datasets/D003-peano-generalization-diagnostic/cases.jsonl datasets/D005-peano-balanced-v02 --check
python studies/S002-microarithmetic/experiments/E007-peano-data-diversity/adapter.py datasets/D005-peano-balanced-v02
```
First command regenerates and compares exact JSONL contents; without --check it writes to a pre-existing empty output directory and refuses overwrite. Second command cross-checks all labels and certificates with the exact R004 pilot. Generator core executed in V8; Node filesystem wrapper and native adapter have not been independently run at initial archival.

Training interface: pass only group tuples from load_groups into Model.group. Keep teacher/positive indices outside the model. Candidate order is original pre-order AST nodes, ADD_ZERO then ADD_SUCC; no validity mask. See DESIGN.md for comparison protocol. R011 is data generation, not model training.
