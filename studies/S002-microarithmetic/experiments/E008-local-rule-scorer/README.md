# E008 — LocalRuleScorer (not PeanoPolicy V3)

Purpose: establish whether exposing generic node adjacency makes fixed Peano rule applicability learnable with the original set loss, and characterize length generalization. User's ten-entry lookup is an independently motivated non-neural control. This is a separate model M004, not a continuation or replacement of M002.

## Interface and model

Environment enumerates **every** AST node × both rules in preorder, ZERO rule then SUCC rule. It supplies target node type, first child type, second child type (EMPTY for missing), and candidate rule ID. No validity mask, path/depth, goal numeral, alpha or axiom text enters the scorer. The symbolic environment stores the tree, executes and verifies rewrites. Shared node embedding 4×8=32, rule embedding 2×8=16, concatenated 32 -> Linear(32,16)=528 + ReLU -> Linear(16,1)=17; total 593. Same set loss as E007/C: logsumexp(all)-logsumexp(legal), group mean. AdamW lr=.001 wd=0, clip 1, batch16, 32 epochs, seeds 42,43,44. Same D005 405 train states, 17878 candidate entries/epoch; 832 optimizer updates and 572096 candidate entries per seed. Torch 2.10.0+cpu, Python 3.13.5, one thread. Inference greedy, stop on invalid, 512-step cap, replay and correct numeral required. Source and data from exact local archive (see below), D005 Git hashes verified, all 605 labels and 48 certificates independently replayed with native reference kernel.

## Results

At 8 epochs seeds 42/43: 100/100 local test, 24/24 proof test, 64/64 old 13–20 operand test; seed44 95/100, 18/24, 64/64. At 16 and 32 all three 100/100,24/24,64/64; old validation 16/16, old train 81/81. At 32 all 128/128 random old OOD pairs (21–64, seed45), all 4/4 long pairs (0,128),(128,0),(128,128),(256,256). Old 13–20 all 1120 verified rewrites per seed; OOD 5745, long 516. All untrained seeds 0/100 local test. Lookup trained from per-candidate labels on same 405 expressions, ten node/right/rule tuples all pure, same perfect rollouts. Not equal supervision to lookup. No LLM calls.

## Finite local-input analysis

26 realizable tuples (2 ZERO,6 SUCC,18 ADD). All 6 applicable rule pairs are ranked correctly after 32 epochs; same target ADD(1,S(0)) under depth 0,8,32,128 returns bit-identical pair scores per seed in identical two-candidate probe batches. Scope is fixed ground grammar and fixed rule identities.

Sufficient conditions for greedy correctness: for each reducible node legal score > score of its other rule, and every legal score > every score at nodes without any legal rule. All three seeds satisfy both at epochs16 and32. Minimum margins at 32 (blocked, within-node): 42 (3.996654,6.100778), 43 (4.203944,5.435236),44 (3.980345,4.291789). Global min-legal minus max-illegal is negative for seed44 (-0.455307), but high-scoring illegal candidates at reducible nodes are dominated by their paired legal candidate, so strict global separation is unnecessary. These numeric finite checks support a conditional correctness argument for the fixed scoring function, not formal interval verification of every FP32 execution or unlimited resources. Non-normal finite closed terms have a legal redex; potential sum over all Add(u,v) of val(v)+1 decreases by exactly one for every legal rewrite, with value preserved. Termination follows under unlimited environment steps and exact/stable score ordering. Does not cover other rules, open terms, or arbitrary new axiom definitions.

## Interpretation / limits

The readout makes necessary local features available; changes both neural architecture and input (no axioms), not a clean isolation of GRU vs addressing. Still relies on symbolic search over all nodes and external memory, does not learn navigation or proof semantics. Per-candidate model computation differs; do not claim equal FLOPs. Public D005 and old diagnostics, not independent blind suite. D003 full panel not run. No GRU+local-input arm or rule-ID counterfactual training yet. Next experiments: matched GRU with local access and randomized R0/R1 definitions, then unseen deeper LHS matching. Preserve M002 V1/V2 and failed target; do not call LocalRuleScorer V3.

## Reproduction

Full native archive local_rule_scorer_experiment.zip (139300 bytes, SHA256 72a9aad62f92328947436d07e376a567585f7fe32bb55f561f9c75726abe089a) contains exact source local_scorer.py, train32.py helper, D005 data, nine trained snapshot files, three full resume states, all metrics including local type scores, lookup, and dominance.json. SHA256 source d326422d8391361b155b2a4fa54992a0e12e092d70b0bac6092664c804f31ae7; reference helper 79b9814ad32aa529a1353bf7522175472c48f39e30ecf8d9e44737ca8ac46743. Extract in fresh directory; run python local_scorer.py 42, 43, 44, lookup (separate commands, move old results directory first). Run records here hold summaries and checksums; archive binaries and exact source are not yet committed to GitHub. Archive tested by unzip -t. See full archive for per-epoch history and per-case scores.
