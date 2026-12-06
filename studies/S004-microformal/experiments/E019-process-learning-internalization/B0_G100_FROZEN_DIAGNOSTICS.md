# G100 frozen graph and addressing diagnostics (2026-12-06)
Owner requested inspection of G. No training or parameter updates. Source main 436e026719567955e05890d2186c0d21f8879c54, D8 G100 epoch48 exact archive SHA256 c7ba62e5a908ad5c4614018a419ce98f84cecc4a4ab0f628e5b635a48d3ae1df verified including all 19 members listed in SHA256SUMS. Original data hash matched result. PyTorch 2.10.0+cpu deterministic, one thread, cgroup 4 CPU equivalents/4 GiB. All 1920 target-free predictions reproduced exactly using instrumented equivalent encoder. 94,055 trainable params. No new H1 or independent confirmation.

## Architecture and hypotheses
G uses token embeddings width72, four directed relation channels (previous/next sequential neighbor, left/right AST child), Linear(288,72), four shared GRUCell message-update rounds, mean-pooled memory initializes GRU decoder, global dot-product attention, copy/generate mixture. AST supplied by host only for AX1 X and Y. Left-child edge duplicates next-token neighbor whenever present (different learned relation channel); right child can jump across left subtree. No explicit positional embedding, no previous attention/context feedback to decoder; decoder reads previous emitted token and hidden state. Four rounds bound receptive field in graph hops (AST shortcuts may span several token positions), not all long-range information absent: pooled global summary exists. All training AX1 trees are left-combs, hence right children are atoms; new structure contains right-branching subtree. Do not mistake use of supplied graph for acquisition of tree algorithm.

## Frozen ablations: exact counts, standard target-free greedy cap80
| Intervention | AX1 train /256 | new content /64 | shape control /64 | new shape /64 | long AX1 /64 |
|---|---:|---:|---:|---:|---:|
| original 4 rounds |256|60|61|0|0|
| remove AST both channels |57|16|2|0|0|
| remove left AST |214|46|34|0|0|
| remove right AST |256|59|59|0|0|
| swap AST channels |124|26|14|0|0|
| remove sequence channels |0|0|0|0|0|
| 2 rounds |80|17|1|0|0|
| 8 rounds |73|18|0|0|0|
Frozen ablation distribution shifts; right-edge removal is nearly harmless on familiar structures, but does not prove right edges never useful or establish a training causality. No increase in shape exact under any ablation. 8 rounds with same weights (untrained iteration count) worsens scores; not evidence trained deeper G would fail. Baseline new shape 11/64 NOEOS, long AX1 9/64 NOEOS. In synthetic COPY of 20 repeated 'a', 12 interior nodes (local indices4–15) have bit-identical final embeddings, all 66 pairs equal; outputs 80 a then NOEOS. Alternating 'ab'*10 has two groups of six identical interior embeddings (30 pairs), predicts 'ab'*8. Same-token equal typed local neighborhoods cannot be distinguished by attention scores under this fixed interface, independent of width; mean pool and decoder still can retain other length/count cues. This does not prove arbitrary-length copying impossible for all graph architectures.

## Teacher-forced role diagnosis
With correct prefix, original exact train256/256, content60/64, shape control61/64, new shape0/64, long0/64, very long0/64. New shape X1 218/260 tokens, Y152/252, X2 183/260, EOS55/64; shape control X1 260/260,Y251/252,X2 260/260,EOS63/64. Long AX1 X1 377/536,Y252/582,X2 303/536, EOS51/64. Thus exposure bias alone insufficient. Operand-address oracle sets attention one-hot to reference source index for X1/Y/X2, leaves I1/I2/EOS unconstrained; correct prefix and predicted-prefix variants run at reference target length INCLUDING EOS. This uses target roles/length, not valid autonomous inference. Exact results:
| Panel | normal teacher-forced | operand oracle teacher-forced | operand oracle predicted-prefix |
|---|---:|---:|---:|
| train |256/256|256/256|256/256|
| content |60/64|63/64|63/64|
| shape control |61/64|62/64|62/64|
| new structure |0/64|42/64|42/64|
| long |0/64|21/64|21/64|
| very long |0/64|1/64|1/64|
Y-only oracle gives new shape13/64; X1-only and X2-only 0/64. New-shape operand oracle resolves X1 and Y token errors but other failures persist. Additional all-address oracle forcing canonical template I indices harms I2 (28/64 vs63/64 normal new structure); same output token can be copied from different positions, so not justified to assume canonical template index is only correct attention. Raw traces retained, operand-only results preferred. On new shape with all-address oracle X2 token245/260, remaining generation/termination issues; no evidence that correct address alone suffices. Oracle diagnostic not scored as model performance.

## Proposed next, not yet authorized
G-D1 fresh matched G baseline versus parameter-free generic position encoding; keep same data, seed42 and 16-epoch/512-update budget initially, count actual params and resources. Distinguish absolute vs relative/local position if justified. G-D2 separate depth (message rounds) and edge/role controls (train matched, not frozen interventions). G-D3 if addressing still limiting, add relative pointer/context feedback under strict <100K cap; no host target positions at inference. Data structural diversity separately controlled, not silently mixed; no early rejection or universal claim. Consider no-AST fresh baseline to separate graph prior from decoder strategy. Preserve original G48 and other arms.

## Reproduction
External E019-G100-frozen-diagnostic.zip SHA256 b20ace9376d26667c13f6011cbc1e064e188db53cc27b285e9062c9e04b2408f. ZIP integrity and internal checksums passed. Requires original E019-B0-D8-G100-epoch48.zip; extract both in disposable working directory, sha256sum -c SHA256SUMS; sha256sum -c DIAGNOSTIC_SHA256SUMS; OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python diagnose_g.py; same for g_extra.py. Code/raw JSON/logs in external ZIP, not binary-published to GitHub. Single seed, repeatedly inspected public diagnostic panels, no claim of independent confirmation.