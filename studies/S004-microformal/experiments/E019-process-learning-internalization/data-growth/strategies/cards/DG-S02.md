# DG-S02 - Concat relation factorial

| field | value |
|---|---|
| strategy_id | DG-S02 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** A CONCAT relation factorial: the full X/Y relation grid is constructed deliberately instead of sampled, so the corpus contains equal, containment, boundary-overlap and disjoint pairs in measurable proportions.

## Design motivation (library record, verbatim)

CONCAT (XYX) can be solved by a degenerate policy that copies the first matching operand and appends it. D3 mostly used unrelated X/Y strings. Constructing the full relation factorial (equal, contained both ways, prefix/suffix overlap, disjoint) forces role/content discrimination and gives the audit a measurable relation coverage.

## Target capability (library record, verbatim)

role-conditioned copying and reuse of the same operand at two output positions

## Targeted failure modes (library record, verbatim)

1. first-match copy shortcut
2. operand-role confusion
3. position memory

## Design hypotheses (library record, verbatim)

1. Relation classes with genuine token overlap make a copy-by-first-match policy wrong, so a model that fits only disjoint rows must learn content comparison to fit the pool.

## Generation rules (plain language)

- Applies to CONCAT only: 512 round-1 rows (6.25% of the pool).
- Cell grid: 4 X-length bands x 6 relation classes = 24 cells. Per-band weights: equal 1.0, contained_xy 1.5, contained_yx 1.5, overlap_prefix 1.2, overlap_suffix 1.2, disjoint 1.0, so containment rows receive roughly 50% more mass than equal/disjoint rows.
- Y's length band is independent of the X band (y_band_mix 25% each of S/M/L/XL); the cell is selected by X length band and relation only.
- Content class mix: 60% primitive, 30% repeated, 10% periodic, and explicitly 0% uniform (uniform CONCAT would collapse the relation structure).
- Relations are construction targets, not post-hoc labels. The generator must build Y from X so that protocol.relationClass(x,y) returns the requested class: equal (Y is X), contained_xy (X longer, Y a contiguous substring of X), contained_yx (Y longer, X a contiguous substring of Y), overlap_prefix (non-empty shared token prefix with no containment), overlap_suffix (non-empty shared token suffix with no containment), disjoint (no shared symbols anywhere).
- Relation construction is mandatory (C-04): src/protocol.mjs relationClass can return the computed diagnostic value mixed_overlap (shared symbols, no boundary overlap, no containment). It is not a cell and must never appear in a relation cell: the audit reports pool.mixed_overlap_rows and any nonzero count in the core pool is a defect.
- Capacity is not a constraint at these band sizes (alphabet 10, relations >= 1e3-1e4 capacity per strategies/SCHEMA.md 2.3).

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "CONCAT": 1
  },
  "cell_weights": {
    "CONCAT/S/equal": 1,
    "CONCAT/S/contained_xy": 1.5,
    "CONCAT/S/contained_yx": 1.5,
    "CONCAT/S/overlap_prefix": 1.2,
    "CONCAT/S/overlap_suffix": 1.2,
    "CONCAT/S/disjoint": 1,
    "CONCAT/M/equal": 1,
    "CONCAT/M/contained_xy": 1.5,
    "CONCAT/M/contained_yx": 1.5,
    "CONCAT/M/overlap_prefix": 1.2,
    "CONCAT/M/overlap_suffix": 1.2,
    "CONCAT/M/disjoint": 1,
    "CONCAT/L/equal": 1,
    "CONCAT/L/contained_xy": 1.5,
    "CONCAT/L/contained_yx": 1.5,
    "CONCAT/L/overlap_prefix": 1.2,
    "CONCAT/L/overlap_suffix": 1.2,
    "CONCAT/L/disjoint": 1,
    "CONCAT/XL/equal": 1,
    "CONCAT/XL/contained_xy": 1.5,
    "CONCAT/XL/contained_yx": 1.5,
    "CONCAT/XL/overlap_prefix": 1.2,
    "CONCAT/XL/overlap_suffix": 1.2,
    "CONCAT/XL/disjoint": 1
  },
  "cell_excludes": [],
  "content_rules": {
    "sequence": {
      "class_mix": {
        "primitive": 0.6,
        "repeated": 0.3,
        "periodic": 0.1,
        "uniform": 0
      },
      "alphabet_size_range": [
        10,
        10
      ],
      "length_mode": {
        "mode": "balanced_in_band"
      }
    },
    "concat_pair": {
      "y_band_mix": {
        "S": 0.25,
        "M": 0.25,
        "L": 0.25,
        "XL": 0.25
      }
    }
  }
}
~~~

### Round-1 plan allocation (independent derivation)

Rows requested from this strategy by the round-1 plan:

| task | round-1 rows |
|---|---:|
| CONCAT | 512 |

Cell-level rows from this strategy versus the all-strategy cell total:

