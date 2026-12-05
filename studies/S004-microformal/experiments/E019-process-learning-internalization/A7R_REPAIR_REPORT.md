# A7-R — independence repair and public candidate gate

## Decision

A7-R repairs the blocked A6/A7 split and verifies a new **public proof-execution candidate**. It is not a sealed confirmation set, a frozen formal dataset, or authorization to train. The original A6 split remains blocked. No neural parameters allocated, training run, or D/R/M registered.

## Rebuilt primary candidate

| Partition | Rows |
|---|---:|
| Train | 16000 |
| Dev | 63 |
| Internal test | 99 |
| Fresh public diagnostics | 90 |
| Total | 16252 |

Nested 1K/4K/16K prefixes use the same verified generation order. Independent 4K and 16K runs agree on prefix recipes, evaluation recipes and 1K/4K statistics. Full pre-final-exclusion replay FNV32: 414827c6. At 16K: 1308 parents, 185 strict groups, 641 full unlabeled shapes, 11303 alpha endpoints, 461637 AX/MP lines (223245 MP), 327223 proper partial AX states, 853 shared-dependency proofs. Depth buckets 5334/5333/5333; max lines 73, proof depth 18, formula nodes 1157. 64K not executed.

All strict components remain intact. Cross-partition full unlabeled shapes, alpha endpoints, and bidirectional whole-endpoint substitution-instance links are excluded under the specified audits. Actual augmented rows checked; 75 duplicate programs, 13 public positive target alpha matches, 167 full-judgement/binding-root scored-goal exposures rejected. The 410 non-alpha positive benchmark instance links are retained only under the B005/B006 public calibration policy; those benchmarks cannot serve as independent confirmation. No blanket exclusion of arbitrary subterms or intermediate instance links is asserted.

## Fresh diagnostic construction

Seeded condensed detachment starts with AX1–AX3 rather than copying old proof skeletons. Initial/focused runs used seeds 20261205/20261206, 60000/35552 attempts, 16197/12001 successful unifications; 35+61 retained before further historical screening. All 96 reserved against training, six excluded from scoring: five base nonfinal judgement overlaps and one legacy proof endpoint instance link. All 90 retained raw certificates and their exact action/dependency hash-consed controls replay in E013; 4914 partial states verified.

| Panel | Retained | Raw lines | Proof depth |
|---|---:|---|---|
| Structural | 19 | 27–73 | 6–11 |
| Long | 23 | 75–149 | 9–17 |
| Deep | 24 | 69–73 | 19–20 |
| Long/deep | 24 | 75–165 | 19–20 |

47 raw programs exceed 73 lines; 40 still exceed that bound after exact hash-consing. Compression is not proof of minimum length. Formula size is not matched across the four panels (fresh maximum 2387 nodes), so this is a diagnostic rather than a causal length/depth ablation.

Critical remaining limitation: join rows when a common proper labeled subtree covers at least half the shorter proof. This yields 1126 related pairs (743 across panels) and five connected clusters of sizes 57,30,1,1,1. Do not interpret 90 rows as 90 independent scientific replicates. Report per-panel and per-cluster results. Further independent generator families and a separately reserved hidden confirmation set are required.

## Legacy and auxiliary audits

Both local historical ZIP archives verified by CRC and internal SHA256SUMS (34 and 11 entries): 21170 metadata records, 2714 certificates, 58 full unlabeled shapes, 17837 distinct alpha intermediate formulas and 10312 alpha AX bindings. See fresh-panel-legacy-audit.json and a7r-legacy-internal-audit.json for directional comparisons. Internal 163-row candidate: no historical full shape or alpha proof endpoint match; no bidirectional proof endpoint instance match; one historical binding-root alpha match, a7-dev-000035, causes strict-0218 to be quarantined. Retain original conservative 163-row screening when reproducing train, then drop this additional reserved row at export. Reverse intermediate-instance links are reported, not equated with entailment. No native filesystem export verified in the present environment.

A3 pairs (train/dev/test/quarantine): 5196/266/406/360. A4 panels: 103/5/7/109. Additional exposure screening excludes 204 A3 train pairs and nine A4 train panels. All 96 synthetic premise panels quarantined. Zero cross-role alpha observation overlaps and primary label conflicts; within-active-role normalized duplicates remain (A3 4379, A4 230). These tasks are separate, not silently appended to primary training.

## Reproduction and gate

See a7r-final-reservation.json, a7r-scale-summary.json, fresh-panel-reservation.json and a7r-auxiliary-audit.json. From repository root, Node 22:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/export-a7r.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-a7r-16k
cd /tmp/e019-a7r-16k
sha256sum -c SHA256SUMS
```

Exporter checks pinned Git blobs, replay fingerprint, fresh summary and final row counts; outputs separate partition observation/target/private metadata files. This CLI is implemented but not executed here: native checkout failed DNS, generation and replay were executed on fetched pinned sources in V8. Do not treat the existence of CLI code as a successful materialization. Strip join IDs and private metadata from model features. V0 endpoint, V1 endpoint plus nonfinal judgements, V2 additionally proper partial AX states; same input program. V3 deferred. The task executes supplied AX/MP programs, not autonomous proof search.

Public candidate generation and reservation pass. Formal freeze remains blocked by unexecuted native export, correlated public diagnostics and absent hidden independent confirmation. Before training, reserve an independent hidden test outside public training artifacts, verify native output, lock task/model/compute and scoring protocol; preserve calibration-only roles. No training started.
