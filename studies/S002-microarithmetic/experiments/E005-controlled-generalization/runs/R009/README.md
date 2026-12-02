# R009 — Frozen V1 diagnostic

## R009 frozen V1 diagnostic

Loaded the original R004 checkpoint (Git blob 19c8308b475b622e757492e86710bb596106cc5d) directly from R006 and the fixed D003 cases (blob bef986f7035134e8d640dba8a9805188731e8431). All 9,937 parameters frozen. No optimizer updates. JS scalar GRU adapter, Float64 dot-product accumulation with Float32 intermediate rounding, not native PyTorch. Reproduced historical greedy train/validation/test counts exactly (79/81, 12/16, 0/64), and verified step and candidate totals. This is calibration, not full cross-runtime equivalence.

| Operand panel | First action legal | Full verified rollout | Teacher-forced legal steps |
|---|---:|---:|---:|
| seen/seen | 15/16 | 15/16 | 67/68 |
| large/seen | 10/16 | 6/16 | 34/68 |
| seen/large | 12/16 | 4/16 | 285/500 |
| large/large | 9/16 | 2/16 | 197/500 |

Alpha panel: identical completion outcomes for all six renamings (5/8 each), 48/48 first actions legal. Depth-matched local: wrapped 38/48, root 34/48; rule correct at gold path 40/48 and 48/48 respectively. Rule-matched: ZERO 15/15, SUCC 10/15. Open branch localization 0/36. Nested ground: left-assoc 35/36 first actions legal and 15/36 complete; right-assoc 0/36 on both. These results suggest failures involve both input size and structure/location, not solely recursion depth or renaming. They do not demonstrate semantic axiom understanding. The new samples differ from old B002 test cases: 2/16 large/large does not contradict 0/64 historical test. D003 is public post-hoc, overlapping calibration/panels; never pool. No random/untrained/axiom-zero/M001 control reruns in R009; planned controls remain pending. Native PyTorch confirmation also pending. Rollout traces are replayed with the adapter's rewrite interpreter, not a separate native Python kernel. All per-record choices, traces, margins and counts are in R009/metrics.json.

Reproduce from repository root with Node >=18:

```sh
node studies/S002-microarithmetic/experiments/E005-controlled-generalization/runs/R009/evaluate.mjs studies/S002-microarithmetic/experiments/E003-peano-addition/runs/R006/E003_R004/checkpoint.pt datasets/D003-peano-generalization-diagnostic/cases.jsonl > /tmp/r009-metrics.json
```

Output timing may differ. No native PyTorch comparison or additional baselines executed.
