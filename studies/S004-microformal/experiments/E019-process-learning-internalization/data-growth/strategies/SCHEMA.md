# Strategy library schema (v1)

strategies/library.json is the machine-readable, versioned state of the dynamic
strategy library. Its fields are interpreted by src/gen/plan.mjs (plan derivation)
and the deterministic generator. The Lead writes the library after adjudicating
AI proposals; strategies may be added, modified, combined or retired only by
bumping library_version and recording the change in STRATEGY_EVOLUTION.md.

## 1. Top-level object

~~~json
{
  "library_version": 1,
  "protocol": "E019-DG-1",
  "created_utc": "...",
  "updated_utc": "...",
  "plan_rules": { "description": "...", "capacity_guard": {...} },
  "strategies": [ ... ],
  "round_overrides": { "2": { "strategy_shares": {...}, "notes": "..." } },
  "history": [ { "library_version": 1, "change": "...", "round": 1 } ]
}
~~~

- library_version increments on every adjudicated change.
- round_overrides may carry per-round share changes (machine-readable, written by
  the Lead from a round decision); empty for v1 bootstrap.

## 2. Strategy record

~~~json
{
  "strategy_id": "DG-S01",
  "version": 1,
  "name": "Balanced core (COPY / REPEAT)",
  "status": "active",                 // active | probation | retired
  "proposed_by": "AI-Lead-genesis",
  "introduced_round": 1,
  "retired_round": null,
  "design_motivation": "...",
  "target_capability": "...",
  "targeted_failure_modes": ["..."],
  "design_hypotheses": ["..."],
  "task_shares": {"COPY": 1, "REPEAT": 1},
  "cell_weights": {"COPY/XL": 2},     // optional; omitted = equal over task cells
  "cell_excludes": ["AX1/S/a-a"],     // optional; exact ids or '*'-wildcards, e.g. "CONCAT/*/disjoint"
  "content_rules": {
    "sequence": {
      "class_mix": {"primitive": 0.55, "repeated": 0.30, "periodic": 0.15, "uniform": 0.05},
      "alphabet_size_range": [10, 10],
      "length_mode": {"mode": "balanced_in_band"}
    },
    "formula": {
      "x_node_mode": {"mode": "balanced_in_band"},
      "y_node_mode": {"mode": "balanced_in_band"},
      "y_band_mix": {"S": 0.25, "M": 0.25, "L": 0.25, "XL": 0.25},
      "structure_mix": {"chain_right": 0.25, "chain_left": 0.25, "balanced": 0.25, "mixed": 0.25},
      "depth_max": 8,
      "atom_policy": "uniform"
    },
    "concat_pair": {"y_band_mix": {"S": 0.25, "M": 0.25, "L": 0.25, "XL": 0.25}}
  },
  "potential_limitations": "...",
  "verifiable_expectations": [{"metric": "...", "expected": "..."}],
  "observed_effect": {"round": null, "metrics": {}},
  "retired_reason": null
}
~~~

### 2.1 Plan derivation (src/gen/plan.mjs)

For a round r and task t with target count N_t (from growth.config.json
rounds.counts_per_task):

1. Active strategies = status in {active, probation}, introduced_round <= r, not
   retired before r, and listing task t in task_shares (after applying
   round_overrides).
2. Normalize task_shares to N_t with exact largest-remainder allocation
   (src/rng.mjs splitCounts) -> rows per strategy.
3. For each strategy, distribute its rows over its task cells by cell_weights.
   If cell_weights is ABSENT for a task, distribution is equal over all task
   cells. If PRESENT, only the listed cells participate; cells absent from the
   map weigh 0 (this is what DG-S06's XL-only and DG-S07's a-c-only designs
   require). cell_excludes (exact ids or '*' wildcards) are removed first. Exact
   largest-remainder allocation again. Coverage floors are enforced over all
   strategies combined, so a subset strategy cannot starve a cell covered by
   another strategy.
4. Validate: every cell of every task gets >= growth.config.coverage
   per_round_cell_min rows in total across strategies (else warn/error);
   requested rows per cell <= capacity_guard (cell_capacity_total /
   rounds.total * max_plan_capacity_fill_ratio) when a closed-form capacity is
   known (see section 3); otherwise error.
5. Emit a plan object: {round, tasks: {task: {count, strategy_rows, cell_rows}},
   capacity_warnings, coverage_warnings}. The generator consumes the plan; the
   audit compares the accepted pool against it.

The plan is pure data: it must be reproducible from library + config alone and
is written by the pipeline to data/manifests/ before generation so the AI review
can inspect the intended distribution before/after materialization.

