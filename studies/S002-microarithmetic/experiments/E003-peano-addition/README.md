# E003 — Axiom-conditioned Peano addition

<badge color="info">Planned</badge>

## Hypothesis

A 9,937-parameter GRU policy can learn to select the correct recursive rewrite action from a serialized axiom context, current expression and unfiltered candidate action, and can generalize to larger Peano numerals than those seen during training.

## Task

Normalize `Add(S^a(0), S^b(0))` using the two recursive defining equations. The neural model scores every pair of (rewrite rule, tree path). A trusted kernel attempts the selected action and rejects illegal rewrites. A proof certificate is replayed independently before the final numeral is counted as correct.

## Model

M002 PeanoPolicy-10K:
- 24-token vocabulary
- 16-dimensional embedding
- one GRU with hidden size 48
- scalar linear candidate scorer
- exactly 9,937 trainable parameters

## Data splits

| Split | Operand range | Pair policy |
|---|---:|---|
| Train | 0–8 | all ordered pairs |
| Validation | 9–12 | all ordered pairs |
| Test | 13–20 | all ordered pairs |
| OOD | 21–64 | deterministic sample of 128 ordered pairs |

A separate alpha-renaming condition changes the two variable tokens used in the serialized recursive definitions. Training uses four ordered variable-token pairs; validation and test use held-out pairs.

## Baselines

1. Untrained PeanoPolicy.
2. Random selection from all candidate actions.
3. Zero-parameter symbolic unique-redex policy.
4. M001 MicroAdder V3 on the same operand pairs, evaluated through its own binary interface (cross-interface comparison; not an identical input task).
5. Lookup/memorization over training proof states (follow-up control; not yet implemented in the first executable scaffold).

## Status

The rewrite kernel, candidate serialization, data generator, model, training script, evaluator and unit tests are scaffolded. No training run has been executed. The first completed execution should be registered as R001 without overwriting this experiment definition.
