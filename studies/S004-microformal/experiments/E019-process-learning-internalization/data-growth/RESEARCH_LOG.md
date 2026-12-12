# Research log — AI data growth for E019

Chronological narrative of the AI decisions in this campaign. This is a research
record, not a claim of results: data reviews are hypotheses, audits are
measurements about the data, and learning value remains untested until training.

## 2026-12-12 — context recovery and genesis design

- Recovered the E019 research context from committed records: DESIGN, B-phase
  handoff, research decisions, and the frozen diagnostics for D5/D6/D7.1,
  B100, C/E, G and H/I. The D3 corpus (1,024 rows, SHA256 0c47c94d...) and its
  generator are external archives and are not in Git, so a reconstruction
  protocol was registered instead of an unverifiable claim of reproduction.
- Extracted the failure taxonomy F1-F7 (fixed-depth termination, address/template
  reuse, length-threshold learning, atomic-AX1 failure, fit-vs-structure split,
  1,024-row scale, optimization confounds) and turned it into data-side
  diagnoses D1-D7 (reports/GENESIS_ANALYSIS.md). Each diagnosis is labelled
  hypothesis; the motivating measurements are labelled verified.
- Designed the E019-DG-1 compatibility protocol (PROTOCOL.md), data schema
  (SCHEMA.md), growth system (SYSTEM_DESIGN.md), build contract and the genesis
  strategy library v1 (7 strategies) with declared cell grids, capacities,
  falsifiable expectations and non-claims.
- Decision: build the generator in Node with a separate Python independent
  verifier (different implementation/language) to keep correctness verification
  independent of data construction; AI review works on bounded packets only.
- No training, no dependence on sealed test material, no modification of
  historical E019 assets.

## 2026-12-12 — build phase (engine construction)

(Records appended as modules land and are integration-tested.)

## Growth rounds (8 rounds x 8,192 = 65,536 accepted rows)

### Round 1 (library v1 -> v2)
- Packet: 9,421 candidates, 9,421/9,421 independent-verifier pass, 8,192 projected.
- Review (accept_with_changes): CONCAT first_match 0.404 (unmet), XL 41.2% (above
  genesis intent), boundary_row_share 0.694 (non-discriminative), all 42 cells
  populated, 0 duplicates.
- Adjudication DP-1..DP-4: DG-S02 disjoint 1.0->1.8 / equal 1.0->0.6; DG-S06
  share 1->0.3; DG-S04 -> edge_emphasis 0.5; new DG-S08 periodic core; DG-S07
  AX1 share ->0.9 (capacity correction).
- Result: 8,192 rows accepted (shard sha 67454e7b...).

### Round 2 (library v2 -> v3)
- Pre-generation capacity repair: AX1 node2 formulas (100 distinct corpus-wide)
  exhausted; band-S compound AX1 restricted to node3, S c-a/c-c reduced, DG-S04
  excludes them. Disclosed as a structural exception.
- Packet: 8,192 projected; XL 41.2%->28.5%, M/L 17%->22%, disjoint 11.6%->17.2%,
  periodic COPY 26.2%->34.4%, atomic 40.3% (overshoot).
- Review (accept_with_changes): DP-5 accepted as implementable DG-S09
  relation-diversity CONCAT core (contrast-pair mode unavailable); DG-S07 share
  0.9->0.75 to pull atomic back.
- Result: 8,192 rows accepted (sha 88dea934...), library v3.

### Rounds 3-8 (library v3 frozen)
- Round 3 review: accept; equal 11.3%, disjoint 17.5%, first_match CONCAT 0.346,
  atomic 37.4%; composition stable, no library change.
- Rounds 4-8: accept each round unchanged; pool 8,192 -> 16,384 -> 24,576 ->
  32,768 -> 40,960 -> 49,152 -> 57,344 -> 65,536; each round 9,421/9,421 verified,
  0 duplicates, 0 plan-fidelity deviations.
- Final pool: 42/42 cells, min cell 67 (AX1/S/a-a), XL 30.1%, CONCAT relations
  12.2-18.5% each, AX1 atomic 37.2%, mixed_overlap 0; full independent
  verification 65,536/65,536; determinism 8/8 rounds byte-identical.

## Finalization (2026-12-12)
- data/pool/train-65536.jsonl.gz (sha256 504620dd...) assembled in round order.
- Final independent verification: 65,536/65,536 pass.
- Final audit: pass (0 errors, 0 warnings, 6 informational: a-a occupancy,
  cross-split content-key overlap, skeleton overlap, bounded near-duplicate scan,
  extension-row parse classification).
- Dev/diag panels materialised: dev 512, length-ood 180, structure-ood 360,
  shape-control 600, template-collision 360.
- Export views: inference-only (id+observation) and supervision (observation+
  teacher+features); full canonical pool is the frozen shard.
- Push to GitHub deferred by the owner; all records committed locally.
