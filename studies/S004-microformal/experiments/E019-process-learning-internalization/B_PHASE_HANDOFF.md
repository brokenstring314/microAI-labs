# E019 — session handoff (2026-12-06)

Read the repository's own instructions and S004 design before acting. This is the current cross-session checkpoint, superseding stale status wording in older reports, not a new training authorization.




## D-D3 — matched absolute vs rotary position pilot (2026-12-06)
Owner approved D-D3; completed fresh DAbs100/DRoPE100 seed42, identical initial tensors and original data, 96,982 parameters each, 512 updates/16 epochs. [Report](B0_D_D3_POSITION_REPORT.md), commit d5158fe. RoPE replaces additive absolute positions with Q/K rotation in all self/cross attention sites. Abs/RoPE train693/885 of1024, new content131/183 of256, new shape1/19 of64, shape control3/33, long5/1 of256, very-long all zero. RoPE shape successes entirely Y-changed19/32, X-changed0/32. Long teacher-forced AX1 token accuracy42.7→64.2%, true EOS0/64 both. Short learning improves, no stable length exact gain; RoPE long peak9/256 at epoch4. All1920 label-free final predictions replayed per arm; pure training8.534/11.277s, full wall21.632/30.993s; unequal compute. External E019-D-D3-position-epoch16.zip SHA256 af9de33a048e18059b629e20e80e014d0518a068f286da135ba7fbe2521b8a19, all26 listed member hashes pass; source, data, 10 full checkpoints, logs, histories, frozen audit. No binary Git publication. Original D100 epoch80 unchanged, no new main selection. Proposed matched 16→32 continuation then separate position-site or copy-head controls only if approved. Single seed reused public panels, not H1.

## D-D2 — exact continuation through epoch80 (2026-12-06)
Owner authorized 48→64 then64→80, both completed. [Report](B0_D_D2_CONTINUATION_REPORT.md), commit 3b77b7b. D100 unchanged 96,982 params, seed42, original data/optimizer/RNG, 2560 cumulative updates. Restored all starting metrics and verified all1920 final target-free predictions after reload. Epoch80 train970/1024, new content61/57/54/58 (230/256, best saved), new structure1/64, long COPY/REPEAT/CONCAT/AX1 7/0/0/0, all very-long zero. Preserve epoch56 best train1009/1024, epoch72 long14/256, epoch76 shape4/64. Epoch64 frozen causal audit completed: 48→64 short/long/very-long paired both-correct373/109/19→368/112/10 of384, L2-H3 local margin effect10.444/4.841/2.026→10.558/5.225/1.395 nats. No new causal audit at80. Epoch64 external ZIP E019-D-D2-D100-epoch64.zip SHA256 43afa67f21b1ede322412b61988bd7c6a495b5cb47bb9fc0ac47120001469b07; epoch80 E019-D-D2-D100-epoch80.zip SHA256 2fc191b6e93f5fa25bd486ca69db36da02dea63e24122aecaaa80a1c4053a961, includes all checkpoints48–80, optimizer/RNG, data, code, history, frozen48/64 diagnostics, verified manifest. External, not binary-published. Internal runner resume_dd3.py is continuation only, not positional control. No further training approved; D-D3 positional experiment remains proposed, single seed/public diagnostic, not H1.

## D-D1 — frozen causal head diagnosis (2026-12-06)
Owner authorized D-D1 only; completed, no training. [Report](B0_D_D1_CAUSAL_REPORT.md), commit 609481d. D100 epoch48 unchanged, all 1920 target-free predictions replayed. Short new-content cross-head ablation: L1-H2 removal 204→48/256 (COPY63→2); L2-H3 removal 204→125/256. Labels one-indexed. 1408 matched source-atom interventions with identical valid prefix at first affected output; short/long/very-long paired both-correct 373/384,109/384,19/384. Bidirectional single-query activation patch local margin effect L2-H3 10.444/4.841/2.026 nats, strongest individual head; L1-H2 .579/.417/.204 despite stronger ablation impact. Suggests functional differentiation, not proven coordination/readout circuit or position-encoding cause. All 16 decoder heads ablated in teacher-forced mode, cross ablations free-running short only; no self free-running claims. Single seed public diagnostic, no H1 or independent confirmation. External archive E019-D-D1-frozen-causal.zip SHA256 2485a401620d9bc2e91e983367348812545139b0834e56aee45b3af78fd22f4d; requires D8 D100 archive. D-D2 48→64 exact continuation proposed, not authorized. Preserve original weights and other arms.

