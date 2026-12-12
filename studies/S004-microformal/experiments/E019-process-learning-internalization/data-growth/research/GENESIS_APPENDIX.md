# Genesis appendix - independent review of the E019-DG-1 genesis design

Reviewer: research-reviewer (AI research reviewer role, SYSTEM_DESIGN section 1 and 4).
Date: 2026-12-12 (working-tree review, before round 1 generation).
Scope: the genesis package of data-growth/ - PROTOCOL.md, SCHEMA.md,
SYSTEM_DESIGN.md, BUILD_CONTRACT.md, strategies/SCHEMA.md,
strategies/library.json (library_version 1), config/growth.config.json,
config/protocol-v1.json, src/protocol.mjs, src/rng.mjs and src/util.mjs proved
the only shared code present at review time. No generator, verifier, audit,
eval, plan.mjs, data, dev/diag panel, plan artefact or round packet existed in
the working tree when this appendix was written.

Relationship to the Lead draft: the Lead-owned genesis narrative
(reports/GENESIS_ANALYSIS.md) did not exist when this appendix was drafted and
appeared in the tree while it was being finalised; it was then read before
phase-A close (review of the draft in the section below). This appendix remains
the reviewer-owned, standalone review section the phase-A brief asked for. The
Lead may reference or merge it into the genesis narrative; the reviewer section
must not be silently rewritten by another owner.

This appendix is deliberately a review record, not a certificate. Every claim
about learning value, shortcut relief, generalisation or capability is labelled
hypothesis and remains untested until a corpus exists and a training experiment
is run. All non-AI verification belongs to the deterministic verifier/audit
(PROTOCOL sections 9 and SCHEMA sections 3-4); this reviewer does not replace them.

## Method and classification

Classification rule used throughout:

- verified_metric: independently recomputable from the genesis package at review
  time by arithmetic or by exact reading of the frozen shared code. Examples:
  plan row counts, cell coverage against the configured floor, capacity-guard
  arithmetic, band/relation/atomic projections, protocol layout indices,
  configuration coherence, literal document-vs-code divergences.
- hypothesis: a claim about learning value, shortcut relief, optimisation
  dynamics or intended generation behaviour that no genesis statistic can settle.
  It must be tested by future materialisation + audit or a future training
  experiment, and it must never be reported as a measured effect.

Review method:

1. Read the binding contract documents and historical read-only E019 evidence.
2. Re-derive the round-1 plan independently from strategies/library.json +
   config/growth.config.json following strategies/SCHEMA.md section 2.1 and the
   capacity model in section 2.3, without reading or depending on the future
   src/gen/plan.mjs. Implementation: research/tools/plan_lib.mjs; CLI:
   research/tools/plan_audit_genesis.mjs.
3. Check the library records and library/card consistency mechanically
   (research/tools/validate_phase_a.mjs).
4. Generate the human-readable strategy cards from the library record with
   verbatim field copying (research/tools/build_cards.mjs) so the cards cannot
   drift from the machine-readable state.
5. Cross-check protocol geometry, caps and configuration coherence by hand
   against PROTOCOL.md, SCHEMA.md and src/protocol.mjs.

Reviewer-side provenance: the derivations are arithmetic on the genesis files.
They are not evidence that the future generator will reproduce them; they are a
second implementation that the generator's plan must be compared against.

## Verified metrics at genesis

Table: findings independently recomputed at review time. Counts are per round
(8,192 rows) unless stated otherwise; "projection" means multiplied by the
configured 8 rounds.

