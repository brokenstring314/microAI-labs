# E012 — Adaptive Information Injection

Status: **planned**. Approved as a separate experiment within S002 MicroArithmetic, not a PeanoPolicy version release. No training or frozen intervention has been performed for E012. B labels denote arms, not new M-series model IDs.

## Motivation and prior evidence

E011 compares A/B/C/D using the same 9,937-parameter shared GRU, D005 and multi-positive set loss. At epoch 32, B (fixed residual reinjection of the original 48-dimensional expression state) achieved local 267/300, complete proof 61/72, old operands 13–20 184/192, RIGHT probes 26/42 across seeds 42/43/44. R046 (frozen B43) separated correct within-position rule ordering from global candidate ranking. Its sampled long incorrect left path grew in L2 state norm from about 3.9 to 129; a gain-zero intervention with identical weights reduced this to about 5.2 without correcting the address. These are recorded exploratory findings, not proof that all B states diverge, that A originally retained the same information, or that B learned general tree navigation.

The research question changes from whether expression information can propagate to whether a tiny controller can choose when and how strongly to read a fixed memory, without destroying useful intermediate state.

## Research questions and falsifiable hypotheses

- Necessity: can intermittent reads preserve performance relative to reading every step?
- Timing: does read demand vary across ROOT, LEFT, RIGHT, INNER, path depth or preceding state?
- Autonomy: can a learned gate choose a useful read policy using task loss alone?
- Generalization: can such a policy retain both rule applicability and addressing under novel/deeper tree shapes?
- Stability: bounded fusion removes the coordinate-growth failure mechanism; this is not sufficient for correct addressing.

Hypotheses: bounded fusion eliminates the unbounded residual-state mechanism; stochastic training may reduce dependence on repeated reads; learned gating may outperform constant or exogenous schedules on novel shapes; a read penalty may reduce gate mass at comparable task accuracy. Null or negative results remain valid and must be archived.

## Controlled interface

Reuse E011 exact prefix, candidate suffix, 24-token vocabulary, shared Embedding(24,16), GRU(16,48), Linear(48,1). Keep expression encoding m=h_E; initialize candidate state with m. For each path token (including ROOT), compute q_t=GRU(e_t,h_{t-1}) then fuse. RULE and END use the original recurrence with no added injection. Do not expose target node types, child types, AST edges, rule applicability, correct path or verification feedback to the model. The external environment enumerates all nodes × two rules, unmasked, then greedily selects and verifies one action. Same D005 train 405 groups, validation/test 100 each, proof validation/test 24 each; no test examples used for training.

## Planned arms

| Arm | Formula at path step | Trainable parameters |
|---|---|---:|
| A (reference) | h=q | 9937 |
| B (reference) | h=q+0.5m | 9937 |
| B2 | h=(1-0.5)q+0.5m | 9937 |
| B4 | h=(1-g)q+gm; g=0.5z, z~Bernoulli(0.5) during training | 9937 |
| B5 | h=(1-g)q+gm; g=0.5 if norm(q-m)/sqrt(48)>0.5, otherwise 0 | 9937 |
| B6 | g=sigmoid(w^T concat(q,m)+b); h=(1-g)q+gm | 10034 |
| B7 | same as B6, with lambda times mean(g) added to task loss | 10034 |

B1 (tanh(q+alpha*m)) and B3 (48 independent learned gates, 14641 parameters) are secondary candidates, not part of first 15 training runs. The numbering preserves previous discussion. The B5 distance is a heuristic, not a measure of missing information; deliberately tests an inexpensive observable. B4 deterministic primary inference uses g=0.25, the mean gate; nonlinear recurrence means this is not expected-output equivalence. Also evaluate seeded stochastic inference as a secondary sensitivity analysis, using common random numbers by path depth within each expression/group, never choosing a favorable random mask after observing labels. Training B4 uses one shared Bernoulli mask per expression and eligible path step across all candidates to avoid differential random advantage and padding effects. Separate random stream from batch permutations; log seed derivation and masks or RNG state. B4 tests stochastic training plus deterministic mean inference, not sparse inference savings.

B6/B7 gate is scalar shared across all steps and candidates, 96 weights + 1 bias. Initialize w=0,b=0 (g=0.5); initialize base weights identically to matched seed B2 before constructing gate. B7 penalty lambda=0.01, averaged over actual path-token gates (no padding), first per candidate, then per expression group, then batch mean; empty eligible sequence contributes zero. Gate mass is a proxy for information mixing, not actual memory traffic or compute savings. The sigmoid is a soft gate, not a hard call/no-call controller. Later hard gating or expert routing is a separate experiment.

**Planned defaults chosen to make implementation unambiguous**: p=0.5, per-event alpha=0.5, B5 RMS distance threshold 0.5, lambda=0.01. These numeric choices were not separately approved by the user and are proposed pilot defaults, not measured optimal values. Freeze them in a versioned config before first training; changes must be explicit new runs, selected only on validation.

