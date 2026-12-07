# E019 D-D7.1 — width capacity control, 1M, epoch16
Owner explicitly authorized 1M on original D-D6 data, a separate scientific scale control, not a change to micro-model ceiling. Six fresh arms, 1040022 registered parameters (10.72x 96982), width160 vs48, FF320 vs96, four heads (40 vs12 dimensions), 2 encoder/2 decoder layers, full RoPE, ordinary vocabulary output. Same architecture family but width changes head size and RoPE frequencies, not a parameter-count-only intervention. All eight frozen data hashes verified against D6; original data.json hash 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e; D6-32 source archive hash 2c5c30d0ba14424267d5220906250ac7b7228e5bfea6ebefab3da8f7c493e402 and member checks passed. Same 1024 examples/arm, batch32, AdamW .001 wd .01 grad clip1, seed42, 512 updates/arm. Fresh common initial tensor hash d7687c7e431ab5eb2cd21cc965ed09a5e376b55394d326caa47a2570cf24b02a. No new data, supervision or inference assistance.
## Results
| Arm | Train /1024 | Right X1 span /64 | Right X2 raw /64 | X2 valid /64 | Full AX1 /64 | Isolated X2 raw/EOS /64 | Donor full /64 | Loss |
|---|---:|---:|---:|---:|---:|---|---:|---:|
| T0 |1022|21|19|9|9|19/19|n/a|.005269|
| COPY |1008|58|4|1|1|4/1|64|.004358|
| REPEAT |1008|50|1|1|1|1/1|64|.004001|
| CONCAT |987|64|37|24|24|37/25|51|.018550|
| Y |1002|39|20|20|20|20/20|62|.027296|
| X |991|64|50|50|50|50/50|50|.015582|
Donor training demonstrations all exact (48/48 COPY/Y, 24/24 REPEAT/CONCAT/X), Y span64, CONCAT donor X2 span56, REPEAT donor X2 span64. X2 validity requires parseable EOS-terminated expression; exact role spans use reference offsets; full exact separately checked. Isolated prefix assisted, not autonomous. X2 valid curves ep1/4/8/12/16: T0 0/0/0/4/9, COPY0/1/0/0/1, REPEAT0/1/0/8/1, CONCAT0/16/1/21/24, Y0/0/3/0/20, X0/19/55/59/50. CONCAT full16 at12, REPEAT full4 at12. Paired X2 valid vs same-scale T0: CONCAT both1/add23/lose8/neither32; Y both9/add11/lose0/neither44. Both exceed D6 descriptive +8/64 threshold at16, direct X meets48/64 criterion. COPY/REPEAT add1 each but lose9. Compared with historical 97K at16 (0/0/0/2/0/7), all improve at16, with larger baseline also improving, not all donor types beneficial. 97K at32 0/0/0/0/0/48. No direct right-X examples in T0–Y. All deep X full0/32, depth Y full32/30/32/32/3/30. Matched X-left full64/63/57/63/60/57. Old new-content totals246/241/243/224/241/222 of256, old long15/5/11/6/28/9 of256, old very-long all zero. X2 left-normalized errors30/2/0/3/6/0. Single seed/public reused panel, no independent H1. D6 source diversity differs across donor tasks. Width association and positive behavioral transfer signal, not proof of parameter-only cause, emergence, shared circuit, or universal algorithm. Need multi-seed and matched actual compute before robust conclusions.
## Cost/verification
One deterministic CPU thread/process, quota4, memory4GiB, two batches of three concurrent processes. Pure train seconds T0/COPY/REPEAT/CONCAT/Y/X36.697/36.424/36.167/36.264/36.632/36.064, total process wall71.875/71.540/72.930/72.384/76.281/73.933, ~3x historical pure train cost at equal updates. All2688 label-free predictions per arm independently replayed,16128 total. Sampled full vs incremental argmax agrees on210 valid tokens/arm, maximum final abs logp diff1.431e-5. Peak RSS<=453484KiB/process. No new training after16. Initial streaming runner invocation unavailable, real local processes completed. All30 full checkpoints preserved, optimizer and RNG included. 
## Recovery
Single large ZIP upload failed; split into common ZIP and six checkpoint ZIPs. All seven ZIP CRC checks pass, full74-member SHA256SUMS checked. Extract all seven to same disposable directory, verify SHA256SUMS and DATA-FROZEN-SHA256SUMS, then run bash driver_d7.sh and python audit_d7.py with OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1. Common contains data, source, logs, histories, full results and audit; checkpoints use D6-prefixed names internally, do not confuse with 97K. External artifacts, not Git binary publication.
| Archive filename | SHA256 |
|---|---|
| E019-D-D7-1-1M-common.zip | 4097a0553d78f9b2e1d22540fc91fac4d6030f14b2bad6b9420b071fb717bea0 |
| E019-D-D7-1-1M-T0-epoch16.zip | e14a987932415ef11c715f085e3e9a122f620ddbcd316361ba7c0255236f9f9e |
| E019-D-D7-1-1M-COPY-epoch16.zip | d60a5c67bef9c0d13988b50a66408887216cac9dc1a8fdfdfcf6b06781cf09ab |
| E019-D-D7-1-1M-REPEAT-epoch16.zip | 169bc0b52d81124b84d5b6ee6fd8799db7e00253310ea8641043ef07f1ed22f5 |
| E019-D-D7-1-1M-CONCAT-epoch16.zip | ea75fc915cbf2360d960493fc496dca759c858df154adff60860323a14a30de3 |
| E019-D-D7-1-1M-Y-epoch16.zip | ec22957b0781088ea490ad1f6fcba39cc99a1e9a1bec687bce3ab27c51917006 |
| E019-D-D7-1-1M-X-epoch16.zip | d8bc153acdd3dded6d258adca12539e7d74ef255eda15a582703fdb695ce9dcc |
Fresh-only runner; implement exact continuation and verify prior replay before any further training. Preserve all prior 97K arms and 1M controls. No main selection. Suggested 16→32 exact continuation only on approval, then multi-seed and equal-compute comparison.
