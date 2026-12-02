# E005 — Controlled frozen-model generalization

New experiment because evaluation design materially differs from E003. See [D003](../../../../datasets/D003-peano-generalization-diagnostic/README.md) and [B003](../../../../benchmarks/B003-peano-generalization-diagnostic/README.md). Preserve E003/R004, R006, R007 unchanged. Implement and run the frozen scorer adapter using R006/E003_R004/pilot.py and checkpoint.pt; assign next unused global run ID only when executed. No optimizer updates. B003 is public exploratory evaluation, not a final test.

## Executed

[R009](runs/R009/README.md): frozen V1 evaluation on all D003 cases. Original calibration reproduced; mixed-precision JS adapter; controls pending.