| id | finding | recomputed value | classification |
|---|---|---|---|
| V-01 | Round-1 plan respects the configured task quotas and pool size. | 4 tasks x 2,048 = 8,192 rows; 8 rounds = 65,536 rows = config.rounds.accepted_per_round x config.rounds.total; zero allocation warnings. | verified_metric |
| V-02 | Plan meets the per-round coverage floor on all required cells. | 42 required cells (COPY 4, REPEAT 4, CONCAT 24, AX1 10); no empty cells; smallest planned cell = AX1/S/a-a at 11 rows versus per_round_cell_min = 8; next smallest = CONCAT/M/disjoint at 38. | verified_metric |
| V-03 | Plan passes the closed-form AX1 capacity guard. | AX1/S/a-a requests 11 rows versus a per-round guard of 100 / 8 x 0.9 = 11.25; other AX1 cells request 103-663 rows against guards of 2,362.5-56,250; zero capacity violations. | verified_metric |
| V-04 | Strategy weights concentrate the plan in two strategies. | Round-1 pool shares: DG-S04 25%, DG-S06 25%, DG-S05 18.75%, DG-S01 12.5%, DG-S02/DG-S03/DG-S07 6.25% each; DG-S04 + DG-S06 = 50% of the planned pool. | verified_metric |
| V-05 | Band composition of the planned pool. | S 25.15%, M 16.99%, L 16.67%, XL 41.19%. Per task: COPY/REPEAT/CONCAT are 43.75% XL versus 18.75% S; AX1 is 44.04% S, 11.62% M, 10.60% L, 33.74% XL. | verified_metric |
| V-06 | CONCAT relation factorial covers all six classes above the 0.10 expectation. | equal 343 rows (16.75%), contained_xy 379 (18.51%), contained_yx 376 (18.36%), overlap_prefix 356 (17.38%), overlap_suffix 356 (17.38%), disjoint 238 (11.62%). Disjoint is the thinnest because DG-S05 excludes it and DG-S06 contributes only XL disjoint. | verified_metric |
| V-07 | AX1 atomic-X mass matches the historical proportion. | 674 of 2,048 AX1 rows = 32.91% atomic (a-a 11 + a-c 663); historical D3 AX1 atomic share recorded in B0_CE_COMMON_SHORTCUT_AUDIT.md is 86/256 = 33.6%. | verified_metric |
| V-08 | DG-S01 and DG-S06 numeric expectations are satisfied at plan level. | COPY band shares S 0.1875, XL 0.4375; COPY XL/S cell ratio 896/384 = 2.33 (expectation >= 2x); pool XL share 0.4119 (expectation >= 0.25). | verified_metric |
| V-09 | Scarcity share is above its declared floor. | DG-S05 contributes 1,536 rows = 18.75% of the round (expectation >= 0.08); its CONCAT rows split roughly 103/102 across the five allowed relations. | verified_metric |
| V-10 | Content-reuse pressure in the atomic family is mechanically large. | DG-S07 draws X from at most 10 atom contents: 512 rows per round = 51.2 rows per distinct X content; AX1/S/a-a projects 88 rows over the 100-row closed-form capacity (88% fill). | verified_metric |
| V-11 | Strategy records are complete and the library covers all tasks. | All 7 records carry every field required by strategies/SCHEMA.md section 2; all are active with introduced_round 1 and retired_round null; each of the four tasks is covered by exactly four active strategies. | verified_metric |
| V-12 | Protocol geometry and caps are internally consistent. | AX1 observation layout matches PROTOCOL evidence E5: template at indices 1-5, SEP 6, region x 7, X start 8, Y start 8 + lenX + 2. COPY/REPEAT X start 3; CONCAT X start 3, Y start 3 + lenX + 2. Target maxima recompute to 73 (CONCAT), 49 (REPEAT), 75 (AX1 upper bound) and 25 (COPY) tokens, all <= the historical 80-token generation cap; max AX1 observation 58 tokens <= src/protocol.mjs cap 64. Formula node-count bands (S 1-3, M 4-5, L 6-8, XL 9-12) map onto token lengths 2n-1 (1,3,5 / 7,9 / 11,13,15 / 17,19,21,23), which is the band assignment used by the cells. | verified_metric |
| V-13 | Configuration arithmetic is coherent. | candidate over-generation 15% of 8,192 = 9,421 <= max_candidate_rows_per_round 9,600; review budget 64 sample + 16 anomaly = 80 = max_ai_review_rows = 1 packet; final_cell_min 48 >= per_round_cell_min 8; dev 512 and diag target 1,500 are declared but not planned by the genesis package. | verified_metric |
| V-14 | The genesis library is self-consistent with its own plan rules. | No round_overrides at library_version 1; all task_shares are 1; explicit wildcard excludes (CONCAT/*/disjoint, AX1/S/a-a) resolve to existing cells; the weights listed in cell_weights resolve to real cells; number of strategies and cell families match allCells(). | verified_metric |

Reading of V-04 to V-10: the plan is not a "broad sample"; it is a designed
composition with two dominant strategies, a 41% XL mass, a 33% AX1 atomic mass
that closely reproduces the historical D3 atomic share, and a CONCAT relation
grid whose thinnest class (disjoint) clears its floor by only 16% relative
margin. Those are legitimate declared design choices, but the first growth round
must measure whether the materialised corpus delivers them - the plan is not the
corpus.

## Contract gaps and inconsistencies

These are literal divergences between frozen documents and frozen code, or
places where the contract does not determine a value the independent verifier is
required to recompute. Each is labelled verified_metric because the divergence
itself was read directly; the consequence for round 1 is a risk, not a verdict.

| id | severity | finding | concrete case and consequence |
|---|---|---|---|
| C-01 | high | row_key byte formula differs between SCHEMA.md and src/util.mjs. | SCHEMA section 7 defines row_key = task marker + U+001F + observation tokens joined + U+001F + target tokens joined. src/util.mjs rowKey() uses U+001E between the three role sections and U+001F between tokens. PROTOCOL section 9 and BUILD_CONTRACT section 2.3 require the independent Python verifier to recompute row_key; written from SCHEMA alone it will reject every row. Freeze one formula in SCHEMA before generation (Lead action). |
| C-02 | high | Hash preimages are unspecified. | SCHEMA section 1 requires hashes.input_sha256 / target_sha256 / row_sha256 and BUILD_CONTRACT section 2.3 requires the verifier to recompute them, but no document says what bytes are hashed (token join, canonical JSON, which object). The generator and the independent verifier cannot agree without a frozen definition. |
| C-03 | high | Exposure-tag vocabulary diverges across the three sources. | SCHEMA section 1.1 lists repeat.x_prefix, repeat.x_suffix, concat.x_last, content.<class> and template.collision; PROTOCOL section 7 examples show repeat.prefix, repeat.suffix, concat.x_second; src/protocol.mjs emits repeat.x_prefix/repeat.x_suffix/concat.x_first/concat.x_last plus content.x:<class> and content.y:<class>, adds ax1.route.copy_I_possible and ax1.route.generate_I_required, and never emits template.collision. The blanking facility (PROTOCOL section 7, src/eval/blanking.mjs) and the exposure-tag audit depend on stable tags, so the vocabulary must be frozen. Note also that template.collision as literally defined ("an operand token equals a template/region token") fires on every compound AX1 formula (all of them contain I) and is therefore unusable as a discriminating tag. |
| C-04 | high | protocol.relationClass can return mixed_overlap, which is not a cell or a relation_class value. | CONCAT_RELATIONS and SCHEMA section 1.1 list six relations. src/protocol.mjs returns mixed_overlap when X and Y share at least one symbol but have no boundary overlap and no containment (for example X = abc, Y = cde). A sampler that classifies random pairs post-hoc will produce rows with no valid cell; the plan assumes constructive generation and the audit must report zero mixed_overlap rows. If the class is to exist, SCHEMA needs a seventh relation family and library cells. |
| C-05 | high | Several verifiable expectations name metrics that no audit schema defines. | DG-S03 uses shortcut_baselines.position_route.AX1.exact, but BUILD_CONTRACT section 2.6 lists only unigram, copy_shift, first_match, length_only and symbolic_reference. DG-S01/S02/S05 use shortcut_baselines.<name>.<task>.exact, while SCHEMA section 4's example stores shortcut_baselines.copy_shift.COPY as a scalar. DG-S01/S04/S05/S06/S07 use pool.length_band_share.<...>, pool.boundary_length_rows, pool.scarcity_rows, pool.relation_counts, pool.ax1.x_atomic_rows, pool.length_value_min and pool.content_reuse_concentration.AX1.x - none of which is a fixed key in SCHEMA section 4. The expectations are therefore unscorable as written; the Lead should add a metric dictionary or declare them human-readable intent. |
| C-06 | medium | cell_weights semantics for unlisted cells is undefined. | strategies/SCHEMA.md section 2.2 says cell_weights is optional and "omitted = equal over task cells", but does not state what a cell absent from a present map weighs. DG-S06 and DG-S07 rely on absent = 0 (otherwise their XL-only / a-c-only designs would be diluted). The plan derivation in this review assumes 0; src/gen/plan.mjs must adopt the same reading or every card's allocation table is wrong. |
| C-07 | medium | boundary_emphasis boundary sets are undefined. | sequence.length_mode boundary_emphasis names boundary_share in section 2.2 but never enumerates boundary lengths; DG-S04's motivation names 5/6, 10/11, 16/17 and 24, which this review adopts. formula.x_node_mode and y_node_mode boundary_emphasis have no defined boundary node counts at all (this review adopts {3,4,5,6,8,9,12} from the node bands). It is also unclear whether boundary_share is the total mass over boundary values or a per-value share. DG-S04's expected effect and its boundary_length_rows expectation cannot be scored until this is frozen. |
| C-08 | medium | depth_max 8 conflicts with chain structure classes at XL node counts. | formula.depth_max is defined as a construction cap (strategies/SCHEMA.md section 2.2), and DG-S06/DG-S04 declare structure_mix 25% chain_right and 25% chain_left. In a prefix formula, chain_right and chain_left formulas have depth equal to their node count; XL node counts are 9-12, so no chain formula of 9-12 nodes can satisfy depth_max 8. At AX1/XL cells (DG-S03, DG-S04, DG-S06) half of the declared structure mix is therefore unachievable unless the cap is raised for XL cells or an exception is defined. The generator will either violate depth_max or redistribute structure classes, and the audit must report which. |
| C-09 | medium | alphabet_size_range scope is ambiguous for scarcity CONCAT. | DG-S05 excludes CONCAT/*/disjoint justifying it by "scarcity CONCAT cannot express the disjoint relation with two symbols". That is true only if alphabet_size_range denotes a shared symbol pool for the X/Y pair. If it denotes each operand's own alphabet independently (as the wording "available for the operand's construction" suggests), disjoint is constructible even with two symbols per operand and the exclusion is unnecessary. The generator's interpretation changes the realised CONCAT cell mix. |
| C-10 | medium | The capacity guard leaves no recovery margin on AX1/S/a-a. | The guard is cell_capacity_total / rounds.total x max_plan_capacity_fill_ratio = 100 / 8 x 0.9 = 11.25 rows per round. The plan requests 11, and the 8-round projection is 88 of 100 (88% fill). Extra accepted rows from recovery rounds, reweighting, or over-generation-fill would breach the 0.9 fill ratio. The guard rule also does not state whether recovery-round rows count against the same per-round number. |
| C-11 | low | Documentation drift between PROTOCOL and shared code. | PROTOCOL section 5 states max observation tokens 58 for AX1, while src/protocol.mjs CAPS.maxObservationTokens is 64; 58 is the binding arithmetic bound (1+5+2+2+24+24). Harmless as a looser implementation cap, but the verifier written from PROTOCOL uses 58 and any generator relying on 58-64 would be rejected. Also PROTOCOL section 3 writes "template at 1..5, SEP=6, region x=7", consistent with code, but PROTOCOL section 7's example tag names differ from SCHEMA section 1.1 (see C-03). |

Highest-priority Lead actions before generation: C-01, C-02, C-03 (the verifier
cannot be written from documents alone otherwise); C-04, C-06, C-07, C-08
(generator/plan behaviour); C-05 (round-1 review scoring).

Adjudication status: after this review was reported, the Lead closed C-01..C-11
and D-01..D-06 in research/CONTRACT_RESOLUTION_ROUND1.md and froze metric names
in research/METRIC_DICTIONARY.md. The findings above are preserved unchanged as
the review history; the plan-level numbers affected by C-10 are superseded by
the post-adjudication update below, and no re-audit of the closed items is
performed.

## Hypotheses about the genesis design

This section is the reviewer's reading of the design's intent and plausibility.
Every item is a hypothesis: none is established by genesis statistics, and none
may be cited as a measured effect.

| id | hypothesis | why it is plausible | how it would be tested or falsified |
|---|---|---|---|
| H-01 | The balanced core (DG-S01) reduces fixed-offset copying and length bias relative to the historical D3 distribution. | D3 concentrated on short lengths; B0_D5_REPORT.md and B0_D10_F100_DIAGNOSTICS.md document length-conditional exactness collapse. | Train a matched model on S01-only rows versus a D3-like short distribution and compare length-OOD exactness and copy_shift baseline accuracy. |
| H-02 | The CONCAT relation factorial makes copy-the-first-matching-operand wrong often enough to be punished. | Relation overlap means unconditional first-match copying emits a wrong target; V-06 shows all classes present. | Score first_match baseline per relation on the materialised pool; training contrast against a disjoint-only CONCAT condition. |
| H-03 | Atomic-X AX1 mass breaks the copy-template-I route for a substantial share of rows. | Every compound AX1 X begins with I, so copy-first-two-tokens is correct only on compound rows; atomic rows are the counterexample family. Historical evidence is architecture-specific: C-balanced improved 0/86 -> 86/86, E-balanced did not. | Train matched models and compare atomic-X versus compound-X exactness; the audit should report per-atom first-two-token shortcut positivity. |
| H-04 | Boundary emphasis exposes thresholded stopping behaviour. | Fixed-depth stopping at depth 5 was documented in 64/64 long/very-long REPEAT rows (B0_D10_F100_DIAGNOSTICS.md); boundary rows put the threshold decision near a measurable content change. | Compare boundary-heavy training against balanced training on interior lengths and EOS position accuracy; check that interior coverage is not starved (V-02 only guarantees the plan, not the realised histogram). |
| H-05 | Symbol scarcity forces counting/period structure instead of symbol memorisation. | Two-three-symbol operands make identity lookup uninformative; the historical identical-'a' probe was pathological. | Score unigram/copy-shift baselines on scarcity rows; training contrast between 10-symbol and 2-3-symbol conditions. |
| H-06 | Raising XL density is the right response to documented very-long failure. | Very-long exactness was zero across architecture families at 16-32 epochs and near-zero at 1M parameters (B0_D5_REPORT.md, B0_D_D7_1_WIDTH_CAPACITY_REPORT.md); the failure had no data coverage to blame. | Train on XL-heavy versus balanced corpora; if XL exactness does not move, the design variable is dead weight and should be reweighted/retired with a recorded reason. |
| H-07 | The dynamic strategy loop only becomes real from round 2 onward. | library_version 1 has no round_overrides and no observed_effect; round-1 evidence can only feed round-2 adjudication. | Verify that round-1 review packet/decision artifacts exist and that round-2 plan reflects a config diff hash; otherwise "dynamic library" is a claim without evidence. |
| H-08 | DG-S07's atomic lever is content-poor and may select a per-atom lookup rather than I-generation. | Only 10 atom contents exist; 51 rows per X content per round and ~410 over the pool. A ten-entry output-position-1 lookup is cheap and fits the atomic condition without generating anything. | Audit metric: atomic first-two-token shortcut accuracy split by X atom; compare a normal atomic condition against a condition with deliberately varied Y and matched Y-length so the only stable cue is not atom identity. |
| H-09 | Equal CONCAT rows are structurally degenerate and may be fitted by unconditional triple copying. | equal means target X X X; a policy can satisfy equal cells by repetition without relation detection. | Score a relation-blind triple-copy baseline per relation; if it fits equal rows and a large share of contained rows, the relation grid needs cell weights that de-emphasise equal. |
| H-10 | The realised structure mix at XL AX1 cells will differ from the declared mix. | Mechanically implied by C-08: chain_right/chain_left of 9-12 nodes cannot respect depth_max 8. | Audit reports structure mix conditioned on depth and band; the declared 25% chain claims should be treated as unfulfillable at XL until the contract is fixed. |

## Risks for round 1

| id | risk | trigger to watch | mitigation |
|---|---|---|---|
| R-01 | Generator and independent verifier diverge on row_key, hashes or exposure tags (C-01..C-03), producing mass verification failure that is not a data-quality finding. | verifier failures_by_reason dominated by row_key/hash/exposure mismatch, or zero accepted rows on first candidate batch. | Lead freezes C-01..C-03 before the generator and verifier implementations are merged; integration must include a cross-implementation fixture (one canonical row) that both sides accept. |
| R-02 | AX1/S/a-a capacity is effectively saturated (88/100 projected). | verifier rejects decrease a-a rows below the floor, recovery rounds add rows, or adjudication increases a-a weight. | Add an explicit a-a per-round guard (<= 10 rows) or document that recovery rounds must not add a-a rows; audit must track a-a content occupancy. |
| R-03 | DG-S07 content reuse (~51 rows per X atom per round) makes atomic rows near-duplicates despite unique Y. | audit near-duplicate count concentrated in a-c cells; content_reuse_concentration high; per-atom first-token shortcut accuracy. | Require per-strategy content-reuse concentration in the round packet; if concentration is extreme, later adjudication can vary Y more aggressively or reweight S07. |
| R-04 | The 41% XL mass consumes verification/audit budget and over-generation margin. | high XL reject rate, capacity warnings concentrated in XL cells, or candidate count near max_candidate_rows_per_round 9,600. | Report rejects by band; if XL rejects exceed ~5%, the 15% over-generation margin (9,421 candidate cap) is still sufficient but recovery rounds must be planned explicitly. |
| R-05 | The genesis round has no previous-pool deltas, so the standard review packet structure is degenerate. | packet with empty delta fields or review unable to state a comparison baseline. | Define genesis-specific packet fields: plan-vs-materialisation delta, absolute baselines, coverage floor status, and no previous-round claims. |
| R-06 | Dev/diag split isolation is not visible in the genesis package. | reviewer cannot see cross-split collision audit or reserved-content evidence. | Round-1 packet must include cross-split exact/content/skeleton report and reserved-stream usage; otherwise round-1 review cannot certify split hygiene from bounded evidence. |
| R-07 | Unscorable expectations (C-05) make the accept/reject decisions look arbitrary. | review.md cites expectations it cannot score, or decisions avoid those strategies. | Round-1 review must state per-expectation checkability and route unscoreable ones to the Lead as decisions, not silently ignore them. |
| R-08 | Two independent plan implementations disagree (C-06, C-07). | generated plan differs from the plan hash produced here (697e2c1a98006e6382219676b4ba207e8b28bfb3464a52ee906db5c58ce22439) for round 1. | Compare manifest plan hash with the independent derivation before acceptance; a difference is a contract bug to escalate, not a generation noise event. |
| R-09 | Two strategies supply 50% of the pool, so a defect in either is half the corpus. | per-strategy reject rates or duplicated cell rows concentrated in DG-S04/DG-S06. | Per-strategy audit attribution in the round packet; recovery planning should attribute rejects per strategy. |

## Open questions the first growth round must measure

Each question is a measurement the round-1 packet/audit must answer; classification
states whether the answer will be a verified metric once the pipeline exists.

| id | question for round 1 | suggested metric | classification |
|---|---|---|---|
| Q-01 | Did the accepted pool match the independently derived plan? | accepted rows per strategy and per cell versus plan (absolute diff and share); count of cells outside tolerance. | verified_metric |
| Q-02 | What is the independent verifier pass rate, and did the 15% over-generation margin suffice? | checked/passed/failed, failures_by_reason by task and cell, candidate rows used. | verified_metric |
| Q-03 | What do the zero-parameter baselines score per task and per risk family? | copy_shift, first_match, unigram and length_only exact accuracy per task, per CONCAT relation, per AX1 shape, per length band. | verified_metric |
| Q-04 | Is uniqueness and split isolation clean? | exact_duplicate_rows = 0, row_key_duplicate_rows = 0, cross_split_exact = 0, cross_split_content = 0, near-duplicate pairs <= 2000 with per-strategy attribution, skeleton overlap reported not forbidden. | verified_metric |
| Q-05 | How concentrated is content reuse, especially in the atomic family? | distinct content ids per strategy/cell, reuse factor, AX1/S/a-a occupancy, per-atom row counts. | verified_metric |
| Q-06 | Is per-length coverage intact across 2..24? | count of rows per length value, minimum against coverage.final_length_value_min = 24, boundary-row share once the boundary set is frozen (C-07). | verified_metric after C-07 |
| Q-07 | Are XL rows usable content rather than dead mass? | XL share, XL reject rate, XL distinct skeletons, XL baseline difficulty, XL per-length distribution. | verified_metric (usability remains hypothesis) |
| Q-08 | What is the realised AX1 structure mix, especially conditioned on depth? | structure class counts by band and depth; confirmation that chain_right/chain_left are absent at XL (C-08). | verified_metric |
| Q-09 | Did the scarcity family materialise its declared mix? | content class counts inside DG-S05 rows, allocator capacity warnings, unigram baseline on scarcity rows. | verified_metric |
| Q-10 | Are exposure tags complete and blanking-safe? | exposure tag histogram against the frozen vocabulary (C-03), rows per tag, any blanked exposure mass leaking into the core pool. | verified_metric after C-03 |
| Q-11 | Did determinism and plan conformance survive materialisation? | audit determinism.regenerated_rows = 8192, hash_match true, and manifest plan hash equals 697e2c1a98006e6382219676b4ba207e8b28bfb3464a52ee906db5c58ce22439 (library_version 1). | verified_metric |
| Q-12 | Is the adjudication loop real? | decision.json exists with accepted proposals, concrete config diff hash, and a round-2 plan that reflects it; strategy observed_effect updated. | verified_metric (process) |
| Q-13 | Was any expectation found unscorable (C-05), and which decisions were therefore taken on human judgement? | per-expectation scoring table in review.json with checkable/uncheckable labels and Lead action list. | verified_metric (process) |

## Disagreements and recommendations to the Lead

D-01 (content diversity, hypothesis-driven): DG-S07's anti-shortcut lever is
mechanically limited to ten atom identities (V-10). The design is defensible, but
the round-1 review should measure "atomic first-two-token shortcut accuracy split
by X atom" so we can tell a genuine generate-I effect from a ten-entry symbol
lookup. This is an audit-metric request, not a library change request now.

D-02 (capacity margin): AX1/S/a-a at 11 rows against an 11.25 guard leaves ~12
rows of total headroom over eight rounds (V-10, C-10). Recommend the Lead add an
explicit a-a round guard <= 10 and state how recovery rounds interact with it.

D-03 (XL share reporting): the library expectation "pool XL >= 0.25" is met at
41.2% (V-05, V-08), almost entirely because DG-S06 adds an XL-only 25%. That is
fine as a design, but the expectation as written cannot distinguish "DG-S06 did
its job" from "other strategies produced extra XL". Round reports should report
S06-attributable XL share separately from incidental XL share.

D-04 (dominance visibility): DG-S04 + DG-S06 = 50% of the plan (V-04). Round-1
review should report per-strategy materialisation and rejects so a defect in one
of the two dominant strategies is visible immediately rather than averaged away.

D-05 (metric dictionary): C-05 means a large fraction of the library's verifiable
expectations cannot be scored as written. Recommend the Lead freeze a metric
dictionary (names, denominators, per-round versus pool-final timing) as a SCHEMA
section 4 amendment before round-1 review; otherwise round-1 decisions will be
based on narrative judgement and the loop's own expectations remain decorative.

D-06 (spec resolution order): C-04 (mixed_overlap), C-06 (cell_weights absent
cells), C-07 (boundary sets) and C-08 (depth/structure conflict) all change what
the generator produces. Recommend the Lead adjudicate them before the generator
and verifier are declared merge-ready; this appendix intentionally records the
reads used by the independent plan derivation so a divergence is detectable.

## Review of the Lead draft (reports/GENESIS_ANALYSIS.md)

The Lead's genesis analysis was read before phase-A close and not edited (it is
Lead-owned). It labels its claims [VERIFIED] (recomputable in committed E019
records) and [HYPOTHESIS], which maps one-to-one onto this review's
verified_metric / hypothesis and onto SCHEMA section 5's required review labels;
review.json must use the SCHEMA spellings, so the mapping should be stated once
and kept consistent (A-01).