## C/E shared AX1 shortcut — paired frozen audit (latest, 2026-12-06)
[Report](B0_CE_COMMON_SHORTCUT_AUDIT.md) (74ba502). Exact C-GradNorm64 and ERel32 archives restored and checked; independently reproduce 1920 label-free predictions each. No training. Short AX1 paired train both correct170/both wrong86, new content44/20, new structure both correct23/E-only32/both wrong9, shape control55/9. Every atomic X fails both, every compound X in train/content/control passes both. On all448 short AX1 rows each model keeps same attention argmax between template I and first X step; C always picks X start, E picks X start all compound rows, 74/86 atom train. Atom first-X stay C .999596/E .994163. Shared relative-attention/copy shortcut works if X begins I. Frozen oracle forcing first two canonical addresses recovers atom train C86/86 vs E0/86; forcing first two emitted tokens only recovers both86/86, new-content20/20, new structure C9/9 E6/9. Distinct downstream context/state dependency, not isolated stack causality. Oracle diagnostic not autonomous inference. Global-only second-step override fails as general remedy. Single seed/public panels, not H1. Next proposed isolate E context feedback vs output feedback, then controlled source-role/address or training-distribution interventions and multi-seed replication only upon approval. External E019-CE-common-shortcut-audit.zip SHA256 71d05c579a4f0908ed80e33320d0d872109c3a5fa531f622d8e8e9a820aa5079, requires C64 and ERel32 original ZIPs; scripts, paired rows, traces, summaries, logs, checksums. No model replacement or binary Git publication.

## E-D4–D5 — matched E continuation and ERel mechanism diagnosis (latest, 2026-12-06)
Owner approved exact 16→32 continuation E1/E8/ERel, sequential with commits, and frozen ERel checkpoint study. Completed all; no training beyond32. Source epoch16 ZIP and all member hashes verified; each restored model/optimizer/torch RNG/Python RNG and all 1920 target-free predictions, then added512 updates, final reload all predictions match. E1/E8/ERel params92078/92078/92370; train1022/1024/921 of1024, new content252/254/227 of256, new shape4/10/55 of64, long0/0/15 of256, very-long all zero. Added train13.977/15.085/17.386s. See [E1](B0_E_D4_E1_REPORT.md) (7e99e6a), [E8](B0_E_D4_E8_REPORT.md) (c5aea9d), [ERel](B0_E_D4_EREL_REPORT.md) (6f7bc47), [D5](B0_E_D5_FROZEN_EREL_REPORT.md) (f902aa0). ERel AX1 train atom-X0/86 vs compound170/170, new content0/20 vs44/44, shape and control0/9 vs55/55; same failure identities ep20–32. Under TF atomic X first-X mean stay .9940, emission .000025, first I/X1 correct16/20 and4/20; later roles all correct. Composite first I/X1 all correct. Shortcut hypothesis: repeat initial I/address, insufficient distinct template emission and operand start behavior. Long REPEAT X2 boundary global weight ep12 .8080→ep32 .1615, right .1917→.8385, address54/64→11/64, full exact14→0; association not proof of causality, ep16 global .8746 yet exact0. Long termination still fails. No independent validation/H1, no replacement of original E100, C/F/other arms unchanged. Next proposed targeted frozen movement/emission intervention and matched C-GradNorm atom-X audit, then separately approved fresh architecture or supervision control. 
External exact archives, ZIP and member hashes verified, not binary-published:
- E019-E1-epoch32.zip — 6c5716daa98db9daecdb9baa6f814dc5ff5e0e08d782ff651044f9a6f99010d5
- E019-E8-epoch32.zip — 495227de60327181f72ca3e0853c909b7d8d547d3fd093e4c69a9e7bc41f0c8c
- E019-ERel-epoch32.zip — 1bae62abe03d755a74a35d25ea642e07a0447e8507a4d1978c6f294d12dd2e42
- E019-ERel-frozen-checkpoint-diagnostics.zip — 3b1805648c9c010d10ebe95ca956032fa92f424e7f40089449da0c314aea4276
Each model archive includes original and continued full checkpoints/optimizer/RNG/source/data/histories/predictions; diagnostic archive requires ERel32 and contains traces/scripts. Recover via Library ZIP metadata listing if not mounted. Use disposable extraction and verify hashes. resume_e.py starts from16 only. 

