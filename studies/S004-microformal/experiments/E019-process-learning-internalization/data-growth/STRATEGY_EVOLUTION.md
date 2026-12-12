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

## Pending changes

(Reviewers propose, Lead adjudicates; entries appended per adjudicated round.)
