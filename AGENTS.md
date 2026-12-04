# Agent handoff — microAI-labs

Before making changes:
1. Read the root README and the relevant study README.
2. Read taxonomy, experiment and evaluation standards.
3. Inspect the current Git tree and existing run records.
4. Preserve completed experiments. Never rewrite a historical run.
5. Run relevant tests and record exact commands/results.

## Research intent

Study how small models acquire capabilities, generalize and internally implement reasoning. Current programme ceiling: 50,000 trainable neural parameters; CPU-first and low-resource by default.

Initial questions:
- **RQ1 — Minimum scale:** What is the smallest trainable model that learns a specified reasoning capability under controlled conditions?
- **RQ2 — Transfer:** Can a learned reasoning policy transfer to a new formal system with weights frozen?
- **RQ3 — Mechanism:** What representations and causal computational mechanisms implement the capability?

Do not assume a phase transition or claim "emergence" without operational criteria, multiple seeds and strong non-neural baselines.

## Research hygiene

- Keep task, capability, domain, modality, architecture and training method separate.
- Count embeddings, heads, adapters, normalization and every other trainable parameter.
- Report frozen parameters, external symbolic engines, search, memory, wall time and data separately.
- A symbolic engine doing the reasoning is not evidence that a neural policy learned to reason.
- Do not leak benchmark targets to policies.
- Distinguish concrete formula instances from theorem schemas, and axiom instances from derived conclusions.
- Preserve failed runs, seeds, configs and code revisions.
- Prefer small diagnostic experiments before scaling.

## Current state

S001 MicroMath is active. E001 migrates MicroMath v0.1: a bounded classical propositional Hilbert testbed with a trusted kernel, proof replay, three zero-parameter policies and four unit tests. Its fixed formula pool is a declared v0.1 restriction. E002 is reserved for the next S001 dynamic-expression experiment. No neural model has been trained in MicroMath v0.1.

S002 MicroArithmetic is active. E003 studies whether a 9,937-parameter GRU policy can select recursive rewrite actions from explicitly serialized Peano addition definitions. Its verifier and teacher-trace generator are symbolic and must be costed separately. M001 MicroAdder V3 is registered as a 977-parameter direct-addition baseline. Its exact original archive checksum and evaluation summary are recorded in the model card; the raw ZIP is attached to the conversation, not committed to this repository. No S002 training run has been executed yet.

## Next steps

1. Save the original MicroAdder archive locally and verify it with M001's `verify_archive.py`.
2. Run E003 unit tests and inspect generated proof certificates.
3. Train PeanoPolicy with the declared seed/config; create immutable R001.
4. Evaluate validation, held-out and OOD splits with random, untrained and symbolic baselines.
5. Compare M001 and M002 on shared operand pairs, while clearly separating their different input representations and task interfaces.
6. Only then perform representation probes, ablations and causal interventions.

## 2026-12-02 update

M001's three seed weights are now verified and committed as a native safetensors bundle. E003/R004 is an exploratory 8-epoch pilot; see its run README. It failed length generalization and nearly retained performance under an axiom-prefix ablation. Do not mistake this for successful rule understanding. Preserve R004 and the original experiment plan. Full pilot artifacts remain local; commit them before claiming repository-complete reproducibility.

## S003 MicroGo handoff

E004/R005 preserves game E004-G001: 12 moves, GPT-6.2 Black, ELF V2 CPU port White, 32 iterations per white move, next Black 13. Read studies/S003-microgo/experiments/E004-llm-vs-elf/README.md and report.md. Copy immutable artifacts into a writable workspace and preserve later sessions as new globally unused R### snapshots linked by game_id and parent_run. Do not claim Astra Pro or professional-level results. Validate port and predeclare protocol before formal games. M003 is an external frozen reference; obtain and verify checkpoint separately.

## R006 MicroArithmetic diagnostic handoff

