# A8.5-R / A8.6 — depth controls and goal-only search

Status: executed public development pilots; no neural training, frozen independent benchmark, or authorization to train. Prior artifacts remain immutable. Follow owner priority: use existing 24 chains; do not expand by random search.

## A8.5-R: exact node-budget controls

Interval DP retains a representative for (dependency depth, max formula nodes, summed formula nodes, max formula depth) per interval, reconstructs AX1/AX2/MP association, exact action hash-consing, checks root reachability, copy risk, full E013 certificate replay and actual DAG metrics. Merge depth max(dL+1,dR+3). Select minimum total-node difference among retained summaries, depth gap as tie-break. Not a claim of globally optimal matching over all compression patterns.

48/48 original programs revalidated. The requested first-chain pair (67 lines, 197 max nodes, depth 18 vs 33) replays, with total nodes 4697 vs 5221. Improved first pair: 67 lines, depth 10 vs 24, max 179, total 4249 and nonfinal 4210 on both sides. All 24 selected pairs match exactly on max and total judgment nodes, max formula depth, compact lines, AX counts, atom count and derived reuse. Shallow depth 9–12; deep 19–27; paired gap 8–18. 48/48 selected programs verified; 40 unlabeled shapes (old eight). Actual AX binding node volume differs by 4–16 nodes per pair; judgment node histograms differ, so not a perfectly isolated intervention on depth or token count. One construction family, not 24 independent families.

Re-run actual 16K A7-R stream fingerprint 414827c6 for new shapes: 24/24 units pass specified full shape, endpoint alpha/bidirectional instance, nonfinal alpha/forward instance, binding-root alpha checks. 271272 endpoint and 775991 forward intermediate comparisons. No claim of semantic-equivalence/arbitrary-subterm independence. Legacy/benchmark exposure and complete new combined cluster audit pending; quarantine remains.

Artifacts: rebalance-chain-depth.mjs, a8-chain-rebalanced.json, a8-chain-rebalanced-train-audit.json.

## A8.6: T4 public pilot

Goal-only observation: trusted system, goal, goal atom alphabet, bounds; no proof, target-dependent private pointers, reference lengths, labels or family. Output AX substitutions and MP references, any valid proof accepted. Baseline finite pool deterministic from goal/subterms/bot and small compound formulas, max 18 entries; both search arms use same AX universe, differing order (fixed vs goal-structure priority). External indexed MP proposal generation and AX candidate enumeration explicit; not neural inference. Scorer allows arbitrary valid bindings within symbol/formula bounds (not restricted to baseline proposal pool). Per-target expansion/derive limit 4096, final proof length 256, formula nodes 512 and depth 64. Independent scoring/replay derivations counted separately. No guarantee of compute parity: goal priority calculation and queue selection differ. No theoremhood claim from exhaustion.

37 unique targets: 10 B005 positives, 3 B005 negatives verified by truth table, 24 existing chain targets. Both methods 8/10 B005 positives, 0/24 chain targets, 0/3 false positives. Both miss H09/H10; all chain targets exhaust budget. Fixed/goal expansions 125128/121673, total kernel derivations 125332/121781, AX proposals 228661 each, MP proposals 8897/7613. B005-only expansions 26824/23369 (12.88% fewer goal-ranked). Direct AX cases each one expansion goal-ranked; fixed 121/1424/123. Search failure confounded by finite proposal pool and strategy; not a proof of inherent difficulty or a general theorem prover result.

Scorer accepts two distinct valid H04 certificates and both new programs for each of 24 chain goals, rejects wrong goal, invalid dependency, overlong and missing. All 48 chain proof witnesses are accepted; count only 24 goals. No assumption of minimum proof length. T4 labels and search results separate from observations. This pilot is public and not independent confirmation. T5 not started.

Artifacts: run-t4-public-pilot.mjs, a8-t4-public-observations.json, a8-t4-public-results.json.

## Full historical cluster manifest

Recomputed prior 629-program correlation and matched summary exactly, including 43/23/18 components and largest 417/423/463 by increasingly conservative policy. Full cluster membership saved for all three partitions; each verified 629 unique IDs. This is the prior program pool, not a newly computed partition including the rebalanced 48.

Artifact: a8-followup-correlation.json.

## Small shared-lemma fork/join family

Six B005-derived public calibration cases. Same verified derived lemma L used to derive distinct F=u->L and G=v->L; derive K->w where K=F->(G->w) by AX1/AX2/MP. Hash-cons identical actions, require all lines root-reachable, both branch outputs reach root, both depend on L, neither depends on the other branch's output. Six of six certificates pass E013 and actual structural checks; 24–54 lines, depth 7–13, one reused derived lemma, exactly two direct references to it per program. No padding/unreachable lines or exact goal copy. One motif using B005 witnesses, calibration only; not independent family or shortest-proof necessity. Do not append to training or scored OOD panel.

Artifacts: build-fork-join-pilot.mjs, a8-fork-join-pilot.json.

## Reproduction and remaining gates

All reported generation, kernel replay, search and audit runs actually executed in connector V8. Added export-a8-public.mjs (native Node entrypoint), which rebuilds the historical 629, exact new 48, T4 and six fork cases; checks pinned blobs, persisted manifests, separates observations/labels/metadata and emits SHA256SUMS. Existing export-a7r.mjs unchanged. Native filesystem export is NOT verified here: Node 22.16.0 available, but git ls-remote failed with DNS resolution of github.com. Native wrapper authored, not executed; no files claimed exported. Run from repository root:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/export-a8-public.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-a8-public
(cd /tmp/e019-a8-public && sha256sum -c SHA256SUMS)
```

Keep T3-D paired mechanism controls separate from independent-family generalization. Before training: native exports, remaining exposure audits, independently reserved hidden confirmation, model/compute/scoring protocol. A8.5 exact controlled family and A8.6 T4 first closed-loop pilot executed; full matched quotas, T5 and A8.7 pending. Next prioritize identifying pool coverage vs scheduling failure in T4, broader reusable-lemma control motifs only when needed, and sealed family selection instead of blind growth.
