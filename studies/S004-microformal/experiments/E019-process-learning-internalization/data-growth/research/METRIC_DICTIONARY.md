# Metric dictionary (frozen for the E019 data-growth rounds)

All metric names below are the only names the packet, audit, round reports and
strategy expectations may use. Each entry states the denominator and whether it
is per-round or pool-final. Rates are in [0,1]. All metrics are verified
computations on materialised rows, never claims of learning value.

## Distribution

| Name | Definition | Timing |
|---|---|---|
| distribution.task_counts | rows per task | per-round + pool |
| distribution.cell_counts | rows per cell id | per-round + pool |
| pool.length_band_share.<band> | rows whose X length is in band / rows, band in S/M/L/XL | pool (also per-round) |
| pool.length_band_share.<task>.<band> | same restricted to a task | pool |
| pool.boundary_row_share | rows with X length in the band boundary set (C-07 definition) / rows | pool |
| pool.length_value_min | minimum row count over X-length values 2..24 (len1 reported separately) | pool |
| pool.length_value_counts | rows per X length value | per-round + pool |
| pool.relation_counts.<relation> | CONCAT rows of each of the six relation classes (absolute counts) | per-round + pool |
| pool.relation_share.<relation> | relation count / CONCAT rows | per-round + pool |
| pool.structure_counts.<class> | AX1 rows per realised formula class (atom/chain_right/chain_left/balanced/mixed) | per-round + pool |
| pool.mixed_overlap_rows | CONCAT rows whose recomputed relation_class is mixed_overlap (must be 0) | per-round + pool |
| pool.ax1.x_atomic_rows / pool.ax1.x_atomic_share | AX1 rows with len_x == 1, absolute and / AX1 rows | per-round + pool |
| pool.scarcity_rows | rows attributed to strategy DG-S05 | per-round + pool |
| pool.strategy_rows.<strategy_id> | accepted rows attributed to a strategy | per-round + pool |
| pool.strategy_band_share.<strategy_id>.<band> | strategy rows in band / strategy rows | pool |
| pool.content_reuse_concentration.<task> | max row count sharing one canonical operand content pair for a task | per-round + pool |

## Coverage

| Name | Definition | Timing |
|---|---|---|
| coverage.cell_min | min rows per cell over all 42 cells | pool |
| coverage.cells_below_floor | cell ids below coverage.final_cell_min | pool |
| coverage.class_below_floor | task.class pairs below coverage.final_class_min_per_task (uniform-class capacity exception disclosed) | pool |
| coverage.length_below_floor | length values below coverage.final_length_value_min | pool |

## Quality / isolation

| Name | Definition | Timing |
|---|---|---|
| uniqueness.exact_duplicate_rows | rows whose row_key appears more than once in the evaluated set | per-round + pool |
| uniqueness.row_key_duplicates | rows whose declared features.row_key disagrees with recomputation | per-round |
| split_isolation.dev_collisions | dev panel rows whose row_key or canonical content appears in train | pool final |
| split_isolation.diag_collisions | same for diagnostic panels | pool final |
| split_isolation.skeleton_overlap | share of dev/diag structural skeletons also present in train (reported, not forbidden) | pool final |
| determinism.rounds_match | count of rounds whose regenerated candidate content SHA256 equals the recorded one | pool final |
| verification.checked | independent verifier records checked | per-round |
| verification.passed | independent verifier passed records | per-round |
| verification.failed | independent verifier failed records | per-round |
| verification.failures_by_reason.<reason> | verifier failures by reason key | per-round |

## Shortcut baselines (zero-parameter heuristics; never a capability claim)

All policies are evaluated on materialised rows. exact = full target sequence
match including exactly one trailing EOS; token_accuracy = positional token
accuracy over max(predicted, expected) length; length_exact = predicted content
length equals expected content length.

| Name | Definition |
|---|---|
| shortcut_baselines.unigram.<task>.exact | most-frequent-target-token policy |
| shortcut_baselines.unigram.<task>.token_accuracy | idem |
| shortcut_baselines.copy_shift.<task>.exact | aligned fixed-offset copy policy |
| shortcut_baselines.first_match.<task>.exact | first-matching-window copy policy |
| shortcut_baselines.first_match.relation.<relation>.exact | first_match restricted to CONCAT relation classes |
| shortcut_baselines.length_only.<task>.length_exact | correct-length pad policy (content meaningless by construction) |
| shortcut_baselines.symbolic_reference.<task>.exact | host parser recomputation; reported separately as host computation |

first_match on COPY is exact by construction (aligned copy IS the COPY task);
that is expected and is not evidence of shortcut exposure.

## Address fixity

| Name | Definition |
|---|---|
| address_fixity.<task>.<role>.distinct_address_pairs | distinct (start,len) canonical source address pairs over rows |
| address_fixity.<task>.<role>.modal_share | share of rows at the modal address pair |

## Strategy expectations (advisory, scored per round by the AI reviewer)

Library verifiable_expectations refer to the names above. A met expectation is a
materialisation check, not a learning-value claim. Unscoreable expectations must
be marked unscoreable in review.json, not silently ignored (D-06/Q-13).
