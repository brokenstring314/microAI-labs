# Phase A selftest transcript (genesis analysis + strategy cards)

Owner: research-reviewer. Date: 2026-12-12. Working directory:
microAI-labs/studies/S004-microformal/experiments/E019-process-learning-internalization/data-growth
Environment: Windows, PowerShell 7, Node v24.13.1, no external packages, no network.

Claim under test: phase A of task-5 is complete and deterministic - seven
human-readable strategy cards consistent with strategies/library.json
(library_version 1), one independent genesis review appendix, and reviewer-side
tools whose outputs are reproducible byte-for-byte.

Command 1 - independent plan audit:

    node research/tools/plan_audit_genesis.mjs

Observed (exit 0), key lines:

    E019-DG-1 genesis plan audit (reviewer-side, independent of src/gen/plan.mjs)
    library_version: 1   protocol: E019-DG-1   round: 1
    algorithm: review-plan-derivation-1.0.0

    == per-task strategy rows ==
    COPY (count 2048): DG-S01=512, DG-S04=512, DG-S05=512, DG-S06=512
    REPEAT (count 2048): DG-S01=512, DG-S04=512, DG-S05=512, DG-S06=512
    CONCAT (count 2048): DG-S02=512, DG-S04=512, DG-S05=512, DG-S06=512
    AX1 (count 2048): DG-S03=512, DG-S04=512, DG-S06=512, DG-S07=512

    42 required cells, all non-empty; smallest planned cell AX1/S/a-a = 11 rows
    (coverage floor 8); zero coverage/capacity/allocation warnings; AX1/S/a-a
    request 11 against the 11.25 per-round closed-form capacity guard.

    Plan/projection summary:
      per_round_pool_rows 8192, projected_pool_rows 65536
      band_share S 0.2515 M 0.1699 L 0.1667 XL 0.4119
      CONCAT relation shares equal .1675 contained_xy .1851 contained_yx .1836
        overlap_prefix .1738 overlap_suffix .1738 disjoint .1162
      AX1 atomic share 0.3291 (674/2048); a-a 8-round projection 88/100

    canonical_plan_sha256: 697e2c1a98006e6382219676b4ba207e8b28bfb3464a52ee906db5c58ce22439
    canonical_summary_sha256: 4231e29e4f26879e47fc977d07b92c720de7a54d76232fb2872cd55093d48d86

Command 2 - build cards, then verify zero drift:

    node research/tools/build_cards.mjs
    node research/tools/build_cards.mjs --check

Observed (both exit 0). Build run:

    WROTE DG-S01 96343688e6e03d79ecc7e6115fc72c9816e438a0b62118f39ee5466823d5566e
    WROTE DG-S02 575796a2feb29f7c4ee120cc46858865cc8146c8befbff0a3ebecf20d9390da0
    WROTE DG-S03 7ccec38c916f57ff0370f49c9272406c530551933e909f4c1de1ea0435adbf9e
    WROTE DG-S04 aec22e6b016f3ce5e1b34a403188eafdafb59584e2a27c837fc45b666c30cde6
    WROTE DG-S05 ba331cf704afe6b2b94f624b7a9fa016131c1362a1d2a955c4056f317bb14ca3
    WROTE DG-S06 c664053bf66f28a43b4dcc7ef01a314fdc327204494e69af02c533d65702e534
    WROTE DG-S07 ad2a42dc99a1b1028b5ad04e1ee00d60977f1253f9cf00c721f1ae5af25fb99c

Check run: seven "OK <id> <sha256>" lines with the same hashes, exit 0.

Command 3 - phase-A acceptance validator (twice, same output):

    node research/tools/validate_phase_a.mjs > run1.json
    node research/tools/validate_phase_a.mjs > run2.json

Observed: both exit 0. Captured stdout files were byte-identical
(SHA256 15fbe10f748c92fdd0097d5cfb3ee884fd4e6b1ca2500f7ff5a83503bda718c1 for
both). Validator verdict:

    "passed": true, "failures": []

Checks all green (17 checks): library.records.schema, library.version,
library.protocol, library.task.coverage, plan.deterministic, plan.quotas,
plan.pool.rows, plan.coverage.floor, plan.capacity.guard, plan.allocation,
plan.min.cell, plan.ax1.a-a.capacity.margin, cards.deterministic,
cards.cover.library, cards.content, cards.disk.bytes.match.builder,
appendix.exists.and.labelled.

