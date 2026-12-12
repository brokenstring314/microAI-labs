# Contract resolution for round 1 (Lead adjudication, 2026-12-12)

Response to research/GENESIS_APPENDIX.md contract gaps C-01..C-11 and
recommendations D-01..D-06. These are binding Lead decisions recorded before the
first generation; implementation must follow them. Where a gap was already fixed
before the appendix was written, the resolution says so and points at the
canonical text.

| Gap | Decision | Where it now lives |
|---|---|---|
| C-01 row_key | FROZEN, already fixed: task + U+001E + joinTokens(observation.tokens) + U+001E + joinTokens(teacher.tokens); joinTokens = U+001F. One recipe only; the verifier rejects any other. | SCHEMA.md sections 1.3 and 7; src/util.mjs rowKey |
| C-02 hash preimages | FROZEN, already fixed: input_sha256 = sha256(U+001F-join(observation.tokens)); target_sha256 = sha256(U+001F-join(teacher.tokens)); row_sha256 = sha256(canonicalJson(row without hashes)). | SCHEMA.md section 1.3; src/util.mjs inputSha256/targetSha256/rowSha256 |
| C-03 exposure vocabulary | FROZEN to the protocol.mjs/SCHEMA 1.2 ordered set: role tags, band tags, AX1 route tags, content.x/content.y tags, AX1 shape tags. PROTOCOL section 7 examples were corrected; template.collision is REMOVED (it fires on every compound AX1 formula and is not discriminating). Blanking uses held_out_tags from this vocabulary plus held_out_features for feature-derived selectors. | SCHEMA.md 1.2; PROTOCOL.md section 7; config/blanking/* |
| C-04 mixed_overlap | mixed_overlap is a legitimate computed diagnostic value only. It is NOT a cell and must never appear in a relation cell's realised rows. The generator constructs each CONCAT relation by construction; the audit reports mixed_overlap row count and flags any nonzero count in the core pool as a defect. | SCHEMA.md 1.2; audit defect check |
| C-05 unscorable expectations | FROZEN metric dictionary added: research/METRIC_DICTIONARY.md. Library verifiable_expectations were rewritten to dictionary names (verified metrics the packet/audit actually computes). Position-route baseline is dropped; first_match/unigram/copy_shift are the scored baselines. Expectations remain hypotheses about learning value even when the metric is verified: the metric only checks materialisation. | research/METRIC_DICTIONARY.md; strategies/library.json expectations |
| C-06 cell_weights | Present map = only listed cells nonzero; absent cells weigh 0. Omitted map entirely = equal over all task cells. Coverage floors are still enforced across strategies combined; a strategy that targets a subset cannot starve a cell that another strategy covers. | strategies/SCHEMA.md 2.1 |
| C-07 boundary sets | Sequence boundary values per band = {min, min+1, max-1, max} deduplicated. Formula node-count boundary = {bandNodeMin, bandNodeMin+1, bandNodeMax-1, bandNodeMax} with node bands S 1-3, M 4-5, L 6-8, XL 9-12. boundary_share is TOTAL mass on all boundary values (distributed evenly across them); the remainder is distributed evenly across non-boundary values in the band. | strategies/SCHEMA.md 2.2 |
| C-08 depth_max | depth_max raised to 12 (the protocol node cap implies depth <= 12) for all formula strategies, so chain_right/chain_left remain constructible at XL node counts. Any residual distribution effect must be reported by the structure-mix audit, not silently accepted. | strategies/SCHEMA.md 2.2; library depth_max 12 |
| C-09 alphabet scope | alphabet_size_range is PER OPERAND: each operand is built over a pool of that many symbols (X and Y may use different pools when the relation requires it). DG-S05 still EXCLUDES CONCAT disjoint by design (not because it is impossible), so the scarcity family stays focused on repetition/period structure. | strategies/SCHEMA.md 2.2; library DG-S05 note |
| C-10 a-a capacity margin | New rule: AX1/S/a-a must receive <= 10 rows per planned round AND recovery rounds may not add a-a rows (config.recovery_rounds_cell_excludes includes it), so total a-a <= 80 of the 100-row capacity (fill <= 0.80), leaving 20 rows of head room. Library allocations were reduced accordingly (DG-S03 a-a weight 8 -> 1; DG-S07 a-a stays 1 of 60). | config/growth.config.json; strategies/library.json; strategies/SCHEMA.md |
| C-11 observation cap drift | PROTOCOL section 5 arithmetic bounds are binding: AX1 observation <= 58 tokens, single-operand <= 27, CONCAT <= 53. CAPS.maxObservationTokens in code is tightened to 58 (global loose cap; per-task arithmetic bounds remain binding). Target cap stays the documented 80-token generation cap, while exact protocol targets are bounded by construction. | PROTOCOL.md 5; src/protocol.mjs CAPS |

## Responses to D-01..D-06

- D-01: accepted. The round-1 packet adds an atomic-row diagnostic: first-two-token
  shortcut positivity by X atom (reported as a verified metric when the
  first_match baseline exists); this is an audit-reporting request, not a
  library change.
- D-02: accepted as C-10 (explicit a-a round cap and recovery exclusion).
- D-03: accepted. Round reports must report DG-S06-attributable XL rows separately
  from incidental XL rows; metric: pool.strategy_band_share.DG-S06.XL.
- D-04: accepted. Packet/round report includes per-strategy materialisation and
  per-strategy reject attribution.
- D-05: accepted as C-05 (metric dictionary frozen).
- D-06: C-04, C-06, C-07, C-08, C-10 resolved above; the generator must implement
  these readings before merge.

## Residual contract risks accepted

- AX1/S/a-a content occupancy remains constrained (<=80 rows total, mostly 10
  distinct atoms); the audit must report occupancy.
- DG-S04 + DG-S06 still supply 50% of the pool; per-strategy attribution is
  mandatory in the packet so a defect is visible.
- The independent plan derivations (reviewer-side plan_lib vs pipeline plan.mjs)
  must agree on round 1; a plan-hash difference is a contract bug, not noise
  (the reviewer-side canonical plan sha for library v1 round 1 was
  697e2c1a98006e6382219676b4ba207e8b28bfb3464a52ee906db5c58ce22439).

## Round-1 packet adjudication addendum (2026-12-12, post-packet)

Verified on the round-1 packet (packet_sha256 903c7364dc36776358bdacc662e7ccac821dd1b0038c0ff042940f82015aa158,
data/candidates/round-01.audit.json, data/candidates/round-01.verification.json):

- 9,421 candidates, independent verifier 9,421/9,421 pass, audit pass; 42/42 cells
  populated; projected accepted 8,192 with exact per-strategy quotas (no shortfall).
- C-07 AMENDED: boundary_emphasis uses band EDGES {min,max} only. The original
  4-value set {min,min+1,max-1,max} covered most interior lengths in S/M bands, so
  pool.boundary_row_share was 0.69 and could not distinguish the DG-S04 lever from
  ordinary coverage. DG-S04 boundary_share lowered 0.7 -> 0.5 for round 2.
- Round-2 evolution (decision.json after the packet review): DG-S02 mutated to
  rebalance CONCAT relations (disjoint up, equal down); DG-S04 mutated to edge
  emphasis; DG-S06 share lowered 1 -> 0.3 so XL mass drops from 41.2% toward
  ~32%; new DG-S08 periodic-dominant core added (COPY/REPEAT, periodic-heavy)
  to stress counting/period structure. All changes are library_version 2 and are
  recorded in STRATEGY_EVOLUTION.md.
- CONCAT x length 1 is absent from the accepted preview and is structurally
  impossible for contained_xy/contained_yx and rare otherwise; this is disclosed,
  not an empty cell. AX1/S/a-a stayed at 9-10 rows/round (capacity guard 10).
- Deferred due to the research owner's instruction: GitHub push. All work stays
  on the local branch research/e019-data-growth with staged local commits.
