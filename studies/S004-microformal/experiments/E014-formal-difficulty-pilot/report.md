# E014/R050 — B005 v0.1 results

## Scope
30 positive, 9 negative and 3 paired public fixtures; 240 baseline searches, 0 learned parameters. All positive witnesses replay against the unchanged E013 core, all negatives have constructed countermodels, and all returned successful baseline proofs were replayed. Source/cases/metrics re-fetched and re-executed with exact equality of all 240 rows, 39 case records, pair labels and summaries. No external corpus imported; no training.

## Baseline success (per system 10 positive goals)
| System | Policy | 128 | 512 | 2048 |
|---|---|---:|---:|---:|
| H | FIFO | 5 | 6 | 7 |
| H | goal edit distance | 7 | 7 | 7 |
| E | greedy | 8 | 8 | 8 |
| E | best-first | 10 | 10 | 10 |
| E | BFS | 10 | 10 | 10 |
| R | greedy | 9 | 9 | 9 |
| R | best-first | 9 | 9 | 9 |
| R | BFS | 9 | 9 | 9 |

204 returned proofs over 240 runs (including repeated targets and budgets, not independent cases). Total 29,403 generated entries and 17,476 inspected entries across runs, accounting proxies only; these mix different candidate interfaces, and should not be used as direct speed comparisons. Per-row generated, inspected, expanded (rewrite), visited, peakFrontier, proof length, and status in metrics.json. No wall-time or memory measurements; native Node CLI not executed.

## Proof vs search complexity
H witnesses are 1,1,1,5,5,7,9,29,161,35 AX/MP lines. The three unsolved targets H08 (contraction), H09 (implication composition), H10 (double negation introduction) have valid witnesses. Both Hilbert policies exhaust the finite goal-subterm pool at 206,715,209 admitted lines respectively, so additional budget alone does not help. This is an action-generation bottleneck, not established inherent hardness. Constructive witnesses generated via deduction theorem expansion replay using only AX/MP; not claimed minimal. Largest witness formula is 107 nodes, within the search term limit of 128 in the final run, although the witness generation cap is 4096. First draft aborted due to a 96-node generation cap; no result from that attempt was included.

E witnesses use 0–3 rewrite macros. Synthetic constant-graph fixtures E07–E10 test goal and rule dependence, not nontrivial algebraic theorem depth. At 2048, greedy fails E08/E09 even with spare budget; best-first and BFS solve all. Paired labels P-E1 and P-E2 are disjoint with exact bounded shortest distances 3 and 2, respectively. P-E1 preserves initial legal action lists and goal while changing downstream equations. Greedy solves neither pair completely, best-first and BFS solve both with both optimal first actions.

R witnesses use 1–11 rewrite macros; R07 is left distributivity of composition over join, not a supplied primitive. Greedy hits depth16 after 304 inspections. Best-first and BFS hit the 2048 inspection limit (96/95 expanded states, respectively). Proof exists via the E013 11-rewrite witness. This exposes a search problem under the chosen interface, not a lower bound on all RA proof methods. R09/R10 are a one-step paired context control, not deep planning; all policies solve both with correct first moves.

## Negative cases
Three H non-tautologies have explicit Boolean valuations; three E nonconsequences have 2-element operation tables satisfying supplied laws for all assignments but falsifying the target; three R nonidentities have counterexamples among all binary relations on a 2-element base. R countermodels use 4-bit row-major relation masks, identity 9, complement relative to mask 15. Negatives are not run through the positive proof-success baseline. No absence-of-proof label inferred from timeout.

## Limits and next gate
These are hand-built public calibration cases, not statistically robust or independent training/test splits. Proof witnesses are upper bounds except the exact three bounded paired labels. Hilbert subterm generation can be expanded without changing axioms; compare unification/condensed-detachment with explicit cost before declaring task hardness. Rewrite automatic moves omit directions with missing bindings; size/depth caps restrict the graph. Greedy is one-branch, cycle-avoiding, deterministic tie-breaking; best-first uses prefix edit distance and no state reopening. BFS/BF stop at first discovered goal; only paired fixtures enumerate full optimal-first sets. Hilbert search counts accepted agenda pops, generates initial AX candidates upfront, and indexes exact MP; rewrite counts yielded successor inspections but whole move lists are generated first. Neither proxy captures all matching/scoring/queue work, and cross-system comparisons require normalized end-to-end costs. No external ATP baseline or imported benchmark was executed. A future release should define independent, larger families and resource-matched baseline curves, include external verified targets, and distinguish library reuse from fresh derivation.

See REFERENCES.md for the external research scan. No model selection, optimizer, or learned inference. Continue task construction, not model training, until stronger independent benchmarks are established.