## G100 frozen graph/address diagnosis (latest, 2026-12-06)
Owner requested inspecting G; no training authorized or performed. [Report](B0_G100_FROZEN_DIAGNOSTICS.md), commit 09acb408. Exact D8 G48 archive recovered from Library and verified; all 1920 target-free predictions reproduced. Four shared graph rounds, no explicit position encoding or pointer/context feedback. Frozen AST ablation AX1 new content60→16/64, left-only removal46, right-only removal59; shape stays0. Left AST edge duplicates next-token neighbor, train trees all left-combs. Synthetic 20 identical symbols have 12 bit-identical interior vectors after four rounds, making these addresses indistinguishable to attention. Teacher-forced new shape remains0/64; operand-address oracle (reference roles and lengths, no answer claim) raises shape to42/64, long AX1 to21/64, very long to1/64. Suggest fresh matched G vs positional encoding, then separate propagation depth and relative pointer/feedback controls only with approval. External E019-G100-frozen-diagnostic.zip SHA256 b20ace9376d26667c13f6011cbc1e064e188db53cc27b285e9062c9e04b2408f; requires D8 G48; code/raw metrics/logs/member checksums. No other arm or checkpoint changed; single seed public diagnostics, no independent confirmation.

## E-D1–D3 — E addressing/depth/relative-pointer pilot (latest, 2026-12-06)
Owner approved staged E study. [Frozen E diagnosis](B0_E100_FROZEN_DIAGNOSTICS.md) (f496d8c) and [D1–D3 report](B0_E_D1_D3_REPORT.md) (1cdd5109). Original E100 epoch48 unchanged. D1 role-conditioned teacher-forced address traces: long REPEAT X1 514/524 vs X2 179/524, CONCAT Y46/517, X2 75/510; long COPY true EOS2/64. D2 fresh matched depth1/depth8 seed42 92078 params, 16 epochs/512 updates: train879/892 of1024, new content206/213 of256, shape1/0 of64. D3 ERel depth8 +292 trainable relative pointer gate =92370, fresh16 epochs: train797/1024, content64/64/22/44, shape49/64, long10/0/0/1; long REPEAT ep12 14/64 then0 at16, shape ep8 12→ep12 0→ep16 49. All 1920 target-free predictions reproduced after each final checkpoint reload; no stable length improvement, no independent confirmation/H1. No arm replacement or further training authorized. E8 fresh differs from historical E100 ep16 counts; shared initial tensors match, no historical training replay claim. Next proposed matched exact 16→32 continuation E1/E8/ERel, frozen movement/role/termination traces across ERel checkpoints. External E019-E-D1-D3-epoch16.zip SHA256 7ba05384477033b34c704c4870ed95d10f4fba696398ca879a3797fcb5bd6f2f, code/data/15 full checkpoints/optimizer/RNG/history/results/traces/checksums. Library ZIP-type metadata listing recovered D8 E100 exact asset; other historical ZIPs visible but not all verified. No need to request E asset again if Library recovery available. See report for exact restoration commands and limits.

