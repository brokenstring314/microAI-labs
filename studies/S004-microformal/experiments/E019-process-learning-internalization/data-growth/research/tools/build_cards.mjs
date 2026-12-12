// research/tools/build_cards.mjs -- build the human-readable strategy cards in
// strategies/cards/ from strategies/library.json (library_version 1) plus the
// independent plan derivation in research/tools/plan_lib.mjs.
//
// The library text sections (design motivation, target capability, targeted
// failure modes, design hypotheses, potential limitations, verifiable
// expectations, canonical knobs) are copied verbatim from the library record so
// the cards cannot drift from the machine-readable state. The interpretive
// sections (plain-language generation rules, plan commentary, falsifiers,
// evidence trail, genesis review status) are the reviewer's authored text.
//
// Usage:
//   node research/tools/build_cards.mjs            # write all seven cards
//   node research/tools/build_cards.mjs --check    # verify disk bytes only
//
// Deterministic: pure function of the library/config files; rerunning over an
// unchanged library must produce byte-identical card files (phase-A selftest).
// Do not hand-edit the generated cards; rerun this builder after a library
// change (then review the diff).

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { TASKS } from "../../src/protocol.mjs";
import {
  DATA_GROWTH_ROOT,
  deriveRoundPlan,
  loadConfig,
  loadLibrary,
  strategyCellRows,
} from "./plan_lib.mjs";

const CARD_DIR = path.join(DATA_GROWTH_ROOT, "strategies", "cards");
const PLAN_ROUND = 1;

const AUTHORED = {};

AUTHORED["DG-S01"] = {
  summary:
    "A length-balanced, class-balanced COPY/REPEAT core. It is the coverage floor other strategies perturb, not a targeted anti-shortcut lever.",
  generationRules: [
    "Applies to COPY and REPEAT only: 512 rows per task in round 1 (1,024 rows, 12.5% of the 8,192-row round).",
    "No cell weights and no cell exclusions: each X-length band (S 1-5, M 6-10, L 11-16, XL 17-24) receives an equal share, so 128 rows per band per task (25% of this strategy's task rows per band).",
    "Content class mix per sequence operand: 55% primitive (all symbols distinct), 30% repeated (some symbol occurs at least twice), 15% periodic (a proper period >= 2), 5% uniform (one symbol only).",
    "Alphabet size is fixed at 10 symbols by content_rules.sequence.alphabet_size_range [10,10]; symbol scarcity is deliberately left to DG-S05.",
    "Within a band, operand lengths are sampled evenly (length_mode balanced_in_band). At short bands the uniform class has almost no combinatorial room, so the allocator is allowed to cap uniform rows and must emit a capacity warning instead of silently violating the mix.",
    "The strategy carries no relation, structure or exposure constraints; its rows are exposed only through task/region/length-band/content-class tags.",
  ],
  planCommentary:
    "Round-1 plan share is 12.5% of the pool (1,024 rows). Three other strategies also place rows in COPY/REPEAT bands, so S01 is a floor: without it the S band would be thin; with it alone, compound content classes would dominate. The independent derivation gives exactly 512 rows to each task, which is what a 4-way equal split of 2,048 must produce.",
  falsifiers: [
    "The audited pool share of COPY rows in band S falls outside [0.15, 0.35], i.e. the balanced core is not delivering the band coverage it claims.",
    "The zero-parameter unigram baseline reaches > 0.02 exact on COPY (metric dictionary): a single-token-frequency policy would then still solve too much of the length-balanced core.",
    "The per-length histogram shows a spurious spike at one length inside each band (boundary rows from another strategy leaking into the balanced allocation), so the balanced claim is unsupported.",
    "Uniform-class rows cannot be materialised at 5% share without duplicate row_keys and the capacity warning is dropped rather than reported.",
  ],
  evidence: [
    "PROTOCOL.md evidence E9: historical D3 regimes were short X (2-5), long (6-10), very-long (11-20); the 1,024-row corpus concentrated on the short regime.",
    "B0_D5_REPORT.md: C COPY length-OOD fell from 63/64 at epoch16 to 11/64 at epoch32 while training fit was near-perfect; D COPY went 53->59. Fitting a narrow length prior and carrying it to OOD is the documented symptom this strategy targets.",
    "B0_D10_F100_DIAGNOSTICS.md: REPEAT train exact by X length 2/3/4/5 = 48/56, 21/73, 3/63, 1/64 with a tree-transducer that could copy the last X perfectly (256/256), i.e. exactness collapsed as prefix length grew despite available copy routes.",
    "strategies/library.json history: S01 is one of seven genesis strategies derived from the failure analysis; all B-phase diagnostics are single-seed public panels, not E019 H1 results.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 1,024 round-1 rows (512 COPY + 512 REPEAT), 128 rows per band per task; sums to the configured 2,048-row task quota with zero allocation warnings.",
      "Projected COPY band shares: S 0.1875, XL 0.4375; REPEAT identical. Both library thresholds (S in [0.15,0.35], XL >= 0.15) are satisfied by the plan, though XL satisfaction depends on DG-S06's XL rows as well.",
    ],
    hypothesis: [
      "That length balance plus repeated/periodic content reduces fixed-offset copying and length bias is a hypothesis about learning value; it cannot be tested from data statistics alone and needs future training experiments.",
      "The 5% uniform share at short lengths may be too small to matter for scarcity behaviour; it is carried as a declared mix value, not a proven lever.",
    ],
  },
  expectationNotes: {
    "pool.length_band_share.COPY.S": "Defined in research/METRIC_DICTIONARY.md; audit-computable from the materialised pool. Plan projection 0.1875 is inside the expected [0.15,0.35] band.",
    "pool.length_band_share.COPY.XL": "Defined in the metric dictionary; plan projection 0.4375 satisfies >= 0.15 with or without DG-S06's XL mass (S01/S04/S05 already supply 18.75% XL).",
    "shortcut_baselines.unigram.COPY.exact": "Defined in the metric dictionary (most-frequent-target-token policy); scorable only once src/eval/baselines.mjs materialises, never from genesis statistics.",
  },
};

