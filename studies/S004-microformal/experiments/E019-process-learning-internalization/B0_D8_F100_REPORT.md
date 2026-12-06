# D8 — F100 continuation (2026-12-06)

Sequential after D100 and E100. F100 93,497 registered parameters. Restored epoch32 checkpoint, optimizer and both RNG states; original full-panel predictions reproduced. Same D3 data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e, seed42, batch32, AdamW .001 wd .01 clip1, deterministic CPU single thread. 512 further updates, cumulative 1536. Final checkpoint reload and label-free predictions identical.

| Epoch | Loss | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content (/64) | New shape | Long AX1 | Very long AX1 |
|---|---:|---|---|---:|---:|---:|
|32|.27032115|256/52/5/256|64/5/2/64|64|24|2|
|36|.27275671|256/56/5/256|64/5/1/64|64|23|1|
|40|.26862636|256/50/5/256|64/6/1/64|64|25|1|
|44|.26787463|256/55/5/256|64/6/1/64|64|24|1|
|48|.26242009|256/73/8/256|64/9/1/64|64|22|1|

Shape control 64/64 throughout. Long COPY 14→15; very-long COPY 8→5; other long/very-long REPEAT/CONCAT all zero. F's current structural generalization remains stable but sequence composition and long formula extrapolation are weak. Host tree primitives explicitly supplied, not acquired independently; single seed public panels, no formal H1 claim. New elapsed time incl verification 39.3907s.

External archive E019-B0-D8-F100-epoch48.zip, 5,437,720 bytes, SHA256 c6d14522a5ef91d5897460d3f86b26f449a4bf9fd7a827bb849b6e1f5e226631. ZIP integrity passed. Includes source/data, original epoch32, new epoch36/40/44/48, optimizer/RNG, histories and per-row predictions, SHA256SUMS. Not binary-published in git. Reproduce in disposable extracted copy: python resume_d8.py F100; python pack_d8.py F100. Next G100; no H/I or beyond-48 training authorized.