Cross-check of the draft's round-1 falsifiable expectations E1-E7 against the
independent plan derivation:

| draft expectation | independent cross-check | classification |
|---|---|---|
| E1 all 42 cells populated, AX1/S/a-a <= 100 total | Plan verification: all 42 required cells are non-empty per round; smallest is AX1/S/a-a at 11 rows (floor 8); a-a 8-round projection 88 <= 100. This is true of the plan, not yet of the corpus. | verified_metric at plan level; hypothesis at corpus level until audit |
| E2 no task family below 256 rows per content class where capacity allows | Content-class allocation is a generator-side rule and not derivable from library+config alone; the draft also does not say whether 256 is per round or pool-final (config final_class_min_per_task = 256 suggests pool-final). Cannot be confirmed at genesis. | hypothesis until materialised |
| E3 all six CONCAT relation classes >= 10% | Plan-level shares 11.62%-18.51%; disjoint thinnest at 11.62% (V-06). | verified_metric at plan level |
| E4 AX1 atomic-X >= 20-25%, a-a <= 100 | Plan-level atomic share 32.91%, a-a 88/100 (V-07, V-10). | verified_metric at plan level |
| E5 zero row duplicates and zero cross-split collisions | Contingent on the row_key formula (C-01) and on dev/diag generation being visible in the audit; plan cannot prove it. | hypothesis until audit |
| E6 best content-blind baseline <= 0.10; copy_shift on CONCAT/AX1 <= 0.15 | Baseline metric names and thresholds are not yet frozen (C-05; position_route is undefined, and the draft's copy_shift CONCAT/AX1 <= 0.15 is not among the library's verifiable expectations). | hypothesis until metric dictionary (D-05) |
| E7 byte-identical regeneration from config+library | Contingent on hash preimages (C-02) and on the plan/cell semantics (C-06, C-07); the independent plan hash 697e2c1a98006e6382219676b4ba207e8b28bfb3464a52ee906db5c58ce22439 is an early checkpoint for the plan layer only. | hypothesis until determinism job |