AUTHORED["DG-S02"] = {
  summary:
    "A CONCAT relation factorial: the full X/Y relation grid is constructed deliberately instead of sampled, so the corpus contains equal, containment, boundary-overlap and disjoint pairs in measurable proportions.",
  generationRules: [
    "Applies to CONCAT only: 512 round-1 rows (6.25% of the pool).",
    "Cell grid: 4 X-length bands x 6 relation classes = 24 cells. Per-band weights: equal 1.0, contained_xy 1.5, contained_yx 1.5, overlap_prefix 1.2, overlap_suffix 1.2, disjoint 1.0, so containment rows receive roughly 50% more mass than equal/disjoint rows.",
    "Y's length band is independent of the X band (y_band_mix 25% each of S/M/L/XL); the cell is selected by X length band and relation only.",
    "Content class mix: 60% primitive, 30% repeated, 10% periodic, and explicitly 0% uniform (uniform CONCAT would collapse the relation structure).",
    "Relations are construction targets, not post-hoc labels. The generator must build Y from X so that protocol.relationClass(x,y) returns the requested class: equal (Y is X), contained_xy (X longer, Y a contiguous substring of X), contained_yx (Y longer, X a contiguous substring of Y), overlap_prefix (non-empty shared token prefix with no containment), overlap_suffix (non-empty shared token suffix with no containment), disjoint (no shared symbols anywhere).",
    "Relation construction is mandatory (C-04): src/protocol.mjs relationClass can return the computed diagnostic value mixed_overlap (shared symbols, no boundary overlap, no containment). It is not a cell and must never appear in a relation cell: the audit reports pool.mixed_overlap_rows and any nonzero count in the core pool is a defect.",
    "Capacity is not a constraint at these band sizes (alphabet 10, relations >= 1e3-1e4 capacity per strategies/SCHEMA.md 2.3).",
  ],
  planCommentary:
    "Round-1 plan share is 6.25%. The equal/containment/overlap/disjoint split is a declared design variable: at plan level all six classes land between 11.6% and 18.5% of CONCAT rows (disjoint is the thinnest because DG-S05 excludes it and DG-S06 only adds XL disjoint).",
  falsifiers: [
    "Any of the six relation classes has pool share < 0.10 after the round-1 audit (the library expectation is explicit for all six).",
    "The zero-parameter first_match baseline reaches > 0.10 exact on CONCAT: the factorial would then have failed to make copy-the-first-matching-operand wrong often enough.",
    "mixed_overlap rows appear anywhere in the accepted pool (they cannot be mapped to a cell and therefore signal a generation/contract bug).",
    "Equal-Y rows dominate and are structurally degenerate: if a policy can fit equal cells by unconditionally reproducing X three times and this shortcut also covers most non-equal cells, the relation mix is not doing its job.",
    "Y band distribution collapses to one band despite the declared mix, or containment cells exceed 60% of CONCAT despite roughly equal weights.",
  ],
  evidence: [
    "PROTOCOL.md evidence E2: CONCAT in the historical dataset means XYX; E3: sequence objects are right-nested, so complete X only exists at the suffix of XX/XYX.",
    "B0_D10_F100_DIAGNOSTICS.md: F100 CONCAT train exact was 8/256 and new-content 1/64 while last-X correct was 256/256 and 64/64 - the model could copy an operand but not build the three-copy target, i.e. role/order confusion rather than copy failure.",
    "B0_CE_COMMON_SHORTCUT_AUDIT.md: C/E shared a first-two-address shortcut in AX1 that works when the first operand begins with the template operator; the CONCAT analogue is copying the first matching operand and appending it, which is exactly what relation overlap is meant to punish.",
    "B0_B100_FROZEN_DIAGNOSTICS.md: B100 new-content CONCAT 57/64 but long/very-long CONCAT 0/64 and 0/64, i.e. the task can be fitted at short lengths and then fails at length; DG-S02 must not leave a length hole, which is why the grid crosses all four bands.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 512 CONCAT rows; each band gets 17/26/26/21/21/17 rows from S02 itself for equal/contained_xy/contained_yx/overlap_prefix/overlap_suffix/disjoint. All 24 cells are non-empty.",
      "Plan-level relation shares across all strategies: equal 0.1675, contained_xy 0.1851, contained_yx 0.1836, overlap_prefix 0.1738, overlap_suffix 0.1738, disjoint 0.1162 - all six above the 0.10 expectation, disjoint with the thinnest margin.",
      "Protocol-level verification: CONCAT layout X start 3, Y start 3+|X|+2 and target X Y X eos are consistent between PROTOCOL section 3/4 and src/protocol.mjs.",
    ],
    hypothesis: [
      "That enforced containment/overlap relations defeat first-match copying is a shortcut-cost hypothesis. It can be scored only with the zero-parameter baselines on the materialised pool, and never as a learning-value claim.",
      "That the relation factorial improves downstream role discrimination is untestable at genesis; it requires a future training contrast against a disjoint-only CONCAT condition.",
    ],
  },
  expectationNotes: {
    "pool.relation_share.<relation>": "Defined in research/METRIC_DICTIONARY.md; audit-computable from CONCAT cell counts. Plan projection: each of the six classes 0.1162-0.1851, all >= 0.10.",
    "shortcut_baselines.first_match.CONCAT.exact": "Defined in the metric dictionary; scorable only once the eval baselines are materialised (zero-parameter, never a capability claim).",
  },
};

