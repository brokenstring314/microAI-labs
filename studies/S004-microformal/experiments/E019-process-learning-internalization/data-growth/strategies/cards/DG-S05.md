# DG-S05 - Symbol scarcity

| field | value |
|---|---|
| strategy_id | DG-S05 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** A symbol-scarcity strategy: COPY/REPEAT/CONCAT rows built from only 2-3 distinct symbols, so fitting requires counting and period structure rather than memorising symbol identities.

## Design motivation (library record, verbatim)

With 10 symbols, a model can fit many rows by memorising symbol identities. With 2-3 symbols, the only way to fit is counting, period detection and content-indexed copying; identical-symbol probes in the frozen diagnostics (20 identical 'a' COPY) were pathological and exposed exactly this weakness.

## Target capability (library record, verbatim)

symbol-identity-independent sequence structure and counting

## Targeted failure modes (library record, verbatim)

1. symbol memorisation
2. content-blind copying
3. length-only counting

## Design hypotheses (library record, verbatim)

1. Small alphabets force repeated/periodic structure; models that rely on token identity must fail on the scarcity rows, while a counting mechanism fits both.

## Generation rules (plain language)

- Applies to COPY, REPEAT and CONCAT: 512 rows each (1,536 rows, 18.75% of the round).
- Exclusion: CONCAT/*/disjoint is removed by design (C-09). alphabet_size_range is PER OPERAND: each operand is built over a pool of 2-3 symbols, so disjoint pairs are constructible but deliberately excluded to keep the scarcity family focused on repetition/period structure.
- Content class mix is scarcity-heavy: primitive 10%, repeated 55%, periodic 30%, uniform 5%.
- Alphabet size range [2,3]: each operand is built from 2 or 3 distinct available symbols.
- Length mode balanced_in_band; CONCAT Y band mix is 25% each S/M/L/XL.
- Allocator caveat from the library record: class capacities are tight at short lengths; the allocator must cap primitive/uniform rows and report capacity warnings rather than duplicate rows. Uniform rows at length 1-2 are especially scarce.

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "COPY": 1,
    "REPEAT": 1,
    "CONCAT": 1
  },
  "cell_weights": {},
  "cell_excludes": [
    "CONCAT/*/disjoint"
  ],
  "content_rules": {
    "sequence": {
      "class_mix": {
        "primitive": 0.1,
        "repeated": 0.55,
        "periodic": 0.3,
        "uniform": 0.05
      },
      "alphabet_size_range": [
        2,
        3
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
| COPY | 512 |
| REPEAT | 512 |
| CONCAT | 512 |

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
| CONCAT | CONCAT/S/equal | 26 | 65 |
| CONCAT | CONCAT/S/contained_xy | 26 | 74 |
| CONCAT | CONCAT/S/contained_yx | 26 | 74 |
| CONCAT | CONCAT/S/overlap_prefix | 26 | 69 |
| CONCAT | CONCAT/S/overlap_suffix | 26 | 69 |
| CONCAT | CONCAT/M/equal | 26 | 65 |
| CONCAT | CONCAT/M/contained_xy | 26 | 74 |
| CONCAT | CONCAT/M/contained_yx | 26 | 73 |
| CONCAT | CONCAT/M/overlap_prefix | 26 | 68 |
| CONCAT | CONCAT/M/overlap_suffix | 26 | 68 |
| CONCAT | CONCAT/L/equal | 26 | 64 |
| CONCAT | CONCAT/L/contained_xy | 26 | 73 |
| CONCAT | CONCAT/L/contained_yx | 25 | 72 |
| CONCAT | CONCAT/L/overlap_prefix | 25 | 67 |
| CONCAT | CONCAT/L/overlap_suffix | 25 | 67 |
| CONCAT | CONCAT/XL/equal | 25 | 149 |
| CONCAT | CONCAT/XL/contained_xy | 25 | 158 |
| CONCAT | CONCAT/XL/contained_yx | 25 | 157 |
| CONCAT | CONCAT/XL/overlap_prefix | 25 | 152 |
| CONCAT | CONCAT/XL/overlap_suffix | 25 | 152 |

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan share is 18.75%; S05 is the third-largest strategy after DG-S04 and DG-S06 (25% each). Because S05 removes CONCAT/disjoint, the disjoint share of CONCAT is carried by S02/S04/S06 only and lands at ~11.6% - just above the 0.10 floor. With S05's 512 CONCAT rows spread over five relations, each non-disjoint relation gets ~103 rows from this strategy alone.

## Potential limitations (library record, verbatim)

alphabet_size_range is per-operand (X and Y may use different symbol pools when a relation requires it). DG-S05 excludes CONCAT/*/disjoint by design (not impossibility) so the scarcity family stays focused on repetition/period structure. Class capacities are tight at short lengths; the allocator caps primitive/uniform rows and reports warnings.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 1,536 rows (512 per task); COPY/REPEAT bands each get 128 rows; CONCAT rows split approximately 103/102 across the five allowed relations.
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.scarcity_rows | >= 0.08 of pool | Defined in research/METRIC_DICTIONARY.md as rows attributed to strategy DG-S05; audit-computable from strategy_rows. Plan projection is 18.75% of the pool, above the 0.08 floor. |
| 2 | shortcut_baselines.unigram.COPY.exact | <= 0.02 | Defined in the metric dictionary; scorable once the eval baselines are materialised. On scarcity rows the unigram policy should be especially weak; if it is not, the scarcity lever is questionable. |

## What would falsify this strategy

1. pool.scarcity_rows < 0.08 of the pool (the audit must attribute rows to the small-alphabet rule; scarcity_rows is not a SCHEMA section 4 key).
2. The unigram baseline reaches > 0.02 exact on COPY: symbol memorisation or a single-global-token guess would still solve too much of the scarcity rows.
3. Capacity warnings exist but are dropped, or the allocator duplicates rows/row_keys instead of redistributing scarce class capacity.
4. The realised content classes are dominated by uniform rows (if the 5% uniform share wins by construction simplicity), which would make the scarcity lever a triviality lever instead.
5. CONCAT scarcity rows cannot realise the five allowed relations without falling into mixed_overlap or row_key collisions.

## Historical evidence trail (read-only E019 sources)

1. strategies/library.json DG-S05 design_motivation records the frozen diagnostic probe of twenty identical 'a' COPY tokens as pathological; the strategy is the deliberate counterweight to symbol-identity dependence.
2. B0_CE_THREE_HYPOTHESES_REPORT.md: a shared first-two-address strategy can pass all compound AX1 rows while failing atomic rows - a content-blind copying signature; scarcity content removes the alternative of memorising token identities.
3. B0_D10_F100_DIAGNOSTICS.md: REPEAT leaf decisions were all copies in the first 903 train and 240 new-content cases; content identity did not disambiguate which copy route was intended, supporting the need for a scarcity condition that makes counting the cheap correct route.
4. B0_B100_FROZEN_DIAGNOSTICS.md: short new-content panels were near-perfect (COPY/REPEAT/CONCAT/AX1 64/64/57/64) while long panels collapsed, so content identity was not the binding constraint at short lengths - scarcity is not expected to fix length failures by itself.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 1,536 rows (512 per task); COPY/REPEAT bands each get 128 rows; CONCAT rows split approximately 103/102 across the five allowed relations.
- verified_metric: Plan-level scarcity share is 18.75%, comfortably above the 0.08 expectation.
- verified_metric: Only zero capacity warnings at plan level; content-class capacity is a generator-side concern and the audit must report any allocator caps.

Hypotheses:

- hypothesis: That small alphabets force counting/period detection rather than symbol memorisation is the strategy's central hypothesis; no data statistic can establish it.
- hypothesis: That the 2-3-symbol CONCAT cells remain informative for relation discrimination is a hypothesis: per-operand symbol pools make the relations constructible (C-09), but repeated/periodic content can still make equal and containment rows visually similar, so the audit must report per-relation counts inside the scarcity family.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

