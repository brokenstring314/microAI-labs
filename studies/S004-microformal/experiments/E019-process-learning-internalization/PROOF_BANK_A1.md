# A1 — Proof bank build and audit

Status: exploratory, public-candidate quarantine; not a frozen training corpus. This is data preparation under E019, not a neural model run. The authored and subsequently fetched generator was executed against the actual pinned source and E013 kernel in the connector V8 environment. Two executions of the fetched function produced byte-identical JSON serialization of the complete in-memory records and summary. No filesystem export of the entire bank or native Node CLI execution is claimed here; GitHub DNS is unavailable in the local container. The prior stage-A and pm-import pilot archives passed their included SHA256SUMS locally. The full original 2,600 native proof records are not incorporated yet; this build ports their four construction families, one atom-level template per family/lift count.

## Reproduce (Node >=18; standard library only)

From a checkout of microAI-labs at or after generator commit 4ebbee406fc1b2a2602ddc165b07dc6988640074, with the pinned E013 core unchanged:

```sh
git clone https://github.com/xamidi/pmGenerator.git /tmp/pmGenerator
git -C /tmp/pmGenerator checkout 37c57f6ac2b1b6fc1fdb71d086e9f05577412643
node studies/S004-microformal/experiments/E019-process-learning-internalization/build-proof-bank.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-proof-bank
(cd /tmp/e019-proof-bank && sha256sum -c SHA256SUMS)
```

The output directory must be new. The CLI checks the Git blob SHA-1 of both external input and verifier before processing. It exports observations.jsonl (system ID, goal), teachers.jsonl (endpoint, full E013 certificate), metadatas.jsonl (source, tree, DAG, subproof and audit fields), summary.json and SHA256SUMS. The data records are not final model-ready observations: the action interface, budgets and actual axiom specification still need to be frozen/materialized. No upstream data or C++ is vendored; pmGenerator repository has a GPL-3.0 license, but separate data redistribution terms have not been established here. The pinned source must be supplied at reproduction time.

## Results

See [proof-bank-summary.json](proof-bank-summary.json) for complete statistics and pinned blob IDs. All 1,024 certificates (1,000 upstream, 24 native) replay. All 1,000 upstream goals match the independent listed conclusion up to alpha renaming. Combined: 1,009 alpha-normalized endpoints, 1,007 distinct MP-derived endpoints, 2 axiom-only records, 1,015 labeled and 688 unlabeled unfolded trees, 28,046 proof lines (13,511 MP, 14,535 AX), 34,345 substitution bindings. The count of 62,391 lines plus bindings is a potential expanded supervision-step count, not exported micro-operation traces. Max length 39 lines, dependency depth 17, max formula size 229 nodes/depth 17.

The same normalized endpoint occurs in more than one record; nine distinct endpoint identities are shared across sources, as are nine distinct labeled and nine unlabeled whole-tree identities. Of 998 distinct proper nonleaf labeled subtrees, 414 occur in multiple records. Of 9,471 alpha-normalized intermediate formulas, 3,003 occur in multiple records. No actual ledger contains repeated line references. Hash-consing exact repeated derivations reduces total line count by only two; structural topological signatures are not canonical graph-isomorphism classes. These results motivate real shared-dependency DAG construction and alternate derivations, not just more substitution variants. Duplicate endpoints and shared subproofs are not independent training problems.

## Next gate

A1 core import and certificate audit are reproducible; full local export remains pending on a network-connected machine. A2 should seek alternative verified proof routes, including distinct dependency structures and actual line reuse. First group by normalized endpoint/lineage; no split or uniform substitution augmentation has been executed. B005/B006 and prior corpus overlap audits, complete split grouping, formal dataset registration and acceptance thresholds remain pending. No new trainable model, training run, sealed test, or claim of reasoning ability. Do not use this public bank as sealed evaluation.
