# AX1 X-structure coverage: D3 → DG-1 → DG-2

The independent review of DG-1 reported a "basic structure collapse": of 16,384
AX1 rows only 11 had a single-implication X (length 3), while the original 1K D3
corpus had 85 of its 256 AX1 rows at that shape. DG-2 was designed to fix this.
Numbers below are recomputed from the data (DG-2 from the frozen pool; DG-1 and
D3 counts as reported by the independent review).

| X structure | D3 1K, 256 AX1 rows | DG-1, 16,384 AX1 rows | DG-2, 16,384 AX1 rows |
|---|---:|---:|---:|
| atom (length 1) | 86 | 6,094 (37.2%) | **1,536 (9.4%)** |
| single implication (length 3) | 85 | **11 (0.07%)** | **1,840 (11.2%)** |
| left-nested (length 5) | 85 | 250 | **1,384 (S band) + 2,848 deeper = 4,232 (25.8%)** |
| right-nested (length 5) | 0 | 203 | **1,384 (S band) + 2,848 deeper = 4,232 (25.8%)** |
| balanced | 0 | 0 | 1,696 (10.4%) |
| mixed / deeper compound | 0 | 9,826 | 2,848 (17.4%) |

Band mix in DG-2: S 6,144 (37.5%), M 3,392, L 3,392, XL 3,456. DG-1 was
S 27.1% / M 21.6% / L 21.2% / XL 30.1%; DG-2 trades some S-band mass for basic
structure coverage (declared design choice, see DESIGN section 5).

What this does and does not show:

- It shows the corpus now contains large, balanced populations of every basic
  formula shape, including the previously starved length-3 implication and the
  length-5 right-nested shape.
- It does **not** show that this improves learning. A model trained on DG-2 may
  still fail these shapes; the diagnostics in `data/diagnostics/` (structure-OOD
  panels whose X instances are absent from training) exist to test that.
- The deeper compound share is lower than DG-1 (17.4% vs 60%): DG-2 explicitly
  rebalances, it does not add total capacity.
