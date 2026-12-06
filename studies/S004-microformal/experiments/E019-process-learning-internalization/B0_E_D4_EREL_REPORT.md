# E-D4 ERel — exact continuation 16→32 (2026-12-06)
Sequential after E1 and E8 (c5aea9d). Original E100 unchanged. Same verified E-D1-D3 archive, 92370 trainable parameters, seed42/data/batch32/AdamW .001 wd .01 clip1, deterministic single-thread CPU. Restored epoch16 model/optimizer/torch and Python shuffle RNG, all 1920 target-free predictions reproduced. 512 additional steps, 1024 cumulative. Final reload reproduces every prediction.
|Epoch|Train COPY/REPEAT/CONCAT/AX1 /256|New content /64|Shape /64|Long COPY/REPEAT/CONCAT/AX1 /64|Loss|
|---|---|---|---|---|---|
|16|256/256/121/164|64/64/22/44|49|10/0/0/1|.112894|
|20|256/256/190/170|64/64/41/44|55|9/3/0/8|.063427|
|24|256/256/210/170|64/64/51/44|55|7/0/0/7|.042014|
|28|256/256/214/170|64/64/51/44|55|9/0/0/6|.033355|
|32|256/256/239/170|64/64/55/44|55|8/0/0/7|.028373|
All very-long scores zero; shape control55/64 throughout. Added training17.386s, evaluation2.092s, segment wall19.964s CPU19.958s excluding initial verification. AX1 train plateau170/256 from ep20; new content44/64 from ep16; shape55/64 from ep20. Relative pointer improves public shape diagnostic over matched E1/E8 (4/10), but worse short fit and incomplete length transfer. Single public seed, not H1 or independent confirmation. External E019-ERel-epoch32.zip SHA256 1bae62abe03d755a74a35d25ea642e07a0447e8507a4d1978c6f294d12dd2e42 (9701567 bytes), ZIP and member checksums verified. Contains source/data/old and new checkpoints/optimizer/RNG/full predictions/histories. In disposable copy verify SHA256SUMS then OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python resume_e.py ERel. No binary publication. Next frozen diagnostic across checkpoints; no further training.