## D14 F closed-loop pilots — 2026-12-06
[Report and recovery](B0_D14_F_CLOSED_LOOP_REPORT.md), report commit c9528ce. Owner approved fresh 16 epochs each of feedback, relative and hybrid candidates. FFeedback 97,657 params, FRelative 93,757, FHybrid 97,917. Same D3 data, seed42, shared base initialization, 512 updates; final 1920 predictions reproduced per arm. New content 255/234/239 of 256; AX1 new shape 64/61/64, long AX1 62/41/62, very-long AX1 60/8/56 of 64. All long/very-long REPEAT/CONCAT 0/64. Relative learned right-child mode ~99% early but switches global at depth5 (all long and very-long REPEAT X[:5]+X); Hybrid right path global saturated after depth1; feedback and hybrid often invalid trees. No general impossibility or H1 claim. FFeedback is promising for AX1, but no new main-arm selection authorized. D13 original diagnostic: [report](B0_D13_FPATH100_BOUNDARY_DIAGNOSTICS.md), external E019-D13-FPath100-boundary-diagnostic.zip SHA256 2fee409d188cc0fb2992a4f584e397e84444b31272cd54e9c54afaf6d16b5e54. D14 external E019-D14-F-closed-loop-epoch16.zip SHA256 237d34f8ad180f024b2067d395a5604b01a399cd3434b14856c88febd2bbf027 includes all checkpoints/source/data/optimizer/RNG/logs/predictions/audit/checksums; binary not published in git. Preserve all original F/FPath and C work. Stop at16; proposed next mode/termination diagnostic and data curriculum control only upon approval.

## D9 C-D5 — GradNorm64 main C checkpoint (latest, 2026-12-06)
Owner selected GradNorm48 as main C training arm; exact continuation through epoch64 completed. C main now C-GradNorm64, 98,055 network +4 controller trainable parameters, 2048 cumulative updates. Original C100, fixed weighted64, DWA48 and GradNorm48 preserved as controls. Train256/256/256/170, new content64/64/62/44, new shape23/64, longAX1 1/64, longCOPY9/64. AX1 exact counts unchanged at every saved checkpoint, same 86 wrong train rows and 41 wrong structure rows at 48 and64; 62 wrong train predictions changed without becoming correct. Mean weights .063923/.067427/.145652/3.722998; added training18.328s, segment wall21.246s. Restored full 48 predictions and all 1920 final predictions verified after reload. Report [C-D5](B0_D9_C_D5_REPORT.md), commit 0e4ebfb. External exact recovery archive E019-D9-C-D5-gradnorm64.zip SHA256 d7627fc1d5d000f317f65b86cbe9bcc8ddcc1badd806be69153b974a854ea4ee; complete checkpoint, controller optimizer, initial losses, RNG, history, scripts, data and paired details. No other arm changed; no extra training authorized. Suggested next frozen diagnosis of persistent AX1 failure subset, rather than treating continued weight concentration as a solution. Single seed public diagnostics only.

## D9 C-D4 adaptive weighting — latest (2026-12-06)
Owner authorized fixed weighted continuation to64 and fresh GradNorm/DWA to48. All completed and final reload verified. See [D4 report](B0_D9_C_D4_REPORT.md) (42fcdc6). Fixed64 still train 1024/1024, new content64/64/58/64, shape0, longAX1 0. GradNorm48 has 98055 network +4 trainable controller logits, train256/256/256/170, new content64/64/62/44, shape23/64, longAX1 1/64; final epoch mean weights .091/.098/.209/3.603, sum4. DWA48 train256/256/256/5, new64/64/63/0, shape0, longAX1 0. GradNorm interrupted at24, exact restored model/optimizer/RNG/controller, finished48; training time summed 52.797s, full wall/eval timing incomplete. Fixed64 extra training8.058s, DWA48 training23.102s. All seed42 public diagnostics, no independent validation, no extra training authorized. Keep distinct candidates, no replacement of original C. External archive E019-D9-C-D4.zip SHA256 f3119902d3ff1186be8773367021305f48b96402df2149aefa6c35aea4620f9e; source, starting D3 checkpoint, new checkpoints, controller optimizer and full predictions, verified member hashes. Proposed next diagnose GradNorm AX1 plateau and role-specific structural transfer, multi-seed replication, constrained weight floor only after approval.

