# E001 — Bounded propositional Hilbert-system baseline

This experiment migrates the MicroMath v0.1 testbed into the laboratory. It validates the trusted proof kernel, certificate replay and a small common action interface.

## Run

From this directory:

~~~sh
PYTHONPATH=src python -m unittest discover -s tests -v
PYTHONPATH=src python -m micromath run --policy random --seed 42 --steps 500 --out results/random.json
PYTHONPATH=src python -m micromath run --policy agenda --seed 42 --steps 500 --out results/agenda.json
PYTHONPATH=src python -m micromath run --policy small --seed 42 --steps 500 --out results/small.json
PYTHONPATH=src python -m micromath verify results/random.json
~~~

Python 3.10+ standard library only. No PyTorch, GPU, network access or Lean installation is required.

## Files

- `src/micromath/kernel.py`: formula DAG, AX1/AX2/AX3, MP and proof-certificate replay.
- `src/micromath/env.py`: bounded action environment and MP candidate index.
- `src/micromath/policies.py`: random, agenda and formula-size heuristic policies.
- `src/micromath/benchmark.py`: seven public smoke-test goals, evaluated after search.
- `tests/`: kernel, replay, policy and determinism tests.
- `runs/`: immutable configurations and compact metrics for the original seed-42 runs.

## Interpretation

This is a zero-parameter symbolic baseline, not a neural model. It establishes a trusted execution substrate and illustrates that policy choice changes the number/profile of derived conclusions. The three runs use one seed and one short budget; their wall times are not a fair speed ranking.

## Known limitations

- Fixed 12-formula pool for AX operands.
- No dynamic expression generation for AX instantiation.
- No theorem-schema abstraction or reusable macro instruction.
- The environment exposes a symbolically generated legal MP candidate list.
- No neural observation/action tensor interface.
- Public target set is small and must not be treated as a generalization benchmark.
- Only one seed per policy; no statistical conclusion.
