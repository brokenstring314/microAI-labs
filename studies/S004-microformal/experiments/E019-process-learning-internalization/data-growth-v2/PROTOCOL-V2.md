# E019-DG-2 — template-restored, structure-balanced growth protocol (v2)

Status: **v2 design freeze** (2026-12-13), authored after an independent review of the
frozen E019-DG-1 corpus. Scope: the same four core synthetic operator tasks
(COPY, REPEAT, CONCAT, AX1) and the observation/target interface for a second
65,536-row growth corpus. E019-DG-1 and its data remain frozen and untouched;
DG-2 is a **separate protocol and a separate corpus (new training condition)**.

## 0. Why a second protocol exists

An independent audit of E019-DG-1 (reproduced in `DESIGN.md` section 1) found four
defects, none of which is a correctness error:

| # | DG-1 defect (independent audit) | DG-2 response |
|---|---|---|
| D1 | Basic expression shapes collapsed: of 16,384 AX1 rows only **11** had a single-implication X (length 3), vs 85/256 in the original D3 1K corpus; atom X 6,094; right-nested length-5 only 203. Cause: content-uniqueness was enforced at the operand level, but the pool of length-3 formulas is only 100 instances. | A **structure-balanced X curriculum** (section 5.2) with per-shape quotas and *deliberate operand reuse*: an operand instance may repeat across rows whenever its context (Y, task, template) differs. |
| D2 | Logic operator `I` appeared only in AX1 operands: COPY/REPEAT/CONCAT had **0** rows with `I` in the operand. Cross-task computation-transfer material therefore did not exist. | **One shared operand curriculum**: formula operands (including `I`) are admitted in all four tasks, and a **cross-task anchor set** of operand instances is deliberately reused across tasks (section 5.3). |
| D3 | The reconstructed DG-1 protocol dropped the original D3 computation templates for COPY/REPEAT/CONCAT and replaced them with task markers. Original inputs showed the computation (`x`, `xx`, `xyx`, `IxIyx`); DG-1 showed only the task marker. | **Template-restored layouts** for all four tasks (section 3). The AX1 layout is unchanged from DG-1 (it already matched D3 evidence). A compatibility adapter re-encodes DG-1 rows into this layout (section 8). |
| D4 | No dedicated cross-role / transfer-withholding variants were produced, so D-D5/D-D6 style studies could not be repeated on this corpus. | A registered **transfer-variant matrix** (section 9) generated from the same protocol and generator, plus structure-OOD diagnostic panels. |

## 1. Provenance and compatibility evidence

The DG-1 provenance findings stand (see `../data-growth/PROTOCOL.md` section 1): the
1,024-row D3 corpus and its generator are not in this repository; only its SHA256
(`0c47c94d...b1e`) and documented layout facts are recoverable.

Facts used here, all documented in committed E019 records:

| # | Evidence | Source |
|---|---|---|
| E1 | Four task families COPY / REPEAT / CONCAT / AX1, 256 rows each in D3. | B0_D5_REPORT.md, B_PHASE_RESEARCH_DECISIONS.md |
| E2 | CONCAT in D3 means 'XYX'. | B0_D10_F100_DIAGNOSTICS.md |
| E3 | REPEAT targets are 'XX'. | B0_D10_F100_DIAGNOSTICS.md |
| E4 | AX1 target route: generate I, copy X, generate I, copy Y, copy X. | B0_D10_F100_DIAGNOSTICS.md |
| E5 | AX1 input layout: task marker, template 'IxIyx', 'SEP x', X, 'SEP y', Y; first template I at address 1, X starts at address 8. | B0_CE_COMMON_SHORTCUT_AUDIT.md |
| E6 | Tokens are strings; multi-character special tokens; teacher traces compare token strings. | B0_CE_THREE_HYPOTHESES_REPORT.md |
| E7 | Content symbols are single letters; 'I' is the implication operator token. | B0_D10_F100_DIAGNOSTICS.md |
| E8 | Free-running generation capped at 80 output tokens. | B0_G_D2_REPORT.md |
| E9 | Historical length regimes: short X 2-5, long 6-10, very-long 11-20. | B0_D10_F100_DIAGNOSTICS.md |
| E10 | AX1 instantiates the Hilbert schema X->(Y->X) with uniform substitution. | E019 DESIGN.md, PROOF_CORPUS_DESIGN.md |

The independent DG-1 review additionally recovered the **original input templates**
from the saved D-D6 code for the three non-AX1 tasks: COPY `x`, REPEAT `xx`,
CONCAT `xyx`. This is the basis for D3 above.

