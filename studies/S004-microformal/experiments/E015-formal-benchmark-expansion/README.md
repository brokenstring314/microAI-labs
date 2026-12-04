# E015 — Expanded three-system benchmark

B006 v0.2, public calibration, R051. No neural training. B005/E014 unchanged. The initial v0.1 generator produced 1722 tasks; enrichment adds 180 forward-conclusion tasks, 158 well-formed action corruptions and 60 algebraic validity switch pairs, bringing the final suite to 2120 records.

## Reproduce and export
Node >=18, no dependencies, from repo root:
```sh
node studies/S004-microformal/experiments/E015-formal-benchmark-expansion/build.mjs /tmp/b006-v02
```
Choose a new output directory. The deterministic generator reads the original E014 H/E/R case files, creates witnesses via the unchanged E013 core, checks semantics, and checks the frozen summary. Exported files:
- observations.jsonl: materialized observations (only task type, ID and input, no proof references/answers or edit instructions)
- labels.jsonl: labels and provenance, to be held apart from policy input
- proofs.jsonl: 560 full positive certificates, including replay data
- systems.json: full system catalog
- summary.json: frozen validation counts

The compact archive-H/E/R.jsonl files preserve all 2120 cases and labels in Git. Their prefixRef/certificateRef/proofRef fields are resolved by the generator. Do not feed compact records or metadata to a model. System metadata IDs are stripped from materialized observations; actual schemas/signatures and given proof prefix remain. Task ID is a join key, not a feature. The full proof bank is generated deterministically rather than redundantly committed. The Node CLI filesystem wrapper is provided but has not been executed in native Node here; generator/enrichment/materializer function bodies were executed in V8 and fetched-source results checked.

See [report.md](report.md), summary-v02.json, direct-baseline.json and [B006](../../../../benchmarks/B006-formal-capabilities/README.md). The v0.1 summary remains as an intermediate snapshot; final numbers refer only to v0.2.
