# DG-S06 - XL density control

| field | value |
|---|---|
| strategy_id | DG-S06 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** An XL density control that turns the very-long band from a residual into a deliberate 25%+ pool mass, so future training can attribute XL behaviour to data volume as a measured variable.

## Design motivation (library record, verbatim)

Every documented architecture was at or near zero on very-long exact counts while XL (11-20 in the historical panels) rows were rare. This strategy adds a controlled XL mass on top of the balanced core so XL is not a residual band but a deliberate, measurable design variable.

## Target capability (library record, verbatim)

long-range copying and termination

## Targeted failure modes (library record, verbatim)

1. very-long failure
2. short-length prior
3. EOS position bias

## Design hypotheses (library record, verbatim)

1. Increasing XL mass by a known factor lets a future training comparison attribute XL improvement to data volume versus architecture, and tests whether any model can fit XL at all.

## Generation rules (plain language)

- Applies to all four tasks: 512 rows each (2,048 rows, 25% of the pool).
- Cell weights are listed only for XL cells, so every S06 row is XL and the strategy is a clean density lever: COPY/XL 512, REPEAT/XL 512, CONCAT XL relations 6 x ~85-86, AX1/XL/c-a and c-c 256 each.
- Sequence content mix is the balanced default (primitive 0.5 / repeated 0.3 / periodic 0.15 / uniform 0.05) with alphabet 10 and balanced_in_band lengths inside the XL band (each length 17-24 gets an even share).
- Formula content: x_node_mode/y_node_mode balanced_in_band (XL node counts 9-12), y_band_mix S 0.15 / M 0.2 / L 0.25 / XL 0.4, structure mix 25% each of chain_right/chain_left/balanced/mixed, depth_max 12 per C-08, uniform atoms.
- depth_max is raised to 12 by the C-08 adjudication, so chain_right/chain_left remain constructible at XL node counts 9-12; the structure-mix audit must still report the realised mix conditioned on depth rather than assume the declared 25% shares.

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "COPY": 1,
    "REPEAT": 1,
    "CONCAT": 1,
    "AX1": 1
  },
  "cell_weights": {
    "COPY/XL": 1,
    "REPEAT/XL": 1,
    "CONCAT/XL/equal": 1,
    "CONCAT/XL/contained_xy": 1,
    "CONCAT/XL/contained_yx": 1,
    "CONCAT/XL/overlap_prefix": 1,
    "CONCAT/XL/overlap_suffix": 1,
    "CONCAT/XL/disjoint": 1,
    "AX1/XL/c-a": 1,
    "AX1/XL/c-c": 1
  },
  "cell_excludes": [],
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
        "mode": "balanced_in_band"
      }
    },
    "formula": {
      "x_node_mode": {
        "mode": "balanced_in_band"
      },
      "y_node_mode": {
        "mode": "balanced_in_band"
      },
      "y_band_mix": {
        "S": 0.15,
        "M": 0.2,
        "L": 0.25,
        "XL": 0.4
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
        "S": 0.15,
        "M": 0.2,
        "L": 0.25,
        "XL": 0.4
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
| COPY | COPY/XL | 512 | 896 |
| REPEAT | REPEAT/XL | 512 | 896 |
| CONCAT | CONCAT/XL/equal | 86 | 149 |
| CONCAT | CONCAT/XL/contained_xy | 86 | 158 |
| CONCAT | CONCAT/XL/contained_yx | 85 | 157 |
| CONCAT | CONCAT/XL/overlap_prefix | 85 | 152 |
| CONCAT | CONCAT/XL/overlap_suffix | 85 | 152 |
| CONCAT | CONCAT/XL/disjoint | 85 | 123 |
| AX1 | AX1/XL/c-a | 256 | 347 |
| AX1 | AX1/XL/c-c | 256 | 345 |

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan share is 25%, and S06 alone supplies 2,048 XL rows per round. Plan-level band projection: XL becomes 41.2% of the whole pool (S 25.2%, M 17.0%, L 16.7%), and per task COPY/REPEAT/CONCAT XL is 43.75% vs S 18.75%, i.e. a 2.33x XL-over-S ratio. The library expectation (XL >= 0.25 overall, COPY/XL >= 2x COPY/S) is already met at plan level; the audit question is whether XL rows are usable content or dead mass.

## Potential limitations (library record, verbatim)

XL rows may be too hard for current tiny models, turning into dead weight; they are measurable and can be reweighted or retired later. Cell weights only touch XL cells, so this strategy cannot fix short-length shortcut problems.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 2,048 rows, all in XL cells; 512 rows for each single-band task, 6 CONCAT XL cells at 85-86 rows, 256 rows each for AX1/XL/c-a and c-c.
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.length_band_share.XL | >= 0.25 | Defined in research/METRIC_DICTIONARY.md; audit-computable. Plan projection is 0.4119, mostly S06's XL-only 25%. |
| 2 | pool.strategy_band_share.DG-S06.XL | reported separately from incidental XL | Defined in the metric dictionary; DG-S06 is XL-only so its own band share is 1.0 and its pool share is 25%, while incidental XL from other strategies is 16.19% (D-03). |

## What would falsify this strategy

1. Pool XL share < 0.25 under pool.length_band_share.XL, or the DG-S06-attributable XL share (pool.strategy_band_share.DG-S06.XL) is not reported separately from incidental XL (D-03).
2. XL rows are concentrated in a single length or single content class, i.e. the density lever is real but the content diversity is not (per-length and per-class XL distributions must be reported).
3. XL rows are trivially derivable from shorter rows (e.g. the generator pads a short content by repetition while claiming balanced classes), which would make the XL mass a label rather than a condition.
4. The XL mass turns out to be unusable dead weight at the tested model budgets and is kept because the plan says so; that is not falsification of the design but it triggers the documented response: reweight or retire, with the retirement reason recorded.
5. AX1 XL structure-mix residual effects are silently accepted instead of reported by the audit (depth_max 12 removes the previous structural impossibility, so a residual mix difference must be measured, not assumed).

## Historical evidence trail (read-only E019 sources)

1. B0_D10_F100_DIAGNOSTICS.md: REPEAT very-long outputs had the wrong length in all cases and F's structural route failed on very-long AX1 despite correct last-X copying.
2. B0_B100_FROZEN_DIAGNOSTICS.md: B100 long panels 20/2/0/0 and very-long all zero, with premature-EOS counts of 0-64/64 on long panels and 46-64/64 on very-long panels, and true-EOS counts far below; XL failure is strongly coupled to termination, which XL-density rows expose.
3. B0_D5_REPORT.md: F very-long AX1 6/64 at epoch16 and 2/64 at epoch32; D/E/G all zero at both checkpoints, so very-long failure was near-universal across architecture families at 32 epochs.
4. B0_D_D7_1_WIDTH_CAPACITY_REPORT.md: 1M-parameter arms at 16 epochs had old very-long panels at 0/256 for every arm, so a scale control alone did not create very-long capability.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 2,048 rows, all in XL cells; 512 rows for each single-band task, 6 CONCAT XL cells at 85-86 rows, 256 rows each for AX1/XL/c-a and c-c.
- verified_metric: Projected pool XL share 0.4119 (above 0.25); DG-S06-attributable XL rows are 2,048 = 25% of the pool and incidental XL is 1,326 = 16.19%, so the strategy-attributed share must be reported separately (D-03).
- verified_metric: Capacity guard clean: the largest XL closed-form check is AX1/XL/c-* at 347-345 rows against a 56,250 per-round guard.

Hypotheses:

- hypothesis: That raising XL density is the correct response to documented very-long failure is a hypothesis; it may instead move the failure to a different length or make it harder to fit at all.
- hypothesis: That 25% XL mass is the right trade-off against short-length coverage is a hypothesis the first round cannot test; it can only measure whether XL rows survive verification and audit diversity checks.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

