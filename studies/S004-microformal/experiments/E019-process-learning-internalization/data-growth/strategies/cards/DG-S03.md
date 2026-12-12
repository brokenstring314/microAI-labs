# DG-S03 - AX1 shape factorial

| field | value |
|---|---|
| strategy_id | DG-S03 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** An AX1 shape factorial over (X atomic/compound) x (Y atomic/compound) and all X length bands, so the atomic-X rows that break the copy-template-I route are present in measurable proportion at every band where they can exist.

## Design motivation (library record, verbatim)

AX1 rows in D3 mixed atomic and compound X/Y, but the documented failures (atomic X first-token error, right-X selection) depend on the shape combination. A factorial over (X atomic/compound) x (Y atomic/compound) across all X length bands gives a controlled shape distribution instead of an accidental one.

## Target capability (library record, verbatim)

uniform substitution of a formula into two AX1 roles and I-token routing

## Targeted failure modes (library record, verbatim)

1. atomic AX1 first-token shortcut
2. template address reuse
3. length-correlated shape bias

## Design hypotheses (library record, verbatim)

1. Atomic X rows (target I cannot be copied from X's first token) plus compound Y rows break the 'copy template I' route and force the generate-I step.

## Generation rules (plain language)

- Applies to AX1 only: 512 round-1 rows (6.25% of the pool).
- Cell weights: S/a-a 1, S/a-c 400, S/c-a 220, S/c-c 220, M/c-a 240, M/c-c 240, L/c-a 200, L/c-c 200, XL/c-a 130, XL/c-c 130 (total 1,981). The weights are proportional; because higher bands have fewer cells, a weight like 240 in M yields more rows than 220 in the four-cell S band.
- Shape a-a exists only at band S by construction: an atomic formula has one token, so an atomic X is always length 1 and band S. a-c means X atomic / Y compound, c-a means X compound / Y atomic, c-c both compound.
- Formula construction: X and Y node counts sampled evenly inside their band (x_node_mode/y_node_mode balanced_in_band; node bands are S 1-3, M 4-5, L 6-8, XL 9-12, which map to token lengths 1,3,5 / 7,9 / 11,13,15 / 17,19,21,23).
- Y length band is chosen from y_band_mix 25% each S/M/L/XL (Y atomic rows are always band S).
- Structure mix per compound formula: chain_right 25%, chain_left 25%, balanced 25%, mixed 25%; depth cap 8; atoms distributed uniformly.
- At band S the strategy contributes 0 a-a rows and 103 a-c rows: the a-a weight is 1 of 1,981, which does not win a row in the largest-remainder allocation. The a-a cell is carried by DG-S07 (9 rows/round) and capped at 10 rows/round by the adjudicated cell_round_caps rule (C-10); recovery rounds may not add a-a rows.

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "AX1": 1
  },
  "cell_weights": {
    "AX1/S/a-a": 1,
    "AX1/S/a-c": 400,
    "AX1/S/c-a": 220,
    "AX1/S/c-c": 220,
    "AX1/M/c-a": 240,
    "AX1/M/c-c": 240,
    "AX1/L/c-a": 200,
    "AX1/L/c-c": 200,
    "AX1/XL/c-a": 130,
    "AX1/XL/c-c": 130
  },
  "cell_excludes": [],
  "content_rules": {
    "formula": {
      "x_node_mode": {
        "mode": "balanced_in_band"
      },
      "y_node_mode": {
        "mode": "balanced_in_band"
      },
      "y_band_mix": {
        "S": 0.25,
        "M": 0.25,
        "L": 0.25,
        "XL": 0.25
      },
      "structure_mix": {
        "chain_right": 0.25,
        "chain_left": 0.25,
        "balanced": 0.25,
        "mixed": 0.25
      },
      "depth_max": 12,
      "atom_policy": "uniform"
    }
  }
}
~~~

### Round-1 plan allocation (independent derivation)

Rows requested from this strategy by the round-1 plan:

| task | round-1 rows |
|---|---:|
| AX1 | 512 |

Cell-level rows from this strategy versus the all-strategy cell total:

| task | cell | this strategy | all strategies |
|---|---|---:|---:|
| AX1 | AX1/S/a-c | 103 | 663 |
| AX1 | AX1/S/c-a | 57 | 114 |
| AX1 | AX1/S/c-c | 57 | 114 |
| AX1 | AX1/M/c-a | 62 | 119 |
| AX1 | AX1/M/c-c | 62 | 119 |
| AX1 | AX1/L/c-a | 52 | 109 |
| AX1 | AX1/L/c-c | 52 | 109 |
| AX1 | AX1/XL/c-a | 34 | 347 |
| AX1 | AX1/XL/c-c | 33 | 345 |

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan: X-atomic rows (a-a + a-c) = 103 of 512 (20.1%) from S03, and 672 of 2,048 (32.8%) AX1 rows once S04 and S07 are counted - close to the historical D3 atomic share (~34%). This is deliberate: the shared copy-first-two-address shortcut is correct for every compound X row (a compound prefix formula always starts with I) and wrong for every atomic X row, so the atomic fraction sets the shortcut breaking rate.

## Potential limitations (library record, verbatim)

AX1 a-a capacity is only 100 rows in total; the adjudicated round guard is <=10 rows/round and recovery rounds may not add a-a rows, leaving 20 rows of headroom. Atomic mass therefore lives mostly in a-c rows (X atomic, Y compound), a restricted notion of atomic X. Formula structure mix is a coarse control.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 512 AX1 rows; a-a 0, a-c 103, S/c-a 57, S/c-c 57, M/c-a 62, M/c-c 62, L/c-a 52, L/c-c 52, XL/c-a 34, XL/c-c 33 (the C-10 a-a weight 8->1 and the resulting rounding shift).
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.ax1.x_atomic_share | >= 0.20 | Defined in research/METRIC_DICTIONARY.md (len_x == 1 rows / AX1 rows); plan projection is 0.3281. This is a materialisation check, not a learning-value claim. |
| 2 | shortcut_baselines.first_match.AX1.exact | <= 0.10 | Defined in the metric dictionary; scorable only once the eval baselines are materialised. |

## What would falsify this strategy

1. Pool AX1 atomic-X share < 0.20 at audit: the shape factorial did not deliver the atomic mass it claims.
2. AX1/S/a-a exceeds the adjudicated 10-row per-round cap (C-10) or the 80-row pool headroom (plan projection 72 of 100), or the pool AX1 atomic share falls below the final_cell_min floor (48 rows).
3. The zero-parameter first_match.AX1.exact baseline exceeds 0.10 (metric dictionary): if a fixed first-matching-window copy policy still solves a tenth of AX1, the shape factorial did not make the template-copy route costly enough.
4. Only chain_right formulas survive in the realised distribution while the declared structure mix is balanced: then the shape factorial's controlled variable is not being applied.
5. The cell allocation deviates from the independently derived plan in a way that pushes any AX1 cell below config coverage.per_round_cell_min = 8.

## Historical evidence trail (read-only E019 sources)

1. B0_CE_COMMON_SHORTCUT_AUDIT.md: both C and E fail every atomic-X short AX1 row (0/86 train, 0/20 new content, 0/9 new structure) while passing all compound short rows; teacher-forced traces show both models read the same source address for the first two outputs. The atomic shape is where the template-copy route is wrong.
2. B0_CE_THREE_HYPOTHESES_REPORT.md: C-balanced (AX1 loss reweighting) recovered atomic rows 0/86 -> 86/86 train and 0/20 -> 20/20 new content, while E-balanced did not; E-role (input region code) rescued atomic-X only for E. Atomic mass is a data lever whose effectiveness is architecture-dependent - a hypothesis this factorial lets future experiments separate.
3. B0_B100_FROZEN_DIAGNOSTICS.md: B100 reads the first template I from source index 3 (second template I), never canonical index 1, and never the same argmax as the first X; its new-shape AX1 was 4/64.
4. B0_D5_REPORT.md: F tree-transducer new-shape AX1 33/64 but X-change 1/32 vs Y-change 32/32, showing role-specific rather than uniform shape transfer.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 512 AX1 rows; a-a 0, a-c 103, S/c-a 57, S/c-c 57, M/c-a 62, M/c-c 62, L/c-a 52, L/c-c 52, XL/c-a 34, XL/c-c 33 (the C-10 a-a weight 8->1 and the resulting rounding shift).
- verified_metric: Capacity and cap check: S03 requests 0 a-a rows; the whole-round a-a request is 9 (all from DG-S07) against the adjudicated 10-row round cap and the 11.25 closed-form guard (capacity 100 / 8 rounds x 0.9) - passes.
- verified_metric: AX1/S/a-c requests 103 rows against a guard of 2,362.5 (capacity 21,000) - passes.

Hypotheses:

- hypothesis: That the shape factorial's atomic mass reduces the shared first-two-address shortcut at a future training budget is a hypothesis.
- hypothesis: That the factorial distinguishes shape transfer from length transfer requires training contrasts that compare atomic-X versus compound-X performance; no evidence exists at genesis.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