R006 under S002/E003 preserves the exact R004 pilot source and checkpoint and new executable mechanistic diagnostics. Verify the run's SHA256SUMS before reproducing on a copy. The rule type is linearly decodable on all sampled splits, but a linear depth readout fails exact extrapolation. Top-probe coordinate patching does not outperform random controls, and counterfactual candidate-path tests reveal a strong length bias. Repeated inner tokens initially amplify then attenuate matched state differences. These are exploratory single-seed findings, not a discovered circuit. Keep R004/R006 immutable; test candidate-length confounds and distributed causal subspaces before modifying M002. Prior R004 archive provenance is superseded only in the sense that its exact checkpoint and training script are now also stored under R006.

## E004 configurable runner

Use E004/play.py for new work; see E004 README for configurable CPU threads, simulations, manual/API play, local checkpointing and limitations. R005 stays immutable; the runner is exploratory and not officially validated. Local mock API tests and a real-weight CPU smoke test passed; no paid API run. Archive new research snapshots per lab standards.

## R007 frozen dynamics handoff

R007 records numerical fixed points and local Jacobian spectra for R004 and three V3 seeds, plus native FP32 propagation and a 101-point state-space slice. PeanoPolicy sampled states converge to a single local root per tested input. V3 seed 43 preserves both carry states for all 48 sampled 100,000-step trajectories; seeds 42/44 show input-dependent memory loss. Seed 43 input 11 remains unresolved. Root solver assignments are not proven basin memberships. All original V3 source, logs and checkpoints are now also archived as the verified original ZIP in M001. Read R007 report and raw metrics before further claims. Next distinguish global switched-system invariance from fixed-input local stability; use finite perturbations, reachable-state transitions and periodic input maps. No retraining or changes to R004/R006/R007.

## E005 controlled diagnostic handoff

D003/B003 created and symbolically validated (346 cases). Read the dataset and benchmark READMEs before any frozen evaluation. E005 is planned: implement R004 checkpoint adapter, no training, no legality masking, per-panel metrics. Treat seen-term cases as calibration and public data as exploratory; do not tune on it or overwrite old runs. The earlier no-training and no-archive statements above are superseded by R004/R006/R007 and M001 archival updates.

## R009 update

E005/R009 evaluated the frozen R004 checkpoint on all D003 panels with a scalar JS GRU adapter. Historical train/validation/test greedy counts, steps and candidate totals reproduced. Read E005/report.md and R009 metrics; do not infer semantic understanding, or attribute failure only to recursion depth. Native PyTorch and comparison controls remain pending. No retraining.

## MicroProofGen handoff

E006/R010 implements generic bounded first-order inverse generation and forward certificate replay. D004 is a verified public smoke corpus, not V2 training data; exact overlap with D003 is recorded. Read docs/microproofgen-roadmap.md and E006 README. Before training V2, implement R004-compatible adapter and independently cross-check with native Peano kernel, choose balanced structural sampling and a disjoint sealed confirmation suite; keep original model architecture fixed in the controlled comparison. No autonomous theorem discovery or neural training yet.

## E007 / R011 handoff

D005 MicroProofGen v0.2 generated and checked 605 local states and 48 rollout certificates; all designated path/rule cells balanced. Read E007 DESIGN/report and run metadata. Do not train from D004 or D003. Run native adapter audit first, then train fresh 9937-param controls A/B/C. Match updates and separately compare candidate budgets. D005 is public, not a sealed confirmation test. Deferred LLM teacher route recorded in docs/microproofgen-roadmap.md; no DeepSeek/API calls for current addition experiment.

## E007 native pilot handoff

R012–R014 completed seed-42 A/B/C runs; R015 interrupted after 16 epochs. C 78/100 D005 single-step and 8/24 complete proofs; old length extrapolation 0/64. Read E007 report and run summaries. Full checkpoint/source archive is local conversation attachment, not yet committed. No multi-seed or compute-matched claim; next use fresh confirmation split and distinguish all-legal classification from designated paths.

## R016 handoff

Arm C reached epoch 32, 832 updates. Exact epoch-16 replay; 88/100 public local test, 14/24 proof test, 14/64 old flat test. Complete resumable state is in conversation archive peano_v2_epoch32.zip, SHA256 recorded in R016. Do not reset optimizer for future continuation. No claim of grokking. See E007 report.

## R017 handoff