AUTHORED["DG-S03"] = {
  summary:
    "An AX1 shape factorial over (X atomic/compound) x (Y atomic/compound) and all X length bands, so the atomic-X rows that break the copy-template-I route are present in measurable proportion at every band where they can exist.",
  generationRules: [
    "Applies to AX1 only: 512 round-1 rows (6.25% of the pool).",
    "Cell weights: S/a-a 1, S/a-c 400, S/c-a 220, S/c-c 220, M/c-a 240, M/c-c 240, L/c-a 200, L/c-c 200, XL/c-a 130, XL/c-c 130 (total 1,981). The weights are proportional; because higher bands have fewer cells, a weight like 240 in M yields more rows than 220 in the four-cell S band.",
    "Shape a-a exists only at band S by construction: an atomic formula has one token, so an atomic X is always length 1 and band S. a-c means X atomic / Y compound, c-a means X compound / Y atomic, c-c both compound.",
    "Formula construction: X and Y node counts sampled evenly inside their band (x_node_mode/y_node_mode balanced_in_band; node bands are S 1-3, M 4-5, L 6-8, XL 9-12, which map to token lengths 1,3,5 / 7,9 / 11,13,15 / 17,19,21,23).",
    "Y length band is chosen from y_band_mix 25% each S/M/L/XL (Y atomic rows are always band S).",
    "Structure mix per compound formula: chain_right 25%, chain_left 25%, balanced 25%, mixed 25%; depth cap 8; atoms distributed uniformly.",
    "At band S the strategy contributes 0 a-a rows and 103 a-c rows: the a-a weight is 1 of 1,981, which does not win a row in the largest-remainder allocation. The a-a cell is carried by DG-S07 (9 rows/round) and capped at 10 rows/round by the adjudicated cell_round_caps rule (C-10); recovery rounds may not add a-a rows.",
  ],
  planCommentary:
    "Round-1 plan: X-atomic rows (a-a + a-c) = 103 of 512 (20.1%) from S03, and 672 of 2,048 (32.8%) AX1 rows once S04 and S07 are counted - close to the historical D3 atomic share (~34%). This is deliberate: the shared copy-first-two-address shortcut is correct for every compound X row (a compound prefix formula always starts with I) and wrong for every atomic X row, so the atomic fraction sets the shortcut breaking rate.",
  falsifiers: [
    "Pool AX1 atomic-X share < 0.20 at audit: the shape factorial did not deliver the atomic mass it claims.",
    "AX1/S/a-a exceeds the adjudicated 10-row per-round cap (C-10) or the 80-row pool headroom (plan projection 72 of 100), or the pool AX1 atomic share falls below the final_cell_min floor (48 rows).",
    "The zero-parameter first_match.AX1.exact baseline exceeds 0.10 (metric dictionary): if a fixed first-matching-window copy policy still solves a tenth of AX1, the shape factorial did not make the template-copy route costly enough.",
    "Only chain_right formulas survive in the realised distribution while the declared structure mix is balanced: then the shape factorial's controlled variable is not being applied.",
    "The cell allocation deviates from the independently derived plan in a way that pushes any AX1 cell below config coverage.per_round_cell_min = 8.",
  ],
  evidence: [
    "B0_CE_COMMON_SHORTCUT_AUDIT.md: both C and E fail every atomic-X short AX1 row (0/86 train, 0/20 new content, 0/9 new structure) while passing all compound short rows; teacher-forced traces show both models read the same source address for the first two outputs. The atomic shape is where the template-copy route is wrong.",
    "B0_CE_THREE_HYPOTHESES_REPORT.md: C-balanced (AX1 loss reweighting) recovered atomic rows 0/86 -> 86/86 train and 0/20 -> 20/20 new content, while E-balanced did not; E-role (input region code) rescued atomic-X only for E. Atomic mass is a data lever whose effectiveness is architecture-dependent - a hypothesis this factorial lets future experiments separate.",
    "B0_B100_FROZEN_DIAGNOSTICS.md: B100 reads the first template I from source index 3 (second template I), never canonical index 1, and never the same argmax as the first X; its new-shape AX1 was 4/64.",
    "B0_D5_REPORT.md: F tree-transducer new-shape AX1 33/64 but X-change 1/32 vs Y-change 32/32, showing role-specific rather than uniform shape transfer.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 512 AX1 rows; a-a 0, a-c 103, S/c-a 57, S/c-c 57, M/c-a 62, M/c-c 62, L/c-a 52, L/c-c 52, XL/c-a 34, XL/c-c 33 (the C-10 a-a weight 8->1 and the resulting rounding shift).",
      "Capacity and cap check: S03 requests 0 a-a rows; the whole-round a-a request is 9 (all from DG-S07) against the adjudicated 10-row round cap and the 11.25 closed-form guard (capacity 100 / 8 rounds x 0.9) - passes.",
      "AX1/S/a-c requests 103 rows against a guard of 2,362.5 (capacity 21,000) - passes.",
    ],
    hypothesis: [
      "That the shape factorial's atomic mass reduces the shared first-two-address shortcut at a future training budget is a hypothesis.",
      "That the factorial distinguishes shape transfer from length transfer requires training contrasts that compare atomic-X versus compound-X performance; no evidence exists at genesis.",
    ],
  },
  expectationNotes: {
    "pool.ax1.x_atomic_share": "Defined in research/METRIC_DICTIONARY.md (len_x == 1 rows / AX1 rows); plan projection is 0.3281. This is a materialisation check, not a learning-value claim.",
    "shortcut_baselines.first_match.AX1.exact": "Defined in the metric dictionary; scorable only once the eval baselines are materialised.",
  },
};

