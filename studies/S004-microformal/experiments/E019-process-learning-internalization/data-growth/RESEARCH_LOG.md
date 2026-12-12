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

## Growth rounds

(Per-round entries appended at adjudication: what the reviewer found, what the
Lead changed, what the plan/audit showed, and what remains unverified.)
