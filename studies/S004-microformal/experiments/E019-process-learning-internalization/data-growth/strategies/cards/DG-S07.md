# DG-S07 - AX1 atomic mass

| field | value |
|---|---|
| strategy_id | DG-S07 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** An atomic-X AX1 mass strategy: rows whose X is a single atom, so the leading I of the AX1 target can never be copied from X's first token and the copy-template-I route is wrong at output position 0.

## Design motivation (library record, verbatim)

The C/E frozen audits showed atomic AX1 first-token failures and a documented drop when atomic rows were reweighted; D3's own AX1 rows were about 34% atomic. Atomic X requires generating the leading I (it cannot be copied from X's first token), so atomic mass is a direct anti-template-copy lever, while compound Y keeps the row informative.

## Target capability (library record, verbatim)

I-token generation and role/copy separation at AX1 output positions 0-1

## Targeted failure modes (library record, verbatim)

1. copy-first-two-tokens shortcut
2. atomic AX1 failure
3. template address reuse

## Design hypotheses (library record, verbatim)

1. A sufficient mass of atomic-X / compound-Y rows makes 'copy the token at template I' wrong at output position 0 for a large fraction of rows, penalising the shared first-two-address shortcut.

## Generation rules (plain language)

- Applies to AX1 only: 512 rows (6.25% of the pool).
- Cell weights: AX1/S/a-a weight 1, AX1/S/a-c weight 59 (total 60). In round 1 this yields 9 a-a rows and 503 a-c rows; the a-a cell is additionally capped at 10 rows/round and recovery rounds may not add a-a rows (C-10).
- X is a single atom (fixed_atom): one token from a-j, chosen uniformly over the 10-symbol alphabet, so X's first token is never the operator I.
- Y is a compound formula sampled with y_node_mode balanced_in_band and y_band_mix S 0.3 / M 0.2 / L 0.2 / XL 0.3; structure mix 25% each, depth_max 12 per C-08, uniform atoms.
- a-a rows pair a uniform X atom with a uniform Y atom; total a-a content capacity is 100 combinations (10 atoms x 10 atoms), which is why the strategy reserves only 1/60 of its weight there.
- Content reuse is expected and must be reported: 512 rows per round draw X from only 10 distinct contents, i.e. ~51 rows per X atom per round (~410 over 8 rounds). Y provides row uniqueness, X identity does not.

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "AX1": 1
  },
  "cell_weights": {
    "AX1/S/a-a": 1,
    "AX1/S/a-c": 59
  },
  "cell_excludes": [],
  "content_rules": {
    "formula": {
      "x_node_mode": {
        "mode": "fixed_atom"
      },
      "y_node_mode": {
        "mode": "balanced_in_band"
      },
      "y_band_mix": {
        "S": 0.3,
        "M": 0.2,
        "L": 0.2,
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
| AX1 | AX1/S/a-a | 9 | 9 |
| AX1 | AX1/S/a-c | 503 | 663 |

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan share is 6.25%, but S07 contributes 512 of the 672 atomic-X rows per round (32.8% AX1 atomic overall). The anti-shortcut arithmetic is simple: every compound-X AX1 row (X first token = I) lets a policy copy two template tokens or two consecutive I symbols and still be correct at output positions 0-1; only atomic-X rows make that wrong. S07 is the cheapest way to keep that wrongness dense, at the price of content reuse (10 X atoms).

## Potential limitations (library record, verbatim)

a-c rows repeat only 10 distinct X atoms, so content reuse is high; the 100-row a-a capacity plus the <=10 rows/round guard starves the genuine atomic-atomic case. The audit must report per-atom and per-strategy reuse concentration.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 512 AX1 rows, 9 a-a + 503 a-c; S07 supplies 512 of the 672 atomic-X rows (76.2%) and the overall AX1 atomic share is 32.8%.
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.ax1.x_atomic_share | >= 0.25 | Defined in research/METRIC_DICTIONARY.md; plan projection is 0.3281 and S07 contributes 512 of 672 atomic rows (76.2%). |
| 2 | pool.content_reuse_concentration.AX1 | reported, not assumed | Defined in the metric dictionary (max rows sharing one canonical operand content pair for a task); audit-computable; plan-level reuse is ~51 rows per X atom per round. |

## What would falsify this strategy

1. Pool AX1 atomic-X share < 0.25 of AX1 rows (the library expectation; plan projection is 0.3291).
2. The first-two-output shortcut remains profitable across atomic rows: with only 10 possible X atoms, a policy can learn a ten-entry per-atom lookup for output position 1 without using any generation-like mechanism. If the audit shows the atomic lever's positivity is driven by symbol identity, the strategy's premise (build a lever against template copying) is weakened - and the corpus needs atomic content diversity it does not have (GENESIS_APPENDIX H-08).
3. Content-reuse concentration for AX1 X is not reported, or the pool contains row_key duplicates for a-a content.
4. The a-c cell's Y band mix is not applied and a-c rows collapse to short Y, so the atomic mass also acquires a length bias.
5. AX1/S/a-a exceeds the adjudicated 10-row per-round cap or the 80-row pool headroom across recovery rounds (plan projects 9/round and 72/100, so there are 8 rows of headroom).

## Historical evidence trail (read-only E019 sources)

1. B0_CE_COMMON_SHORTCUT_AUDIT.md: both C and E fail all atomic-X short AX1 rows (0/86, 0/20, 0/9) and pass all compound short rows; teacher-forced first/second attention argmax is the same source address in all 448 short AX1 rows. Atomic X is exactly the condition where copy-the-token-at-the-template-I emits the wrong first operand token.
2. B0_CE_THREE_HYPOTHESES_REPORT.md: C-balanced recovered atomic-AX1 rows from 0/86 to 86/86 train and 0/20 to 20/20 new content by loss reweighting, while E-balanced did not - atomic mass is a real lever, but its effect is architecture- and optimisation-dependent.
3. B0_D10_F100_DIAGNOSTICS.md: the canonical AX1 route gen-I, copy-X, gen-I, copy-Y, copy-X was selected at all five nodes for 256/256 train and 64/64 new-content cases, but only 22/64 long and 1/64 very-long; the leading I was constructible while operand selection degraded with length.
4. B0_D5_REPORT.md: E100 new-content AX1 64/64 while F new-shape X-change was 1/32 - compound-role copying can be learned without atomic-X robustness.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 512 AX1 rows, 9 a-a + 503 a-c; S07 supplies 512 of the 672 atomic-X rows (76.2%) and the overall AX1 atomic share is 32.8%.
- verified_metric: Capacity: a-a 9 rows against the adjudicated 10-row round cap and the 11.25 closed-form guard; the 8-round projection is 72 of 100 (72% fill), leaving 8 rows of headroom under the C-10 total <= 80 rule.
- verified_metric: Content reuse: 10 distinct X contents per round, ~51 rows per X atom per round under uniform atom policy.

Hypotheses:

- hypothesis: That atomic mass defeats the template-copy route at a future training budget is the strategy's central hypothesis; the historical evidence is architecture-specific (C improved, E did not).
- hypothesis: That ten atoms are enough content diversity to prevent memorising a per-atom lookup is doubtful; this is the strategy's main content-reuse risk, not a verified property.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