AUTHORED["DG-S04"] = {
  summary:
    "A boundary-emphasis strategy that puts row mass on band-edge lengths and formula node counts, where a hard-coded threshold (stop at 5, switch at depth 6, EOS at 10) is most visibly wrong.",
  generationRules: [
    "Applies to all four tasks: 512 rows each (2,048 rows, 25% of the round).",
    "No positive cell weights: rows are split equally across the task's cells, with one exclusion - AX1/S/a-a is removed, so atomic-atomic rows come only from DG-S03 and DG-S07. Allocation then gives 128 rows per COPY/REPEAT band, ~21-22 rows per CONCAT cell and ~57 rows per remaining AX1 cell.",
    "Sequence operands use length_mode boundary_emphasis with boundary_share 0.7: 70% of a cell's rows are assigned to the band boundary values and 30% spread over the interior. Boundary sets are frozen by the C-07 adjudication (strategies/SCHEMA.md 2.2): per band {min, min+1, max-1, max} deduplicated, i.e. S {1,2,4,5}, M {6,7,9,10}, L {11,12,15,16}, XL {17,18,23,24}; boundary_share is the total mass on those values, distributed evenly.",
    "Formula operands use x_node_mode and y_node_mode boundary_emphasis with boundary_share 0.7 over node-count boundary sets {bandNodeMin, bandNodeMin+1, bandNodeMax-1, bandNodeMax} (C-07): S {1,2,3}, M {4,5}, L {6,7,8}, XL {9,10,11,12}; token lengths are 2n-1.",
    "Y band mix is skewed long: S 0.2, M 0.25, L 0.25, XL 0.3 (both formula.y_band_mix and concat_pair.y_band_mix).",
    "Content mix is the balanced default (primitive 0.5 / repeated 0.3 / periodic 0.15 / uniform 0.05 for sequences; structure mix 25% each of chain_right/chain_left/balanced/mixed, depth_max 12 per C-08, uniform atoms for formulas).",
  ],
  planCommentary:
    "Round-1 plan share is 25%. Boundary emphasis is the strongest single distribution lever in the genesis library: with 0.7 boundary share over ~2,048 rows per round, roughly 1,434 rows per round are intended to sit on a band edge (1,074 sequence rows + ~358 formula rows). That is designed to overshoot config coverage.final_length_value_min (24 pool rows per length value), so the interior must remain covered by DG-S01/DG-S05/DG-S06 balanced rows; the audit must show both.",
  falsifiers: [
    "pool.boundary_row_share < 0.15 of the pool under the frozen C-07 boundary set: boundary emphasis was declared but not applied.",
    "Any length value in 2..24 has fewer than 24 pool rows: boundary emphasis starved the interior that the coverage floor requires.",
    "The realised per-length histogram is indistinguishable from a smooth balanced distribution, i.e. boundary_share was declared but not applied.",
    "Boundary emphasis accidentally converts the corpus into a boundary-only corpus, making interior lengths represented only by rows from other strategies; then the attribution of any threshold effect is confounded.",
    "The realised formula structure mix is not the declared 25% chain_right / 25% chain_left at XL node counts despite the raised depth_max 12 (C-08): a residual distribution effect the audit must report.",
  ],
  evidence: [
    "B0_D10_F100_DIAGNOSTICS.md: F100 REPEAT long and very-long predictions had the wrong length in all rows with the first non-CONS decision at depth 5 in 64/64 cases - a concrete fixed-depth stopping signature.",
    "B0_D5_REPORT.md: F long AX1 31/64 at epoch16 and very-long 6/64, then 21/64 and 2/64 at epoch32; C COPY OOD 63/64 -> 11/64. Boundary-region behaviour, not interior behaviour, was where the failures clustered.",
    "B0_D_D7_1_WIDTH_CAPACITY_REPORT.md: 1M-parameter arms still had long panels at 5-28/256 and all very-long at zero, so length capability did not appear with width at that budget; if boundaries are the transfer region, the corpus must expose them densely.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 2,048 rows (512 per task), 128 per COPY/REPEAT band, 21-22 per CONCAT cell, 57 per AX1 cell after excluding AX1/S/a-a; zero coverage warnings and zero capacity violations at plan level.",
      "Allocation arithmetic: the exclusion removes the a-a family from S04's AX1 share, so S04 cannot satisfy the a-a floor alone - that burden is shared with S03/S07.",
    ],
    hypothesis: [
      "That boundary emphasis makes thresholded policies fail more visibly is a hypothesis about optimisation/loss geometry; only a future training comparison against a balanced-only condition can test it.",
      "The boundary sets are frozen by C-07 in strategies/SCHEMA.md 2.2 and this card follows them; a generator deviation is a contract bug, not an alternative reading. Whether boundary emphasis exposes thresholded stopping at a future training budget remains a hypothesis.",
    ],
  },
  expectationNotes: {
    "pool.boundary_row_share": "Defined in research/METRIC_DICTIONARY.md against the frozen C-07 boundary set; audit-computable from pool.length_value_counts.",
    "pool.length_value_min": "Defined in the metric dictionary; config coverage.final_length_value_min = 24. Plan-level projection suggests the interior lengths clear it, but that is a hypothesis until materialised.",
  },
};

