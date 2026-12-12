# Template compatibility (DG-1 → DG-2)

## 1. The gap in DG-1

The reconstructed DG-1 protocol used a task marker plus a labelled operand region
for COPY/REPEAT/CONCAT, but dropped the original computation template. The
independent review recovered from saved D-D6 code that original inputs showed
the computation itself: COPY `x`, REPEAT `xx`, CONCAT `xyx`, AX1 `IxIyx`
(the AX1 layout was already present in DG-1 and matches evidence E5 of
PROTOCOL-V2). DG-1 inputs therefore told the model *which task* but not *what
computation* to run.

## 2. DG-2 layouts (restored)

```
COPY    [COPY]    x           SEP x <X>
REPEAT  [REPEAT]  x x         SEP x <X>
CONCAT  [CONCAT]  x y x       SEP x <X> SEP y <Y>
AX1     [AX1]     I x I y x   SEP x <X> SEP y <Y>
```

Addresses: x_start COPY 4, REPEAT 5, CONCAT 6, AX1 8; y_start = x_start + |X| + 2.
The AX1 bytes are identical to DG-1. The other three restore the template
immediately after the marker; the `SEP` + region-label convention is retained
from DG-1 (inferred for these tasks, documented in PROTOCOL-V2 section 1).

## 3. Compatibility adapter (for the frozen DG-1 corpus)

`src/adapter2.mjs` produces `data/adapters/dg1-template-view.jsonl.gz` from the
frozen DG-1 pool without regenerating operands:

- inserts the task template after the marker (AX1 already has it, so it is
  passed through unchanged);
- keeps SEP/region labels, operands, targets, ids, splits and split groups;
- recomputes layout, features (v2 kind/structure/template tags), row_key and all
  three hashes;
- re-derives AX1 cell ids under the v2 structure-family rule (DG-1 used
  a-a/a-c/c-a/c-c shapes).

Result: **65,536/65,536 adapter rows pass the independent DG-2 verifier**,
targets equal to the DG-1 targets, and the source DG-1 manifest hash unchanged
(`../data-growth/data/manifests/FINAL-CORPUS.json` still matches its pool).
Manifest: `data/adapters/adapter-manifest.json`.

## 4. What compatibility does and does not mean

- It restores the *input convention* (marker + computation template) and keeps
  the documented semantics, AX1 layout, token alphabet and 80-token cap.
- It does **not** recover token ids, padding, batch packing, shuffle order, the
  exact original length schedules or the original content distribution. Old
  D3/D-D5/D-D6 checkpoints must not be assumed to consume DG-2 rows without a
  documented embedding adapter; the adapter view is for protocol experiments,
  not for silently reusing old embedding ids.
- The adapter view is a separate registered artifact; it is not merged into the
  DG-2 core pool and not a new training corpus.