Post-adjudication note: after the C-10/C-08 corrections, E1's a-a projection is
72 <= 100 (not 88) and E4's atomic share is 0.3281 (not 0.3291); E5/E7 are no
longer blocked by the row_key/hash ambiguity because SCHEMA section 1.3 now
freezes the recipes (C-01/C-02). See the Post-adjudication update below.

Additional cross-checks: the draft's F4 statement that D3 AX1 was about 34%
atomic is consistent with the CE audit's 86/256 = 33.6% and with the planned
32.91% (V-07) at the time of review; the draft's length-taxonomy F1/F3 statements match the sources
re-read for this review. The draft does not yet cite the derived plan
composition or the contract gaps C-01..C-10; this appendix supplies both.

Recommendations:

- A-01: fix the label mapping ([VERIFIED] -> verified_metric, [HYPOTHESIS] ->
  hypothesis) in RESEARCH_LOG.md or the review interface, so review.json does
  not mix spellings.
- A-02: align the draft's E6 thresholds with the library's verifiable
  expectations through the metric dictionary (C-05, D-05); otherwise round-1
  review has two unreconciled acceptance scales.
- A-03: the draft's E1/E3/E4 can already be pre-scored against the derived plan
  (this appendix); the round-1 review should report plan-score and
  corpus-score separately so a plan that is right but materialises badly is not
  confused with a wrong design.