## D12 F-Path100 — exact continuation to 32 (2026-12-06)
Owner requested continuation of D11. [D12 report](B0_D12_FPATH100_REPORT.md). Same 93,497 parameters, seed42/data/interface, exact optimizer and RNG restoration, 512 extra updates, cumulative 1024. Four 4-epoch segments; all 1920 target-free predictions reproduced at every restore/reload. Train 1024/1024 from epoch24, new content 256/256 from epoch28. Final epoch32: new structure AX1 55/64, long COPY/REPEAT/CONCAT/AX1 64/0/0/48, very long 64/0/0/46. Long REPEAT 62/64 exactly X[:5]+X; long CONCAT 50/64 exactly X[:5]+Y[:5]+X; extreme-length suffix retention worsened. Preserve D11 and original F100. External archive E019-D12-FPath100-epoch32.zip — b621b99174a001b7fe195787e0bffc1606d0068e13cc583c089b03fc720459c5, full original/new checkpoints, source, data, optimizer/RNG, logs, predictions and checksums. Single public seed, not H1; no further training approved. Consider targeted boundary diagnosis next.

## D11 F-Path100 — architecture pilot (2026-12-06)
Owner authorized F architecture change and 16 epochs. [D10 frozen diagnosis](B0_D10_F100_DIAGNOSTICS.md), [D11 report](B0_D11_FPATH100_REPORT.md). F-Path100 is a separate candidate, not a replacement for original F100. Add generic depth and local preorder sinusoidal encoding to input tree attention memory only, zero new parameters; same 93,497 parameters, seed42 identical fresh initialization, 512 updates. Train COPY/REPEAT/CONCAT/AX1 256/256/163/256; new content 64/64/34/64, new shape AX1 49/64, long COPY/REPEAT/CONCAT/AX1 64/0/0/51, very long 64/0/0/50. All 1920 target-free predictions match checkpoint reload. Long REPEAT still switches after five prefix characters; 57/64 produce X[:5]+X. Original F100 unchanged; H/I deferred. Single-seed public diagnostic, host tree primitives remain, no H1 result. No training beyond 16 approved.

Recovery archive E019-D11-FPath100-epoch16.zip — c9a2c969d59250d87c51271e6a0ccd0bd305fe190dd2071b23884eb1fb831983. Full source/data/optimizer/RNG/checkpoints ep1/4/8/12/16 and metrics, internal checksums; external attachment, not binary-published. D10 archive E019-D10-F100-frozen-diagnostic.zip — d84e91afa8a3512f20122288b5ffa46066fed516a80cce422990dc8e6215d1d2, requires D8-F100. Keep previous D9 C candidate and all prior records.

## D9 C diagnostic continuation — latest (2026-12-06)
Owner approved ordered C-D1 through C-D6 diagnostic route; D1–D3 executed, D4–D6 deferred because same architecture learned all four fixed-content tasks with early AX1 weighting. Preserve original C100 baseline. New C100 fresh-weighted candidate, seed42, unchanged 98,055 params, 48 epochs/1536 steps, train 1024/1024, new content 64/64/58/64, new structure 0/64, long AX1 0/64. Original C100 remains 256/256/256/5 train. D1 original weights mixed and AX1-only +512 updates both AX1 5/256; AX-only forgetting. D2 fresh AX1-only achieves AX1 256/256 train and 64/64 new by 384 updates; no OOD. D3 AX1 loss weight4 from old checkpoint +512 fails, from fresh initialization succeeds. Frozen AX1 probe: original Y right/global .99756/.00244, fresh weighted .00046/.99951. Path-dependent mechanism selection under tested seed/budget; no architectural impossibility or independent confirmation. See [frozen diagnosis](B0_D9_C100_DIAGNOSTICS.md), [D1](B0_D9_C_D1_REPORT.md), [D2](B0_D9_C_D2_REPORT.md), [D3](B0_D9_C_D3_REPORT.md). Fresh weighted training finished, final verification command timed out after checkpoint and counts saved; separate reload confirmed counts and regenerated identical label-free predictions across two loads. Full original wall/eval timing unavailable.

