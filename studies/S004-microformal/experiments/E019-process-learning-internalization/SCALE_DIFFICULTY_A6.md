# A6 — Nested scale and proof-difficulty panels

Status: exploratory candidate quarantine; 1K/4K/16K generation and formal verification executed. 64K is supported by the CLI but not executed. No neural model, training, final split, or frozen dataset. A1–A5 remain unchanged. See [generator](build-scale-panels.mjs), [statistics](scale-panels-summary.json) and [design](PROOF_CORPUS_DESIGN.md).

## Scope and grouping before augmentation

Scale the A5 primary hidden-judgment proof-execution task only. Reconstruct its 1,515 core source proofs from the 1,590 A1/A2 records; preserve the 75 copy-risk/final-AX/repeated-endpoint diagnostics outside this core. The three supervision views follow A5: common input is the AX/MP instruction program, V0 exact final formula, V1 adds nonfinal judgments, V2 adds proper AX partial-template states. No new primitive computational traces or autonomous proof-search claim. A3/A4 auxiliary tasks are not expanded here; A7 must assign their lineage consistently.

The pre-augmentation grouping is the A2 connected-component manifest (exact alpha endpoint plus recorded lineage). Of 616 total provisional groups, 613 contain at least one core source record. Reserve entire groups containing any core proof with >39 lines or dependency depth >=17 as the provisional long/deep panel. Assign remaining whole groups deterministically using FNV-1a("a6-dev:"+groupId) modulo 10 == 0 for development; all others are training candidates. This yields:

| Partition | Core source records | Groups with core records |
|---|---:|---:|
| Train candidate | 967 | 498 |
| Dev candidate | 108 | 53 |
| Long/deep candidate | 440 | 62 |

Do not describe these as independent or sealed splits. Public source data and existing lineage constraints are not sufficient to establish independence. Exact/alpha program/endpoint checks do not rule out systematic substitution/instance relationships or shared skeletons. A7 may change or quarantine groups.

## Difficulty and controlled expansion

Freeze difficulty thresholds using the source distribution before model results: shallow DAG depth <=7, medium 8–10, deep >=11. Candidate source counts (shallow/medium/deep) are train 332/395/240, dev 31/39/38, long/deep 76/184/180. The training sequence cycles shallow/medium/deep, with deterministic parent ordering within each bucket. Try original proof first, then consistently substitute one goal atom throughout the entire proof by a coded bounded implicational expression with fresh variables. Each accepted program preserves AX/MP dependency structure; verify the transformed certificate against E013 and compare its endpoint to the independently transformed original endpoint. Reapply A5 diagnostic exclusions. Reject any alpha-normalized program matching a reserved source or a previously accepted training program; also reject endpoints alpha-equal to reserved source endpoints (including reserved diagnostics). This is expression augmentation, not discovery of independent proof skeletons.

| Scale | Shallow | Medium | Deep | Source parents | Groups | Unlabeled trees | Labeled trees | Alpha endpoints | AX/MP lines |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 334 | 333 | 333 | 902 | 485 | 495 | 684 | 806 | 27,087 |
| 4,000 | 1,334 | 1,333 | 1,333 | 963 | 498 | 511 | 706 | 3,169 | 108,690 |
| 16,000 | 5,334 | 5,333 | 5,333 | 963 | 498 | 511 | 706 | 12,597 | 434,380 |

All 1K/4K/16K panels are nested prefixes of the same accepted training sequence. Fixed reserved evaluation recipes do not depend on scale. 963 used parents rather than 967 eligible parents because the normalized-program deduplication removes repeated recipes. The 16K count is trajectories, not independent theorem families.

## Verification and distribution

16,000 training + 108 dev + 440 long/deep candidates replayed. 61 normalized duplicate training programs rejected, zero retained exact or alpha-normalized training-program duplicates, zero reserved endpoint/program rejections or copy-risk rejections, zero kernel failures. 320,799 proper partial templates checked across these panels (307,967 in train). Dev and long/deep each retain one alpha-normalized program duplicate; no alpha endpoint or program overlap between those two panels. The two duplicate evaluation rows must be handled at A7 before computing independent evaluation metrics. All train programs/alpha endpoints are checked against all reserved original records.

Training proof depth 1–16 and length 3–39; at 16K max formula size 629 nodes, max formula depth 21, max binding size 233 nodes, variable count 1–10. Mean proof depth 9.09175, mean proof length 27.14875. Additional formula growth from augmentation means a size sweep also changes expression complexity. Do not attribute all differences to sample count alone. Full per-scale and per-difficulty distributions, branching MP counts, variable/formula/binding metrics and JSON lexical-unit proxy counts are in the summary. The 16K target label proxies are V0 1,937,658; V1 108,954,116; V2 178,830,724 (not model tokenizer tokens). Training view counts are 48,000 correlated rows over 16,000 trajectories.

Long/deep group holdout contains 109 genuinely strict-tail records (>39 lines or depth >=17) plus 331 associated easier records. Report strict tail separately. It also contains 63 of the 64 original shared-DAG proofs; the 16K training sequence has only 16 derived-reuse trajectories originating from the remaining shared-DAG source. Thus this provisional reservation confounds length/depth with proof-family and reuse shift; do not use it to claim isolated length generalization. Need explicit matched distribution panels and a distinct structural holdout at A7. Dev and long/deep are public candidates, not sealed tests.

## Reproduction and artifacts

Node >=18, standard library, pinned upstream source from A1:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/build-scale-panels.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-scale-16k 16000
(cd /tmp/e019-scale-16k && sha256sum -c SHA256SUMS)
```

Allowed sizes 1000/4000/16000/64000. New output directory required. CLI checks pinned Git blob hashes for A1, A2, E013, and upstream. It streams common observations, V0/V1/V2 labels and private metadata separately, writes recipes.json, evalRecipes.json, groupManifest.json, summary.json and SHA256SUMS. Use private recipe partitions and prefix selection offline; strip join IDs, recipe fields and order from model features. The final fetched generator at 6fce0af60a8f33d1ce2789c6adba2191f7f594ec ran in connector V8 at 16K, plus a separate 1K invocation whose recipe prefix, metrics and eval recipes matched. Fingerprint a88a441a (noncryptographic FNV-1a; filesystem SHA256 generated by CLI). Native Node wrapper/full JSONL export has not been run in this environment. No upstream corpus vendored. No 64K/256K execution or training.

## Next gate — A7

Before freezing: audit exact/alpha/substitution-instance and skeleton overlap across all sources and candidate partitions, B005/B006 overlap and prior corpus leakage; handle transitive components, group-size feasibility and duplicate eval rows; report shared subproofs and shortcut baselines; construct independent confirmation cases with separate provenance; distinguish strict tail from associated records and control shared-DAG shift. Keep all views, source variants, alternative proofs, errors/repairs and counterfactual panels with their lineage. A7 may conclude the proposed splits are infeasible; do not silently split linked groups. No D/R/M registration or neural training until the protocol is approved.