## Post-adjudication update (Lead corrections, 2026-12-12)

After the phase-A review was reported, the Lead adjudicated the contract gaps in
research/CONTRACT_RESOLUTION_ROUND1.md and froze metric names in
research/METRIC_DICTIONARY.md. The review record above is preserved unchanged as
the history of the genesis review; this section records the post-adjudication
state that round 1 must use.

Resolutions applied (summary): C-01/C-02 were already fixed before this appendix
and are frozen in SCHEMA section 1.3; C-03 exposure vocabulary frozen
(template.collision removed); C-04 mixed_overlap is a defect-only computed
diagnostic; C-05 metric dictionary frozen and library expectations rewritten to
dictionary names; C-06 a cell absent from a present cell_weights map weighs 0;
C-07 boundary sets defined; C-08 depth_max raised to 12; C-09
alphabet_size_range is per operand (DG-S05's CONCAT/disjoint exclusion is now
by design, not impossibility); C-10 AX1/S/a-a <= 10 rows/round with recovery
exclusion and DG-S03 a-a weight 8 -> 1; C-11 observation cap tightened to 58.
D-01..D-06 accepted as recorded in the resolution document.

Re-derived round-1 plan (reviewer-side, corrected library_version 1):

| quantity | before adjudication | after adjudication |
|---|---:|---:|
| AX1/S/a-a | 11 | 9 |
| AX1/S/a-c | 663 | 663 |
| AX1/L/c-a | 109 | 109 |
| AX1/L/c-c | 108 | 109 |
| AX1/XL/c-a | 346 | 347 |
| AX1/XL/c-c | 345 | 345 |
| AX1 atomic rows / share | 674 / 0.3291 | 672 / 0.3281 |
| AX1/S/a-a 8-round projection | 88 / 100 (88%) | 72 / 100 (72%) |
| every other cell | unchanged | unchanged |

