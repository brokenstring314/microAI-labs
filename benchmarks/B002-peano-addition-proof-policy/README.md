# B002 — Peano addition proof-policy benchmark

Version 1 evaluates normalization of ground Peano additions under the recursive definitions:
- Add(x, 0) -> x
- Add(x, S(y)) -> S(Add(x, y))

Splits:
- train: all ordered pairs in [0,8] × [0,8]
- validation: all ordered pairs in [9,12] × [9,12]
- test: all ordered pairs in [13,20] × [13,20]
- OOD: 128 deterministic ordered pairs with operands in [21,64]

A result counts as correct only when the generated rewrite certificate replays in the trusted kernel and its normal form matches the evaluator's expected sum. Metrics include exact sum accuracy, completion/certificate rate, invalid actions, proof steps, candidate actions scored and wall time.