External recovery archives (not binary published):
- E019-D9-C100-frozen-diagnostic.zip — 4fe7347d9c77f09261d2447e6934a2443cef8ad51caaae8710dfe8f2b1fedc51 (requires D6)
- E019-D9-C-D1.zip — 878eff19ff61de5c70c1e82fb2a2e7e5a60b15f54727de116e4e6e96345060b6
- E019-D9-C-D2.zip — b5c1cc96a07b2dd087db067fad10d8d769bc453048b6043622de576d2e52e96f
- E019-D9-C-D3.zip — bd90c0db536834a4492b1a3d7d96e5154b3871248481899e4dd5112d0a30d540

D/E/F/G unchanged. Suggested next: multi-seed weighted/unweighted replication and fresh structure/length tests, or continue one-by-one architecture diagnosis according to owner. No further training executed or assumed. D4–D6 remain possible future controls; don't treat their deferral as proof of structural generalization.

## Latest D8 continuation — supersedes the earlier checkpoint table

Owner requested D/E/F/G exact continuation to epoch48, one at a time, with a separate commit after each. All four completed and were verified before starting the next. Active A–G are now all at epoch48, 1536 updates each; H/I remain deferred at epoch32. No additional training authorized.

| Arm | Params | New content COPY/REPEAT/CONCAT/AX1 (/64) | New shape /64 | Long AX1 /64 | Report |
|---|---:|---|---:|---:|---|
| A100 | 97546 | 63/44/23/57 | 4 | 0 | [D6](B0_D6_REPORT.md) |
| B100 | 97715 | 64/64/57/64 | 4 | 0 | [D6](B0_D6_REPORT.md) |
| C100 | 98055 | 64/64/64/0 | 0 | 0 | [D6](B0_D6_REPORT.md) |
| D100 | 96982 | 63/53/40/48 | 1 | 0 | [D8-D](B0_D8_D100_REPORT.md) |
| E100 | 92078 | 64/64/64/64 | 15 | 0 | [D8-E](B0_D8_E100_REPORT.md) |
| F100 | 93497 | 64/9/1/64 | 64 | 22 | [D8-F](B0_D8_F100_REPORT.md) |
| G100 | 94055 | 59/48/16/60 | 0 | 0 | [D8-G](B0_D8_G100_REPORT.md) |

D AX1 content 27→48, E new shape 6→15, F new shape 64→64 but long AX1 24→22, G train exact 992→1023/1024 but shape stays zero. No general capability or emergence claim.

New exact restoration archives (external attachments, not binary-published in git):
- E019-B0-D8-D100-epoch48.zip — 7f6af76a6a7c3573300944298b70c972576c6ed4921dc36ceeafc4304000f4fd
- E019-B0-D8-E100-epoch48.zip — 754421dcb8438564f2741258d030f00eee80feeef066e4d75d31a5be53f8287b
- E019-B0-D8-F100-epoch48.zip — c6d14522a5ef91d5897460d3f86b26f449a4bf9fd7a827bb849b6e1f5e226631
- E019-B0-D8-G100-epoch48.zip — c7ba62e5a908ad5c4614018a419ce98f84cecc4a4ab0f628e5b635a48d3ae1df

All include original epoch32 and new epoch36/40/44/48, optimizer/RNG, code, data, histories and per-sample results, internal SHA256SUMS. ZIP integrity checked and original/final predictions reproduced. A/B/C current assets still D6. Use separate extracted working copies. resume_d8.py is fixed 32→48; adapt explicitly for future budgets. Per-arm commits D 948cbe2, E aa82e6b, F f9d9224, G 66e505f. No new model, data or proof-phase gate change. Maintain single-arm training and immediate commit/asset registry to protect against session limits, as owner requested.