### 2.2 Content rules

- sequence.class_mix: rates over sequence content classes
  (primitive/repeated/periodic/uniform). Capacity-aware allocator may cap a
  class when its combinatorial capacity for a length is insufficient; it must
  redistribute the remainder and report capacity warnings (never duplicate rows,
  never silently violate the mix).
- sequence.alphabet_size_range: number of distinct symbols available for the
  operand's construction (default [10,10]).
- sequence.length_mode: balanced_in_band (even coverage across lengths in the
  cell band); boundary_emphasis {boundary_share} where boundary values per band
  are {band.min, band.min+1, band.max-1, band.max} deduplicated, boundary_share
  is the TOTAL mass distributed evenly over all boundary values, and the
  remainder is distributed evenly over non-boundary values.
  NOTE (round-1 adjudication): this 4-value set covers most S/M lengths, so a
  separate mode edge_emphasis {boundary_share} uses only the band EDGES
  {band.min, band.max} (2 values, total mass boundary_share, remainder over
  interior). DG-S04 moved to edge_emphasis for round 2; boundary_emphasis stays
  frozen so round-1 reproduction is unaffected. favor_lengths
  {values, share}).
- formula node bands: S 1-3, M 4-5, L 6-8, XL 9-12. boundary node counts =
  {bandNodeMin, bandNodeMin+1, bandNodeMax-1, bandNodeMax}; boundary_share is
  total mass over those values, distributed evenly. depth_max is 12 (the
  protocol node cap), so chain_right/chain_left remain constructible at XL.
- alphabet_size_range is PER OPERAND (X and Y may use different symbol pools
  when a relation requires it); it does not force a shared pool.
- The generator must construct CONCAT rows for the declared cell relation by
  construction. Rows whose recomputed relation_class is mixed_overlap are
  forbidden in the core pool (a mixed_overlap count > 0 is an audit defect).
- formula.x_node_mode / y_node_mode: balanced_in_band | boundary_emphasis |
  fixed_atom (y atomic cells only). Node counts must be valid for the band
  (S:1-3, M:4-5, L:6-8, XL:9-12).
- formula.y_band_mix: band mix for compound Y operands (atomic Y is length 1).
- formula.structure_mix: class target mix (chain_right, chain_left, balanced,
  mixed, atom). Capacity-aware; atoms only at nodeCount 1.
- formula.depth_max: construction cap to keep formula depth diverse but bounded.
- formula.atom_policy: uniform (even atom distribution) | distinct_first.
- concat_pair.y_band_mix: Y length band mix for CONCAT cells (band is X's band).

### 2.3 Capacity model (conservative, used by the plan guard)

| Cell family | Capacity lower bound |
|---|---|
| COPY/REPEAT band | number of unique X contents with allowed classes/lengths; effectively >= 10^band_min for bands with max >= 2; band S includes length 1 capacity 10 per class mix (allocator handles) |
| CONCAT band/relation | >= 10^(lenX) for X at band max / relation constraints; equal/contained/prefix/suffix/disjoint all >= 1e4 for bands M..XL; band S >= 10^3 except hand-checked |
| AX1/S/a-a | 100 (10 atoms x 10 atoms) |
| AX1/S/a-c | 10 * (formula count node 2..3) = 10 * 2100 = 21000 |
| AX1/S/c-* | 2100 * (10 or 2100) >= 21000 |
| AX1/(M,L,XL)/c-* | >= 50000 * capacity(y) >= 500000 |

The plan guard treats band-S sequence cells as >= 1e5 except when a strategy's
class_mix strongly restricts content (allocator-level capacity warnings then
cover it). AX1 cells are the only ones with tight closed-form capacity in v1.
AX1/S/a-a has a hard round cap of 10 rows (config.coverage.cell_round_caps) and
recovery rounds must not add a-a rows (config.coverage.recovery_rounds_cell_excludes);
planned total is <=80 of 100 capacity.

## 3. Review and evolution

- A new strategy is proposed by the AI reviewer (proposals.json) with evidence
  from the review packet; the Lead adjudicates (decision.json), edits the library,
  bumps library_version and appends a STRATEGY_EVOLUTION.md entry.
- Weight/share changes do not need a new strategy id; they are library versions.
- Retirement requires a recorded reason (e.g. redundant, shortcut-promoting,
  capacity-exhausted, or low measured information value).
- Every strategy gets a human-readable card in strategies/cards/<id>.md with
  design motivation, target capability, failure modes, generation rules,
  limitations and verifiable expectations; cards are drafted by the AI reviewer
  and checked by the Lead.