C continued to epoch 64 with exact optimizer/RNG restoration. D005 local 94/100 and rollout test 18/24; old flat test regressed 14/64 to 0/64. Preserve epoch32 and epoch64; compare intermediate checkpoints and error dynamics before attributing to grokking. Full resume in peano_v2_epoch64.zip, hashes in R017. No parameter/data/optimizer changes.

## R018 handoff

Arm C continued exactly to 128 epochs. D005 proof test peaked at 20/24 in sampled 88–112 snapshots, then 9/24 at 128; old flat 13–20 test 0/64 at all eight new snapshots. No demonstrated grokking. Keep all checkpoints and complete resume in peano_v2_epoch128.zip, hashes in R018. Diagnose late optimization instability and length-specific failures before changing hyperparameters.

## E008 LocalRuleScorer handoff

User explicitly names local scorer separately, not PeanoPolicy V3. M004 593-param shared MLP trained with exact D005 and E007/C set loss; R019–R021 seeds42/43/44 all pass D005 and old OOD at epoch32. Finite 26-input dominance analysis establishes sufficient fixed-rule conditions (including seed44 despite overlapping global illegal/valid scores). This is not axiom reading or navigation. Full archive local_rule_scorer_experiment.zip contains source/weights/metrics, checksum in E008; archive not committed. Next matched GRU local-read control, then rule-ID randomization and deeper patterns. No change to V2/R018.

## E009 rule-conditioned matcher handoff

M005 phase 1, 985 parameters, R022–R027: all 3 pattern-arm seeds pass both rule-ID assignments on D005 and old 13–20 tests; matched blank-pattern controls fail paired correctness. Only two fixed LHS shapes projected one hop, not general matching. Next shared recursive pattern matcher, held-out pattern structure and depth; separate variable binding. Archive neural_rule_matcher_phase1.zip source/weights/metrics, hashes in E009. No changes to M002/M004.

## E010 phase 2 handoff

M006 recursive matcher 713 params and M007 min-pooled matcher 329 params trained on D006 (depth3 only) in R028–R033. Recursive42/43 perfect primary panels, 43 fails unary at79, 44 at6; native FP32 merge at85/14. Seed42 preserves two distinct states for sampled 4096 repeated unary contexts. Pool42/43 pass finite sufficient fixed-signature score inequalities, pool44 fails; explicit min supplies conjunction, not learned aggregation. All wildcard instances independent, no equality or substitution. Full archive neural_rule_matcher_phase2.zip SHA256 f7c205053ce849b534297e5165ae63bde5cce37d6d7d4a2464c71da06cf4d645; actual source/checkpoints/data remain in archive; repo summaries and metadata. See E010 and B004, preserve prior runs. Next test binary/context switching invariance, then repeated variables separately. Not PeanoPolicy V3.

## E011 PeanoPolicy memory-readout handoff

A/B/C/D 9937-param variants, R034–R045, all three seeds resumed epoch8→32 without changes. B repeated global state injection best (local267/300, proof61/72, old184/192, RIGHT26/42); A256/35/32/7, C251/32/0/7, D234/35/64/12. All twelve correct paired rule rankings at specified RIGHT, but navigation incomplete. B43 old64/64 yet RIGHT2/14; do not equate flat length extrapolation with generic addressing. Archive peano_attention_abcd_epoch32.zip SHA256 14a2d3c923cd09b65e7e7ec2dea6be65aa04e163b7ffa1220d9a66ebad947d0a, source and final full resume states in conversation archive, not committed. E011 metadata records both epoch8 and32. No V3 naming or architecture changes. Next consider B frozen diagnostics or longer continuation, only if requested.

## R046 frozen B43 diagnostic

R038 epoch32 unchanged. R046 exact replay of 14 RIGHT probes, 1190 candidates; five b=0 errors select terminal left ZERO, seven b=1 errors select ROOT. Sampled residual injection trace norm grows to129, gain-zero same weights stays bounded but still fails. Archive b43_frozen_diagnostic.zip, full raw data/source/checkpoint; report limits causal claims. No new training.

## E012 adaptive information injection handoff (planned)

