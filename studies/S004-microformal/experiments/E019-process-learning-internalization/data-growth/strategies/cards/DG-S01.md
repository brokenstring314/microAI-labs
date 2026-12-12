# DG-S01 - Balanced core (COPY / REPEAT)

| field | value |
|---|---|
| strategy_id | DG-S01 |
| version | 1 |
| status | active |
| proposed_by | AI-Lead-genesis |
| introduced_round | 1 |
| retired_round | null |
| library_version | 1 |
| card_status | reviewer draft (phase A), for Lead check |

**One-line reading.** A length-balanced, class-balanced COPY/REPEAT core. It is the coverage floor other strategies perturb, not a targeted anti-shortcut lever.

## Design motivation (library record, verbatim)

The 1,024-row D3 corpus concentrated most rows at short lengths and had 256 rows per task. Many architectures fit that distribution quickly and then failed on lengths and structures the data barely or never exposed. A deliberately length-balanced, content-class-balanced core provides the coverage floor that later targeted strategies can perturb.

## Target capability (library record, verbatim)

exact sequential copy and exact doubling with content-dependent stopping

## Targeted failure modes (library record, verbatim)

1. length bias / fixed-depth termination
2. copy-prefix shortcut
3. content deficiency at longer lengths

## Design hypotheses (library record, verbatim)

1. Balancing lengths 1-24 with periodic/repeated content reduces the share of rows solvable by fixed-offset copying and forces length-conditional stopping.

## Generation rules (plain language)

- Applies to COPY and REPEAT only: 512 rows per task in round 1 (1,024 rows, 12.5% of the 8,192-row round).
- No cell weights and no cell exclusions: each X-length band (S 1-5, M 6-10, L 11-16, XL 17-24) receives an equal share, so 128 rows per band per task (25% of this strategy's task rows per band).
- Content class mix per sequence operand: 55% primitive (all symbols distinct), 30% repeated (some symbol occurs at least twice), 15% periodic (a proper period >= 2), 5% uniform (one symbol only).
- Alphabet size is fixed at 10 symbols by content_rules.sequence.alphabet_size_range [10,10]; symbol scarcity is deliberately left to DG-S05.
- Within a band, operand lengths are sampled evenly (length_mode balanced_in_band). At short bands the uniform class has almost no combinatorial room, so the allocator is allowed to cap uniform rows and must emit a capacity warning instead of silently violating the mix.
- The strategy carries no relation, structure or exposure constraints; its rows are exposed only through task/region/length-band/content-class tags.

### Library knobs (machine-readable, verbatim)

~~~json
{
  "task_shares": {
    "COPY": 1,
    "REPEAT": 1
  },
  "cell_weights": {},
  "cell_excludes": [],
  "content_rules": {
    "sequence": {
      "class_mix": {
        "primitive": 0.55,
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

Plan check: Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm review-plan-derivation-1.0.0); allocation checks: 0 coverage warnings, 0 capacity violations, 0 allocation warnings.

Plan commentary: Round-1 plan share is 12.5% of the pool (1,024 rows). Three other strategies also place rows in COPY/REPEAT bands, so S01 is a floor: without it the S band would be thin; with it alone, compound content classes would dominate. The independent derivation gives exactly 512 rows to each task, which is what a 4-way equal split of 2,048 must produce.

## Potential limitations (library record, verbatim)

Balanced coverage also multiplies easy short rows; content classes are only weakly controlled within a cell; the allocator may cap uniform rows because their capacity is tiny.

## Reviewer addendum (card, not library text)

- Verified at plan level: Independent derivation: 1,024 round-1 rows (512 COPY + 512 REPEAT), 128 rows per band per task; sums to the configured 2,048-row task quota with zero allocation warnings.
- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.

## Verifiable expectations (library record, verbatim)

| # | metric | expected | review note on evaluability |
|---|---|---|---|
| 1 | pool.length_band_share.COPY.S | between 0.15 and 0.35 | Defined in research/METRIC_DICTIONARY.md; audit-computable from the materialised pool. Plan projection 0.1875 is inside the expected [0.15,0.35] band. |
| 2 | pool.length_band_share.COPY.XL | >= 0.15 | Defined in the metric dictionary; plan projection 0.4375 satisfies >= 0.15 with or without DG-S06's XL mass (S01/S04/S05 already supply 18.75% XL). |
| 3 | shortcut_baselines.unigram.COPY.exact | <= 0.02 | Defined in the metric dictionary (most-frequent-target-token policy); scorable only once src/eval/baselines.mjs materialises, never from genesis statistics. |

## What would falsify this strategy

1. The audited pool share of COPY rows in band S falls outside [0.15, 0.35], i.e. the balanced core is not delivering the band coverage it claims.
2. The zero-parameter unigram baseline reaches > 0.02 exact on COPY (metric dictionary): a single-token-frequency policy would then still solve too much of the length-balanced core.
3. The per-length histogram shows a spurious spike at one length inside each band (boundary rows from another strategy leaking into the balanced allocation), so the balanced claim is unsupported.
4. Uniform-class rows cannot be materialised at 5% share without duplicate row_keys and the capacity warning is dropped rather than reported.

## Historical evidence trail (read-only E019 sources)

1. PROTOCOL.md evidence E9: historical D3 regimes were short X (2-5), long (6-10), very-long (11-20); the 1,024-row corpus concentrated on the short regime.
2. B0_D5_REPORT.md: C COPY length-OOD fell from 63/64 at epoch16 to 11/64 at epoch32 while training fit was near-perfect; D COPY went 53->59. Fitting a narrow length prior and carrying it to OOD is the documented symptom this strategy targets.
3. B0_D10_F100_DIAGNOSTICS.md: REPEAT train exact by X length 2/3/4/5 = 48/56, 21/73, 3/63, 1/64 with a tree-transducer that could copy the last X perfectly (256/256), i.e. exactness collapsed as prefix length grew despite available copy routes.
4. strategies/library.json history: S01 is one of seven genesis strategies derived from the failure analysis; all B-phase diagnostics are single-seed public panels, not E019 H1 results.

## Genesis review status

Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.

Verified metrics:

- verified_metric: Independent derivation: 1,024 round-1 rows (512 COPY + 512 REPEAT), 128 rows per band per task; sums to the configured 2,048-row task quota with zero allocation warnings.
- verified_metric: Projected COPY band shares: S 0.1875, XL 0.4375; REPEAT identical. Both library thresholds (S in [0.15,0.35], XL >= 0.15) are satisfied by the plan, though XL satisfaction depends on DG-S06's XL rows as well.

Hypotheses:

- hypothesis: That length balance plus repeated/periodic content reduces fixed-offset copying and length bias is a hypothesis about learning value; it cannot be tested from data statistics alone and needs future training experiments.
- hypothesis: The 5% uniform share at short lengths may be too small to matter for scarcity behaviour; it is carried as a declared mix value, not a proven lever.

## Record provenance

- Machine-readable record: strategies/library.json, library_version 1 (Lead-owned; this card never edits it).
- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).
- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.
- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.
- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.

