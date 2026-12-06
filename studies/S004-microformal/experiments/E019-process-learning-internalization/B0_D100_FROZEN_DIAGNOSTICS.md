# D100 — frozen Transformer diagnosis (2026-12-06)
Owner requested focus on D; no new training, architecture, data, or budget authorization. Exact D8 archive E019-B0-D8-D100-epoch48.zip SHA256 7f6af76a6a7c3573300944298b70c972576c6ed4921dc36ceeafc4304000f4fd; all 19 listed member hashes pass. D100 epoch48 checkpoint SHA256 65c3fdffbd031410ff46d24bdd4c7144cc2c0280f1345947cdb58b0af8adaf4a, data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e. CPU AMD EPYC 9V74, 4 CPU-equivalent, 4 GiB, Python3.13.5, deterministic single torch thread. All 1920 target-free greedy predictions reproduce archived scores exactly. No weights modified. Full teacher-forced vs incremental log-probability comparison on first 32 training rows: max absolute difference 8.583e-6 over valid positions, all argmax equal; not proof of global numerical equality. Audit elapsed 3.647s excluding load.
## Architecture and learning
96,982 trainable weights, encoder2/decoder2, width48, FF96, 4 heads, absolute sinusoidal positions, post-LN, ordinary vocabulary softmax, no explicit copy distribution or tree executor. At epoch32/36/40/44/48 train exact sums 780/926/941/975/974; new content 164/190/196/208/204 out of256. Still learning within distribution; not a monotonic curve, no inference of plateau or impossibility. New structure 0/0/0/0/1 out of64.
## Frozen diagnostics
Teacher-forced exact equals free exact counts on every panel (correct full teacher trajectory implies matching greedy generation in this implementation); role token accuracy reveals errors even with correct prefixes. EOS included in token counts; canonical source addresses computed offline only; never input to generation. Counts:
|Panel|Task|Token correct/total (teacher-forced)|True EOS correct/64|Greedy length exact/64|No EOS at cap/64|
|---|---|---|---:|---:|---:|
|new content|COPY|299/300|64|64|0|
|new content|REPEAT|532/544|63|58|0|
|new content|CONCAT|729/769|64|53|0|
|new content|AX1|752/770|64|53|0|
|long|COPY|364/591|59|44|0|
|long|REPEAT|635/1112|47|7|4|
|long|CONCAT|718/1601|3|1|36|
|long|AX1|810/1846|0|0|54|
|very long|COPY|388/1048|26|18|19|
|very long|REPEAT|742/2034|0|0|53|
|very long|CONCAT|730/2992|0|0|64|
|very long|AX1|1193/3234|0|0|64|
Long COPY exact: length6 5/11, length7 1/12, lengths8–10 0/41. Long REPEAT only length6 X succeeds 3/11, remaining 0/53. Matched AX1 shape control vs new structure token accuracy X1 100%→87.3%, Y 90.5→72.2%, X2 95.4→70.4%; EOS63→61/64. New structure failure not only EOS or output length. Long REPEAT X1 67.7%, X2 44.5%; CONCAT X1 76.1%, Y34.8%, X2 28.8%; AX1 X1 64.0%, Y33.5%, X2 26.9%. Long teacher-forced premature EOS on REPEAT47/64; long CONCAT/AX1 typically fail to stop instead. Both addressing and termination/phase control implicated; not just error accumulation.
## Attention observation
Recomputed QK softmax for each decoder cross-attention head (0-indexed layer/head). Layer1 head2 canonical argmax on new COPY 223/236, long COPY266/527, very long215/984; new REPEAT first X239/240 vs long318/524, very long397/985. Head roles differ (e.g. layer1 head3 new REPEAT second X218/240). Best canonical head for long CONCAT Y87/517 vs short196/231, long AX1 Y46/582 vs short127/198. This is observational, canonical source not unique for repeated symbols, head selected retrospectively; no causal necessity established. Full per-head counts/source mass in archive. 
## Proposed next (not executed)
Frozen head-specific output ablations and source-token interventions with controls; then if owner approves, bounded exact D100 continuation and matched fresh positional encoding/pointer controls. Do not assert absolute position encoding causes failure from observation alone. Keep <100K, same dataset and explicit cost; no native A8.7 acceptance/H1 or independent confirmation claim. Seed42 public panels only.
## Recovery
E019-D100-frozen-diagnostic.zip (14200 bytes), SHA256 982dab78f0063d48df7fc10d0a0c8aecd935a0e7c3c55d517e7e0fd9b8835748, ZIP test passed. Contains audit_d.py, audit_d.log, D100-frozen-audit.json and AUDIT_SHA256SUMS; external conversation attachment, not binary-published to Git. Requires verified D8 D100 ZIP. Extract in disposable directory, verify both manifests, copy audit_d.py beside D8 source/data/checkpoint, run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python audit_d.py. Preserve original checkpoints; no further training authorized.
