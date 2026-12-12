# Round 04 AI review (accept)

Packet: research/round-04/packet.json sha256 (recorded in file).

Round 4 repeated the frozen library-v3 plan. Verified: 9421 candidates,
independent verifier pass 100%, 8192 projected accepted, 0 duplicate
row_keys, plan-fidelity deviations 0.

| Metric | Value |
|---|---|
| band share S/M/L/XL | L 0.21875, M 0.222778, S 0.27356, XL 0.284912 |
| edge-row share | 0.481934 |
| XL-only strategy share (DG-S06) | 607 rows |
| AX1 atomic share | 0.374023 |
| CONCAT relations | contained_xy 379, contained_yx 376, disjoint 359, equal 232, overlap_prefix 351, overlap_suffix 351 |
| first_match exact COPY/REPEAT/CONCAT/AX1 | {"COPY":1,"REPEAT":1,"CONCAT":0.3428,"AX1":0.1064} |
| content-blind unigram exact | {"COPY":0.0102,"REPEAT":0.0102,"CONCAT":0,"AX1":0} |

Composition is stable with rounds 2-3 to within per-round content sampling variation,
which is the intended behaviour for a corpus being filled at a frozen design point.
No new defect is visible; the retained unmet expectation (CONCAT first_match ~0.34)
is the same protocol-property residual as in round 3 and is not addressed by
reweighting under E019-DG-1.

DG-S09 (relation-diversity core) was introduced in round 3; its observed effect after two rounds is a stable relation mix (equal ~11.3%) and a small first_match reduction (0.359 -> 0.343), recorded here rather than claimed as a learning effect.

Decision: accept, no library change (round 5 keeps library v3).

## Non-claims

Materialisation measurements only; no learning-value claim. The AX1 length-3 capacity exception and the round-1/2 repairs remain disclosed.
