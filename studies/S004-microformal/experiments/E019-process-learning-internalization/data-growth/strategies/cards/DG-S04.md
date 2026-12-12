# DG-S04 - Boundary lengths and depths

| field | value |
|---|---|
| strategy_id | DG-S04 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** A boundary-emphasis strategy that puts row mass on band-edge lengths and formula node counts, where a hard-coded threshold (stop at 5, switch at depth 6, EOS at 10) is most visibly wrong.

## Design motivation (library record, verbatim)

Fixed-depth and fixed-length behaviour was observed repeatedly (stops at depth 5, length 6-10 failures, XL zero). Rows at the frozen per-band boundary values (each band min, min+1, max-1, max; formula node-count boundaries from the node bands) sharpen the transition regions where a hard-coded threshold is most visibly wrong. Boundary movement is a declared design variable measured by pool.boundary_row_share.

## Target capability (library record, verbatim)

length-conditional stopping and depth-conditional propagation

## Targeted failure modes (library record, verbatim)

1. fixed-depth shortcut
2. boundary overfitting
3. premature/late EOS

## Design hypotheses (library record, verbatim)

1. Boundary emphasis makes the distance between a correct and a thresholded answer small in content-change terms, exposing threshold shortcuts to the loss.

## Generation rules (plain language)

- Applies to all four tasks: 512 rows each (2,048 rows, 25% of the round).
- No positive cell weights: rows are split equally across the task's cells, with one exclusion - AX1/S/a-a is removed, so atomic-atomic rows come only from DG-S03 and DG-S07. Allocation then gives 128 rows per COPY/REPEAT band, ~21-22 rows per CONCAT cell and ~57 rows per remaining AX1 cell.
- Sequence operands use length_mode boundary_emphasis with boundary_share 0.7: 70% of a cell's rows are assigned to the band boundary values and 30% spread over the interior. Boundary sets are frozen by the C-07 adjudication (strategies/SCHEMA.md 2.2): per band {min, min+1, max-1, max} deduplicated, i.e. S {1,2,4,5}, M {6,7,9,10}, L {11,12,15,16}, XL {17,18,23,24}; boundary_share is the total mass on those values, distributed evenly.
- Formula operands use x_node_mode and y_node_mode boundary_emphasis with boundary_share 0.7 over node-count boundary sets {bandNodeMin, bandNodeMin+1, bandNodeMax-1, bandNodeMax} (C-07): S {1,2,3}, M {4,5}, L {6,7,8}, XL {9,10,11,12}; token lengths are 2n-1.
- Y band mix is skewed long: S 0.2, M 0.25, L 0.25, XL 0.3 (both formula.y_band_mix and concat_pair.y_band_mix).
- Content mix is the balanced default (primitive 0.5 / repeated 0.3 / periodic 0.15 / uniform 0.05 for sequences; structure mix 25% each of chain_right/chain_left/balanced/mixed, depth_max 12 per C-08, uniform atoms for formulas).

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "COPY": 1,
    "REPEAT": 1,
    "CONCAT": 1,
    "AX1": 1
  },
  "cell_weights": {},
  "cell_excludes": [
    "AX1/S/a-a"
  ],
  "content_rules": {
    "sequence": {
      "class_mix": {
        "primitive": 0.5,
        "repeated": 0.3,
        "periodic": 0.15,
        "uniform": 0.05
      },
      "alphabet_size_range": [
        10,
        10
      ],
      "length_mode": {
        "mode": "boundary_emphasis",
        "boundary_share": 0.7
      }
    },
    "formula": {
      "x_node_mode": {
        "mode": "boundary_emphasis",
        "boundary_share": 0.7
      },
      "y_node_mode": {
        "mode": "boundary_emphasis",
        "boundary_share": 0.7
      },
      "y_band_mix": {
        "S": 0.2,
        "M": 0.25,
        "L": 0.25,
        "XL": 0.3
      },
      "structure_mix": {
        "chain_right": 0.25,
        "chain_left": 0.25,
        "balanced": 0.25,
        "mixed": 0.25
      },
      "depth_max": 12,
      "atom_policy": "uniform"
    },
    "concat_pair": {
      "y_band_mix": {
        "S": 0.2,
        "M": 0.25,
        "L": 0.25,
        "XL": 0.3
      }
    }
  }
}
~~~

### Round-1 plan allocation (independent derivation)

Rows requested from this strategy by the round-1 plan:

| task | round-1 rows |
|---|---:|
| COPY | 512 |
| REPEAT | 512 |
| CONCAT | 512 |
| AX1 | 512 |

Cell-level rows from this strategy versus the all-strategy cell total:

| task | cell | this strategy | all strategies |
|---|---|---:|---:|
| COPY | COPY/S | 128 | 384 |
| COPY | COPY/M | 128 | 384 |
| COPY | COPY/L | 128 | 384 |
| COPY | COPY/XL | 128 | 896 |
| REPEAT | REPEAT/S | 128 | 384 |
| REPEAT | REPEAT/M | 128 | 384 |
| REPEAT | REPEAT/L | 128 | 384 |
| REPEAT | REPEAT/XL | 128 | 896 |
| CONCAT | CONCAT/S/equal | 22 | 65 |
| CONCAT | CONCAT/S/contained_xy | 22 | 74 |
| CONCAT | CONCAT/S/contained_yx | 22 | 74 |
| CONCAT | CONCAT/S/overlap_prefix | 22 | 69 |
| CONCAT | CONCAT/S/overlap_suffix | 22 | 69 |
| CONCAT | CONCAT/S/disjoint | 22 | 39 |
| CONCAT | CONCAT/M/equal | 22 | 65 |
| CONCAT | CONCAT/M/contained_xy | 22 | 74 |
| CONCAT | CONCAT/M/contained_yx | 21 | 73 |
| CONCAT | CONCAT/M/overlap_prefix | 21 | 68 |
| CONCAT | CONCAT/M/overlap_suffix | 21 | 68 |
| CONCAT | CONCAT/M/disjoint | 21 | 38 |
| CONCAT | CONCAT/L/equal | 21 | 64 |
| CONCAT | CONCAT/L/contained_xy | 21 | 73 |
| CONCAT | CONCAT/L/contained_yx | 21 | 72 |
| CONCAT | CONCAT/L/overlap_prefix | 21 | 67 |
| CONCAT | CONCAT/L/overlap_suffix | 21 | 67 |
| CONCAT | CONCAT/L/disjoint | 21 | 38 |
| CONCAT | CONCAT/XL/equal | 21 | 149 |
| CONCAT | CONCAT/XL/contained_xy | 21 | 158 |
| CONCAT | CONCAT/XL/contained_yx | 21 | 157 |
| CONCAT | CONCAT/XL/overlap_prefix | 21 | 152 |
| CONCAT | CONCAT/XL/overlap_suffix | 21 | 152 |
| CONCAT | CONCAT/XL/disjoint | 21 | 123 |
| AX1 | AX1/S/a-c | 57 | 663 |
| AX1 | AX1/S/c-a | 57 | 114 |
| AX1 | AX1/S/c-c | 57 | 114 |
| AX1 | AX1/M/c-a | 57 | 119 |
| AX1 | AX1/M/c-c | 57 | 119 |
| AX1 | AX1/L/c-a | 57 | 109 |
| AX1 | AX1/L/c-c | 57 | 109 |
| AX1 | AX1/XL/c-a | 57 | 347 |
| AX1 | AX1/XL/c-c | 56 | 345 |

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan share is 25%. Boundary emphasis is the strongest single distribution lever in the genesis library: with 0.7 boundary share over ~2,048 rows per round, roughly 1,434 rows per round are intended to sit on a band edge (1,074 sequence rows + ~358 formula rows). That is designed to overshoot config coverage.final_length_value_min (24 pool rows per length value), so the interior must remain covered by DG-S01/DG-S05/DG-S06 balanced rows; the audit must show both.

## Potential limitations (library record, verbatim)

Boundary emphasis may over-represent a handful of lengths; per-length coverage audit must confirm the interior lengths are still represented by other strategies. It excludes the tiny a-a cell, so atomic-atomic rows come only from S03/S07.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 2,048 rows (512 per task), 128 per COPY/REPEAT band, 21-22 per CONCAT cell, 57 per AX1 cell after excluding AX1/S/a-a; zero coverage warnings and zero capacity violations at plan level.
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.boundary_row_share | >= 0.15 | Defined in research/METRIC_DICTIONARY.md against the frozen C-07 boundary set; audit-computable from pool.length_value_counts. |
| 2 | pool.length_value_min | >= 24 for lengths 2..24 | Defined in the metric dictionary; config coverage.final_length_value_min = 24. Plan-level projection suggests the interior lengths clear it, but that is a hypothesis until materialised. |

## What would falsify this strategy

1. pool.boundary_row_share < 0.15 of the pool under the frozen C-07 boundary set: boundary emphasis was declared but not applied.
2. Any length value in 2..24 has fewer than 24 pool rows: boundary emphasis starved the interior that the coverage floor requires.
3. The realised per-length histogram is indistinguishable from a smooth balanced distribution, i.e. boundary_share was declared but not applied.
4. Boundary emphasis accidentally converts the corpus into a boundary-only corpus, making interior lengths represented only by rows from other strategies; then the attribution of any threshold effect is confounded.
5. The realised formula structure mix is not the declared 25% chain_right / 25% chain_left at XL node counts despite the raised depth_max 12 (C-08): a residual distribution effect the audit must report.

## Historical evidence trail (read-only E019 sources)

1. B0_D10_F100_DIAGNOSTICS.md: F100 REPEAT long and very-long predictions had the wrong length in all rows with the first non-CONS decision at depth 5 in 64/64 cases - a concrete fixed-depth stopping signature.
2. B0_D5_REPORT.md: F long AX1 31/64 at epoch16 and very-long 6/64, then 21/64 and 2/64 at epoch32; C COPY OOD 63/64 -> 11/64. Boundary-region behaviour, not interior behaviour, was where the failures clustered.
3. B0_D_D7_1_WIDTH_CAPACITY_REPORT.md: 1M-parameter arms still had long panels at 5-28/256 and all very-long at zero, so length capability did not appear with width at that budget; if boundaries are the transfer region, the corpus must expose them densely.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 2,048 rows (512 per task), 128 per COPY/REPEAT band, 21-22 per CONCAT cell, 57 per AX1 cell after excluding AX1/S/a-a; zero coverage warnings and zero capacity violations at plan level.
- verified_metric: Allocation arithmetic: the exclusion removes the a-a family from S04's AX1 share, so S04 cannot satisfy the a-a floor alone - that burden is shared with S03/S07.

Hypotheses:

- hypothesis: That boundary emphasis makes thresholded policies fail more visibly is a hypothesis about optimisation/loss geometry; only a future training comparison against a balanced-only condition can test it.
- hypothesis: The boundary sets are frozen by C-07 in strategies/SCHEMA.md 2.2 and this card follows them; a generator deviation is a contract bug, not an alternative reading. Whether boundary emphasis exposes thresholded stopping at a future training budget remains a hypothesis.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

