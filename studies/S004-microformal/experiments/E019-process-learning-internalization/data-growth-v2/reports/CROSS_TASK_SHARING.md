# Cross-task operand sharing (DG-2)

DG-2 deliberately gives all four tasks one shared formula-operand curriculum so
that "same X, different computation" material exists. This report states exactly
what is shared and what is not.

## 1. Mechanism

- Formula structures: atom / single / left / right / balanced / mixed, with
  family quotas per band (PROTOCOL-V2 section 5.2).
- Instance pools: basic families enumerate a fixed population; deep families are
  hash-derived deterministic instances. A declared **anchor pool** of 1,630
  instances is cycled in every task:
  - atom 10, single 100, S-left 100, S-right 100;
  - deep: M/L four families × 120 = 960; XL three families × 120 = 360.
- In COPY/REPEAT, rows must have unique X (a COPY row is unique iff X is unique),
  so anchors are used first and then local instances. In AX1/CONCAT, X may repeat
  with different Y, so anchors keep cycling; the six CONCAT relation cells of a
  band use per-cell offsets so the union of cells covers the whole pool.
- Non-AX1 formula share is 40% of rows; the other 60% are content-only sequence
  operands (DG-1 sequence classes).

## 2. Measured sharing (frozen pool)

| measure | value |
|---|---:|
| declared anchors | 1,630 |
| anchors present in all four tasks | **1,630 (100%)** |
| anchors present in only 1–3 tasks | 0 |
| anchor-marked rows: COPY / REPEAT / CONCAT / AX1 | 1,620 / 1,620 / 4,048 / 9,880 |
| distinct X token strings | 43,320 |
| shared by ≥2 tasks | 4,553 |
| shared by ≥3 tasks | 3,143 |
| shared by all four | 1,794 |

The ≥2/≥3/≥4 numbers exceed the anchor set because atoms, sequence-uniform
length-1 operands and repeated anchor reused across contexts also coincide.

## 3. Variant contrast (same protocol, sharing withheld)

| condition | rows | distinct X | X in ≥2 tasks | X in ≥3 | X in all 4 |
|---|---:|---:|---:|---:|---:|
| core (65,536) | 65,536 | 43,320 | 4,553 | 3,143 | 1,794 |
| `no-cross-task-sharing` (16,384) | 16,384 | 13,885 | 884 | 385 | 104 |
| `no-cross-task-formula` (16,384) | 16,384 | 13,992 | 696 | 282 | 10 |

A scale-adjusted expectation for the core at 16,384 rows is ~1,138 / 786 / 448;
the no-sharing variant is clearly below it, and the no-formula variant is near
zero. The core condition is therefore materially different, not accidentally so.

## 4. What this does not establish

- Sharing is a data-level property. Whether models exploit it for transfer is a
  training question; the `no-cross-task-sharing` variant is the control.
- Cross-task sharing couples tasks statistically. If a training run benefits,
  the experiment must show it is transfer of computation rather than a shared
  content prior; per-task and per-structure diagnostics are required.
- Anchor rows in COPY/REPEAT are front-loaded (they run out after ~3 rounds),
  while AX1/CONCAT keep cycling anchors with different contexts. Anchor row
  counts per round are in each round manifest.

## 5. Provenance fields

Each row records `provenance.content_ids` (content-addressed X/Y ids) and
`provenance.content_anchors` (whether X/Y came from the anchor pool). These are
metadata for analysis; they are not model inputs.