## Cross-session binary recovery verification (2026-12-06)

The owner reported another chat requesting already-generated ZIP files. This was a recovery-workflow failure, not evidence that the ZIPs were lost. Search the account-level ChatGPT file Library by exact archive filename (include generated files; list ZIP metadata across folders and paginate if required) before asking the owner to re-upload. Then materialize the matching raw file into the execution environment, verify the repository-recorded SHA256 and archive integrity. The current chat's mounted files are not an exhaustive list of the account Library. Do not publish private Library identifiers in the repository.

Verified recovery in a separate session:
- E019-D12-FPath100-epoch32.zip: 9,785,595 bytes; SHA256 b621b99174a001b7fe195787e0bffc1606d0068e13cc583c089b03fc720459c5; ZIP integrity passed.
- E019-D13-FPath100-boundary-diagnostic.zip: 1,156,808 bytes; SHA256 2fee409d188cc0fb2992a4f584e397e84444b31272cd54e9c54afaf6d16b5e54; ZIP integrity passed.

The Library listing also contains the D9 C GradNorm64, D8 D/E/F/G, and D14 F closed-loop archives. Those additional archives were located by filename but not hash-verified in this recovery check. No model training or checkpoint loading was performed.

This does not constitute binary publication to GitHub. The execution sandbox did not resolve github.com and had no GitHub credentials exposed for a native git push. The available GitHub connector supports text and base64 blob writes, but no direct transfer of these container ZIP files. Git remains the canonical research index, while the account Library currently holds the binary assets. For a genuinely self-contained long-term freeze, publish source, data specification, canonical checkpoint including optimizer/RNG, and SHA256 manifest in verified GitHub storage (normal Git for small stable assets, release assets/LFS when appropriate), then download and verify independently. Keep public-repository contents free of private or credential-bearing files. Until publication is verified, explicitly mark freeze status as external/recoverable rather than Git-complete. No new training budget or model selection implied.

## Essential reading order

1. [Research decisions and owner approvals](B_PHASE_RESEARCH_DECISIONS.md).
2. [D5 continuation and capacity controls](B0_D5_REPORT.md), including B0–D4 archive registry and historical summaries.
3. [D6 A/B/C expanded epoch48](B0_D6_REPORT.md).
4. [D7 E/G/H/I expanded epoch32](B0_D7_REPORT.md).
5. [Matched CPU compute audit](B0_COMPUTE_AUDIT.md).
6. [H/I diagnostics and deferral](B0_HI_DIAGNOSTICS.md).
7. [Original design](DESIGN.md), [Phase A final handoff](PHASE_A_FINAL_REPORT.md), [evaluation contract](EVALUATION_PROTOCOL.md), [data manifest](DATA_MANIFEST.md). Native A8.7 full acceptance and independent seal remain unresolved. B0–D7 are exploratory and not formal H1 results.

## Current checkpoint

All nine families have expanded <100,000 registered trainable parameter controls. All use the same D3 1,024-row synthetic COPY/REPEAT/CONCAT/AX1 dataset, seed42, batch32, 32 updates/epoch. Data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e. Latest expanded checkpoints (not an equal-epoch ranking):

