# Round 3 AI review (accept)

Packet: research/round-03/packet.json sha256 1a798af2b7f09f0aee7156926bba582db608998188d8941ef8181ec48949372a.

Round 3 materialised the library-v3 plan exactly: 9,421 candidates, 9,421/9,421
independent-verifier pass, 8,192 projected accepted, 0 duplicates, plan identity
79096a46... per-strategy accepted rows equal plan rows.

| Metric | R2 | R3 |
|---|---:|---:|
| S/M/L/XL band share | .279/.220/.216/.285 | .274/.223/.219/.285 |
| edge-row share | .489 | .482 |
| CONCAT equal rows | 265 (13.0%) | 232 (11.3%) |
| CONCAT disjoint rows | 352 (17.2%) | 359 (17.5%) |
| first_match CONCAT | .359 | .346 |
| first_match AX1 | .110 | .104 |
| AX1 atomic share | .403 | .374 |
| COPY periodic share | .344 | .344 |
| duplicates / reuse | 0 / 1 | 0 / 1 |

Interpretation: DP-5 (relation-diversity core) works as designed on the mixture but
barely moves first_match CONCAT (.359 -> .346). The residual copy-route is a property
of contained/prefix rows, not a new defect; removing it would need a protocol
extension (contrast pairs) or training evidence. Band/edge/XL composition is stable
between rounds 2-3, so the corpus is accumulating without moving the declared design
variables - which is what the round plan should do.

Decision: accept. No library change for round 4; the remaining rounds should fill
the pool at stable composition rather than keep tuning before any training readout.

## Non-claims

Met/unmet expectations are materialisation measurements, not learning-value claims.
The AX1 length-3 absence (capacity exception, 100 distinct node2 formulas) remains
disclosed.
