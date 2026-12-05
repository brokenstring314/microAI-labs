# E019 A8.7 evaluation contract
Public-development protocol frozen at the task, split-role, scoring-unit and supplied-program interface level. B must freeze architecture, actual tokenizer, seeds, compute/update/token budgets, thresholds, common output format and model selection rules before its first training. No neural result yet supports H1/H2/H3.

## Gate 2 and H1
Given AX/MP instructions including AX substitutions and earlier MP parent references, predict every required intermediate judgment and final formula **without teacher intermediate judgments during inference**. Report exact final formula accuracy and the proportion of whole programs whose required trajectory and final formula are all correct. This is execution of a supplied program, not autonomous proof search. T4 separately requires selecting actions from the goal alone.

V0 = endpoint loss; V1 = endpoint + intermediate formula loss; V2 = V1 + proper partial AX template losses, as defined in A5. All use identical source examples, order/prefix, observation, inference budget and evaluation cases. Exact endpoint is the common metric. If H1 uses full free-running process completion as primary, B must fix a shared trajectory output head/interface and scoring contract for every group before training; otherwise trajectory accuracy for endpoint-only outputs is not comparable and must be marked N/A, not zero. A trajectory consists of ordered line indices 0..n-2 with exact formulas, plus endpoint; missing/extra/invalid/wrong lines fail full completion. No alpha renaming unless separately reported as diagnostic. No teacher repair or extra symbolic execution in learned path; any hybrid baseline is separate and charged. Report per group original program count, tokens actually supervised after tokenization, optimizer updates, parameters, compute/time, inference calls/budget, and target exposure. Match source examples and use compute/token-matched sensitivity controls or explicitly qualify causal conclusions when matching both is impossible. Report teacher-forced metrics separately, never as free-running success.

## Reporting units and claim limits
| Panel | Unit and required reporting | Permitted conclusion |
|---|---|---|
| T1 | 14 base/challenge pairs, individual correctness + both/only base/only challenge/neither | Instance variation within selected public program motifs, not proof of familiar train skeleton |
| T2 | 10 programs/10 conservative groups; per-group count and accuracy, equal-weight group mean; list covered sources | Restricted structural generalization diagnostic within selected length/depth/size bounds; not independent theorem-family coverage |
| T3-L | 11 matched pairs, four outcomes | Length contrast within recorded residual covariates |
| T3-D | 24 same-goal pairs, shallow/deep both correct / shallow only / deep only / neither | Depth contrast within this one chain-association construction mechanism |
| T3-F | 16 matched pairs, four outcomes | Formula-size contrast within selected motifs |
| T3-J | 3 matched pairs, four outcomes | Exploratory joint contrast only |
| reuse | 6 B005-derived controls, H08 exposure flagged | Calibration of shared-lemma handling only |
| T4 | Goal, one success per target; any legal kernel-verified proof within budget | Goal-only public proof search; not H1 execution |
| T5 | Item exact accuracy and pair both-correct; per task/system and adaptation status | Public transfer calibration, H2 depends on held-out exposure and adaptation budget |

T2 uses compact program representatives with <=73 lines, <=18 depth and <=1157 max judgment nodes, shortest per component; observed 27–67 lines, 6–14 depth, 55–507 max nodes. The five fresh structural, two classical-target, one lemma-composition, one ND contraction and one direct-DAG representative are covered; conservative components are correlation groups, not independent theorem families. Report micro and group-macro, not iid intervals. Matched panels share programs; no pooling pair outcomes as independent evidence.

T3-D equal compact line counts, maximum and total judgment formula nodes, depth gaps 8–18. AX substitution volume and formula size histograms still differ; all 24 share one construction mechanism. Keep the four-way table for endpoint and for full trajectory if comparable. Do not call this a perfectly isolated causal depth intervention.

T4 public budget: candidate expansions and kernel derivation calls <=4096 each, proof <=256 lines, max formula nodes 512 and depth 64; retain original observation-specific pool limits. Success requires exact goal and valid kernel certificate; a negative has no valid proof, no-proof on positive is failure, invalid certificates are rejected. Count unknown/timeout/compile overflow separately. Original cross-family 27/30 at 256 lines; three compiler-limit failures 515/846/405 lines remain failures. Separate 512-line diagnostic solves one, not part of the primary score. Never supply a reference proof. Prior symbolic baselines are calibration, not neural gains.

T5 item labels (including candidate indices/sets under the task scorer) and matched-pair both-correct; missing/invalid count wrong. Report fixed/zero-shot, frozen-core fitted readout, and fine-tuned separately; specify target-domain labels seen by readout, support set size, updates and compute, ensure test labels are held out. No learned transfer claimed by the symbolic oracle. H3 intervention requires trained checkpoints and a separate prespecified test.

## Dual gates
Exploratory modeling ready iff pinned data, split, public scoring, complete native export and loader checks pass. With native export pending, architecture design is allowed, actual data not accepted and training not authorized. Once native acceptance passes, B must freeze the first-run protocol before training. Independent confirmation ready iff an independent custodian generates a distinct set under frozen rules, audits exposure/lineage, seals SHA256 commitments and access policy, and fixes evaluation timing before model selection. Neither ready status implies the other. Every previously public row stays development/calibration. No private set or custodian has been instantiated here.

Gate 1 local computation; Gate 2 supplied-program execution; Gate 3 generalization panels; Gate 4 goal-only T4 and T5 transfer; Gate 5 latent internalization/interventions. Gate 0 verifies infrastructure. A8.7 ends A; do not expand A8.5 or create A8.8 solely to fill quotas.
