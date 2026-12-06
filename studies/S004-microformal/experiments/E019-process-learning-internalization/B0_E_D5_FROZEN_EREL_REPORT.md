# E-D5 — ERel frozen checkpoint diagnostics (2026-12-06)
Owner approved matched E1/E8/ERel continuation and frozen diagnosis. No training or weights changed in D5. ERel epochs4/8/12/16/20/24/28/32, same seed42, public diagnostic panels only. Source E019-ERel-epoch32.zip (1bae62abe03d755a74a35d25ea642e07a0447e8507a4d1978c6f294d12dd2e42), source epoch16 ZIP verified before D4. Instrumented teacher-forced step exactly equals original model step logits and attention on every traced step; targets used only as previous correct output and offline reference roles, never as oracle addresses. Raw trace includes movement probabilities (global/stay/left/right), attention argmax, canonical address, emission gate, EOS probability and stack probabilities. Canonical addresses are not the only possible correct token sources. Not independent validation or H1.

## Long REPEAT second-X boundary
|Epoch|Whole exact /64 (greedy and TF counts)|Mean global gate at X2 first token|Mean right gate|Correct boundary address /64|Correct X2 addresses /524|Premature EOS under TF /64|
|---|---:|---:|---:|---:|---:|---:|
|4|0|.4452|.5506|61|109|64|
|8|9|.4500|.5483|38|285|53|
|12|14|.8080|.1917|54|297|38|
|16|0|.8746|.1253|39|243|48|
|20|3|.2641|.7358|18|91|45|
|24|0|.2142|.7857|21|174|46|
|28|0|.2229|.7770|18|158|47|
|32|0|.1615|.8385|11|91|48|
TF and free-running exact counts agree in these panels; no claim per-row equality without paired audit. Gate shift and deterioration are associated, not proved causal: ep16 global reset already high despite zero full exact, other boundary errors coexist. Long COPY EOS correctness ep32 14/64 under TF; long CONCAT premature EOS64/64, long AX1 52/64. Very-long all free-running zero. No length-general solution.

## AX1 atom-X failure
Epoch32 train atomic X (length1) 0/86, composite X (length3/5) 170/170. Short new content 0/20 vs44/44. New structure and shape control 0/9 vs55/55 each. Therefore apparent discrepancy between train and structural exact rates is explained partly by different atom-X prevalence, NOT superior systematic generalization across all cases. Long panels still fail on composite X. From ep20 to32 all train/new-content/new-structure AX1 correctness identities unchanged (86/20/9 failures), despite 26/6/9 wrong predictions changing.
Under teacher forcing ep32 new content atomic X first template I 16/20, first X 4/20, second I20/20, Y62/62 tokens, second X20/20, EOS20/20. Composite X all these correct (I1 44/44, X1 170/170, I2 44/44, Y136/136, X2 170/170, EOS44/44). Atomic X first X step mean stay gate .994034, emission gate .000025; first template I mean emission .000037. In composite X first X mean stay .258351/right .740102, emission .000005. Observed first I copied using global attention, then near-deterministic stay in atomic first-X step. For composite X, copying initial I twice can realize template I and operand-leading I without separate addressing; atomic X requires different symbols in those positions. Example X=g Y=Ide target IgIIdeg, prediction IIIIdeg: first I and first X attention both at source address8 in TF and both predict I. For X=b,Y=f first I points to b and emits b, same source retained for X1 under TF. This supports shortcut hypothesis; do not conclude a causal mechanism without intervention. No host AX1 algorithm provided. Proposed next frozen targeted movement/emission intervention and C-GradNorm matched atom-X audit, then controlled fresh training with task-agnostic addressing changes or separate supervision/data experiment, subject to approval. Do not automatically train to48.

## Matched D4 summary
E1/E8/ERel registered 92078/92078/92370, 32 epochs/1024 updates each, train1022/1024/921 of1024, new content252/254/227 of256, shape4/10/55 of64, long0/0/15 of256. Added training13.977/15.085/17.386s sequential, not a complete FLOP audit. E100 original unchanged; no arm replacement. Single public seed and repeatedly examined diagnostic panels; deep stack not necessary for near-perfect short fit at this budget, not a general conclusion about stack memory.

## Assets
External E019-ERel-frozen-checkpoint-diagnostics.zip SHA256 3b1805648c9c010d10ebe95ca956032fa92f424e7f40089449da0c314aea4276 (17820996 bytes), ZIP integrity and member checksums verified. Requires verified E019-ERel-epoch32.zip. In disposable copy extract diagnostic separately, verify each SHA256SUMS, copy trace_erel.py and audit_erel.py into extracted ERel directory, run OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python trace_erel.py 4 8 12 16 20 24 28 32 then python audit_erel.py. No binary publication in Git. No additional training authorized.