AUTHORED["DG-S05"] = {
  summary:
    "A symbol-scarcity strategy: COPY/REPEAT/CONCAT rows built from only 2-3 distinct symbols, so fitting requires counting and period structure rather than memorising symbol identities.",
  generationRules: [
    "Applies to COPY, REPEAT and CONCAT: 512 rows each (1,536 rows, 18.75% of the round).",
    "Exclusion: CONCAT/*/disjoint is removed by design (C-09). alphabet_size_range is PER OPERAND: each operand is built over a pool of 2-3 symbols, so disjoint pairs are constructible but deliberately excluded to keep the scarcity family focused on repetition/period structure.",
    "Content class mix is scarcity-heavy: primitive 10%, repeated 55%, periodic 30%, uniform 5%.",
    "Alphabet size range [2,3]: each operand is built from 2 or 3 distinct available symbols.",
    "Length mode balanced_in_band; CONCAT Y band mix is 25% each S/M/L/XL.",
    "Allocator caveat from the library record: class capacities are tight at short lengths; the allocator must cap primitive/uniform rows and report capacity warnings rather than duplicate rows. Uniform rows at length 1-2 are especially scarce.",
  ],
  planCommentary:
    "Round-1 plan share is 18.75%; S05 is the third-largest strategy after DG-S04 and DG-S06 (25% each). Because S05 removes CONCAT/disjoint, the disjoint share of CONCAT is carried by S02/S04/S06 only and lands at ~11.6% - just above the 0.10 floor. With S05's 512 CONCAT rows spread over five relations, each non-disjoint relation gets ~103 rows from this strategy alone.",
  falsifiers: [
    "pool.scarcity_rows < 0.08 of the pool (the audit must attribute rows to the small-alphabet rule; scarcity_rows is not a SCHEMA section 4 key).",
    "The unigram baseline reaches > 0.02 exact on COPY: symbol memorisation or a single-global-token guess would still solve too much of the scarcity rows.",
    "Capacity warnings exist but are dropped, or the allocator duplicates rows/row_keys instead of redistributing scarce class capacity.",
    "The realised content classes are dominated by uniform rows (if the 5% uniform share wins by construction simplicity), which would make the scarcity lever a triviality lever instead.",
    "CONCAT scarcity rows cannot realise the five allowed relations without falling into mixed_overlap or row_key collisions.",
  ],
  evidence: [
    "strategies/library.json DG-S05 design_motivation records the frozen diagnostic probe of twenty identical 'a' COPY tokens as pathological; the strategy is the deliberate counterweight to symbol-identity dependence.",
    "B0_CE_THREE_HYPOTHESES_REPORT.md: a shared first-two-address strategy can pass all compound AX1 rows while failing atomic rows - a content-blind copying signature; scarcity content removes the alternative of memorising token identities.",
    "B0_D10_F100_DIAGNOSTICS.md: REPEAT leaf decisions were all copies in the first 903 train and 240 new-content cases; content identity did not disambiguate which copy route was intended, supporting the need for a scarcity condition that makes counting the cheap correct route.",
    "B0_B100_FROZEN_DIAGNOSTICS.md: short new-content panels were near-perfect (COPY/REPEAT/CONCAT/AX1 64/64/57/64) while long panels collapsed, so content identity was not the binding constraint at short lengths - scarcity is not expected to fix length failures by itself.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 1,536 rows (512 per task); COPY/REPEAT bands each get 128 rows; CONCAT rows split approximately 103/102 across the five allowed relations.",
      "Plan-level scarcity share is 18.75%, comfortably above the 0.08 expectation.",
      "Only zero capacity warnings at plan level; content-class capacity is a generator-side concern and the audit must report any allocator caps.",
    ],
    hypothesis: [
      "That small alphabets force counting/period detection rather than symbol memorisation is the strategy's central hypothesis; no data statistic can establish it.",
      "That the 2-3-symbol CONCAT cells remain informative for relation discrimination is a hypothesis: per-operand symbol pools make the relations constructible (C-09), but repeated/periodic content can still make equal and containment rows visually similar, so the audit must report per-relation counts inside the scarcity family.",
    ],
  },
  expectationNotes: {
    "pool.scarcity_rows": "Defined in research/METRIC_DICTIONARY.md as rows attributed to strategy DG-S05; audit-computable from strategy_rows. Plan projection is 18.75% of the pool, above the 0.08 floor.",
    "shortcut_baselines.unigram.COPY.exact": "Defined in the metric dictionary; scorable once the eval baselines are materialised. On scarcity rows the unigram policy should be especially weak; if it is not, the scarcity lever is questionable.",
  },
};