| Arm | Registered params | Epoch | New content COPY/REPEAT/CONCAT/AX1 (/64) | New shape /64 | Long AX1 /64 | Status |
|---|---:|---:|---|---:|---:|---|
| A100 | 97546 | 48 | 63/44/23/57 | 4 | 0 | baseline |
| B100 | 97715 | 48 | 64/64/57/64 | 4 | 0 | efficient pointer mechanism |
| C100 | 98055 | 48 | 64/64/64/0 | 0 | 0 | sequence composition, AX1 failure |
| D100 | 96982 | 32 | 60/51/26/27 | 0 | 0 | still learning |
| E100 | 92078 | 32 | 64/64/64/64 | 6 | 0 | all new content pass, weak OOD structure |
| F100 | 93497 | 32 | 64/5/2/64 | 64 | 24 | tree primitives, structural advantage, weak sequence tasks |
| G100 | 94055 | 32 | 60/41/10/61 | 0 | 0 | graph, learning candidate |
| H100 | 87494 | 32 | 0/0/0/0 | 0 | 0 | deferred |
| I100 | 91113 | 32 | 32/0/0/0 | 0 | 0 | deferred |

A–G are active; H/I deferred by owner after mechanism and cost diagnosis, not proven impossible. B/C/E/F are complementary mechanisms, not universal winners. No new architecture, dataset, or next training budget has been approved after H/I deferral. The next agent should inspect the records and propose a bounded next step, then execute only according to owner instructions. Possible next steps include matched epoch comparisons, capacity/optimization vs OOD diagnostics, frozen-weight mechanism studies, multi-seed and fresh-panel validation. Do not assume 64 epochs, 300K, 1M, or a return to full proofs has been authorized.

## Restore exact assets, not reconstructed lookalikes

The Git repository is the canonical decision/result record. Full executable code, data, checkpoints, optimizer and RNG state remain in externally attached archives, not in git. The available connector did not publish the binary ZIPs. Locate the files in existing conversation attachments/library or request the owner to provide them if unavailable; use the registered SHA256, internal SHA256SUMS, and checkpoint reload validation. Do not train a reconstructed substitute and call it exact continuation.

| Needed asset | SHA256 | Purpose |
|---|---|---|
| E019-B0-D5-epoch32.zip | 3f797ee3834775905458c4082751c5a221938123c51b59087fa3c6fff2088735 | original D–I histories and exact continuation |
| E019-B0-D5-capacity100K.zip | 624f884bf1077c951f58e059d93283ae364709bce9dae41ac71f4fadd0a40498 | D100/F100 epoch32, historical B100 |
| E019-B0-D6-ABC100-epoch48.zip | 4c7cbe23e65f8c1f539b166b8b0132bcf925879466145f5a59d3b47668b8b8f6 | A/B/C100 latest exact resume |
| E019-B0-D7-EGHI100-epoch32.zip | e0f479f9d7b1be2a83f100628bb5230b68e210dace86a2aa3e1b6f7671c87417 | E/G/H/I100 latest exact resume |
| E019-HI-diagnostic.zip | a9cdf3bb056eb36192d192136cba4c5b2e54bf0e7507bf29d90ea21a0e0f8f7a | H/I frozen and intervention scripts/results (requires D7) |
| compute.json | 4e554aba7399a0792106b339febdfdd731671c09b0e2d26204f863d4ad2ab5f3 | raw cost benchmark |
| bench.py | c1146136e0a1679df998009e21da4beb51bc6eace9a14c1fef501eb6b424478e | benchmark implementation |

See D5/D6/D7 reports for exact reproduction commands; some scripts have fixed starting checkpoints or absolute paths and must be adapted explicitly before continuation. Original <=50K archives are registered in D5. Do not overwrite existing checkpoints. After any new run, commit method, metrics, decisions and verified asset registry to git. Prefer uploading source/assets through a verified supported path if available; explicitly disclose missing binary publication. Never infer storage/persistence from prior chat alone.

## Research guardrails

Near-100K ceiling is exploratory, strict registered trainable count; report active params too. Maintain equal-update AND compute-budget perspective, wall time/CPU time, per-task metrics, memory where measured, and host operations (especially F). Recheck actual environment, historically 4 GiB/4 CPU-equivalent with variable CPU type. Single seed and repeatedly inspected public panels are not independent confirmation. Do not conflate fixed task content fit, systematic compositional generalization, autonomous rule composition, and emergence. No blanket impossibility claims. No hidden symbolic answer generation or target access. No claim of completed work without execution evidence.