**Compatibility statement (unchanged in spirit from DG-1).** DG-2 restores the
marker+template input convention and keeps the task semantics, AX1 layout,
token alphabet and 80-token cap. It is still **not bit-exact D3 compatibility**:
token IDs, padding, exact length schedules and the original content distribution
cannot be recovered. DG-2 additionally *extends* the content curriculum
(formula operands in all tasks), which is a declared new design variable, not a
claim about D3. Old D3/D-D5/D-D6 checkpoints must not be assumed to consume DG-2
without a documented embedding adapter.

## 2. Vocabulary (unchanged token inventory)

Special tokens (multi-character token strings):
`<pad>`, `<eos>`, `SEP`, task markers `COPY`, `REPEAT`, `CONCAT`, `AX1`,
template/region tokens `x`, `y`, operator `I`.
Content alphabet: `a b c d e f g h i j` (10 symbols).

Rules: content tokens never collide with special tokens; `SEP` separates template
block from operand regions and separates operand regions; `<eos>` ends every
target exactly once; `<pad>` is padding only; token IDs are protocol-local and
must be frozen by consuming code; sequence order is the contract.

## 3. Observation layouts (template-restored)

All observations are prefix serialised, no padding inside the record.
`<X>`, `<Y>` denote operand token sequences. Task marker at index 0 in every task.

```
COPY    [COPY]    x           SEP  x  <X>            x_start = 4
REPEAT  [REPEAT]  x  x        SEP  x  <X>            x_start = 5
CONCAT  [CONCAT]  x  y  x     SEP  x  <X>  SEP  y <Y>  x_start = 6, y_start = 6 + |X| + 2
AX1     [AX1]     I  x  I y x SEP  x  <X>  SEP  y <Y>  x_start = 8, y_start = 8 + |X| + 2
```

Template strings: COPY = `x`, REPEAT = `xx`, CONCAT = `xyx`, AX1 = `IxIyx`.
The AX1 layout is byte-for-byte the DG-1 layout (marker + template + two labelled
regions), matching E5. The other three layouts restore the original template
immediately after the task marker; the `SEP` + region-label convention is the
same one DG-1 used and is `[INFERRED]` for COPY/REPEAT/CONCAT from E5.

## 4. Target definitions (identical to DG-1)

```
COPY    : <X> <eos>
REPEAT  : <X> <X> <eos>
CONCAT  : <X> <Y> <X> <eos>
AX1     : I <X> I <Y> <X> <eos>          # (X -> (Y -> X)); X twice, uniformly
```

- COPY/REPEAT/CONCAT operands are **token strings** over content + `I`; the
  targets concatenate the same token strings (no symbol substitution).
  A token string that happens to be a well-formed formula is admitted; this is
  the cross-task transfer material (D2).
- AX1 operands X and Y must be **well-formed prefix formulas** `F ::= atom | I F F`;
  the target is the AX1 schema instance with uniform substitution of X.
- Two `I` tokens in AX1 targets are ordinary operator tokens; a model may
  satisfy them by generation or copying and the protocol does not distinguish
  these routes at token level.

## 5. Operand domain, caps and the shared content curriculum

### 5.1 Domain and caps

| Quantity | Cap / rule |
|---|---|
| operand token length (X, Y) | <= 24 |
| AX1 formula atoms | <= 12 |
| AX1 formula token length | <= 23 (= 2*atoms-1; also <= 24) |
| observation tokens | COPY 28, REPEAT 29, CONCAT 56, AX1 58 |
| target tokens | COPY 25, REPEAT 49, CONCAT 73, AX1 75; all <= 80 (E8) |
| operand tokens (COPY/REPEAT/CONCAT) | non-empty string over content alphabet plus `I`; length <= 24 |
| AX1 operands | strict well-formed prefix formulas, <= 23 tokens |

Length bands (design bookkeeping, not model-visible): S 1-5, M 6-10, L 11-16, XL 17-24.

### 5.2 Structure-balanced X curriculum (fixes D1)

The AX1 X operand is classified into one **structure family**:

| family | definition (formula tokens) | token lengths |
|---|---|---|
| atom | 1 token | 1 |
| single | `I a b` (exactly one implication, two atoms) | 3 |
| left | formula class `chain_left` (left-spine), atoms >= 3 | 5, 7, 9, ... |
| right | formula class `chain_right` with length >= 5 (right-spine) | 5, 7, 9, ... |
| balanced | formula class `balanced`, atoms >= 4 | 7, 9, ... |
| mixed | formula class `mixed` | 6-23 (odd) |

(Family is derived from the DG-1 canonical formula class plus token length: length
1 -> atom; length 3 -> single; else `chain_left` -> left, `chain_right` -> right,
`balanced` -> balanced, `mixed` -> mixed. No family overlaps another.)

The AX1 plan enforces, over the whole 16,384-row AX1 task:

| structure family | rows | share | DG-1 comparison |
|---|---:|---:|---|
| atom | 1,536 | 9.4% | 6,094 (37.2%) |
| single | 1,840 | 11.2% | **11** (0.07%) |
| left | 4,232 | 25.8% | 250 |
| right | 4,232 | 25.8% | 203 |
| balanced | 1,696 | 10.4% | 0 |
| mixed | 2,848 | 17.4% | 9,826 compound |
| **total** | **16,384** | | |

Per band: S = 6,144 (37.5%), M = 3,392 (20.7%), L = 3,392 (20.7%), XL = 3,456 (21.1%).
Inside M/L, the four remaining families (left, right, balanced, mixed) each
receive one quarter of the band (848 per family). Inside XL the balanced family
does not exist (a perfectly balanced formula needs 4 or 8 atoms, i.e. length 7 or
15; XL needs 16-23 tokens), so XL is split equally across left/right/mixed
(1,152 each).

The same six families and the same **instance pools** feed formula operands in
COPY/REPEAT/CONCAT, with per-band family mixes:

- S band formula rows (non-AX1): single 35%, left 32.5%, right 32.5%
  (atom operands are supplied by the sequence curriculum's length-1 uniform rows);
- M/L/XL formula rows (non-AX1): left/right/balanced/mixed 25% each.

### 5.3 Operand reuse and the cross-task anchor set (fixes D1 and D2)

Operand reuse is deliberate. A row is unique iff its `row_key` is unique; the
same X instance may appear in many rows with different Y, task or template.
This is the design response to the audit finding "operand repetition is not row
repetition": the 100 length-3 instances can generate thousands of distinct,
contextually different rows.

**Anchor pools.** Per structure family a deterministic **anchor pool** is
defined (content-addressed, listing the first k instances in canonical
enumeration order for basic families, and deterministic hash-derived instances
for deep families):

| pool | size | used by |
|---|---:|---|
| atom | 10 | all tasks |
| single | 100 (all length-3 instances) | all tasks |
| S-band left | 100 | all tasks |
| S-band right | 100 | all tasks |
| deep (band, family): M/L left/right/balanced/mixed, XL left/right/mixed | 120 each (M/L: 4 families; XL: 3 families = 1,320) | all tasks |
| **total anchors** | **1,630** | |

Every task draws its first anchor-pool rows per family from the anchor pools, so
every anchor occurs at least once in every task. After the pool is exhausted the
row-uniqueness constraint decides what happens next: COPY/REPEAT rows have no Y,
so their X must be unique and they move to local instances early (about 25% of
their formula rows are anchor rows); AX1 and CONCAT can repeat X with different
Y, so they keep cycling anchors (about 60-62% of their formula rows are anchor
rows). The plan guarantees at least one occurrence of **every** anchor in
**every** task
(see `DESIGN.md` section 3 for the arithmetic), so the four tasks share a declared
common operand population. Non-anchor (local) instances are drawn from the same
family/band distribution and are task-specific.

### 5.4 Y curriculum (AX1 and CONCAT contexts)

- AX1 Y is always a well-formed formula. Band mix S 30%, M 25%, L 20%, XL 25%.
  S-band family mix atom 25%, single 30%, left 22.5%, right 22.5%;
  M/L/XL family mix left/right/balanced/mixed 25% each.
  For AX1 rows whose X is atomic, Y is compound except for a fixed 100-row
  atomic-atomic (a-a) witness block (only 100 distinct X-Y pairs exist at all).
- CONCAT Y is constructed against X per cell relation (section 7) and may be a
  formula when it equals X; otherwise it is a token string over content+`I`.

### 5.5 Sequence curriculum (COPY/REPEAT/CONCAT non-formula operands)

Non-formula X operands (60% of non-AX1 rows) are content-only token strings with
DG-1 sequence classes:
`uniform` (all same symbol), `primitive` (no repeated symbol; length <= 10),
`periodic` (smallest period p>=2), `repeated` (something repeats, not periodic).
Class mix by band: S/M: primitive 0.35, repeated 0.30, periodic 0.20, uniform 0.15;
L/XL: primitive is impossible (needs >10 distinct symbols), so repeated 0.55,
periodic 0.35, uniform 0.10.

## 6. Features (v2 vocabulary)

Recomputed from the record; the independent verifier compares exactly. All DG-1
feature rules apply, plus:

- `kind` (x_kind/y_kind): `formula` if (task == AX1) or (the token string contains
  `I` and parses as exactly one well-formed prefix formula); else `sequence`.
- `x_structure` / `y_structure`: structure family per section 5.2 when kind is
  `formula`, else `null`.
- `content_class_x` / `content_class_y`: formula class when kind is formula
  (atom / chain_right / chain_left / balanced / mixed), else DG-1 sequence class
  (uniform / primitive / repeated / periodic).
- `template`: one of `x`, `xx`, `xyx`, `IxIyx` (task-determined).
- `structure_class` (DG-1): `-` for COPY/REPEAT; otherwise
  `x_atomic|x_compound` ... computed from operand token lengths.
- `relation_class` (CONCAT only, DG-1 algorithm).
- `len_x`, `len_y`, `len_out`, `band_x`, `band_y`: DG-1 rules.

Exposure tags (canonical set; verifier compares as a set). DG-1 vocabulary plus:

- `template:<x|xx|xyx|IxIyx>` for every row;
- `x.kind:<formula|sequence>`, `y.kind:<formula|sequence>` when Y exists;
- `x.structure:<family>`, `y.structure:<family>` when the operand kind is formula.

The DG-1 role tags, band tags, AX1 route tags, content tags and AX1
structure.x_atomic/compound tags are retained unchanged.

## 7. Cell grid (47 cells)

`cell = task + "/" + band_x`, plus:
- CONCAT: `+ "/" + relation_class` (6 relations x 4 bands = 24);
- AX1: `+ "/" + x_structure` (S: atom, single, left, right = 4; M/L: left, right,
  balanced, mixed = 8; XL: left, right, mixed = 3; total 15 cells);
- COPY/REPEAT: 4 band cells each.
Total 47 cells. All cells are non-empty and no cell may fall below the audit
floor (500 rows, section 10).

CONCAT relation construction (token-level, DG-1 semantics):
equal (Y = X), contained_xy (Y is a proper substring of X), contained_yx (X is a
substring of Y), overlap_prefix / overlap_suffix (non-empty common prefix/suffix,
lengths equal, not equal/contained), disjoint (no shared token values). Rows must
classify into the cell's relation; `mixed_overlap` never appears in a cell.

## 8. Template compatibility adapter (fixes D3)

`src/adapter2.mjs` re-encodes DG-1 rows into this layout without regenerating
operands: insert the task template immediately after the task marker, keep
`SEP` + region labels + operand tokens, recompute layout, row_key, hashes,
`template` feature and exposure tags. Targets are unchanged. The adapter output
is a **separate registered view** (`data/adapters/dg1-template-view.jsonl.gz`)
carrying DG-1 ids and a provenance link, and is independently verified with the
DG-2 verifier. It is a compatibility view, not a new training corpus, and it is
not merged into the DG-2 core pool.

## 9. Splits, panels, transfer variants

- `train`: the 65,536-row core pool (8 rounds x 8,192; 16,384 per task).
- `dev`: 512-row public model-selection panel (128 per task) — correlated
  diagnostic, not an independent confirmation set.
- `diag`: structure-OOD panels (AX1 right-nested/balanced/deep instances held
  out from the training streams; ~768 rows). Public diagnostics.
- Sealed final evaluation set: **does not exist** and is out of scope; a future
  sealed set must be generated, audited and frozen by an independent custodian.

Transfer variants (registered separate corpora, 16,384 rows each; never mixed
into the core pool):

| variant | condition |
|---|---|
| `no-cross-task-formula` | formula operands only in AX1; COPY/REPEAT/CONCAT are sequence-only |
| `ax1-no-right-nesting` | AX1 excludes the right family; other tasks keep right-nested formula operands |
| `ax1-withhold-single` | AX1 excludes the single family; other tasks keep it |
| `no-cross-task-sharing` | no anchor pools: every task draws from its own stream (cross-task content sharing only by coincidence) |

Each variant has its own manifest, content hash and audit summary. Variants are
controlled experimental material; they are not evidence about learning value.

## 10. What the independent verifier checks

A separate Python implementation written from this document and `SCHEMA-V2.md`
only. For each row it independently:

1. parses the observation by section 3 (exact marker, template tokens, SEP
   positions, region labels, operand extraction, layout equality);
2. validates operand domain and caps (section 5.1) and AX1 formula well-formedness;
3. recomputes the expected target (section 4) token-for-token, including exactly
   one trailing `<eos>` and no padding;
4. recomputes all features per section 6 (kind, class, structure family,
   template, structure_class, relation_class, bands, lengths, exposures) and the
   cell per section 7;
5. recomputes `input_sha256`, `target_sha256`, `row_sha256` and `row_key` per
   the frozen recipes in `SCHEMA-V2.md` section 3;
6. rejects any row that fails any check. It does not repair rows.

The verifier report (`SCHEMA-V2.md` section 4) is the only authority for row
correctness; acceptance is impossible without a passing report.

## 11. Non-claims

- DG-2 does not demonstrate learning value; that requires the planned training
  experiments and is not claimed here.
- DG-2 is not bit-exact D3 compatibility and does not claim old checkpoints can
  consume it unmodified.
- Dev/diag panels are public correlated diagnostics; no sealed confirmation set
  exists.
- Transfer variants are experimental conditions, not results.
- The AI design/review records for this corpus are engineering records, not
  certificates of capability.
