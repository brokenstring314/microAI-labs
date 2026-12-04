# E014 — Three-system formal difficulty pilot

Exploratory public baseline experiment, no training. See [B005](../../../../benchmarks/B005-formal-difficulty/README.md), [report.md](report.md), [REFERENCES.md](REFERENCES.md).

From repository root, Node >=18, no packages:
```sh
node studies/S004-microformal/experiments/E014-formal-difficulty-pilot/pilot.mjs > /tmp/formal-pilot.json
```

The source generates 30 positives with replayable certificates (10 each), 9 negatives with countermodels (3 each), and 3 paired fixtures. Positive targets and witness construction are deterministic and public. Search consumes only system/start/goal, not witness steps. Baselines use the unchanged E013 kernel. Metrics contain per-target runs and bounded first-action labels. The exact stored source function was executed in V8, re-fetched from GitHub, and rerun; all cases, rows, pairs and summaries matched. Native Node CLI execution remains pending.

Files: pilot.mjs, cases-H/E/R.jsonl, metrics.json, report.md, REFERENCES.md. R050 records the source revision and limitations. The 240 rows are 10 Hilbert goals × 2 policies × 3 budgets plus 20 equational/RA goals × 3 policies × 3 budgets. Negatives are countermodel fixtures, not timeout tests; no neural policy has been evaluated. Do not train on these cases or call them a sealed benchmark.
