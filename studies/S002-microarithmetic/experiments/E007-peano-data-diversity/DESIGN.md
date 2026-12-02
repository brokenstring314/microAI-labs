# Controlled training plan

Hypothesis: richer expression structure reduces shortcut learning without changing neural architecture.

- A: original flat R004 data and single-target CE, rerun with recorded protocol.
- B: D005 diverse data, single designated legal teacher and identical CE. This isolates the data intervention as far as feasible; teacher sampling is part of the dataset design.
- C: same D005 and initialization as B, multi-positive negative log probability mass loss. This separates the supervision intervention from data.
- All use R004 Model (9937 parameters), 8 epochs, AdamW lr .001, weight_decay 0, batch 16, clip 1, seeds 42/43/44, exact model and observation interface. Start from fresh weights, not V1 fine-tuning. 405 groups and 208 updates in update-matched arm. Also perform a separately recorded candidate-budget-matched arm; report actual candidate/token/GRU work, not merely updates. D005 has more candidates per epoch. No scale increase or teacher API.
- Evaluate B002, D003, D005 local public test, and complete D005 public rollouts. Use any legal action as primary single-step metric even in A/B, and verified completion for rollout; no retries. Include symbolic and random controls. Report each cell, not pooled across overlapping benchmarks. Inspect errors and mechanisms only after frozen evaluation.
- Before tuning decisions are made from results, create a genuinely fresh confirmation suite with a separate generation seed and access restrictions; this public D005 is not blind. Compare paired path/rule/length panels, isolate seen vs novel structure and numeric sizes. Keep all runs immutable.

No claim that a data-only change is sufficient. Current training set balances designated action cells, not every legal positive or proof depth. Multi-positive loss is an additional change, not a data-only experiment.
