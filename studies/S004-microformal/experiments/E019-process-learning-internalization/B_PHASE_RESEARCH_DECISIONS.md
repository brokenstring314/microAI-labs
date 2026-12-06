# E019 — B-phase research decisions and D5 continuation (2026-12-06)

Owner-approved discussion record. This is a research decision log, not a claim of completed training or a modification of Phase A acceptance.

## Research target

S004 asks whether a small learned policy can organize formal computation across explicitly supplied rule systems rather than memorize one system's answers. Distinguish (1) memorization, (2) single mechanism acquisition/generalization, (3) combination of learned mechanisms, (4) frozen-weight organization under unseen rules/tasks, and (5) autonomous acquisition of new mechanisms. E019's immediate work is on basic mechanisms and supplied AX/MP execution; the longer-term target is closer to (3)/(4). Neither ordinary held-out exact match nor a sudden accuracy increase establishes emergence. A universal 100M-parameter emergence threshold is not established; 50K was an experimental constraint, not a natural limit. Do not abandon E019 or assert a capacity threshold without evidence. Keep the <=50K historical arm; explicitly label larger exploratory capacity controls, not a silent change to the original protocol.

## Why revise the methodology

B0 (33,286 parameters; 16 short A7-R train proofs, four public dev proofs) ended with V0/V1 endpoint 11/16 train and 0/4 dev; V1 AX 42/59 train, 1/35 dev, with only correct dev AX identical to train. D1 renaming changed V1 AX 35/49 to 1/49, MP 17/37 to 0/37. D2 AX1 atoms 70/70 train and 30/30 held-out combinations; same-length new subtree shape 0/100 at 2,000 updates despite 180/400 train. These are budget- and distribution-specific observations, not impossibility results.

D3 used 1,024 synthetic examples (COPY, REPEAT, CONCAT, AX1; 256 each), seed42, batch32, 32 updates/epoch. A/B/C 33,286/33,383/33,579 parameters reached epoch32. B AX1 new content 64/64, new shape 0/64. C COPY length OOD 63/64 at epoch16 -> 11/64 at epoch32. D4 added D Transformer 44,182; E soft stack 19,818; F tree transducer 24,489; G recurrent graph 20,055; H gated canvas 7,734; I discrete controller 17,611. Each at epoch16, 512 updates. F new-shape AX1 58/64 at epoch4 -> 33/64 at epoch16 (X-change 1/32, Y-change 32/32); F new content 64/64; long AX1 31/64. F receives explicit parsing, tree construction, subtree pointers and serialization. F/H/I are simplified research prototypes, not faithful paper reproductions; losses, external primitives and FLOPs differ. One public seed does not establish generality. D3/D4 assets currently reside in conversation archives, not presumed present in git.

## Owner's concern and agreed guardrails

Do not prematurely reject architectures at 16/32 epochs or one small width: inadequate optimization, model capacity, data distribution and architecture/interface constraints remain confounded. Label unobserved capabilities as “not acquired under tested budget”, not impossible. A poorly fitted train set is evidence to diagnose optimization/interface before drawing OOD conclusions. Good train fit plus low OOD suggests generalization problems, not proof of an architectural impossibility. Preserve early checkpoints when OOD degrades. Treat repeatedly consulted public panels as diagnostics; do not claim independent confirmation. No test labels or symbolic repair in model inference; external primitives and cost explicitly accounted.

## D5 staged roadmap (approved)

