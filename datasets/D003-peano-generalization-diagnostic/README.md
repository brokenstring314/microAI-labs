# D003 — Peano Generalization Diagnostic v2

Public, deterministic evaluation-only corpus for the frozen E003/R004 pilot. No training or validation samples are supplied. This is a post-hoc diagnostic, not a hidden or independent confirmatory test. B002 and historical runs are unchanged.

346 records, 162 local and 184 rollout. All labels and symbolic rollouts checked by an independent parser and rewrite interpreter. Run `node generate.mjs --check` from this directory to check exact regeneration and validation. Generator uses fixed enumerations, no random seed.

## Format

Compact prefix AST: 0=Zero, S=Succ, +=Add, x/y/z=Var. E.g. +S0SS0 means 1+2. Paths I=inner, L=left, R=right, empty=root. Rule names ZERO/SUCC correspond to ADD_ZERO/ADD_SUCC. alpha is the pair of R004 axiom variable token IDs (6,7,8). Map AST tokens to R004 IDs 3,4,5,6,7,8 respectively. Only the alpha panel changes axiom names; all others fix (6,7), a training-supported pair. Expected fields are evaluator-only, never model inputs. term_seen_in_R004_train compares term structure against all 405 training teacher states, not exact serialized input or candidate. Some local/rollout cases intentionally overlap training or other panels; no pooled accuracy across panels. Open branch cases are local diagnostics only, not numerical proofs.

## Panels

- operand_factorial: small anchors 0,1,4,8 vs large 9,16,32,64 independently for left/right; seen_seen is calibration, not held-out. Right operand determines proof length for flat additions; both affect input length.
- alpha_matched: all six variable renamings for each of eight identical terms, including three long cases; four alpha pairs appeared in R004 training vocabulary, two were held out, although particular pair/state combinations may not have occurred. Renaming does not test semantic conditioning.
- depth_matched: two equally long terms, same rule, same numerical value, different redex depth; left numeral absorbs outer successors in root control. Not all nuisance factors eliminated (token order changes).
- rule_matched: equally long terms, identical target path, different rule; paired operands redistribute one successor.
- branch_matched_open: same length and depth, unique legal action on left vs right; use blocked outer Add with variable or nested Add. Novel open-term structure is a separate confound from location; do not equate with ground generalization.
- nested_ground: matched left/right-associated triple additions; multiple legal actions allowed, check complete verified normal form, not one teacher order.

## Limitations

All tests use the original addition rules and fixed vocabulary. No induction, theorem discovery or new rule semantics. Proof depth, candidate count and input length remain related within natural rollouts; matched panels isolate some factors but not all. Public test data must not be used for optimization; create a sealed future confirmation set after design choices are fixed. Dataset generation and symbolic checks executed, frozen neural evaluation not executed in this change.
