# D10 — F100 frozen tree-transduction diagnostics (2026-12-06)

Owner requested explanation of F's persistent REPEAT failure. No training, optimizer steps, or changes to checkpoint/architecture/data. Exact D8 F100 epoch48 source ZIP SHA256 c6d14522a5ef91d5897460d3f86b26f449a4bf9fd7a827bb849b6e1f5e226631 verified. AMD EPYC 9V74, PyTorch 2.10.0+cpu, single thread. All 1920 original predictions reproduced exactly with targets removed; seed42/public diagnostic, not H1.

## Frozen result

| Task/panel | Exact | Last X correct | First generated segment correct | Correct boundary whole-X copy (conditional path) |
|---|---:|---:|---:|---:|
| REPEAT train | 73/256 | 256/256 | 73/256 | 256/256 |
| REPEAT new content | 9/64 | 64/64 | 9/64 | 64/64 |
| CONCAT train | 8/256 | 256/256 | 8/256 | 256/256 |
| CONCAT new content | 1/64 | 64/64 | 1/64 | 64/64 |

CONCAT in this dataset means XYX. For REPEAT length 2/3/4/5, train exact 48/56,21/73,3/63,1/64; new content 7/10,2/17,0/16,0/21. All short REPEAT outputs have correct length. All long and very-long REPEAT predictions have incorrect length; first non-CONS at depth 5 in 64/64 each. Per-row normalized tree negative log-likelihood train COPY .0009, REPEAT .3947, CONCAT .6142, AX1 .0007. New-content .0009/.4722/.6486/.0007. Conditional path probes construct child states along reference CONS ancestors for inspection, not an autonomous inference intervention; actual suffix correctness separately verified using unmodified predictions. The first 903 train and 240 new-content REPEAT leaf decisions are all copies, 469/903 and 103/240 correct respectively. Training examples jgaac→gjaaa+jgaac, hice→hiic+hice; new content gijhg→gihij+gijhg. No claim that every long case copies correct final X.

## Mechanism and counterfactual evidence

Sequence objects are right-nested CONS lists, so a complete X is an existing subtree only at the suffix of XX/XYX, not at the prefix. AX1 is a binary formula tree where both X occurrences and Y can be copied whole. In AX1, conditional canonical route gen I, copy X, gen I, copy Y, copy X is selected at all five nodes for 256/256 train, 64/64 new content, 64/64 new structure, 64/64 shape control, 22/64 long and 1/64 very long. Long/very-long root and right I construction 64/64 each; operand selection fails. Host parsing, subtree copy and serialization are not acquired neural operations.

Encoder only propagates child-to-parent four times; leaves lack position, parent/context or upward-to-child information. Leaf memory for identical token and role is identical by construction. Root hidden state only receives a bounded-depth view. Decoder child GRU sees parent label, branch and parent state, not selected pointer, previous sibling, or attention context. The query for each depth's left leaf is thus determined by the root state and path; relative scores among available identical-role atom keys cannot depend on their order or on other memory nodes. Output distribution still has context-dependent generation/copy gating, so this is not a proof that the entire architecture is incapable of REPEAT.

Matched examples abcda/abcdb/abcdc/abcdd have bit-identical root states (max abs diff 0); their first 5 leaf decisions are identical copy c,b,d,a,a, producing cbdaa+original X in every case. abcdef/abcdfe likewise have identical root states, same first five copied chars cfdaa, then original X. abcde/abcdf/abcdg/abcdef/abcdeg root state equal in the measured batch. Four rounds mean fifth character is outside the root's receptive field. Different token sets can change available copy candidates; global context is still available through generation head, so equality of root alone does not imply equality of all outputs. The selected leaf-copy route has a concrete structural addressing limitation; current poor training fit is not evidence that larger parameter width alone would fix it. Alternative learned generation route, optimization and data remain hypotheses.

## Next proposals (not authorized)

Prioritize position/context-aware leaf keys (e.g. top-down parent-to-child propagation or generic path encoding) in a controlled comparison; keep input/output semantics and strict <100000 registered weights, count active params, compare equal updates and CPU cost. Separate a decoder read-context feedback intervention from encoder modification; preserve original F100. Optionally short matched single-task vs mixed training to test optimization with original interface. Do not add a host REPEAT/CONCAT operator or silently switch to rope/concat representation; such a representation change is a distinct host-interface experiment, not proof of neural acquisition. No further training approved.

## Assets

External E019-D10-F100-frozen-diagnostic.zip SHA256 d84e91afa8a3512f20122288b5ffa46066fed516a80cce422990dc8e6215d1d2 (ZIP integrity passed). Contains diagnose_f.py, extra_f.py, structural_f.py, results.json, extra.json, structural.json and DIAGNOSTIC_SHA256SUMS. Requires exact D8 F100 archive; extract diagnostic separately, verify sha256sum -c DIAGNOSTIC_SHA256SUMS, then run each script with absolute path to extracted D8-F100 root as sole argument, OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1. Archive not binary-published in git. Raw results.json SHA256 2b2b4d0fb605fd23938e93b6b21e8b4483d38449bcc41315f06d518aa671a680; extra.json 27b949db64180c5420a097494b568265c50137f6dd0e99bbcc239483f522dd61; structural.json dc7effbedf416f300e4d58f03caad93cc891089aee54b9aae3504cf96120c7db. All A–G remain at epoch48; H/I deferred. No H1 result.