Determinism evidence chain:

- validate_phase_a.mjs re-derives the plan twice and compares canonical JSON;
  it also runs buildCards() twice and compares card objects, then compares the
  builder output against the on-disk card bytes. A non-deterministic reader or
  builder makes the validator fail.
- The two validator invocations produced byte-identical stdout.
- plan_audit_genesis.mjs was also run twice during development and produced
  identical canonical hashes (697e2c1a...); it contains no clock, randomness or
  environment-dependent branch.
- The validator stdout digest covers research/GENESIS_APPENDIX.md; any later
  edit of that appendix (or a library bump) changes the digest, so rerun both
  commands after any content change.

Scope caveat: the validator proves the reviewer-side analysis and card
consistency. It cannot prove generator/verifier/audit correctness - those
modules did not exist in the working tree at phase-A close. The plan hash is the
reviewer's independent derivation from strategies/SCHEMA.md section 2.1; the
future src/gen/plan.mjs must reproduce it or the divergence is a contract bug
(see GENESIS_APPENDIX C-06/C-07 and risk R-08).

The three captured *.out scratch files from this transcript were removed after
recording; the commands above reproduce them exactly under the same library
state.

## Addendum (2026-12-12, corrected library after Lead adjudication)

Context: after phase A was accepted, the Lead corrected the genesis package per
research/CONTRACT_RESOLUTION_ROUND1.md (C-01..C-11, D-01..D-06) and froze metric
names in research/METRIC_DICTIONARY.md. Library edits relevant to the plan:
DG-S03 AX1/S/a-a weight 8 -> 1 (total AX1 weights 1,988 -> 1,981); depth_max
8 -> 12 for the formula strategies; expectations rewritten to metric-dictionary
names; DG-S05 limitation reworded (per-operand alphabet, C-09); DG-S04
design_motivation reworded by the Lead to reference the frozen C-07 per-band
boundary sets. library_version stays 1 (pre-round-1 correction). Config gained
coverage.cell_round_caps {"AX1/S/a-a": 10} and recovery_rounds_cell_excludes
["AX1/S/a-a"]. Reviewer tools were updated: plan_lib now checks the adjudicated
per-round cell caps and uses the frozen sorted-canonicalJson identity recipe;
plan_audit_genesis prints them and reports two plan hashes (the frozen content
identity and the informational full plan-object hash).

Command A - re-derived plan audit:

    node research/tools/plan_audit_genesis.mjs

Observed (exit 0), key lines:

    plan_identity_sha256: 8d1255d3f6aaa3d593d545c8435daddf2d0f08da19e7e225faf6f9c6b6d41f84
      (FROZEN recipe: sha256Hex(canonicalJson({round,tasks})) with src/util.mjs
       canonicalJson = sorted-key compact JSON; use for pipeline comparison)
    canonical_plan_sha256: 4c677d4eb233524bf4091f1fd51f693d30d469af2d58657f26496f69378aaf14
      (full plan object, insertion-order JSON incl. capacity/round-cap records; informational)

    adjudicated cell round caps (C-10):
    {"cell":"AX1/S/a-a","adjudicated_round_cap":10,"requested_round_rows":9,
     "eight_round_projection":72,"ok":true,"recovery_excluded":true}

    projections: band_share S 0.2512 M 0.1699 L 0.1669 XL 0.4120;
    AX1 atomic 672/2048 = 0.3281; CONCAT relation shares unchanged
    (0.1162-0.1851); strategy pool shares unchanged; all rows = 8,192.