## Stage 0 — prerequisite and frozen interventions

Recover E011 epoch32 archive and verify SHA256 14a2d3c923cd09b65e7e7ec2dea6be65aa04e163b7ffa1220d9a66ebad947d0a, exact source, D005 hashes, and B checkpoints for R037/R038/R039. Reproduce their recorded baseline metrics; if artifacts are unavailable or mismatched, report the blocker, do not claim a resume or reproduction. With each checkpoint frozen, scan alpha in {0,0.05,0.1,0.25,0.5,0.75,1} under additive, tanh and convex fusion. Record actual scores, ranks, norms, proof success, all seeds and settings, including failures. Alpha=0 in tanh arm still applies tanh; label distinctly. Gain-zero with frozen B weights is not independently trained A. No selecting on public test metrics. Frozen changes are mechanistic interventions under distribution shift, not estimates of performance after training.

## Stage 1 — matched training

15 new training runs: five arms B2/B4/B5/B6/B7 × seeds42/43/44, from scratch, 32 epochs, batch16, AdamW lr0.001 weight_decay0, clip1, 832 updates and 572096 candidate scores per run if exact original batches reproduced. Use same seed-specific base initialization and batch order, independent gate RNG, identical data and set loss L_task=logsumexp(all scores)-logsumexp(legal scores), averaged across expression groups. B7 changes objective by adding read cost; B6/B7 add 97 parameters. A/B reference E011 at 32 epochs; re-evaluate archived weights on new diagnostics; if exact replay unavailable, document fresh controls separately. Save epochs4/8/16/32, full optimizer and all RNG states, exact source/data/config hashes. CPU one thread per process, precision and hardware measured. Report elapsed time, candidate counts, path steps, gate invocations, and compute proxy; matching updates/parameters does not imply matching FLOPs.

## Stage 2 — evaluation

Public historical panels, for comparison only:
- D005 single-step legal top1 and full verified proof completion; report validation and test separately.
- old 13–20 pairs (64 per seed) and original 14 RIGHT probes; report target within-node rule ranking and global rank separately.
- fixed input traces from R046, b=0 and b=1, both legal/illegal scores and norms; all seeds.

New diagnostic design (to be generated, versioned and checked before training):
- Operand lengths up to 512, with explicitly recorded pairs and matched small controls.
- Target depths 1,2,4,8,16,32,64,128.
- Left subtree lengths 0,4,8,16,32,64,128,256,512 while right target is fixed.
- Novel mixed LEFT/RIGHT/INNER path shapes; matched legal/illegal counterfactuals; interference from structurally similar but illegal nodes. Use an independent symbolic verifier; where multiple redexes are necessary, report all-legal ranking and target-specific ranking separately rather than falsely calling other legal choices illegal.
- Exact-expression and pattern overlap audits against training and all public splits; distinguish public diagnostic design from independent sealed confirmation. Predeclare sampling seed, exact counts, generator and hashes; no claim of a sealed suite until it exists. Keep all-arm resource limits identical; separate timeouts from invalid actions. Set rollout budget from ground-term rewrite potential (or disclose a common explicit cap and failures caused by it), not the old 512 cap when it would preclude valid long proofs.

Metrics: top1 legality, verified completion, per-step validity, legal target rank (tie rule preorder), rank percentile, max-illegal minus max-legal score, same-node rule margin, error-path distribution, L2 and max absolute state norms, state trajectories, gate distributions by path token/depth/role, mean gate mass per path and per group, perturbation sensitivity, timing and compute. A bounded 48-dimensional GRU with convex fusion and initial/memory coordinates in [-1,1] satisfies ||h||_2<=sqrt(48) (up to numerical tolerance); verify all relevant states. A bounded score is not a guarantee of correct ranking or stable retained information.

Pilot reference targets (not statistical proof): complete proofs at least 61/72, old flat completion at least 184/192, RIGHT >26/42, no coordinate-bound violation for convex variants. Report each seed, not just aggregate; seek consistency across seeds and fresh structural panels. Compare B4 against B2 and an optional deterministic g=.25 control to isolate stochasticity from mean strength; compare B5/B6 against fixed gates matched on mean gate mass using validation only; compare B7 against B6 for cost-performance tradeoff. These extra controls require separate runs beyond the first 15. Do not claim causal importance from gate correlations alone: evaluate frozen gate interventions (constant, permuted by step, ablated) with matched mean and report shifts.

## Future direction

If this demonstrates a useful transferable reading strategy, repeat in Recursive Matcher (M006) and MicroAdder (M001), with appropriate memory semantics and independent benchmarks. A future MicroDynamics study may examine recurrent information retention, state stability and adaptive compute across tasks. Do not allocate a new study ID yet; no evidence of general autonomous tool use, universal reasoning or compute savings. Keep E011/R046 and existing LocalRuleScorer/matchers intact.
