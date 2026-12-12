# Strategy evolution log

Every accepted change to strategies/library.json is recorded here, with the
library version, the round it was applied for, the evidence, and the decision.
The library itself is the machine-readable state; this file is the human record.

## Version 1 — genesis (applied before round 1, 2026-12-12)

- Author: Lead AI data researcher (genesis), recorded in reports/GENESIS_ANALYSIS.md.
- Evidence base: historical E019 B-phase failure taxonomy F1-F7 and the
  data-side diagnoses D1-D7 (see GENESIS_ANALYSIS.md sections 1-2).
- Strategies introduced: DG-S01 balanced core, DG-S02 CONCAT relation factorial,
  DG-S03 AX1 shape factorial, DG-S04 boundary lengths, DG-S05 symbol scarcity,
  DG-S06 XL density control, DG-S07 AX1 atomic mass.
- Design hypotheses and falsifiable expectations: GENESIS_ANALYSIS.md section 4
  and strategies/library.json verifiable_expectations.
- Known limitations accepted at genesis: AX1/S/a-a capacity 100 total rows;
  uniform-class sequence capacity small; reconstructed protocol not bit-exact D3;
  per-task mass fixed at 2048/round so task-mass variation is a future experiment.
- No proposals rejected at genesis (first library version).

## Version 2 — adjudicated after round 1 (applied for round 2)

- Review evidence: research/round-01/review.json, proposals.json
  (packet 989771e5..., verifier 9421/9421).
- DP-1: DG-S02 CONCAT relation rebalance — disjoint 1.0->1.8, equal 1.0->0.6
  (first_match CONCAT was 0.404; disjoint was the thinnest relation at 11.6%).
- DP-2: DG-S06 XL-only share 1->0.3 (XL was 41.2%, above genesis intent).
- DP-3: DG-S04 boundary_emphasis(0.7) -> edge_emphasis(0.5) after the round-1
  audit showed boundary_row_share 0.694 was non-discriminative.
- DP-3 (new strategy): DG-S08 periodic-dominant core, COPY/REPEAT, periodic .55.
- DP-4: DG-S07 AX1 share 1->0.9, then corrected to 0.9 after the round-2 plan
  preview showed a-a would exceed the 10/round cap; plan regenerated.
- Capacity repair (documented in library history): AX1 band-S compound formulas
  restricted to node3, S c-a/c-c reduced, DG-S04 excludes them.

## Version 3 — adjudicated after round 2 (applied for rounds 3-8)

- Review evidence: research/round-02/review.json (packet 70db2283...).
- DP-5 accepted in implementable form: DG-S09 relation-diversity CONCAT core
  (equal 0.3, contained/overlap/disjoint 1.2 per band). The matched
  contrast-pair design was dropped because the generator has no pair mode; the
  hypothesis is recorded as unresolved, not claimed.
- DG-S07 AX1 share 0.9 -> 0.75 (atomic share had overshot to 40.3%).
- DG-S05 unchanged (expectation met): explicit no-change decision.
- Rounds 3-8: no further library change. The design point is frozen so the
  remaining corpus accumulates at stable composition for later training
  attribution.

## Version 2 — applied for round 2 (adjudicated after round 1)

- Decision: Accept round 1 (verified 9421/9421, plan-conformant, no duplicates) and apply the four review proposals for round 2: rebalance CONCAT toward disjoint, reduce XL-only mass, move DG-S04 to edge emphasis, add periodic-dominant DG-S08, and modestly raise AX1 atomic mass. All changes are library_version 2 and capacity-checked against the round-1 audit (a-a <=10/round, no mixed_overlap rows).
- Accepted proposals: DP-1, DP-2, DP-3, DP-4
- Rejected proposals: none
- Strategy updates: DG-S02, DG-S06, DG-S04, DG-S07
- New strategies: DG-S08
- Retired: none
- Library diff sha256: c74d1fb4c5d476501eae1224f7c0bebc10d066382699ca699ba4d96bada061cf
- Evidence: research/round-01/packet.json (sha256 989771e5...), review.json/findings R1-F1..R1-F9, audit pass, verifier 9421/9421.

## Version 3 — applied for round 3 (adjudicated after round 2)

- Decision: Accept round 2 (9421/9421 verified, plan-conformant, XL 41.2%->28.5%, CONCAT disjoint 11.6%->17.2%, periodic 34.4%). Apply DP-5 as an implementable relation-diversity CONCAT core (the contrast-pair design was dropped because the generator has no pair mode) and pull DG-S07 AX1 share down so atomic share returns to ~35%. Record the pre-generation capacity repair for AX1 node2 formulas (node2 has only 100 distinct formulas corpus-wide) that was necessary to make library v2 generable; it is documented in library history and must carry into the final audit.
- Accepted proposals: DP-5
- Rejected proposals: none
- Strategy updates: DG-S07
- New strategies: DG-S09
- Retired: none
- Library diff sha256: 3c0f135139e27043c7d7e3bca4cdf663436645baed93709d56dda6b69cfa2a55
- Evidence: research/round-02/packet.json sha256 70db2283..., review R2-F1..R2-F8, verifier 9421/9421, audit round-2.
