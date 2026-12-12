# src/audit -- deterministic audit suite (MODULE.md)

Owned by audit-engineer. Node 24 ESM, stdlib only, no clock/RNG/environment reads.
Consumed by src/pipeline/run-round.mjs (auditRound) and the final freeze job
(auditPool). The independent Python verifier remains the only authority on row
correctness; the audit measures and reports, it never repairs/rejects rows.

## Interface

auditRound({ round, newRows, poolRows, devRows, diagRows, config, plan, baselines,
  verification, regenerationChecks, recoveryRound, contentRegistry, regeneratedRows })
auditPool({ poolRows, devRows, diagRows, config, baselines, planChain, panels, plan,
  verification, regenerationChecks, contentRegistry, regeneratedRows })
Both return the SCHEMA section 4 report shape plus per-task/cell/class/length detail.
Optional inputs (never required): plan (pipeline plan object), baselines (pinned
BUILD_CONTRACT 2.6 evaluateBaselines output; defensive normaliser), verification
(independent verifier report), regenerationChecks [{round,hash_match}], recoveryRound.
regeneratedRows enables the SCHEMA 4/8 determinism hash comparison.

## Checks reported (rows are recomputed from tokens, not trusted from features)

uniqueness (exact duplicate rows, duplicate declared row_key, declared-vs-recomputed
row_key), cross-split exact/content/skeleton leakage, split-group rules, coverage
matrix vs 42 required cells + per-round/final/class/length/len-1 floors, C-10
AX1/S/a-a occupancy/cap/headroom + recovery-round excludes, length/structure/relation/
class distributions, C-07 boundary sets, formula node/depth distributions, strategy
mix vs plan (over-generation tolerance window), content reuse concentration, novelty,
exposure tags (SCHEMA 1.2 vocabulary, C-03), address fixity (fixed start index + (start,len)
pairs + copy-route share), injected shortcut baselines, bounded near-duplicates,
feature/hash presence integrity, determinism hash check, warnings.

C-04 defect: pool_metrics.mixed_overlap_rows (absolute count + row ids) is an error
warning when nonzero (never a cell). C-03: no template.collision tag is used.

## Metric-dictionary names (research/METRIC_DICTIONARY.md)

distribution.task_counts/cell_counts; coverage.cell_min/cells_below_floor/
class_below_floor/length_below_floor; uniqueness.exact_duplicate_rows/
row_key_duplicates; split_isolation.dev_collisions/diag_collisions/skeleton_overlap;
pool.length_band_share*; pool.boundary_row_share; pool.length_value_min(+counts);
pool.relation_counts/share; pool.structure_counts; pool.mixed_overlap_rows;
pool.ax1.x_atomic_rows/share; pool.scarcity_rows; pool.strategy_rows;
pool.strategy_band_share.<sid>.<band>; pool.content_reuse_concentration.<task>;
address_fixity.<task>.<role>.{distinct_address_pairs,modal_share} (emitted in
address_fixity_metrics); shortcut_baselines_by_metric.<policy>.<task>.exact /
.token_accuracy and length_only.<task>.length_exact; verification.* (when the
verifier report is injected); determinism.rounds_match (requires regenerationChecks).
SCHEMA section 4 shorthand (shortcut_baselines.<policy>.<task>, flat address_fixity)
is also emitted for packet/report compatibility.

## Known limits

- Audit recomputation uses Lead-owned src/protocol.mjs; it is a cross-check, not the
  verifier. Malformed rows are reported, not repaired.
- Hashes are presence-checked only (verifier recomputes SCHEMA 1.3 recipes).
- Near-duplicate scan is bounded (per-bucket stride + 400k candidate pairs) and
  reports truncation; not an exhaustive proof. Content keys are kind-aware (seq:/fml:).
- Determinism check runs only when the pipeline injects regeneratedRows; cross-round
  determinism needs regenerationChecks from the manifest chain.
- Blanking variants are owned by src/eval/blanking.mjs; exposure aggregates here are
  the reference, blanking rows are never mixed into the pool.
- Same-content cross-task split-group grouping (PROTOCOL section 6) is not asserted;
  only split_group-to-single-split and prefix rules are checked.

## Selftest

Command: node src/audit/selftest.mjs (run twice)
Observed 2026-12-12: exit 0, "checks passed: 230 failed: 0", status PASS, two runs
byte-identical stdout; ROUND_REPORT_SHA256 a032372a03abe244949d42190918a6c0a4215f2fe15696f22340ce17e8aab2ce,
POOL_REPORT_SHA256 508a01816458f1e8618b526dfaa322fd1e3c7a7022c93d74f028de214319bd19.
Injects synthetic exact/row_key duplicates, cross-split exact+operand leaks, C-07
boundary rows, plan deviations, mixed_overlap defect, a-a cap/recovery violations,
bad declared features/row_key, malformed observation, regeneration mismatch, and
asserts exact top-level report-shape stability.
