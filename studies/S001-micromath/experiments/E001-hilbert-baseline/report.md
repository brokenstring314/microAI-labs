# E001 report — initial MicroMath v0.1 baseline

## Summary

The MicroMath v0.1 package was tested in Python 3.13.5. All four unit tests passed. All three stored proof certificates replayed successfully.

Three zero-parameter policies were run with seed 42 and a 500-action budget:

| Policy | AX steps | MP steps | Duplicate conclusions | Unique MP-derived conclusions | Public targets hit |
|---|---:|---:|---:|---:|---:|
| random | 489 | 11 | 0 | 11 | 1/7 |
| agenda | 436 | 64 | 18 | 46 | 2/7 |
| small | 361 | 139 | 55 | 84 | 3/7 |

Public target hits: random found identity_p; agenda found identity_p and identity_q; small found identity_p, identity_q and explosion. These are smoke-test targets, not hidden generalization tests.

## Full metrics

| Metric | random | agenda | small |
|---|---:|---:|---:|
| total actions | 500 | 500 | 500 |
| unique proof records | 500 | 482 | 445 |
| unique MP-derived conclusions | 11 | 46 | 84 |
| MP candidates generated | 11 | 64 | 139 |
| MP index checks | 505 | 511 | 527 |
| candidate entries read | 885099 | 895487 | 917806 |
| heuristic scores | 0 | 0 | 666148 |
| wall time (s) | 0.078300 | 0.005126 | 0.309130 |

Equal action counts do not imply equal policy-side compute. The small policy scores many candidates. Wall times are single-run observations, not stable performance comparisons.

## What this supports

- The kernel executes the declared AX and MP rules.
- Proof certificates can be independently replayed.
- The three policies behave differently under the same nominal action budget.
- Search-cost accounting must go beyond action count.

## What this does not support

- No neural model was trained.
- No parameter-scale threshold was measured.
- No cross-system transfer was tested.
- No internal neural mechanism exists to interpret.
- One seed and seven public targets are insufficient for claims about general theorem discovery or generalization.

## Reproduction

Run the commands in the experiment README. Full proof certificates are not duplicated in Git history; they are deterministic run artifacts and can be regenerated with the commands in the experiment README. Each generated certificate must be checked with the independent replay command.
