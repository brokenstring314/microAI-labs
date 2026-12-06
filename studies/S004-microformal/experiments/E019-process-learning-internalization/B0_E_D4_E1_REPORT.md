# E-D4 E1 — exact continuation 16→32 (2026-12-06)
Owner approved matched continuation of E1/E8/ERel and frozen ERel checkpoint diagnosis. E1 completed first. Source E019-E-D1-D3-epoch16.zip SHA256 7ba05384477033b34c704c4870ed95d10f4fba696398ca879a3797fcb5bd6f2f; all member checksums verified. Exact epoch16 model/AdamW/torch RNG/Python shuffle RNG restored, all 1920 target-free predictions match previous records. Same seed42/data/batch32/lr .001/wd .01/clip1/deterministic single-thread CPU, 92078 trainable parameters. AMD EPYC 9V74, 4 CPU-equivalent, 4 GiB, Python3.13.5/PyTorch2.10.0+cpu. 512 added updates, 1024 cumulative. Final checkpoint reload reproduces all 1920 target-free predictions. Original weights preserved.
|Epoch|Train COPY/REPEAT/CONCAT/AX1 /256|New content /64|Shape /64|Long COPY/REPEAT/CONCAT/AX1 /64|Loss|
|---|---|---|---|---|---|
|16|256/256/129/238|64/64/21/57|1|6/0/0/0|.113362|
|20|256/256/186/254|64/64/43/63|1|0/0/0/0|.060825|
|24|256/256/216/256|64/64/45/64|3|0/0/0/0|.034779|
|28|256/256/238/256|64/64/52/64|5|0/0/0/0|.026818|
|32|256/256/254/256|64/64/60/64|4|0/0/0/0|.011506|
All very-long scores zero. Added training13.977s, evaluation2.165s, segment wall16.692s CPU16.687s excluding initial verification. Near-perfect train and short new content with depth1, but no length generalization. No conclusion that deep stack is useless on other tasks; single public seed, not H1.
Recovery external E019-E1-epoch32.zip SHA256 6c5716daa98db9daecdb9baa6f814dc5ff5e0e08d782ff651044f9a6f99010d5 (9651044 bytes), member checksums and ZIP integrity verified. Contains original+new checkpoints, source/data, histories and all intermediate predictions. In disposable extraction sha256sum -c SHA256SUMS then OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python resume_e.py E1; script always starts epoch16 and ends32. No binary publication to Git. Next E8, then ERel sequentially.