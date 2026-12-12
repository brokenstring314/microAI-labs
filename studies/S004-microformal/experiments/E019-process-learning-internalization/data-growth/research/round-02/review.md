# Round 2 AI review (accept_with_changes)

Actor: AI reviewer (Lead-integrated; round-reviewer teammate unavailable).
Packet: research/round-02/packet.json sha256 70db2283e90b8cec431a36c1d4f570fa348034e4208f5afc996b96e91d4b4618.

## Verified measurements (round 1 -> round 2)

| Metric | Round 1 | Round 2 | Change |
|---|---:|---:|---|
| XL band share | 0.412 | 0.285 | -0.127 (DP-2 worked) |
| M band share | 0.170 | 0.220 | +0.050 |
| L band share | 0.167 | 0.216 | +0.049 |
| edge-row share | 0.379 | 0.489 | +0.110 (DG-S04 edge mode) |
| CONCAT disjoint rows | 238 (11.6%) | 352 (17.2%) | +6pp (DP-1 worked) |
| CONCAT equal rows | 343 (16.7%) | 265 (13.0%) | -3.7pp |
| CONCAT first_match exact | 0.404 | 0.359 | -0.045 (still unmet <=0.10) |
| AX1 first_match exact | 0.121 | 0.110 | marginal, still >0.10 |
| COPY periodic share | 0.262 | 0.344 | +8.2pp (DG-S08 worked) |
| AX1 atomic share | 0.328 | 0.403 | +7.5pp, now above 32-38% target |
| duplicates / reuse | 0 / 1 | 0 / 1 | clean |
| verifier | 9421/9421 | 9421/9421 | pass |

## Disclosed capacity exception

AX1 token length 3 (formula node2) is absent from the accepted pool. Node2 formulas
have only 100 distinct contents corpus-wide (10 atoms x 10 atoms), and 8 rounds x
multiple cells exceed that capacity; the round-2 repair therefore restricted AX1
band-S compound X/Y to node3 (token length 5) and reduced S-band c-a/c-c to ~16
rows/round. This is recorded in library v2 history and must appear in the final audit.
Capacity warnings at plan time: AX1/S/a-a 88.9%, CONCAT/S contained_xy/contained_yx 78.2%.

## Decisions for round 3

- DP-5 (accepted as R2-D1): DG-S09 operator-relation contrast family (CONCAT) with
  matched same-content relation contrasts; target first_match.CONCAT <= 0.35. This is
  an anti-shortcut family, not extra volume; if the generator lacks a contrast-pair
  mode, it must be implemented or the proposal revisited (recorded as risk).
- R2-D2: DG-S07 AX1 share 0.9 -> 0.75 to pull atomic share from 40.3% back into
  ~35% and reduce band-S a-c dominance.
- R2-D3: DG-S05 unchanged (expectation met) — explicit no-change decision so a
  strategy is not silently frozen out of review.

## Non-claims

No learning-value claim is made. Unmet shortcut expectations (CONCAT 0.359, AX1 0.110)
are recorded as unmet, not suppressed. The AX1 length-3 absence is a capacity
exception, not a silent coverage drop. Training experiments are required to test
whether these distribution changes matter.
