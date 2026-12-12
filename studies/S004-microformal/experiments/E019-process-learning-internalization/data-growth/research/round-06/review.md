# Round 06 AI review (accept)

Packet: research/round-06/packet.json sha256 2338143d713333718f523765d912a3a6656c656dc15c8b6bcbb931455b68ff8e.

Verified: 9421 candidates, independent verifier 100% pass, 8192 projected accepted, 0 duplicate row_keys, 0 plan-fidelity deviations.

| Metric | Value |
|---|---|
| band share S/M/L/XL | 0.27356 / 0.222778 / 0.21875 / 0.284912 |
| edge-row share | 0.481934 |
| CONCAT relations | contained_xy 379, contained_yx 376, disjoint 359, equal 232, overlap_prefix 351, overlap_suffix 351 |
| AX1 atomic share | 0.374023 |
| AX1/S/a-a rows | 8 (guard <=10) |
| mixed_overlap rows | 0 |
| first_match exact | {"COPY":1,"REPEAT":1,"CONCAT":0.344506,"AX1":0.11617} |
| unigram exact | {"COPY":0.010182,"REPEAT":0.010182,"CONCAT":0,"AX1":0} |
| strategy rows | {"DG-S01":954,"DG-S04":2025,"DG-S05":1354,"DG-S08":952,"DG-S06":607,"DG-S02":723,"DG-S09":401,"DG-S03":672,"DG-S07":504} |

Decision: accept, no library change. The corpus is filled at the frozen design
point; the first_match COPY/REPEAT = 1.0 values are inherent to the aligned-copy
definition and CONCAT ~0.34 is the disclosed protocol-property residual.

## Non-claims

Materialisation and audit measurements only; no learning-value claim.
