# E-D4 E8 — exact continuation 16→32 (2026-12-06)
Sequential after E1 (7e99e6a). Original E100 unchanged. Same verified E-D1-D3 archive, 92078 parameters, seed42/data/batch32/AdamW .001 wd .01 clip1, deterministic single-thread CPU. Restored epoch16 model/optimizer/torch and Python shuffle RNG, all 1920 target-free predictions reproduced. 512 additional steps, 1024 cumulative. Final reload reproduces every prediction.
|Epoch|Train COPY/REPEAT/CONCAT/AX1 /256|New content /64|Shape /64|Long COPY/REPEAT/CONCAT/AX1 /64|Loss|
|---|---|---|---|---|---|
|16|256/256/134/246|64/64/23/62|0|5/0/0/0|.092990|
|20|256/256/192/256|64/64/40/64|2|1/0/0/0|.058674|
|24|256/256/203/254|64/64/48/61|3|0/0/0/0|.033400|
|28|256/256/248/256|64/64/61/64|1|0/0/0/0|.019633|
|32|256/256/256/256|64/64/62/64|10|0/0/0/0|.009047|
All very-long scores zero; shape control64/64. Added training15.085s, evaluation2.239s, segment wall17.900s CPU17.885s excluding initial verification. E1 and E8 near-identical short fit; E8 shape10 vs E1 4, neither long transfer. Single public seed, no H1; no proof deep stack is universally unnecessary. External E019-E8-epoch32.zip SHA256 495227de60327181f72ca3e0853c909b7d8d547d3fd093e4c69a9e7bc41f0c8c (9651780 bytes), ZIP and member checksums verified. Contains source/data/old and new checkpoints/optimizer/RNG/full predictions/histories. In disposable copy verify SHA256SUMS then OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python resume_e.py E8. No binary publication. Next ERel.