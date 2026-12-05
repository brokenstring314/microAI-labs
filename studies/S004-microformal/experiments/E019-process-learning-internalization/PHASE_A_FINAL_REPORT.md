# E019 Phase A final handoff — A8.7
**Exploratory modeling: architecture design permitted; training data not yet accepted.** Actual generated public candidate and exposure/contract audits pass, but complete native export plus reading validation remains unexecuted. **Independent confirmation: not ready; no independent custodian or private sealed set.** No training has started. These statuses supersede earlier tentative A8 work-package status.

| Package | Outcome |
|---|---|
| A8.7.1 data scope | Completed public scope; 16,252 A7-R records, three aligned views, no auxiliary mixing |
| A8.7.2 structural consolidation | Completed restricted scope: 635 pool / 15 groups, 124 selected / 11 groups, T2 10 reps. Quotas deliberately stopped |
| A8.7.3 audit / role separation | Completed specified public audits; flagged H08 calibration, reverse links disclosed; not independent seal |
| A8.7.4 protocol | Task/metric/claim contract fixed; model-dependent interface/budgets/thresholds before first B training |
| A8.7.5 export and read | Unified native exporter implemented. Native Python reader smoke passes on two actual generated sample rows manually transferred into local JSONL and public T4/T5 samples. Full native generation, repeated output digest and complete exported file checks pending |
| A8.7.6 dual acceptance | Decision recorded; custodian and seal pending, exploratory training awaits native gate |

Native blocker: Node v22.16.0 exists; git ls-remote fails DNS for github.com. Connector V8 performed full regeneration and public audits. A local Python fixture used a7r-train-000778/000790 (1K regenerated prefix), read two rows for each V0/V1/V2, and separate observation-only inference fixtures for execution (2), T4 (1), T5 (1). Rejected injected endpoint field and mismatched label IDs. Reader blob matches local executed script. This validates a small interface fixture, not full native export or actual model rollout.

## Native acceptance handoff
From the E019 directory with Node and Python available and upstream source bytes matching Git blob f73bc8c59a71be1d84e97e8fb9af78971b49cbfa:
```bash
node export-a87.mjs /path/to/pinned-upstream.txt /tmp/a87-first
node export-a87.mjs /path/to/pinned-upstream.txt /tmp/a87-second
(cd /tmp/a87-first && sha256sum -c SHA256SUMS)
(cd /tmp/a87-second && sha256sum -c SHA256SUMS)
cmp /tmp/a87-first/SHA256SUMS /tmp/a87-second/SHA256SUMS
for view in V0 V1 V2; do
  python read-a87.py train /tmp/a87-first/primary/train "$view" --all
done
for f in dev test fresh_public diagnostic; do
  python read-a87.py eval /tmp/a87-first/inference/$f.jsonl execution --all
done
python read-a87.py eval /tmp/a87-first/inference/T4.jsonl T4 --all
python read-a87.py eval /tmp/a87-first/inference/T5.jsonl T5 --all
```
Expected counts: train 16,000 for each view; eval 63/99/90/124/67/162. Run scorer outside inference process. Supply model only observation object (no host ID), restrict filesystem to inference staging; keep labels and pair/metadata files evaluator-only. Record commit, versions, logs and SHA256 after actual success. Do not mark exploratory ready until all checks pass. Custodian procedure in [protocol](EVALUATION_PROTOCOL.md) is a requirement, not a seal.

## Stop and handoff
[Data scope](DATA_MANIFEST.md), [machine manifest](a87-data-manifest.json), [audit](FINAL_DATA_AUDIT.md), [protocol](EVALUATION_PROTOCOL.md). No A8.8, no more blind expansion, no symbolic solver score chasing, no A3/A4 mixing, no registered final sealed dataset. B architecture design may proceed; before first training, native data acceptance and run-specific freeze required. H1/H2/H3 not empirically established. Public development does not confer independent confirmation.
