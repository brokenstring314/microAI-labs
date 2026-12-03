# S002 — MicroArithmetic

**Question:** Can a very small neural network learn to select and compose formal arithmetic rewrite steps when the recursive definitions are explicitly provided?

This study connects two complementary approaches:

- **M001 MicroAdder V3 (977 parameters):** direct binary addition from answer-bit supervision.
- **M002 PeanoPolicy-10K (9,937 parameters):** a planned GRU policy that scores candidate rewrite actions over Peano terms.

The central comparison is not simply whether both produce correct sums. Their input representations and interfaces differ. We will compare arithmetic generalization on shared operand pairs, then investigate whether their recurrent states encode analogous task-relevant variables.

## Formal scope

Natural-number terms use the signature:

`N ::= 0 | S(N) | Add(N,N)`

Addition is introduced by the recursive defining equations:

`Add(x, 0) -> x`

`Add(x, S(y)) -> S(Add(x, y))`

These are the recursive definition of addition over Peano terms. E003 does **not** claim that the addition equations are derived from the Peano axioms alone, nor does it yet train a model to discover induction. It tests whether a small neural policy can apply the supplied definitions compositionally.

## Experiments

- [E003 — Peano addition by recursive rewriting](experiments/E003-peano-addition/README.md)

## Principles

- Every accepted proof step is replayed by a trusted rewrite kernel.
- The kernel, teacher trace generator and neural policy are separate components.
- Candidate actions are not filtered by legality before scoring.
- Symbolic compute and teacher-trace generation are reported separately.
- No training run is recorded until an actual execution produces a checkpoint and metrics.

## Controlled diagnostic update

[E005](experiments/E005-controlled-generalization/README.md) uses new D003/B003 to isolate operand size, depth, alpha renaming, rule choice and nested structure. Dataset generation and symbolic verification complete; R009 frozen-model diagnostic executed (JS adapter; native PyTorch confirmation and controls pending). E003/R004 remains a failed generalization pilot; R006/R007 preserved.

## MicroProofGen

[E006](experiments/E006-microproofgen/README.md) implements the first generator and D004 public smoke corpus. Do not train on D004; design V2 corpus and independent confirmation suite next.

## Addition V2

[E007](experiments/E007-peano-data-diversity/README.md) contains D005 balanced generator, training adapter and experimental plan. R011 is completed data preparation; model training pending. LLM distillation deferred until later capability studies.

R012–R015: native seed-42 controlled pilot; see E007 report. Multi-positive supervision improves local legality and some proof completion, but numerical extrapolation remains failed.

## LocalRuleScorer

[E008](experiments/E008-local-rule-scorer/README.md) tests M004, a separate 593-param local readout. Three seeds pass fixed-rule public tests at 16/32 epochs; finite local score dominance analysis supports conditional length independence. Not PeanoPolicy V3 and not evidence of axiom understanding.

## Neural matcher phase 2

[E010](experiments/E010-recursive-pattern-matcher/README.md) compares 713-parameter learned recursion with 329-parameter explicit min pooling on unseen tree patterns. Frozen diagnostic reveals seed-dependent unary state collapse and finite fixed-signature pool conditions. No repeated variables, substitution or proof rollout. All six runs and limitations recorded.

## PeanoPolicy memory readout

[E011](experiments/E011-peano-memory-readout/README.md) compares parameter-matched A/B/C/D recurrent readout variants. At 32 epochs repeated global injection B outperforms A and both attention arms in public diagnostics. R034–R045 preserve three seeds per arm; generic tree addressing not solved.

## Adaptive information injection (planned)

[E012](experiments/E012-adaptive-information-injection/README.md) is a separate architecture research branch, motivated by E011 and R046. Compare bounded fixed, random, metric-triggered and learned scalar gates, including read-cost regularization, while preserving the end-to-end unmasked GRU interface. First frozen intervention, then five new arms × three seeds × 32 epochs. No E012 runs yet; see DESIGN.md for proposed defaults and controls.