1. Preserve D3/D4 artifacts and exact continuation state where feasible: source, data/hash, checkpoints, optimizer and RNG, metrics, version information. Git is the persistent research record across chats; do not claim binary publication unless verified. If attachment transport is blocked, register hashes, exact archive names and recovery instructions.
2. Continue D–I from epoch16 to 32 with original data, seed42, optimizer, batch32, same architecture. Verify restored checkpoint scores; retain epoch20/24/28/32. A–C historical epoch32 are references. Record loss, training and OOD exact counts, structure role/length diagnostics and resource usage; compare curves rather than only final rank.
3. Consider 64/128 epochs in bounded segments depending on loss and learning dynamics, not a mandatory exhaustive sweep. Include delayed-learning sentinels rather than selecting solely by early OOD score. Keep alternatives deferred, not eliminated.
4. Small capacity pilot: representative B, D, F near 100K parameters, fresh matched seeds and identical data/interface within each family, initial 32-epoch budget with checkpoints. Count actual trainable/active parameters; compare equal updates and record wall time/compute. If meaningful, consider 300K; 1M only after resource measurement. Width changes may alter optimization and inductive bias; do not overclaim a causal threshold. Multiple seeds before substantive claims.
5. Once basic operators are stable, broaden independent sampling and structure/rule templates, then return to AX2/AX3, MP and supplied proof execution with V0/V1/V2. T4 autonomous search, T5 transfer and latent internalization remain later. Native A8.7 gate and independent sealed-set blocker remain as recorded in Phase A. D3/D4 synthetic operator pilots are not H1 results.

## Resource policy

Current execution sandbox roughly 4 GiB RAM, 4 CPU-equivalent quota in the observed environment; actual allocation can vary. Use bounded parallel single-thread jobs, checkpoints, measured peak RAM/time; no assumption of continuous background execution. Owner's laptop is not continuously powered; local/cloud are optional supplementary compute. Prioritize agent-operable, recoverable experiments. No large exhaustive parameter x architecture x epoch grid. Do not mistake a reduced resource priority for a negative scientific result.

This note records approved direction, not a new frozen formal protocol. Actual run records must distinguish completed, partial, deferred and failed work.

## D6 owner decision (2026-12-06)

Exploratory parameter ceiling now strictly <100,000 trainable parameters, counting all registered trainable weights including inactive modules. Historical <=50K controls preserved. A/B/C width-matched near-100K controls to epoch48; see [D6 report](B0_D6_REPORT.md). No 300K or 1M authorization implied. Keep budget-specific interpretations, retain checkpoints, no architecture elimination based on one run.

## D7 resource observation (2026-12-06)

Owner highlighted architecture-dependent training resources/time. Parameter ceiling alone is insufficient. H100 required roughly 9.5x G100 elapsed time in the D7 run, despite fewer parameters; timings include evaluation and contention. Record architecture-dependent compute, training and evaluation wall time, CPU time and peak memory where measurable. Distinguish equal-update from equal-compute comparisons. Preserve slow-learning architectures rather than silently rejecting them, but prioritize bounded diagnostic runs for costly and poorly fitted arms. See [D7](B0_D7_REPORT.md). No new training budget selected yet.

## H/I prioritization decision (2026-12-06)

Owner agreed to pass/defer H and I after D7, the compute audit, and exploratory internal diagnostics. Preserve architecture definitions, all original checkpoints and negative results; no additional H/I training is requested. H100 (87,494 parameters, 32 epochs) had 8/1024 train exact and 0/256 new content, approximately 327 ms/update. Fixed local propagation imposes a receptive-field limit; short-sample fitting and additional COPY learning show it is not universally incapable. I100 (91,113 parameters, 32 epochs) had 122/1024 train exact and 32/256 new content, approximately 33 ms/update; frozen teacher-forced state inspection showed only 3 output states used out of 76, with frequent failure to terminate on complex tasks. These observations motivate deferral, not a proof of architectural impossibility. The active comparison set is A–G; B/C/E/F are promising complementary mechanisms, A is a baseline, D/G remain learning candidates. Reopening H/I requires a specific mechanism hypothesis or changed resource budget. No further training is authorized by this decision alone.


## D9 C main-arm selection (2026-12-06)
Owner selected C-GradNorm48 as main C and authorized continuation to64 only. Keep earlier C variants as immutable controls. Exact continuation completed; see B0_D9_C_D5_REPORT.md. No architecture, data, weighting rule or further budget change authorized. Persistent plateau despite weight concentration calls for targeted diagnostics, not a universal impossibility conclusion.
