# E013 — MicroProofGen V2

Status: first symbolic infrastructure prototype, 2026-12-04. S004/MicroFormal. No neural model or training. The three owner-approved P0 systems only: Hilbert, equational logic and Tarski relation algebra. No SK combinators.

From repository root, Node >=18 (standard library; no dependencies):

```sh
node studies/S004-microformal/experiments/E013-microproofgen-v2/smoke.mjs
```

Code: `src/microproofgen-v2/core.mjs` and `search.mjs`. Historical E001 and E006 kernels are unchanged. The new core uses explicit schema substitution and structural matching, informed by both historical engines, rather than importing/replacing them. Shared source placement is intentional for the new cross-system infrastructure; migration of existing studies is deferred.

## Interface
- `systems()` returns fresh JSON-compatible specifications with id, kind, signature and axiom schemas. `compile(spec,limits)` constructs a verifier.
- Object-language variables are `["v","p"]`; schema metavariables are strings such as `"?x"`. Terms are nested tagged arrays; child paths are zero-based. No binders or variable capture.
- Hilbert judgements are `{formula:...}`; equality judgements are `{lhs:...,rhs:...}`. AX takes an explicit substitution. MP uses prior proof-line indices. Equality supports REFL/SYM/TRANS/CONG/INST. Free object variables in equations are universally quantified; no assumptions or hypotheses.
- REWRITE is a derived certificate macro (instantiated axiom, optional symmetry, context congruence, transitivity), not an additional mathematical axiom. Proof certificates embed the exact system specification and replay every action from an empty ledger. Only a certificate verified against an independently trusted specification is a proof. Low-level derive(lines,action) assumes its prior lines were already verified; do not treat arbitrary caller-supplied lines as trusted.
- `moves(term)` enumerates bounded matched forward/reverse axiom rewrites; directions requiring an unbound metavariable are excluded from automatic enumeration, but an explicit complete substitution can be replayed. It is not a complete equality solver.
- `explore` returns bounded BFS graph and certificate witnesses; `goalPairs` gives same-start, equal-length goals with disjoint optimal first steps in that graph. Incomplete search never supplies certified optimal action sets. `discoverHilbert` enumerates axiom instances from a supplied finite formula pool and MP conclusions over bounded rounds.
- Bounds are explicit. The successor inspection metric counts yielded successor moves processed by BFS, not all matching attempts; building a move list is additional symbolic compute. Proof length counts macro actions, not expanded primitive deductions.

## What is not provided yet
Automatic formula synthesis, unification-based stack execution, learned action selection, reusable theorem-schema library, automatic difficulty-balanced multi-system corpus, sealed split, complete search, resource-matched baselines and cross-system transfer experiments. The current paired smoke cases are tiny artificial fixtures, not a benchmark. Hilbert uses explicit schema bindings and exact MP, not the Tokyo paper's full stack/unification procedure. Tarski uses ten standard equations, not unrestricted relational first-order logic.

See [report.md](report.md), kernel-result.json and search-result.json. The exact submitted function bodies were executed and then independently re-fetched and re-executed in the connector V8 environment. Node entrypoint is supplied but has not been executed in a local checkout because the container cannot resolve github.com.
