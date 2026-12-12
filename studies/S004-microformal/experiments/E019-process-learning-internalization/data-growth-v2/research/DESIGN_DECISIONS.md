# DG-2 design decision record (AI-authored, engineering QA)

Scope: why DG-2 changes what it changes, and what is evidence vs hypothesis.
This is a design record, not a capability claim. It differs from DG-1's per-round
AI review/strategy-evolution chain on purpose (see DD-9).

## DD-1 — Build a separate protocol/corpus instead of patching DG-1

- Decision: new protocol id `E019-DG-2`, new directory `data-growth-v2/`, DG-1
  frozen and untouched.
- Rationale: DG-1 was independently accepted as a sound but design-limited
  corpus; keeping it frozen gives a controlled comparison condition and protects
  historical evidence.
- Classification: design decision (verified: DG-1 files unchanged; DG-2 has its
  own manifests/state).
- Rejected: regenerating DG-1 in place (destroys the first condition), adding
  extra rows to DG-1 (mixes designs).

## DD-2 — Restore the computation templates

- Decision: marker + template for all tasks (`x`, `xx`, `xyx`, `IxIyx`); AX1
  layout unchanged; provide a pure adapter for DG-1 rows.
- Evidence used: original templates recovered from saved D-D6 code by the
  independent reviewer; E5 documented the AX1 layout; E2/E3 document CONCAT XYX
  and REPEAT XX semantics. Exact COPY/REPEAT/CONCAT layouts are still inferred
  (documented in PROTOCOL-V2 section 1).
- Classification: verified contract + a hypothesis that templates will matter to
  a model. The hypothesis is untested here.
- Rejected: guessing a full original encoding (token ids/padding unrecoverable).

## DD-3 — One shared formula-operand curriculum across all tasks

- Decision: formula operands (content+`I`) in COPY/REPEAT/CONCAT, 40% of non-AX1
  rows; same six structure families as AX1.
- Rationale: the independent review found 0 I-operand rows outside AX1, so the
  corpus could not reproduce D-D5/D-D6 cross-role material.
- Classification: design change (verified counts: 6,560 / 6,560 / 6,528
  I-containing rows). Learning effect is a hypothesis.
- Rejected: restricting `I` to AX1 (status quo of DG-1); adding a fifth task
  (out of scope for this iteration).

## DD-4 — Deliberate operand reuse with row-level uniqueness

- Decision: row uniqueness = `row_key`; operand instances may repeat with
  different Y/task/template. Basic instances are enumerated and cycled; deep
  instances are deterministic hash-derived.
- Rationale: the DG-1 collapse came from enforcing operand-level uniqueness: only
  100 length-3 formulas exist. Reuse is the direct fix ("operand repetition is
  not row repetition", reviewer's phrasing).
- Classification: verified metric (distinct X ids 43,330, rows 65,536, reuse
  ratio 1.51; alpha families 41,124).
- Consequence handled: COPY/REPEAT rows have no Y, so their X must be unique;
  the S-band single-family quota is capped at 100 per task and deep anchors run
  out after ~3 rounds. Documented; does not violate row uniqueness.

## DD-5 — Anchor population for cross-task sharing

- Decision: 1,630 declaration anchors, cycled in all tasks; CONCAT's six relation
  cells of a band use offsets so their union covers the pool.
- Classification: verified metric (1,630/1,630 anchors present in all four tasks).
  Whether the sharing transfers is a hypothesis; the `no-cross-task-sharing`
  variant is the control.
- Rejected: hash-random sharing only (would not guarantee coverage); sharing all
  operands everywhere (would remove the sequence curriculum and over-couple tasks).

## DD-6 — Structure quotas and AX1 band mix

- Decision: S-band structure mix atom 25% / single 30% / left 22.5% / right 22.5%;
  M/L/XL split equally across left/right/balanced/mixed, with XL restricted to
  left/right/mixed because a perfectly balanced formula needs 4 or 8 atoms
  (lengths 7 or 15) and no XL formula length is 16-23. Result: AX1 S 37.5%.
- Classification: verified counts (atom 1,536; single 1,840; left/right 4,232;
  balanced 1,696; mixed 2,848). The band-mix trade-off is declared, not claimed
  as better.
- Rejected: forcing a perfectly balanced structure class at XL (impossible);
  keeping DG-1's band mix with the same basic-structure floors (would require
  >16,384 AX1 rows).

## DD-7 — Transfer/blanking variants as separate corpora

- Decision: four 16,384-row variants: no-cross-task-formula, ax1-no-right-nesting,
  ax1-withhold-single, no-cross-task-sharing.
- Classification: verified conditions (AX1 right 0, AX1 single 0, non-AX1 formula
  0, sharing reduced); effects untested.
- Rejected: mixing variants into one pool (destroys the controlled contrast).

## DD-8 — Verification independence

- Decision: the correctness authority is a Python verifier written from the specs
  by a separate author context; the JS audit is a second implementation that also
  measures distributions; a fresh reviewer is asked to spot-check the frozen
  corpus independently.
- Classification: process decision; evidence is the verifier's 65,536/65,536 pass
  and the reviewer's report (`../review/INDEPENDENT_AUDIT.md`).
- Note: the DG-1 incident where AI-review teammates stalled is recorded in
  `../../RESEARCH_LOG.md`; DG-2 therefore uses one frozen design point and
  independent verification rather than a long AI review chain.

## DD-9 — Single frozen design point (no per-round strategy evolution)

- Decision: one design, 8 deterministic generation rounds; no mid-corpus
  reweighting; no strategy-library evolution.
- Rationale: DG-1 changed the strategy library at rounds 1-2, which confounds a
  data-design comparison. DG-2 is meant to be comparable as a condition.
- Classification: design decision. Per-round reports are growth metrics only.
- Rejected: a DG-1-style 8-round AI review packet pipeline for this iteration
  (it would introduce a second variable and was not requested for DG-2).

## DD-10 — Config annotation after freeze (disclosed)

- Decision: after the corpus was frozen, `config/design-v2.json` was annotated
  with the cell count (47) and final audit floors. No generation-relevant field
  changed.
- Evidence: `data/manifests/reproduce-check.json` regenerates 65,536 rows from
  the annotated config with byte-identical row stream (match).
- Classification: process note; build-time config hash remains recorded in
  `state/growth-state.json`.


## DD-11 — Duplicate row ids: found by the independent reviewer, fixed

- Decision: after the independent reviewer's spot-check found duplicate row ids
  (per-cell id counter; 4,096 distinct ids for 65,536 rows), change the generator
  to a corpus-global id counter, add a duplicate-id check to the audit, and
  fully regenerate the corpus (ids and row hashes change; row content unchanged).
- Classification: verified defect and fix (before: 61,440 duplicate-id rows,
  max multiplicity 47; after: 65,536 distinct ids, 0 duplicates). The earlier
  build is preserved in git history.
- Process: the defect was caught because the review was independent of the
  generator and the Lead's audit; the audit was missing the check, so it was
  added.
