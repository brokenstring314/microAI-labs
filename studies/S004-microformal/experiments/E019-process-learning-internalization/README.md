# E019 — Process learning and reasoning internalization

**Latest data-growth / RelD pilot update (2026-12-20):** the first neural training on the frozen data-growth corpora is recorded in [R052_R053_DG_RELD_PILOT_REPORT.md](R052_R053_DG_RELD_PILOT_REPORT.md): R052 (DG-1) and R053 (DG-2), same reconstructed 1,040,022-parameter RelD recipe, seed 42, 1024 sampled rows, 512 updates. These are parameter-count-matched reimplementations, not the recovered historical checkpoint; single seed, public panels, no sealed test. See `runs/R052/README.md`, `runs/R053/README.md` and `data-growth/research/lead_audit_v1_local_run_2026-12-20.json` (local execution of the lead's independent DG-1 audit port). DG-1 and DG-2 remain frozen; historical D3 assets remain unrecovered.

**Latest D8 update:** All active A–G near-100K arms now at epoch48. D/E/F/G separately continued and committed; [current handoff and asset registry](B_PHASE_HANDOFF.md). H/I deferred. External ZIP assets are not binary-published in git. No new training budget authorized.

**Current session handoff (2026-12-06):** [Read this first for continuation](B_PHASE_HANDOFF.md). [Compute audit](B0_COMPUTE_AUDIT.md); [H/I diagnostics](B0_HI_DIAGNOSTICS.md). Owner deferred H/I; active A–G only, latest expanded A/B/C epoch48 and D/E/F/G epoch32. No next training budget authorized. Exact training assets are external ZIPs; see handoff hash registry.

**Latest B-phase update (2026-12-06):** [D7: E/G/H/I near-100K at epoch32](B0_D7_REPORT.md). All nine families now have <100K expanded controls; A/B/C at epoch48 and D/E/F/G/H/I at epoch32. E100 achieved 256/256 held-out content examples; H100 costly and poorly fitted, not ruled out. Compute costs explicitly tracked. Binary archives remain external; no formal H1 claim.

**Previous B-phase update (2026-12-06):** [D6: A/B/C near-100K at epoch48](B0_D6_REPORT.md). Owner has raised the exploratory ceiling to strictly below 100,000 trainable parameters; earlier <=50K controls remain. All three expanded GRU-family models reached epoch48; C100 learned held-out sequence composition but not AX1. No formal H1 claim. Binary archives remain external.

**Previous B-phase update (2026-12-06):** [research decisions](B_PHASE_RESEARCH_DECISIONS.md) and [B0-D5 results and archive registry](B0_D5_REPORT.md). B0–D5 exploratory operator experiments executed, including six exact epoch16→32 continuations and three near-100K fresh capacity pilots. The historical Phase A status and acceptance contract below remain intact; no H1 claim, full native A8.7 acceptance or independent seal. The older planning/status passages describe the earlier stages. Binary archives remain external until verified publication.

**Status: planned (design started 2026-12-04).** Successor hypothesis to [E018 final report](../E018-gru-failure-diagnostics/FINAL_REPORT.md), within S004 MicroFormal. No neural training or frozen dataset yet; exploratory conversation-side corpus/import pilots are documented in the proof-first supplement. Historical B, E016–E018 models and B005/B006 remain unchanged.

## Research question

Does learning verified intermediate mathematical transformations induce transferable computational mechanisms in tiny neural networks, compared with learning only final outcomes? Can those mechanisms subsequently operate in a recurrent latent workspace without teacher-provided intermediates?

Start with the classical propositional Hilbert system (AX1/AX2/AX3 and MP) already implemented in MicroProofGen V2. Distinguish syntactic schema matching, substitution, MP, derivability from supplied premises, and logical equivalence. A noninstance of one schema need not be a nontheorem.

Read [DESIGN.md](DESIGN.md) before implementing data, model or training. Stage A is dataset/task design and audits, not a new training run. Stage B selects a small shared compute interface with explicit process generation; Stage C compares supervision; Stage D tests internalization after explicit process competence. No neural architecture or exact dataset size is frozen yet. Parameter ceiling 50,000 trainable neural parameters; CPU-first. No new R/M/D/B IDs assigned until corresponding objects actually exist.

## Gate before first training

Approve and freeze data specification, independent split manifest, inference interface, model/parameter accounting, process and final-loss definitions, budget, symbolic baselines, and evaluation criteria. Use a new experiment run record for every executed configuration. B006 is a public reference and calibration resource, not a sealed test set. Do not train on its targets and then report them as independent evaluation.

## Current next step

Follow the owner-approved [proof-first corpus design recommendations](PROOF_CORPUS_DESIGN.md). First reproduce and persist the pmGenerator proof bank, diversify complete proofs and alternative derivations, then build matched error/repair and counterfactual data, supervision views, and difficulty/scale panels. Audit independent splits before freezing the corpus. Elementary computation traces (unification internals, traversal, copying, comparison) are deferred; existing AX substitutions and MP dependencies remain in proof-level records. No training started.

## A1 implementation status

See [A1 proof bank build and audit](PROOF_BANK_A1.md), [generator](build-proof-bank.mjs), and [verified statistics](proof-bank-summary.json). The pinned import and native constructor pilot produced 1,024 valid certificates in V8; full local export remains pending. All records remain quarantined, without frozen splits or augmentation. Next: A2 alternative derivations and shared dependency structures, then subsequent proof-first work packages. No neural training.

## A2 implementation status

See [A2 alternative derivations and shared dependencies](PROOF_ALTERNATIVES_A2.md), [generator](build-proof-alternatives.mjs), and [statistics](proof-alternatives-summary.json). 566 new verified candidates (438 alternatives for 287 existing endpoints, plus 128 proofs of 64 new constructed endpoints), including 64 proofs with actual derived-line reuse. A1+A2 totals 1,590 candidate certificates; source/endpoint lineage components recorded but no split assigned. Native CLI export pending. Next: A3 matched proof errors, first-error localization and verified repairs. No neural training.

## A3 implementation status

See [A3 proof errors and repairs](PROOF_ERRORS_A3.md), [generator](build-proof-errors.mjs), and [statistics](proof-errors-summary.json). All 1,590 A1+A2 parents covered; 6,228 matched pairs (12,456 observations), 6,228 verified repairs and 2,514 alternate whole-proof witnesses. Distinguish invalid proof from false theorem, and wrong goal from an invalid line. Position skew, duplicate controls and further shortcut audits remain; IDs/export order permuted and IDs excluded from model features. Native CLI export and final splits pending. Next: A4 matched counterfactual proof tasks. No neural training.

## A4 implementation status

See [A4 counterfactual proof tasks](PROOF_COUNTERFACTUALS_A4.md), [generator](build-proof-counterfactuals.mjs), and [statistics](proof-counterfactuals-summary.json). 224 matched panels, 928 observations (800 exact distinct), 96 verified semantic countermodels, 128 goal-switch panels with disjoint MP action sets and 352 label-preserving pairs. All bounded negatives separately proved globally; no false-theorem labels. Native CLI export, broader counterfactual families and final split audit pending. Next: A5 aligned supervision views. No neural training.

## A5 implementation status

See [A5 aligned supervision views](SUPERVISION_VIEWS_A5.md), [generator](build-supervision-views.mjs), and [statistics](supervision-views-summary.json). 14,974 canonical rows, 44,922 aligned views. Primary hidden-judgment proof execution: 1,515 core candidates and 75 diagnostic-only records. A3 and A4 are auxiliary task families, not independent proof counts; V2 adds proper AX partial templates only where new instantiation occurs. No autonomous proof-search or internalization claim; native CLI export and final splits pending. Next: A6 nested scale and difficulty panels, then A7 audit/freeze. No neural training.

## A6 implementation status

See [A6 scale and difficulty panels](SCALE_DIFFICULTY_A6.md), [generator](build-scale-panels.mjs) and [statistics](scale-panels-summary.json). Executed and verified nested 1K/4K/16K primary proof-execution candidates, fixed 108 dev + 440 long/deep candidates (109 strict-tail), group-before-augmentation, 963 used train parents and 498 provisional train groups. 64K supported but unexecuted. These are public candidate partitions, not independent or frozen splits; shared-DAG distribution shift and two reserved-panel alpha duplicates remain. A3/A4 auxiliary views unexpanded. Native CLI export pending. Next: A7 independence/benchmark/shortcut audit and freeze decision. No neural training.

## A7 implementation status — freeze blocked

See [A7 independence audit](INDEPENDENCE_AUDIT_A7.md) and [machine-readable reservation/gate](strict-candidate-reservation-v1.json). Actual A6 16K cross-panel audit fails strict structural/instance independence; transitive grouping produces 287 components, largest 942/1,590. B005/B006 remain calibration only. A strict 1K pilot verified 1,201 certificates; historical archive audit quarantined 12 components (38 evaluation rows), retaining 1,000 train + 64 dev + 99 test candidates. This is a selection manifest, not frozen data. Zero independent long/deep tail; sealed panel, strict scale rebuild, auxiliary remap, remaining legacy audit and native export are pending. **No training authorized.** Do not create a final D object or proceed to model training on this candidate.

## A7-R update

A7-R public candidate repair executed: 16,000 train / 63 dev / 99 internal test / 90 fresh public diagnostic rows. Nested 1K/4K/16K generation and independent replay verified; original A6 remains blocked. See [repair report](A7R_REPAIR_REPORT.md), [final reservation](a7r-final-reservation.json), [scale audit](a7r-scale-summary.json), and [native export entrypoint](export-a7r.mjs). Native filesystem export has not run. Fresh diagnostics are correlated and public; sealed independent confirmation and formal dataset freeze remain blocked. A3/A4 audited separately; no training started.

## A8 initial evaluation pilot

See [capability evaluation protocol](CAPABILITY_EVALUATION_A8.md). Natural-deduction compiler generated and verified 256 proof candidates; actual A7-R 16K stream and historical witness audits executed; eight legacy endpoint-linked rows quarantined, 248 public candidates retained. Deterministic replay and execution scorer controls passed. Severe subtree correlation (conservative components 244/3/1) and uneven difficulty remain; proposed 1200-row matched panel and private seal not complete. Legacy full-program audit, native export and T4/T5 remain pending. No training or formal freeze.

## A8.4 classical and lemma-generation update

See [A8.4 report](CLASSICAL_GENERATORS_A8_4.md). 144 goal-directed classical +64 closed-lemma composition candidates, all 208 kernel verified and classically valid; 194 have finite Kripke countermodels to intuitionistic validity. Actual A7-R 16K, benchmark witness and legacy archive checks pass under specified exclusions. Combined 546 public diagnostic rows have 13 large-subtree components, largest402; no claim of independent families or matched tests. Next A8.5 controlled difficulty/instance panels and family selection, not blind expansion. Native export and private seal pending; no training.

## A8.4 follow-up / A8.5 pilot

See [follow-up report](A8_4_5_FOLLOWUP_REPORT.md). Replayed 546 old certificates and compact DAG controls; 36 shortened, seven crossed 73 lines. Matched 11 length and three joint contrasts; zero natural depth matches. Two direct-search seeds (48K attempts) produced seven AX3 candidates, none short/deep. Constructive closed AX chain association yields 24 same-goal depth pairs (55–73 lines; depth 11–14 vs 27–36; formula node residual confound). Also 16 T1 and 18 T3-F instances. Actual A7-R 16K training screen passes 59/65 units (14 T1, 16 T3-F, five direct, all 24 chain pairs), 83 new programs. Joint 629-program correlation: 18 conservative motif/lineage components, largest 463. New rows remain quarantined pending other audits; no independent-family/finished matched-quota claim. [Matching manifest](a8-difficulty-pilot.json), [chain manifest](a8-chain-depth-pilot.json), [train audit](a8-followup-train-audit.json), [correlation summary](a8-followup-correlation-summary.json). Next: targeted formula-matched controls, independent motifs and remaining audits, not blind expansion. No training or formal freeze.

## A8.5-R / A8.6 public pilot

See [A8.5-R/A8.6 report](A8_5R_A8_6_REPORT.md). Interval DP reconstructs 24 pairs with exact max/total judgment node counts and compact line counts, depth gaps 8–18; all 48 verified and all 24 units pass updated A7-R training exposure screen. Residual binding volume and size histograms differ; one mechanism family. T4 goal-only scorer accepts alternate proofs and both sides of all pairs; 37 public targets, each baseline solves 8/10 B005 positives and 0/24 chain goals under 4096 expansions, zero false positives. Full historical 629 cluster membership saved; six fork/join calibration proofs verified with two uses of one shared derived lemma. Native export entrypoint added but unexecuted due DNS. See [depth manifest](a8-chain-rebalanced.json), [T4 results](a8-t4-public-results.json), [full clusters](a8-followup-correlation.json), [fork/join results](a8-fork-join-pilot.json). No training or independent freeze; T5, legacy/benchmark/new combined audits and A8.7 pending.

## A8.6-T4-R candidate diagnostics

See [T4 candidate diagnostics report](T4_CANDIDATE_DIAGNOSTICS_REPORT.md). Replayed 74 baseline searches; original finite AX/MP closure exhausted all 26 previously unsolved positives without reaching their goals. Reference-augmented formula pools solve zero of these 26 under 4096 expansions; sparse privileged AX injection solves seven; full action oracle solves 34/34. Unordered reference AX-only closure (no MP hints) solves 34/34 in <=181 expansions each, privileged diagnostic only. Goal-only inverse AX consequent matching plus explicit transitivity/identity macros solves 24/24 existing chain goals and 5/10 B005 positives; forward and inverse separate-run union 32/34, not a shared-budget score. Strong construction-family alignment, not independent learned reasoning. [Coverage results](a8-t4-coverage-diagnostic.json), [AX-only control](a8-t4-ax-only-closure.json), [inverse results](a8-t4-inverse-axiom-results.json). No new goals, no training. Next: diverse public ND/classical controls and hard-goal subgoal search, T5 pilot and remaining audits/private seal. Native export unverified.

## A8.6 cross-family T4 / T5 public transfer pilot

See [A8.6 report](A8_6_T4_T5_REPORT.md). Fixed 30-target cross-family panel (15 motifs); prior inverse path 0/30, new classical subgoal solver 27/30 kernel-verified under 256 lines; 34/34 previous positives solved, 0/3 false positives. Three compiler-bound failures preserved; separate 512-line diagnostic solves one. T5 v1 140 rows exposed length shortcut; refined v2 plus five nonempty-law ablations 162 rows/81 pairs across Hilbert/equality/RA, observation-only symbolic baselines correct on all, no actual neural transfer. T5 observations/labels separated, matched schema and semantic pairs, genuine finite models for equality negatives. [T4 results](a8-t4-cross-family-results.json), [T5 refined](a8-t5-refined-results.json), [retained axiom results](a8-t5-retained-axiom-results.json), [replay entrypoint](replay-a8-6.mjs). Initial A8.6 infrastructure completed; A8.7 seal, remaining audit/native replay, architecture/compute protocol next. T5 latent interventions deferred until trained checkpoints. No training or final freeze.

## A8.7 final public closeout — dual acceptance
See [Phase A final handoff](PHASE_A_FINAL_REPORT.md), [data scope](DATA_MANIFEST.md), [machine-readable roles and pins](a87-data-manifest.json), [final audit](FINAL_DATA_AUDIT.md), and [evaluation contract](EVALUATION_PROTOCOL.md). Actual A7-R 16K stream regenerated and checked; 16,252 distinct primary observations, zero direct answer-copy or view-contract failures. The updated 635-program pool has 15 conservative motif/lineage groups; 124 selected, T2 10 representatives in 10 groups. Training exposure screens pass 123/124; H08 flagged B005 calibration, all six fork controls calibration only. Actual 170 benchmark certificates and two historical ZIP archive audits completed under defined exposure tests; reverse-only links disclosed. Public T4 67 goals; T5 162 rows/81 pairs. No expanded quotas or new proof families. [Unified native export](export-a87.mjs) and [minimal reader](read-a87.py) implemented; local native reader smoke passes on two manually transferred actual generated train sample rows for each view and observation-only execution/T4/T5, plus rejection controls. **Exploratory status: architecture design permitted, full native data acceptance pending (GitHub DNS); do not start training yet. Independent confirmation: not ready, no custodian/sealed set.** Native two-export digest and full-reader acceptance commands in final handoff. Before first training freeze B model-specific protocol. No A8.8 or new dataset registration.