User approved separate E012 and requested registration of the plan, not execution. Read studies/S002-microarithmetic/experiments/E012-adaptive-information-injection/DESIGN.md and pilot-config.yaml. Verify E011 archive and B checkpoint hashes before frozen gain/fusion sweep; record blockers if unavailable. Then lock new diagnostics and run B2/B4/B5/B6/B7 × seeds42/43/44 ×32 epochs. Preserve 9937 or 10034 parameter accounting, identical unmasked observation/action interface, D005 set loss (B7 adds cost), common batch order and separate gate RNG. Proposed p=.5, event gain=.5, B5 RMS threshold=.5, lambda=.01 are pilot defaults to freeze before execution, not tuned results. No R IDs allocated, no E012 runs, no V3 naming, no changes to old run records. Potential MicroDynamics study deferred until cross-task evidence.

## S004 / E013 MicroProofGen V2 handoff

The owner selected exactly three P0 environments: classical propositional Hilbert logic, configurable equational logic, and Tarski relation algebra. SK combinators are excluded; richer foundations deferred. See studies/S004-microformal/README.md and E013. Shared JavaScript source lives in src/microproofgen-v2/. Historical E001/E006 remain unchanged. R049 is an exploratory zero-neural-parameter public smoke run: 17 test groups passed on the authored and fetched source in V8. Node CLI not yet executed. Proof certificates must be replayed against independently trusted system specifications; do not accept arbitrary prior lines or infer nonexistence from bounded search. Do not introduce unprovided mathematical laws. Next build cross-system difficulty pilots and symbolic baselines before choosing a neural model. No training corpus or sealed test registered yet.

## S004 / E014 B005 difficulty calibration handoff

R050 executes 30 positive tasks and constructs 9 explicit negative countermodels across Hilbert, configurable equational logic and Tarski relation algebra. Three bounded paired fixtures test goal and axiom-conditioned action choice. All 240 baseline rows and 39 cases reproduce exactly from fetched source in V8. See E014 report, REFERENCES.md and benchmarks/B005-formal-difficulty/. Public calibration only, no training/held-out claims. Hilbert failures reflect finite formula-pool exhaustion; RA left distribution has a verified 11-rewrite witness but is missed by current search budgets. Do not infer unprovability from search failure or equate candidate counts across interfaces. No external benchmark imported or neural policy trained. Node CLI execution pending.

## S004 / E015 B006 v0.2

R051 expands public calibration to 2120 records across nine task types, exactly three foundational environments. 560 verified positive goals, 250 standalone countermodels, 60 axiom-ablation pairs. See E015 report and B006 README. Use build.mjs to export observations separately from labels and proofs; compact archives are not model inputs. Direct-rule baseline solves 247/560 derivation goals. Witness length is not minimum. No training or sealed splits, no external corpus imported, native Node CLI not executed. Preserve historical B005. Next: group-independent structural holdouts, search curves, and normalized external targets.

## E018 — P0/P1 stop

Original E017 failure separately documented. P0 and P1 done: 16/64 paired subsets fitted by all three seeds; 256 pairs 736/768 correct after 512 updates/seed. Original Global checkpoint continued from 12 to exactly 64 epochs with optimizer and RNG restored; training paired 2359/3600, test 163/720, held-out BCE worsened. All training stopped; P2–P8 require a new owner instruction. Keep original models and external archives unchanged; see E018 report for hashes and limits.

## Latest S004 handoff — 2026-12-04 (supersedes earlier E018 status notes)

E018 is closed with negative results; P0/P1 (through epoch64) and both P2 diagnostics completed. Read its FINAL_REPORT.md. P3–P8 remain unexecuted and deferred, not disproven. E019 has been opened under S004; read its DESIGN.md and README.md. Current gate: trajectory data/task design, independent split and audit, then architecture and supervision protocol. No E019 model selected, dataset generated, run started, or claim of reasoning internalization. Preserve B and all historical checkpoints and reports. Do not train on public B006 then report it as independent evidence. Distinguish syntactic matching, theorem derivability and logical equivalence; distinguish learned transitions from externally supplied symbolic computation. Use the existing 50K neural parameter ceiling and CPU-first policy. Keep test observations free of teacher intermediates. Numeric acceptance criteria and training budget must be frozen before execution.