| task | cell | this strategy | all strategies |
|---|---|---:|---:|
| CONCAT | CONCAT/S/equal | 17 | 65 |
| CONCAT | CONCAT/S/contained_xy | 26 | 74 |
| CONCAT | CONCAT/S/contained_yx | 26 | 74 |
| CONCAT | CONCAT/S/overlap_prefix | 21 | 69 |
| CONCAT | CONCAT/S/overlap_suffix | 21 | 69 |
| CONCAT | CONCAT/S/disjoint | 17 | 39 |
| CONCAT | CONCAT/M/equal | 17 | 65 |
| CONCAT | CONCAT/M/contained_xy | 26 | 74 |
| CONCAT | CONCAT/M/contained_yx | 26 | 73 |
| CONCAT | CONCAT/M/overlap_prefix | 21 | 68 |
| CONCAT | CONCAT/M/overlap_suffix | 21 | 68 |
| CONCAT | CONCAT/M/disjoint | 17 | 38 |
| CONCAT | CONCAT/L/equal | 17 | 64 |
| CONCAT | CONCAT/L/contained_xy | 26 | 73 |
| CONCAT | CONCAT/L/contained_yx | 26 | 72 |
| CONCAT | CONCAT/L/overlap_prefix | 21 | 67 |
| CONCAT | CONCAT/L/overlap_suffix | 21 | 67 |
| CONCAT | CONCAT/L/disjoint | 17 | 38 |
| CONCAT | CONCAT/XL/equal | 17 | 149 |
| CONCAT | CONCAT/XL/contained_xy | 26 | 158 |
| CONCAT | CONCAT/XL/contained_yx | 26 | 157 |
| CONCAT | CONCAT/XL/overlap_prefix | 21 | 152 |
| CONCAT | CONCAT/XL/overlap_suffix | 21 | 152 |
| CONCAT | CONCAT/XL/disjoint | 17 | 123 |

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan share is 6.25%. The equal/containment/overlap/disjoint split is a declared design variable: at plan level all six classes land between 11.6% and 18.5% of CONCAT rows (disjoint is the thinnest because DG-S05 excludes it and DG-S06 only adds XL disjoint).

## Potential limitations (library record, verbatim)

Contained/equal relations can be solved by substring search or by copying Y; they are still protocol-valid AX-style content but should not dominate. Y band mix is coarse.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 512 CONCAT rows; each band gets 17/26/26/21/21/17 rows from S02 itself for equal/contained_xy/contained_yx/overlap_prefix/overlap_suffix/disjoint. All 24 cells are non-empty.
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.relation_share.<relation> | each of the six classes >= 0.10 | Defined in research/METRIC_DICTIONARY.md; audit-computable from CONCAT cell counts. Plan projection: each of the six classes 0.1162-0.1851, all >= 0.10. |
| 2 | shortcut_baselines.first_match.CONCAT.exact | <= 0.10 | Defined in the metric dictionary; scorable only once the eval baselines are materialised (zero-parameter, never a capability claim). |

## What would falsify this strategy

1. Any of the six relation classes has pool share < 0.10 after the round-1 audit (the library expectation is explicit for all six).
2. The zero-parameter first_match baseline reaches > 0.10 exact on CONCAT: the factorial would then have failed to make copy-the-first-matching-operand wrong often enough.
3. mixed_overlap rows appear anywhere in the accepted pool (they cannot be mapped to a cell and therefore signal a generation/contract bug).
4. Equal-Y rows dominate and are structurally degenerate: if a policy can fit equal cells by unconditionally reproducing X three times and this shortcut also covers most non-equal cells, the relation mix is not doing its job.
5. Y band distribution collapses to one band despite the declared mix, or containment cells exceed 60% of CONCAT despite roughly equal weights.

## Historical evidence trail (read-only E019 sources)

1. PROTOCOL.md evidence E2: CONCAT in the historical dataset means XYX; E3: sequence objects are right-nested, so complete X only exists at the suffix of XX/XYX.
2. B0_D10_F100_DIAGNOSTICS.md: F100 CONCAT train exact was 8/256 and new-content 1/64 while last-X correct was 256/256 and 64/64 - the model could copy an operand but not build the three-copy target, i.e. role/order confusion rather than copy failure.
3. B0_CE_COMMON_SHORTCUT_AUDIT.md: C/E shared a first-two-address shortcut in AX1 that works when the first operand begins with the template operator; the CONCAT analogue is copying the first matching operand and appending it, which is exactly what relation overlap is meant to punish.
4. B0_B100_FROZEN_DIAGNOSTICS.md: B100 new-content CONCAT 57/64 but long/very-long CONCAT 0/64 and 0/64, i.e. the task can be fitted at short lengths and then fails at length; DG-S02 must not leave a length hole, which is why the grid crosses all four bands.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 512 CONCAT rows; each band gets 17/26/26/21/21/17 rows from S02 itself for equal/contained_xy/contained_yx/overlap_prefix/overlap_suffix/disjoint. All 24 cells are non-empty.
- verified_metric: Plan-level relation shares across all strategies: equal 0.1675, contained_xy 0.1851, contained_yx 0.1836, overlap_prefix 0.1738, overlap_suffix 0.1738, disjoint 0.1162 - all six above the 0.10 expectation, disjoint with the thinnest margin.
- verified_metric: Protocol-level verification: CONCAT layout X start 3, Y start 3+|X|+2 and target X Y X eos are consistent between PROTOCOL section 3/4 and src/protocol.mjs.

Hypotheses:

- hypothesis: That enforced containment/overlap relations defeat first-match copying is a shortcut-cost hypothesis. It can be scored only with the zero-parameter baselines on the materialised pool, and never as a learning-value claim.
- hypothesis: That the relation factorial improves downstream role discrimination is untestable at genesis; it requires a future training contrast against a disjoint-only CONCAT condition.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