The Lead's expected changes (AX1/S/a-a 9, AX1/XL/c-a 347, c-c 345, AX1/L/c-a 109,
c-c 109, all else unchanged) were reproduced exactly by the independent
derivation. AX1/S/a-a now also passes the adjudicated 10-row round cap
(9 <= 10) and is explicitly excluded from recovery rounds, so the C-10 concern
(formerly D-02) is closed by rule.

Updated readings of earlier findings: V-03 still passes (a-a 9 <= 11.25);
V-07 becomes 672/2048 = 0.3281; V-10's content-reuse pressure is unchanged in
kind (X still drawn from 10 atoms), but a-a now projects 72/100 (72% fill) and
the 80-row total cap. C-01..C-11 are closed by the resolution document.

Plan hashes for round 1 under the corrected library (both from
node research/tools/plan_audit_genesis.mjs):

- plan_identity_sha256 =
  8d1255d3f6aaa3d593d545c8435daddf2d0f08da19e7e225faf6f9c6b6d41f84
  FROZEN recipe (Lead decision): sha256Hex(canonicalJson({round, tasks:{task:{
  count, strategy_rows, cell_rows}}})) where canonicalJson is src/util.mjs
  canonicalJson (compact JSON, object keys sorted lexicographically at every
  level, arrays in order, no whitespace). This is the value the pipeline's
  plan.mjs produces (pipeline identity object sorted-canonical hash 8d1255d3...
  was independently confirmed equal by the Lead). The earlier reviewer value
  7f323b9e... used insertion-order JSON.stringify and is superseded; the earlier
  pre-adjudication value 697e2c1a... in research/CONTRACT_RESOLUTION_ROUND1.md
  is likewise superseded by this plan content.