Recipe alignment (Lead-resolved): the plan identity object's content was already
identical to the pipeline's; only canonicalization order differed. The frozen
recipe is sha256Hex(canonicalJson(planIdentity object)) with sorted object keys
(src/util.mjs canonicalJson). Recomputed reviewer value under that recipe is
8d1255d3f6aaa3d593d545c8435daddf2d0f08da19e7e225faf6f9c6b6d41f84, exactly equal
to the pipeline-recorded plan_identity_sha256 (Lead-verified against the pipeline
identity object's sorted-canonical hash). The previous reviewer value 7f323b9e...
used insertion-order JSON.stringify and is superseded; canonical_plan_sha256
remains informational only.

Lead's expected corrected cell set, verified exactly against the independent
derivation:

| cell | expected (Lead) | derived |
|---|---:|---:|
| AX1/S/a-a | 9 | 9 |
| AX1/XL/c-a | 347 | 347 |
| AX1/XL/c-c | 345 | 345 |
| AX1/L/c-a | 109 | 109 |
| AX1/L/c-c | 109 | 109 |
| the other 37 cells | unchanged | unchanged |

Differences vs the pre-adjudication derivation: AX1/S/a-a 11 -> 9;
AX1/L/c-c 108 -> 109; AX1/XL/c-a 346 -> 347; AX1 atomic rows 674 -> 672
(share 0.3291 -> 0.3281); a-a 8-round projection 88/100 (88%) -> 72/100 (72%).

Full corrected round-1 cell counts (42 cells, rows per round):

    COPY/S 384, COPY/M 384, COPY/L 384, COPY/XL 896
    REPEAT/S 384, REPEAT/M 384, REPEAT/L 384, REPEAT/XL 896
    CONCAT/S/equal 65, CONCAT/S/contained_xy 74, CONCAT/S/contained_yx 74,
      CONCAT/S/overlap_prefix 69, CONCAT/S/overlap_suffix 69, CONCAT/S/disjoint 39
    CONCAT/M/equal 65, CONCAT/M/contained_xy 74, CONCAT/M/contained_yx 73,
      CONCAT/M/overlap_prefix 68, CONCAT/M/overlap_suffix 68, CONCAT/M/disjoint 38
    CONCAT/L/equal 64, CONCAT/L/contained_xy 73, CONCAT/L/contained_yx 72,
      CONCAT/L/overlap_prefix 67, CONCAT/L/overlap_suffix 67, CONCAT/L/disjoint 38
    CONCAT/XL/equal 149, CONCAT/XL/contained_xy 158, CONCAT/XL/contained_yx 157,
      CONCAT/XL/overlap_prefix 152, CONCAT/XL/overlap_suffix 152, CONCAT/XL/disjoint 123
    AX1/S/a-a 9, AX1/S/a-c 663, AX1/S/c-a 114, AX1/S/c-c 114
    AX1/M/c-a 119, AX1/M/c-c 119, AX1/L/c-a 109, AX1/L/c-c 109
    AX1/XL/c-a 347, AX1/XL/c-c 345

Cell minimum is AX1/S/a-a at 9 rows: >= the per-round coverage floor 8 and <= the
adjudicated 10-row cap; zero coverage, capacity, round-cap and allocation
warnings at plan level.

Command B - rebuild cards from the corrected library (run twice: once after the
library correction, then again after the Lead's DG-S04 design_motivation edit;
only DG-S04's card hash changed in the second rebuild):

    node research/tools/build_cards.mjs
    node research/tools/build_cards.mjs --check

Observed (both exit 0). New card hashes:

    WROTE DG-S01 9d1c8d18eeb1eec08ce85eba7662e30ca2c6650cb9271f4932adb7eda072610a
    WROTE DG-S02 a441351d971c51cc92f89781876fd506ee5a0004864acbc21713afe541005c12
    WROTE DG-S03 2e697db8f034b3d63f434e93d49629cd269ab595e82323f57efe330189386038
    WROTE DG-S04 1df67eaa1aa8d7cdbcb82c85118382e33cee88a2fc4bbc5c111d3653bb626646
    WROTE DG-S05 1cff0631ee917d9cf41f76a5fbaf3c133e20007bdedc02bcd2adecc4f7cf5df8
    WROTE DG-S06 59eeedb345c12ca0aca4790c34b5b8f2d093b461d4b22faad926a6187ead53b7
    WROTE DG-S07 d22d730fd0ff2434683f957fa4980711f5500f223577281491ee1479fc4f836f

Check run: seven "OK <id> <sha256>" lines with the same hashes, exit 0.

Command C - phase-A validator (twice, identical):

    node research/tools/validate_phase_a.mjs > run1.json
    node research/tools/validate_phase_a.mjs > run2.json

Observed: both exit 0, byte-identical stdout
(SHA256 de528baf9d22f00e5ba671cdb3f2f18498534fd5ae22f0c51a3a2e75e77b92db). PASS,
all checks green (20 checks). New checks since the pre-adjudication transcript:
plan.identity.deterministic, plan.cell.round.caps, plan.recovery.a-a.excluded.
Validator observables now include plan_identity_sha256 and the adjudicated a-a
round cap.

This addendum supersedes the pre-adjudication observables in the section above;
that section is preserved as the historical phase-A run.

