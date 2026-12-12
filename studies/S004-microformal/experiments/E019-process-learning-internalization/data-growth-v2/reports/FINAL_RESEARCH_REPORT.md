# E019-DG-2 — final research report

Status: frozen corpus, 2026-12-13. This report states what was built, what was
measured, and what remains unproven. It makes **no learning-value claim**.

## 1. Origin: the independent review of DG-1

E019-DG-1 (65,536 rows) was independently re-checked from the GitHub branch: all
rows were mathematically correct, but four design defects were reported:

1. AX1 basic-structure collapse (single-implication X: 11/16,384 vs 85/256 in D3);
2. no `I` operands outside AX1 (COPY/REPEAT/CONCAT had 0), so cross-task
   computation-transfer material did not exist;
3. the reconstructed protocol dropped the original computation templates for
   COPY (`x`), REPEAT (`xx`), CONCAT (`xyx`) and kept only task markers;
4. no D-D5/D-D6-style transfer-withholding variants.

The reviewer recommended keeping DG-1 frozen, running one targeted data-design
iteration, and treating the two corpora as separate training conditions. DG-2 is
that iteration.

## 2. What was built

- `PROTOCOL-V2.md` — template-restored, cross-task-formula protocol (marker +
  template: `x`, `xx`, `xyx`, `IxIyx`; AX1 layout unchanged from DG-1).
- `DESIGN.md` — design rationale, quotas, frozen floors, caveats; one frozen
  design point (no mid-corpus reweighting) so the data-design effect is not
  confounded with strategy evolution.
- Deterministic generator (`src/gen2.mjs`) over a plan derived from
  `config/design-v2.json`; 8 rounds, 8,192 rows each.
- An **independent Python verifier** written from the specs by a separate author
  context (`src/verify/verify_pool_v2.py`, selftest 129/129).
- A second JS audit implementation plus corpus-scope distribution checks.
- A DG-1 → template-layout **compatibility adapter** (65,536 rows, verified).
- Four registered **transfer/blanking variants** (16,384 rows each) and
  structure-OOD **diagnostic panels** (768 rows).
- Dev panel (512 rows), inference/supervision exports, reproduction tool.

## 3. Corpus facts (frozen)

- 65,536 rows; 16,384 per task; 47 cells (min 680); 8 rounds.
- AX1 X structure: atom 1,536; single 1,840; left 4,232; right 4,232;
  balanced 1,696; mixed 2,848.
- I-containing operand rows: COPY 6,560; REPEAT 6,560; CONCAT 6,528.
- 1,630 declared anchors, all present in all four tasks.
- 41,124 alpha-normalised families (DG-1: 39,152), rows/family 1.59 (DG-1: 1.67).
- Combined sha256 `1bffd16e8857012bc961dd5533aa47159c7a074ca46816800cac61fb1a8353b3`.

## 4. Verification result

- Independent verifier: 65,536/65,536 pass (all rows, all artifacts).
- Audit: pass (0 error, 0 warn), 1 declared info (dev content overlap).
- A fresh independent reviewer (own implementation, not the generator) re-verified
  **197,888/197,888 rows** across core (65,536), dev (512), diag (768), variants
  (65,536) and adapter (65,536): PASS, 0 failures, 0 discrepancies
  (`review/INDEPENDENT_AUDIT.md`). The reviewer also found the duplicate-row-id
  defect in an earlier build, which was fixed and disclosed.
- Determinism: regenerate → byte-identical row stream; match.
- Adapter: 65,536/65,536 pass; targets and operands unchanged from DG-1.
- Variants: each 16,384 rows, independently verified, withheld condition
  confirmed from the data (AX1 right = 0 in `ax1-no-right-nesting`;
  AX1 single = 0 in `ax1-withhold-single`; non-AX1 formula = 0 in
  `no-cross-task-formula`; cross-task sharing drops from 4,553 shared X strings
  in the core to 884 in `no-cross-task-sharing`).

## 5. Interpretation (bounded)

- The four review findings are addressed **at the data level**: the corpus now
  contains balanced basic shapes, formula operands in all tasks, original
  templates, and controlled withholding variants.
- This does not establish that any of these design changes helps a model. The
  next step is the planned capacity/data experiment (starting with the
  1M-parameter D model on DG-1, then DG-2 as a second condition), including the
  structure-OOD panels and the transfer variants.
- Restored templates make the corpus *protocol-compatible* with the historical
  convention; they do not make it bit-exact D3 (token ids, padding and length
  schedules remain unrecoverable).

## 6. Open questions for the training stage

1. Does the restored template actually reproduce the D3 template effect on input
   processing, or is the task marker enough (as DG-1 suggested)?
2. Does cross-task operand sharing create transferable computation, or does it
   merely correlate tasks? (`no-cross-task-sharing` variant is the control.)
3. Do AX1 right-nested / balanced shapes learned only outside AX1 transfer back
   when AX1 withholds them? (`ax1-no-right-nesting` variant + held-out panels.)
4. Is the higher S-band share a help (basic shapes) or a cost (less long
   structure)? Report band-conditional results.
5. Does the CONCAT relation diversity still suppress positional shortcuts when X
   is a formula? Per-cell diagnostics required.

## 7. Non-claims

- No learning-value, capability, or "emergence" claim is made here.
- No sealed test exists; dev/diag are public correlated diagnostics.
- AI review records are engineering QA, not certificates of capability.
- DG-2 does not claim bit-exact D3 compatibility or checkpoint compatibility.