- canonical_plan_sha256 =
  4c677d4eb233524bf4091f1fd51f693d30d469af2d58657f26496f69378aaf14
  (full plan object including capacity/round-cap warning records, insertion-order
  JSON; informational and implementation-specific only).

Cards were rebuilt from the corrected library (library text changed: expectation
names now follow the metric dictionary, limitations updated, depth_max 12,
DG-S03 a-a weight 1, DG-S04 design_motivation reworded to the frozen C-07
per-band boundary sets - the last edit changed only DG-S04's card hash to
1df67eaa...). Current card sha256 values and the current validator digest are
recorded in the research/PHASE_A_SELFTEST.md addendum.

## Determinism and commands

Phase-A artifacts were produced with these deterministic commands (Windows,
pwsh, Node 24, no dependencies):

- node research/tools/plan_audit_genesis.mjs
- node research/tools/build_cards.mjs
- node research/tools/validate_phase_a.mjs

Recorded observables at phase-A close (pre-adjudication values preserved in
research/PHASE_A_SELFTEST.md; post-adjudication values below):

- plan_identity_sha256 (round-1 plan content, corrected library; FROZEN recipe
  sha256Hex(src/util.mjs canonicalJson({round,tasks}))):
  8d1255d3f6aaa3d593d545c8435daddf2d0f08da19e7e225faf6f9c6b6d41f84
