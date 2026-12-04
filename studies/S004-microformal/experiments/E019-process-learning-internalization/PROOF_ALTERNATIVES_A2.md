# A2 — Alternative derivations and shared proof dependencies

Status: exploratory, core generation and replay complete; public candidate quarantine. No new model or training. A1 remains immutable. A2 adds proof alternatives, not elementary computation supervision. See [design](PROOF_CORPUS_DESIGN.md), [A1 report](PROOF_BANK_A1.md), [generator](build-proof-alternatives.mjs), and [complete statistics](proof-alternatives-summary.json).

## Method and budget

1. Group the 1,024 A1 records by alpha-normalized endpoint. Choose a shortest proof (then ID) per group as the anchor. Treat other A1 endpoints as theorem patterns; match their variables consistently to the exact anchor formula. Instantiate the entire source proof with the resulting substitution, giving unconstrained internal variables fresh names. Retain at most three alternatives per endpoint and require a different axiom-label-erased unfolded proof tree from the anchor and previously retained alternatives. Replay all retained AX/MP certificates and compare the exact endpoint.
2. Select 64 evenly spaced representatives in proof-length order among 1,007 MP-derived A1 endpoint groups eligible under the 64-node formula-size limit. For each certified theorem T, choose a fresh atom X and construct two proofs of (T -> (T -> X)) -> X. Let A = T -> (T -> X). The direct route obtains A -> T once from T and uses that same proof line in two applications of AX2, together with A -> A. The second route first proves the contraction lemma A -> (T -> X) by discharging assumptions with the Hilbert deduction theorem, then combines it with A -> T. All assumptions are eliminated; all lines must be reachable from the conclusion. Verify exact endpoint equality and distinct unfolded tree and ordered DAG signatures.
3. Unfold each shared direct proof into a tree with duplicated dependencies and replay it as a control. Do not count this control as another independent proof. Ordered root traversal identifies DAG signatures including shared references, separately with and without axiom labels; unlike topological line lists these signatures are insensitive to valid changes in ledger ordering.
4. Form preliminary connected components over exact alpha-endpoint identities and explicit source/anchor lineage. Do not assign splits or augment until the fuller A7 audit. IDs, source provenance, target associations and structure labels are private metadata.

Deterministic, no sampling seed, no external inference. Limits: 3 alternatives per endpoint, 160 certificate lines per retained candidate, 64 constructed source proofs, max 64 AST nodes in the source endpoint. The E013 kernel uses its declared 4096-node, 128-depth, 4096-line limits. Search is bounded schema matching and constructive lemma generation, not exhaustive proof search. Counters distinguish pattern attempts, matches, rejection, and cap stops.

## Results

- 1,009 A1 endpoint groups inspected, 1,018,370 pattern attempts, 451 matches, 13 same-shape rejections, 30 cap stops, 0 limit/kernel rejections. Retained 438 alternatives over 287 original endpoints (166 with one extra, 91 with two, 30 with three).
- 64/64 constructed sources yielded two distinct valid proofs: 128 proofs of 64 new normalized goals. All 64 direct proofs reuse an actual derived MP line, maximum fanout two. All 64 unfolded controls verified; total 2,598 shared proof lines versus 4,492 unfolded lines (42.16% fewer), not a neural compute benchmark.
- 566/566 retained new proofs verified, 18,178 AX/MP lines including 8,838 MP. New-candidate maximum 73 lines and dependency depth 18. No unused lines, no surviving assumptions.
- A1+A2: 1,590 proof records, 1,073 normalized endpoints, 816 unlabeled trees, 1,143 labeled trees, 46,224 lines, 22,349 MP steps. Relative to A1, 64 new normalized endpoints and 128 new tree shapes. The schema-alternative routes reuse existing shapes, rather than increasing global shape count.
- Preliminary lineage components: 616 across 1,590 records, largest 56 records. This is not evidence of split independence; instance relationships, shared skeleton families, prior corpus and B005/B006 remain to audit.

## Reproduce

Node >=18, standard library. Use the pinned pmGenerator checkout specified in the A1 report; run from the microAI-labs root:

```sh
node studies/S004-microformal/experiments/E019-process-learning-internalization/build-proof-alternatives.mjs /tmp/pmGenerator/data/top1000SmallestConclusions_1to39Steps.txt /tmp/e019-proof-alternatives
(cd /tmp/e019-proof-alternatives && sha256sum -c SHA256SUMS)
```

The output directory must not exist. The CLI checks upstream input, E013 and A1 generator Git blob hashes, regenerates A1 in memory, and exports the A2 observations, teachers, private metadata, pair manifest, provisional lineage component manifest and summary, plus checksums. The source generator was fetched back at commit 7f192507b14b1cf86bf4a0425cfd0090ce2db77b and executed twice against pinned inputs in connector V8; complete serialized results were identical. The native Node CLI and full JSONL filesystem export have not been executed in this environment. No upstream corpus is vendored. Observation records are candidate records, not a frozen model interface.

## Limits and next gate

Schema-instance alternatives are related to their source proofs and do not represent independent discoveries. The constructed DAG pair family is deliberately narrow and template-generated; it does not establish general DAG diversity or neural proof-reuse ability. Only direct and contraction-lemma routes were constructed; search is not exhaustive. No formal split, data IDs, training protocol, model or training run. For A3, generate matched invalid proof trajectories, earliest-error labels and verified repairs from these certificates; retain parent lineage and valid controls, and never conflate invalid proofs with false propositions. Low-level computational traces remain deferred.
