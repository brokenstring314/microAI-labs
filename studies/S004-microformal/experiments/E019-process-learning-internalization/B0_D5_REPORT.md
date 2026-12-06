# E019 B0-D5 — continuation and preliminary capacity controls (2026-12-06)

Completed in actual CPU sandbox, PyTorch 2.10.0+cpu. See [research decisions](B_PHASE_RESEARCH_DECISIONS.md). Original D4 archive SHA256SUMS verified before running. No change to A8.7 native/independent acceptance, no formal H1 result. D3/D4/D5 synthetic operator tasks are exploratory; B0 proof smoke used actual generated short A7-R samples before full native acceptance (deviation, not accepted H1 data gate).

## D5 continuation

D–I exact epoch16 checkpoint, optimizer, torch RNG and Python shuffle RNG restored. Each reproduces all original epoch16 metrics, then receives 512 additional optimizer updates (16 epochs), same 1,024 rows, seed42, batch32, AdamW lr .001 wd .01 clip1, one thread/arm, max three concurrent. Each final checkpoint reload check passed. Preserve original epoch1/4/8/12/16 and added 20/24/28/32. A–C historical epoch32 not retrained.

| Arm | Params | Train AX1 /256 16→32 | New content COPY /64 | REPEAT | CONCAT | AX1 | New shape AX1 | Long AX1 | Very long AX1 | Continuation seconds incl eval |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| D | 44182 | 43→104 | 53→59 | 19→35 | 3→5 | 6→15 | 0→0 | 0→0 | 0→0 | 18.85 |
| E | 19818 | 0→119 | 63→64 | 36→63 | 2→15 | 0→29 | 0→0 | 0→0 | 0→0 | 15.09 |
| F | 24489 | 256→256 | 64→64 | 0→6 | 1→0 | 64→64 | 33→54 | 31→21 | 6→2 | 29.65 |
| G | 20055 | 59→193 | 26→53 | 0→17 | 0→4 | 7→43 | 0→0 | 0→0 | 0→0 | 15.55 |
| H | 7734 | 0→0 | 0→0 | 0→0 | 0→0 | 0→0 | 0→0 | 0→0 | 0→0 | 33.86 |
| I | 17611 | 0→0 | 8→9 | 0→0 | 0→0 | 0→0 | 0→0 | 0→0 | 0→0 | 22.72 |

F role diagnostic (epoch, X right subtree /32, Y right subtree /32): (1,0,0),(4,27,31),(8,6,32),(12,0,32),(16,1,32),(20,0,31),(24,2,32),(28,9,32),(32,22,32). E and G demonstrate risk of premature elimination. H/I have poor training fit at tested budget; no conclusion of impossibility. F's structure recovery coexists with length regression.

## Fresh capacity pilot

B100 hidden48→84, embedding24→42; D100 width32→48, FF64→96, 4 heads and 2+2 layers unchanged; F100 width32→64, branch embedding8→16, four message rounds unchanged. Seed42 fresh initialization, same data, shuffle algorithm, batch, optimizer, 32 epochs/1024 steps each, actual total parameters counted. B100 97,715 incl unused MP module, 76,379 used in operator tasks; B historical 33,383 total /26,375 used. Width changes alter initial distributions; these are equal-update exploratory controls, not equal FLOPs or isolated pure capacity causality. All final reload and full label-free inference prediction checks passed.

| Arm | Total params | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content COPY/REPEAT/CONCAT/AX1 (/64) | New shape AX1 | Long AX1 | Very long AX1 | Seconds incl eval |
|---|---:|---|---|---:|---:|---:|---:|
| B100 | 97715 | 256/256/256/256 | 63/64/57/64 | 7 | 0 | 0 | 27.96 |
| D100 | 96982 | 253/209/154/164 | 60/51/26/27 | 0 | 0 | 0 | 44.26 |
| F100 | 93497 | 256/52/5/256 | 64/5/2/64 | 64 | 24 | 2 | 81.04 |

F100 new shape 0,51,62,64,64,64,64,64,64 at epochs 1,4,8,12,16,20,24,28,32. Both X/Y roles 32/32 each at every saved checkpoint from ep12. Very-long AX1 19/64 at ep4 then 2/64 at ep32. B100 achieves perfect train fit, improves new shape from B ep32 0/64 to 7/64, still fails long AX1. D100 improves new content relative to small D but shape still 0. F is supplied generic parsing, tree traversal/construction, whole-subtree copy and serialization; learned selection is not autonomous discovery of these operations. Fixed AX1, narrow public shape contrast, single seed, no sealed test, no general compositional ability claim. Peak cgroup memory observed 1,916,043,264 bytes across sandbox lifetime (not isolated peak). No 300K or 1M run; no new architecture.

## Archive registry and recovery

GitHub currently holds this record and decision log, not the listed binary archives. Actual ZIPs were checked in the execution environment. Preserve original names and recover from conversation attachments or owner copies, verify SHA256 before extraction. Do not claim exact cross-chat resume from Git alone until binary assets are transported. Local GitHub DNS unavailable, connector supports repository text/blob operations but no direct container ZIP upload.

| Archive | SHA256 |
|---|---|
| E019-B0-smoke.zip | 534c8aedfed195b093837388134cfbb9a0fee872b990bde73b80d3b3f80b111c |
| E019-B0-D1-diagnostic.zip | bec55b3a23e3e6161327be0edc1f89faea14954aa46059e161d37bb23a38bcd6 |
| E019-B0-D2-AX1.zip | ac2644b9ccf2178e3c40a3c1a19c7bbec9a3e164a85b99fe449f3ba9cdce3fef |
| E019-B0-D3-epoch16.zip | 409be262114c41cd69ff5c1c9eca89beed2946de0a2417ca640450f43584cdea |
| E019-B0-D3-epoch32.zip | ede571dab49384da196e3b9db56c380f7ff87efdb3dcf0bef6cf14ad955ece4f |
| E019-B0-D4-epoch16.zip | 598641b554b8daa4b33b009f2ddecf41036eaae5b260db6e708f7730f9d19b77 |
| E019-B0-D5-epoch32.zip | 3f797ee3834775905458c4082751c5a221938123c51b59087fa3c6fff2088735 |
| E019-B0-D5-capacity100K.zip | 624f884bf1077c951f58e059d93283ae364709bce9dae41ac71f4fadd0a40498 |

D5 continuation archive includes source, data, full D4 original and continued checkpoints, optimizer/RNG, logs, D5-summary.json, F role diagnostic, SHA256SUMS. Extract, check SHA256SUMS, reproduce from original epoch16 using python resume_d5.py D (repeat E/F/G/H/I) in a disposable copy; python structure_d5.py for frozen audit. Runner starts from epoch16 only; future 64-epoch resume must be adapted explicitly. Capacity archive includes original d3.py/d4.py/original_model.py, capacity_d5.py, capacity_diagnostics.py, data, all 27 checkpoints and baseline histories, per-case predictions, reports, SHA256SUMS. Reproduce python capacity_d5.py B100 (repeat D100/F100); python capacity_diagnostics.py. Data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e.

## Next decision, not executed

Do not abandon D/E/G based on scores at 32; bounded continuation to 64 is justified for still-learning arms. H/I need interface/optimization diagnosis before expensive expansion. Prioritize verifying F100 on multiple seeds and fresh shape/depth panels with no training overlap; compare F width controls and external primitive baseline. If stable, test AX2/AX3 and novel templates; consider 300K only if evidence warrants. No formal H1 training authorization implied.
