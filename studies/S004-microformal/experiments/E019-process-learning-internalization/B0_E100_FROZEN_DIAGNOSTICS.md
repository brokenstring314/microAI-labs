# E100 — frozen soft-stack mechanism diagnostics (2026-12-06)

Owner requested examination of E after C/F. No training, no parameter modifications. E100 epoch48 exact external D8 archive SHA256 754421dcb8438564f2741258d030f00eee80feeef066e4d75d31a5be53f8287b retrieved from ChatGPT Library; all 19 internal file hashes passed. Current environment AMD EPYC 9V74, 4 CPU-equivalent, 4 GiB cgroup, Python3.13.5, PyTorch2.10.0+cpu, one thread, deterministic algorithms. Original architecture instantiated from archived d7.py, 92078 params. Instrumented target-free greedy inference reproduces all 1920 archived predictions exactly. No new seed/independent panel; not H1.

## Architecture
GRU encoder width72, embedding54, GRUCell controller, 8 continuous stack slots of width36. Controller sees previous emitted token, previous attention context and current top slot. Global content attention over encoded input, learned soft push/pop/stay (convex mixture of shifted stacks), learned push vector, output emission/copy mixture. No explicit stack supervision, no relative address shift. Neither a discrete stack nor a demonstrated pushdown algorithm.

## Frozen interventions
All short train/new-content tasks originally perfect. On new content (64/task), zero stack before controller and after stack update gives COPY49, REPEAT6, CONCAT0, AX1 1; original all64. Training equivalents 213/20/6/11 out of256. Stay-only with initially zero stack is an equivalent intervention, not independent evidence. Removing stack content is disruptive but is off-distribution and does not prove algorithmic stack use.

| Panel/task | Base | Depth1 | Depth2 | Depth4 | Depth16 | Depth32 |
|---|---:|---:|---:|---:|---:|---:|
| new COPY |64|64|64|64|64|64|
| new REPEAT |64|64|64|64|64|64|
| new CONCAT |64|54|64|64|64|64|
| new AX1 |64|64|64|64|64|64|
| new structure AX1 |15|13|15|15|15|15|
| long COPY |2|8|2|2|2|2|
| long REPEAT/CONCAT/AX1 each |0|0|0|0|0|0|
| very-long all four each |0|0|0|0|0|0|

Runtime depth-only intervention changes zero parameters. Depth4/16/32 produce identical greedy predictions to depth8 on all 1920 rows. Depth2 also reproduces all 1280 train/new-content rows. Depth1 reproduces all train/new-content COPY/REPEAT/AX1 predictions; CONCAT changes 24/256 train and10/64 new. New-content mean push weights COPY .9478, REPEAT .9320, CONCAT .8170, AX1 .9179; push is argmax at all 300/544/770 steps for COPY/REPEAT/AX1 (includes EOS), and at657/769 CONCAT steps, pop26/stay86. Thus deep stack is not needed to reproduce sampled short outputs, although top state is consequential. Cannot infer exact zero contribution from deeper slots or impossibility of learning genuine stack use. Depth1 long COPY 8 vs2 is an exploratory off-distribution result, not an approved replacement.

## Failure shape
New structure 15/32 X-change and0/32 Y-change; matched shape control32/32 each. 12/64 new-structure AX1,24/64 long AX1,59/64 very-long AX1 hit cap80 without EOS. Long REPEAT first5-character prefix correct64/64, full output0/64; 32/64 output length14,12/64 length15; very-long REPEAT60/64 length15. Long CONCAT54/64 length15; very-long CONCAT63/64 length15 or16, no correct lengths. Long COPY often continues after copying first segment: feffih -> feffihfe; long REPEAT adajig -> adajigadaig. Teacher-forced token accuracy incl EOS on long COPY/REPEAT/CONCAT/AX1 .854/.692/.378/.500, very-long .575/.343/.192/.366. All long non-COPY teacher-forced exact0/64, so autoregressive error accumulation alone is insufficient explanation. Teacher-forced metrics are diagnostic only. Global attention, termination, learned phase/boundary representation and data length support remain confounded. Do not claim capacity or architecture impossibility.

## Proposed next, not authorized
First use matched role/length and attention-address traces, then a fresh parameter-matched depth1 recurrent auxiliary-state control vs original E and a genuine stack-use control (e.g. explicit task-agnostic relative address or stack operation inductive bias, separately controlled). Preserve same data/interface for architecture comparison; consider length curriculum only as separate data intervention. Equal updates and measured CPU cost, multiple seeds and fresh diagnostic lengths. No host repeat/concat or oracle boundaries in actual inference. No E continuation authorized; no change to other arms.

## Recovery
External attachment E019-E100-frozen-diagnostic.zip SHA256 cf07c11b82ce30a5c5f647a2c4a898690b5f334b3cb1986d286e9cdad9a25bbc, verified ZIP integrity. Requires original D8 E100 archive. Extract separately, verify both SHA256SUMS, copy diagnose_e.py into disposable extracted D8 directory, run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python diagnose_e.py > diag.log. Output E100-frozen-diagnostic.json SHA256 c64fa80528d7a3abab78708fad05bb41f612abb524923cb526ccf9a08415279d; script SHA256 27f6664572b6a56bf834dda08c62f4ba834a6ff18ed96d4f4f9738a71a9cddf2. No binary publication in Git. The prior handoff's asset-discovery blocker is superseded for E: Library metadata listing by ZIP type located historical archives; search by content failed. Other listed archives are discoverable but not independently restored/verified here.