AUTHORED["DG-S06"] = {
  summary:
    "An XL density control that turns the very-long band from a residual into a deliberate 25%+ pool mass, so future training can attribute XL behaviour to data volume as a measured variable.",
  generationRules: [
    "Applies to all four tasks: 512 rows each (2,048 rows, 25% of the pool).",
    "Cell weights are listed only for XL cells, so every S06 row is XL and the strategy is a clean density lever: COPY/XL 512, REPEAT/XL 512, CONCAT XL relations 6 x ~85-86, AX1/XL/c-a and c-c 256 each.",
    "Sequence content mix is the balanced default (primitive 0.5 / repeated 0.3 / periodic 0.15 / uniform 0.05) with alphabet 10 and balanced_in_band lengths inside the XL band (each length 17-24 gets an even share).",
    "Formula content: x_node_mode/y_node_mode balanced_in_band (XL node counts 9-12), y_band_mix S 0.15 / M 0.2 / L 0.25 / XL 0.4, structure mix 25% each of chain_right/chain_left/balanced/mixed, depth_max 12 per C-08, uniform atoms.",
    "depth_max is raised to 12 by the C-08 adjudication, so chain_right/chain_left remain constructible at XL node counts 9-12; the structure-mix audit must still report the realised mix conditioned on depth rather than assume the declared 25% shares.",
  ],
  planCommentary:
    "Round-1 plan share is 25%, and S06 alone supplies 2,048 XL rows per round. Plan-level band projection: XL becomes 41.2% of the whole pool (S 25.2%, M 17.0%, L 16.7%), and per task COPY/REPEAT/CONCAT XL is 43.75% vs S 18.75%, i.e. a 2.33x XL-over-S ratio. The library expectation (XL >= 0.25 overall, COPY/XL >= 2x COPY/S) is already met at plan level; the audit question is whether XL rows are usable content or dead mass.",
  falsifiers: [
    "Pool XL share < 0.25 under pool.length_band_share.XL, or the DG-S06-attributable XL share (pool.strategy_band_share.DG-S06.XL) is not reported separately from incidental XL (D-03).",
    "XL rows are concentrated in a single length or single content class, i.e. the density lever is real but the content diversity is not (per-length and per-class XL distributions must be reported).",
    "XL rows are trivially derivable from shorter rows (e.g. the generator pads a short content by repetition while claiming balanced classes), which would make the XL mass a label rather than a condition.",
    "The XL mass turns out to be unusable dead weight at the tested model budgets and is kept because the plan says so; that is not falsification of the design but it triggers the documented response: reweight or retire, with the retirement reason recorded.",
    "AX1 XL structure-mix residual effects are silently accepted instead of reported by the audit (depth_max 12 removes the previous structural impossibility, so a residual mix difference must be measured, not assumed).",
  ],
  evidence: [
    "B0_D10_F100_DIAGNOSTICS.md: REPEAT very-long outputs had the wrong length in all cases and F's structural route failed on very-long AX1 despite correct last-X copying.",
    "B0_B100_FROZEN_DIAGNOSTICS.md: B100 long panels 20/2/0/0 and very-long all zero, with premature-EOS counts of 0-64/64 on long panels and 46-64/64 on very-long panels, and true-EOS counts far below; XL failure is strongly coupled to termination, which XL-density rows expose.",
    "B0_D5_REPORT.md: F very-long AX1 6/64 at epoch16 and 2/64 at epoch32; D/E/G all zero at both checkpoints, so very-long failure was near-universal across architecture families at 32 epochs.",
    "B0_D_D7_1_WIDTH_CAPACITY_REPORT.md: 1M-parameter arms at 16 epochs had old very-long panels at 0/256 for every arm, so a scale control alone did not create very-long capability.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 2,048 rows, all in XL cells; 512 rows for each single-band task, 6 CONCAT XL cells at 85-86 rows, 256 rows each for AX1/XL/c-a and c-c.",
      "Projected pool XL share 0.4119 (above 0.25); DG-S06-attributable XL rows are 2,048 = 25% of the pool and incidental XL is 1,326 = 16.19%, so the strategy-attributed share must be reported separately (D-03).",
      "Capacity guard clean: the largest XL closed-form check is AX1/XL/c-* at 347-345 rows against a 56,250 per-round guard.",
    ],
    hypothesis: [
      "That raising XL density is the correct response to documented very-long failure is a hypothesis; it may instead move the failure to a different length or make it harder to fit at all.",
      "That 25% XL mass is the right trade-off against short-length coverage is a hypothesis the first round cannot test; it can only measure whether XL rows survive verification and audit diversity checks.",
    ],
  },
  expectationNotes: {
    "pool.length_band_share.XL": "Defined in research/METRIC_DICTIONARY.md; audit-computable. Plan projection is 0.4119, mostly S06's XL-only 25%.",
    "pool.strategy_band_share.DG-S06.XL": "Defined in the metric dictionary; DG-S06 is XL-only so its own band share is 1.0 and its pool share is 25%, while incidental XL from other strategies is 16.19% (D-03).",
  },
};

AUTHORED["DG-S07"] = {
  summary:
    "An atomic-X AX1 mass strategy: rows whose X is a single atom, so the leading I of the AX1 target can never be copied from X's first token and the copy-template-I route is wrong at output position 0.",
  generationRules: [
    "Applies to AX1 only: 512 rows (6.25% of the pool).",
    "Cell weights: AX1/S/a-a weight 1, AX1/S/a-c weight 59 (total 60). In round 1 this yields 9 a-a rows and 503 a-c rows; the a-a cell is additionally capped at 10 rows/round and recovery rounds may not add a-a rows (C-10).",
    "X is a single atom (fixed_atom): one token from a-j, chosen uniformly over the 10-symbol alphabet, so X's first token is never the operator I.",
    "Y is a compound formula sampled with y_node_mode balanced_in_band and y_band_mix S 0.3 / M 0.2 / L 0.2 / XL 0.3; structure mix 25% each, depth_max 12 per C-08, uniform atoms.",
    "a-a rows pair a uniform X atom with a uniform Y atom; total a-a content capacity is 100 combinations (10 atoms x 10 atoms), which is why the strategy reserves only 1/60 of its weight there.",
    "Content reuse is expected and must be reported: 512 rows per round draw X from only 10 distinct contents, i.e. ~51 rows per X atom per round (~410 over 8 rounds). Y provides row uniqueness, X identity does not.",
  ],
  planCommentary:
    "Round-1 plan share is 6.25%, but S07 contributes 512 of the 672 atomic-X rows per round (32.8% AX1 atomic overall). The anti-shortcut arithmetic is simple: every compound-X AX1 row (X first token = I) lets a policy copy two template tokens or two consecutive I symbols and still be correct at output positions 0-1; only atomic-X rows make that wrong. S07 is the cheapest way to keep that wrongness dense, at the price of content reuse (10 X atoms).",
  falsifiers: [
    "Pool AX1 atomic-X share < 0.25 of AX1 rows (the library expectation; plan projection is 0.3291).",
    "The first-two-output shortcut remains profitable across atomic rows: with only 10 possible X atoms, a policy can learn a ten-entry per-atom lookup for output position 1 without using any generation-like mechanism. If the audit shows the atomic lever's positivity is driven by symbol identity, the strategy's premise (build a lever against template copying) is weakened - and the corpus needs atomic content diversity it does not have (GENESIS_APPENDIX H-08).",
    "Content-reuse concentration for AX1 X is not reported, or the pool contains row_key duplicates for a-a content.",
    "The a-c cell's Y band mix is not applied and a-c rows collapse to short Y, so the atomic mass also acquires a length bias.",
    "AX1/S/a-a exceeds the adjudicated 10-row per-round cap or the 80-row pool headroom across recovery rounds (plan projects 9/round and 72/100, so there are 8 rows of headroom).",
  ],
  evidence: [
    "B0_CE_COMMON_SHORTCUT_AUDIT.md: both C and E fail all atomic-X short AX1 rows (0/86, 0/20, 0/9) and pass all compound short rows; teacher-forced first/second attention argmax is the same source address in all 448 short AX1 rows. Atomic X is exactly the condition where copy-the-token-at-the-template-I emits the wrong first operand token.",
    "B0_CE_THREE_HYPOTHESES_REPORT.md: C-balanced recovered atomic-AX1 rows from 0/86 to 86/86 train and 0/20 to 20/20 new content by loss reweighting, while E-balanced did not - atomic mass is a real lever, but its effect is architecture- and optimisation-dependent.",
    "B0_D10_F100_DIAGNOSTICS.md: the canonical AX1 route gen-I, copy-X, gen-I, copy-Y, copy-X was selected at all five nodes for 256/256 train and 64/64 new-content cases, but only 22/64 long and 1/64 very-long; the leading I was constructible while operand selection degraded with length.",
    "B0_D5_REPORT.md: E100 new-content AX1 64/64 while F new-shape X-change was 1/32 - compound-role copying can be learned without atomic-X robustness.",
  ],
  reviewNotes: {
    verified_metric: [
      "Independent derivation: 512 AX1 rows, 9 a-a + 503 a-c; S07 supplies 512 of the 672 atomic-X rows (76.2%) and the overall AX1 atomic share is 32.8%.",
      "Capacity: a-a 9 rows against the adjudicated 10-row round cap and the 11.25 closed-form guard; the 8-round projection is 72 of 100 (72% fill), leaving 8 rows of headroom under the C-10 total <= 80 rule.",
      "Content reuse: 10 distinct X contents per round, ~51 rows per X atom per round under uniform atom policy.",
    ],
    hypothesis: [
      "That atomic mass defeats the template-copy route at a future training budget is the strategy's central hypothesis; the historical evidence is architecture-specific (C improved, E did not).",
      "That ten atoms are enough content diversity to prevent memorising a per-atom lookup is doubtful; this is the strategy's main content-reuse risk, not a verified property.",
    ],
  },
  expectationNotes: {
    "pool.ax1.x_atomic_share": "Defined in research/METRIC_DICTIONARY.md; plan projection is 0.3281 and S07 contributes 512 of 672 atomic rows (76.2%).",
    "pool.content_reuse_concentration.AX1": "Defined in the metric dictionary (max rows sharing one canonical operand content pair for a task); audit-computable; plan-level reuse is ~51 rows per X atom per round.",
  },
};

