# A7 — Independence, benchmark and freeze gate

**Decision: BLOCKED — do not freeze, do not train.** A7 is an executed audit with a strict 1K remediation pilot, not a successful data release. Preserve A1–A6 artifacts and their original provisional status.

## Scope and reproducibility
- Replay the actual A6 16,548 records (16,000 train, 108 development, 440 long/deep candidates) from pinned A1/A2/A6 sources in V8; fingerprint a88a441a.
- Compare exact and alpha-normalized endpoint formulas; bidirectional uniform-substitution instances with consistent bindings; canonical reachable proof programs, labeled and unlabeled DAG/tree structure; proper subtrees and intermediate alpha formulas.
- Build transitive source components using existing lineage, known families, full unlabeled proof tree, then positive/core endpoint instance relationships and diagnostic siblings. Proper shared subproofs and common axioms are reported, not collapsed indiscriminately into identical tasks.
- Regenerate the B006 benchmark (2,120 tasks, 654 Hilbert records), verify the Hilbert archive equals the pinned archive; audit B005's 13 Hilbert cases. Compare positive witness endpoints and programs separately from arbitrary countermodel/schema targets: a generic atomic target matches every formula under substitution and is not evidence of theorem leakage.
- Audit actual A3/A4 observations, pair/panel lineage, duplicate labels, and simple shortcut baselines. Locally verify both historical archive checksums and compare 201 strict reserved endpoints against 21,170 historical metadata rows and positive proof endpoints. Native CLI wrapper remains unexecuted.

## Findings
| Audit | Result |
|---|---|
| Exact/alpha endpoint across A6 train/dev and train/long-deep | 0 |
| Non-alpha endpoint-instance train rows | 1 against dev, 4 against long/deep |
| Full unlabeled tree overlap train rows | 1,139 against dev; 1,642 against long/deep |
| Unlabeled tree overlap dev versus long/deep | 23 dev rows |
| Shared proper labeled subtrees | 171 train/dev; 267 train/long-deep |
| Shared alpha intermediate formulas | 967 train/dev; 1,650 train/long-deep |
| Complete alpha/labeled program or program-instance overlap across A6 panels | 0 |
| Largest transitive source component | 942 of 1,590 (891 core); 11 components cross provisional partitions, affecting 1,007 source rows |
| Historical B005 | 10 train alpha endpoint rows; 2 alpha witness programs; 83 non-alpha witness program instances |
| Historical B006 | 9 train positive alpha endpoint rows; 312 positive endpoint-instance rows; 1 alpha witness program; 72 non-alpha witness program instances |
| A3 exact/alpha cross-panel observations and label conflicts | 0; 3,132 within-pool duplicate rows |
| A4 exact/alpha cross-panel observations and label conflicts | 0; 128 within-pool duplicate rows; 288 synthetic premise rows quarantined |

A6 split fails the strict structural/instance gate even though all certificates replay. B005/B006 remain public calibration only, not independent evaluation. The B005 arbitrary-target instance count of 16,000 is not interpreted as positive-proof leakage.

## Shortcut baselines
A3 endpoint equality: 7,822/12,456 (62.80%) row accuracy; both members correct for 1,594/6,228 pairs (25.59%). A4 always reachable: 512/640 (80%); fixed-last-implication reference: 170/512 reachable observations (33.20%); always entailed: 192/288 (66.67%). Report pair accuracy and exact action/repair success, stratify negative classes, deduplicate or weight controls. No neural experiment.

## Executed remediation
Use entire strict components. Assign largest and known calibration/legacy-tree-linked groups to train-only, hash-assign remaining groups. Reject exact/alpha positive benchmark targets, duplicate programs and any reserved endpoint instance in either direction; retain identical V0/V1/V2 observations. Verified 1,000 train + 78 dev + 123 test candidate certificates (24,769 partial templates). Cross-source full unlabeled trees, endpoint instances and alpha endpoints: zero. 92 train rows still relate by instance to positive benchmark goals; these benchmarks are calibration only. Largest component is train; train max length 73/depth 18, dev/test max length 39/depth 14/15. **Zero strict long/deep tail**; this is not length OOD.

Historical local archive audit used exact compact-prefix transfer of the 201 endpoints (FNV32 eb505173). Verified 34 and 11 internal checksums respectively. 2 exact-alpha evaluation matches and 13 positive-proof instance matches, union 14 rows; all affected 12 components quarantined, including 38 reserved pilot rows (14 dev, 24 test). Do not move to training. Remaining pilot selection: 1,000 train, 64 dev, 99 test candidates; no known hit under the executed legacy endpoint checks. See [reservation manifest](strict-candidate-reservation-v1.json). Selection only; no new materialization or sealed test claim. Full historical program/observation/intermediate audit remains incomplete; prior full proof shapes were screened, but this is not a blanket legacy independence certificate. Original auxiliary observation audit used A6 provisional assignment; remapping to strict partitions requires re-audit.

## Freeze decision and blocking requirements
1. Preserve original A6 only as an exploratory/public candidate; do not train on it under independent-generalization claims.
2. Build an independently sourced long/deep and structural evaluation panel with actual difficulty controls; check against train, all public benchmarks and historical corpora. The current remediation cannot supply a strict length holdout. No independent panel has yet been generated or validated.
3. Re-audit auxiliary pair/repair/counterfactual lineage under final source assignment, including duplicate controls and shortcut baselines. Complete legacy program/intermediate-context audit as appropriate, distinguish common lemmas from full proof reuse.
4. Rebuild strict scale candidates only after the new reservation is known, recheck every actual augmented row, retain matched V0/V1/V2 observations, and execute native export and checksums. 4K/16K/64K strict runs have not been executed. The provisional 16K A6 must not be mislabeled as repaired.
5. Define and freeze proof-execution interface, evaluation criteria, split manifest, resource limits, and sealed test protocol before first training. Only then create a formal D record. No training, parameter allocation, or model selection authorized.

## Artifacts
- [Audit implementation](audit-independence.mjs), [A6 actual split audit](independence-scale-audit.json), [component audit](independence-groups-audit.json).
- [B005](independence-b005-audit.json), [B006](independence-b006-audit.json), [A3/A4](independence-auxiliary-audit.json).
- [Strict candidate builder](build-strict-candidates.mjs), [1K pilot](strict-candidate-pilot.json), [historical archives](independence-legacy-audit.json), [reservation decision](strict-candidate-reservation-v1.json).

This audit result is a failure of the **current split**, not a failure of the E019 scientific hypothesis. A7 has not passed its freeze gate.