- canonical_plan_sha256 (full plan object, insertion-order JSON, informational):
  4c677d4eb233524bf4091f1fd51f693d30d469af2d58657f26496f69378aaf14
- Generated card sha256 after the corrected-library rebuild: DG-S01
  9d1c8d18eeb1eec08ce85eba7662e30ca2c6650cb9271f4932adb7eda072610a, DG-S02
  a441351d971c51cc92f89781876fd506ee5a0004864acbc21713afe541005c12, DG-S03
  2e697db8f034b3d63f434e93d49629cd269ab595e82323f57efe330189386038, DG-S04
  1df67eaa1aa8d7cdbcb82c85118382e33cee88a2fc4bbc5c111d3653bb626646, DG-S05
  1cff0631ee917d9cf41f76a5fbaf3c133e20007bdedc02bcd2adecc4f7cf5df8, DG-S06
  59eeedb345c12ca0aca4790c34b5b8f2d093b461d4b22faad926a6187ead53b7, DG-S07
  d22d730fd0ff2434683f957fa4980711f5500f223577281491ee1479fc4f836f.
- build_cards.mjs --check after the rebuild: 7 "OK" lines, exit 0, zero drift.
- validate_phase_a.mjs: PASS (all library/plan/card/appendix checks green); two
  consecutive identical invocations produced byte-identical stdout, proving that
  the plan derivation and card builder are deterministic. The exact digest of
  that output covers this appendix file and is therefore captured in the
  research/PHASE_A_SELFTEST.md addendum rather than embedded here, because a file
  cannot describe its own final digest without changing it.

## Non-claims

- This appendix is an AI review record, not a certificate of learning value,
  capability, emergence or parameter scaling. No claim that the planned corpus
  improves any model's capability is made or implied.
- Plan-level numbers are arithmetic on the genesis files. They do not establish
  that the generator will materialise them, that the verifier will accept them,
  or that the audit will reproduce the projections.
- The protocol is a declared compatible reconstruction of the external D3
  condition, not a bit-exact reproduction. No token-ID or checkpoint
  compatibility is claimed.
- Dev/diag panels are public correlated diagnostics, not independent
  confirmation sets; the genesis package defines no sealed final test.
- Historical B-phase panels cited above are single-seed public diagnostics, not
  E019 H1 results; any behavioural association in this appendix is labelled
  hypothesis.
- The strategy cards under strategies/cards/ are reviewer drafts consistent with
  library_version 1; the Lead owns the library and its commits.
- No contract file, library record, config, source module or data file outside
  research/ and strategies/cards/ was modified by this review.