function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}

function renderContentRules(strategy) {
  const knob = {
    task_shares: strategy.task_shares,
    cell_weights: strategy.cell_weights,
    cell_excludes: strategy.cell_excludes,
    content_rules: strategy.content_rules,
  };
  return JSON.stringify(knob, null, 2);
}

function renderTaskRows(sz) {
  const lines = ["| task | round-1 rows |", "|---|---:|"];
  for (const task of TASKS) {
    if (sz && sz.task_rows[task]) lines.push("| " + task + " | " + sz.task_rows[task] + " |");
  }
  return lines.join("\n");
}

function renderCellRows(plan, sz) {
  const lines = ["| task | cell | this strategy | all strategies |", "|---|---|---:|---:|"];
  if (sz) {
    for (const task of TASKS) {
      const cellTotals = plan.tasks[task].cell_rows;
      const own = Object.entries(sz.cell_rows).filter(([key]) => key.startsWith(task + "::"));
      for (const [key, rows] of own) {
        const cell = key.slice(task.length + 2);
        lines.push("| " + task + " | " + cell + " | " + rows + " | " + (cellTotals[cell] || 0) + " |");
      }
    }
  }
  return lines.join("\n");
}

function renderExpectations(strategy, credits) {
  const lines = ["| # | metric | expected | review note on evaluability |", "|---|---|---|---|"];
  strategy.verifiable_expectations.forEach((expectation, idx) => {
    const note = credits[expectation.metric] || "Metric name/timing not fixed by SCHEMA section 4; verify before scoring.";
    lines.push("| " + (idx + 1) + " | " + expectation.metric + " | " + expectation.expected + " | " + note + " |");
  });
  return lines.join("\n");
}

function renderCard(strategy, plan, library) {
  const authored = AUTHORED[strategy.strategy_id];
  if (!authored) throw new Error("no authored card content for " + strategy.strategy_id);
  const sz = strategyCellRows(plan)[strategy.strategy_id];
  const planChecks = plan.checks;
  const planCheckLine =
    "Round-1 plan independently derived by research/tools/plan_lib.mjs (algorithm " + plan.algorithm + "); " +
    "allocation checks: " + planChecks.coverage_warnings + " coverage warnings, " +
    planChecks.capacity_violations + " capacity violations, " + planChecks.allocation_warnings + " allocation warnings.";

  const blocks = [];
  blocks.push("# " + strategy.strategy_id + " - " + strategy.name);
  blocks.push("");
  blocks.push("| field | value |");
  blocks.push("|---|---|");
  blocks.push("| strategy_id | " + strategy.strategy_id + " |");
  blocks.push("| version | " + strategy.version + " |");
  blocks.push("| status | " + strategy.status + " |");
  blocks.push("| proposed_by | " + strategy.proposed_by + " |");
  blocks.push("| introduced_round | " + strategy.introduced_round + " |");
  blocks.push("| retired_round | " + strategy.retired_round + " |");
  blocks.push("| library_version | " + library.library_version + " |");
  blocks.push("| card_status | reviewer draft (phase A), for Lead check |");
  blocks.push("");
  blocks.push("**One-line reading.** " + authored.summary);
  blocks.push("");
  blocks.push("## Design motivation (library record, verbatim)");
  blocks.push("");
  blocks.push(normalize(strategy.design_motivation));
  blocks.push("");
  blocks.push("## Target capability (library record, verbatim)");
  blocks.push("");
  blocks.push(normalize(strategy.target_capability));
  blocks.push("");
  blocks.push("## Targeted failure modes (library record, verbatim)");
  blocks.push("");
  strategy.targeted_failure_modes.forEach((mode, idx) => {
    blocks.push((idx + 1) + ". " + normalize(mode));
  });
  blocks.push("");
  blocks.push("## Design hypotheses (library record, verbatim)");
  blocks.push("");
  strategy.design_hypotheses.forEach((hypothesis, idx) => {
    blocks.push((idx + 1) + ". " + normalize(hypothesis));
  });
  blocks.push("");
  blocks.push("## Generation rules (plain language)");
  blocks.push("");
  authored.generationRules.forEach((rule) => blocks.push("- " + rule));
  blocks.push("");
  blocks.push("### Library knobs (machine-readable, verbatim)");
  blocks.push("");
  blocks.push("~~~json");
  blocks.push(renderContentRules(strategy));
  blocks.push("~~~");
  blocks.push("");
  blocks.push("### Round-1 plan allocation (independent derivation)");
  blocks.push("");
  blocks.push("Rows requested from this strategy by the round-1 plan:");
  blocks.push("");
  blocks.push(renderTaskRows(sz));
  blocks.push("");
  blocks.push("Cell-level rows from this strategy versus the all-strategy cell total:");
  blocks.push("");
  blocks.push(renderCellRows(plan, sz));
  blocks.push("");
  blocks.push("Plan check: " + planCheckLine);
  blocks.push("");
  blocks.push("Plan commentary: " + authored.planCommentary);
  blocks.push("");
  blocks.push("## Potential limitations (library record, verbatim)");
  blocks.push("");
  blocks.push(normalize(strategy.potential_limitations));
  blocks.push("");
  blocks.push("## Reviewer addendum (card, not library text)");
  blocks.push("");
  blocks.push("- Verified at plan level: " + (authored.reviewNotes.verified_metric[0] || "see Genesis review status."));
  blocks.push("- Open risk: see Genesis review status and the card falsifiers below; these are hypotheses, not measured properties.");
  blocks.push("");
  blocks.push("## Verifiable expectations (library record, verbatim)");
  blocks.push("");
  blocks.push(renderExpectations(strategy, authored.expectationNotes));
  blocks.push("");
  blocks.push("## What would falsify this strategy");
  blocks.push("");
  authored.falsifiers.forEach((falsifier, idx) => {
    blocks.push((idx + 1) + ". " + falsifier);
  });
  blocks.push("");
  blocks.push("## Historical evidence trail (read-only E019 sources)");
  blocks.push("");
  authored.evidence.forEach((entry, idx) => {
    blocks.push((idx + 1) + ". " + entry);
  });
  blocks.push("");
  blocks.push("## Genesis review status");
  blocks.push("");
  blocks.push("Classification rule: verified_metric means independently recomputable from the genesis package (library, config, protocol) at review time; hypothesis means a claim about learning value or generation behaviour that no genesis statistic can settle.");
  blocks.push("");
  blocks.push("Verified metrics:");
  blocks.push("");
  authored.reviewNotes.verified_metric.forEach((entry) => blocks.push("- verified_metric: " + entry));
  blocks.push("");
  blocks.push("Hypotheses:");
  blocks.push("");
  authored.reviewNotes.hypothesis.forEach((entry) => blocks.push("- hypothesis: " + entry));
  blocks.push("");
  blocks.push("## Record provenance");
  blocks.push("");
  blocks.push("- Machine-readable record: strategies/library.json, library_version " + library.library_version + " (Lead-owned; this card never edits it).");
  blocks.push("- Card source: research/tools/build_cards.mjs (deterministic builder) + research/tools/plan_lib.mjs (independent plan derivation).");
  blocks.push("- Card owner: research-reviewer (AI research reviewer), phase A draft; Lead checks against the library before committing.");
  blocks.push("- Determinism: rerunning the builder over unchanged library/config must reproduce this file byte-identically; node research/tools/build_cards.mjs --check enforces it.");
  blocks.push("- Non-claim: this card documents a data design decision. It is not evidence of learning value, and no strategy is endorsed as improving capability without a future training experiment.");
  blocks.push("");
  return blocks.join("\n");
}

export function buildCards({ root = DATA_GROWTH_ROOT } = {}) {
  const library = loadLibrary(root);
  const config = loadConfig(root);
  const plan = deriveRoundPlan({ library, config, round: PLAN_ROUND });
  const cards = {};
  for (const strategy of library.strategies) {
    cards[strategy.strategy_id] = renderCard(strategy, plan, library);
  }
  return { cards, plan, library, config };
}

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function main() {
  const checkOnly = process.argv.includes("--check");
  const { cards } = buildCards();
  let drift = 0;
  const lines = [];
  for (const [strategyId, content] of Object.entries(cards)) {
    const filePath = path.join(CARD_DIR, strategyId + ".md");
    const rendered = content + "\n";
    if (checkOnly) {
      const current = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
      if (current !== rendered) {
        drift += 1;
        lines.push("DRIFT " + strategyId + " (" + sha256(rendered) + ")");
      } else {
        lines.push("OK " + strategyId + " " + sha256(rendered));
      }
    } else {
      fs.writeFileSync(filePath, rendered);
      lines.push("WROTE " + strategyId + " " + sha256(rendered));
    }
  }
  console.log(lines.join("\n"));
  if (checkOnly && drift > 0) process.exitCode = 1;
}

const isMain = process.argv[1] ? import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href : false;
if (isMain) main();
