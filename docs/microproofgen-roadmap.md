# MicroProofGen research design

2026-12-02. Motivation: R004 trained only flat Peano additions with a single redex reachable by root/INNER. R006/R007 identify suffix contraction and candidate-length bias; R009 shows 0/36 open branch localization and 0/36 right-associated initial decisions. These are exploratory associations, not a causal demonstration that data alone fixes V1.

## Research hypothesis
A diversified, certificate-backed generation process can remove shortcuts while holding the neural architecture and optimization fixed. Compare equal training update/token/candidate budgets and multiple seeds; dataset diversity, not simply sample count, is the intervention. Freeze a fresh confirmation suite before training. D003 is public diagnosis only.

## Inspirations (ideas, not imported code)
- Evariste, HyperTree Proof Search for Neural Theorem Proving: https://github.com/facebookresearch/Evariste — proof generation and search; repository license differs from MIT, no code copied.
- MINIMO, Learning Formal Mathematics From Intrinsic Motivation (2024): https://arxiv.org/abs/2407.00695 — conjecture/prove loop and type-directed generation.
- Ota, Osa, Harada, Self-Supervised Theorem Discovery in a Formal Axiomatic System (2026): https://arxiv.org/abs/2606.28747 — alternate proof search and useful-theorem extraction, reuse lemmas.

## Architecture
1. Declarative formal-system interface; first-order ground terms and pattern rewrite rules in v0.1. Future adapter for Hilbert inference is NOT the same as rewriting.
2. Trusted matching, explicit rule/path/direction, bounded inverse expansion from normal forms, forward certificate replay. Reject inversion if variables cannot be recovered. Independent domain checks.
3. Record every legal positive action (not just a teacher choice); all syntactic node/rule candidates remain available to the policy. Separate observation, offline labels and verifier. Multiple correct actions must not be incorrectly penalized.
4. Track symbol counts, depth, proof length, path family, legal multiplicity, generation cost, dedup and split audit. Balance actual distributions in later versions; v0.1 chooses inverse rule groups uniformly, not proven balanced outputs.
5. Future: forward walks, goal relabeling, proof DAGs, theorem library, difficulty and failure-driven curriculum, semantic counterfactual rule systems. Never learn from hidden evaluation outcomes. Do not call syntactic rewrite examples new theorems.

## Placement
Per repository rules, incubate generic implementation in S002/E006 until a second study actually uses it. Then promote to src/ with immutable version/provenance. No historical run overwritten. No neural model trained in this infrastructure run.

## Deferred capability distillation

Decision (2026-12-02): keep current work exclusively on Peano addition. No LLM API calls or teacher-generated examples for V2. For later capabilities where symbolic enumeration is insufficient, add a pluggable teacher (e.g. DeepSeek 4.1, exact model/version to be recorded when used). Teacher proposes task distributions, strategies, counterexamples, candidate lemmas and formal traces; MicroProofGen checks every claimed step, filters duplicates, and enforces split isolation. Compare symbolic-only, LLM-only verified, and hybrid data under matched student architecture, training compute and multiple seeds. Separate teacher token/API/search costs from student parameters. Behavior distillation does not imply a capability corresponds to a separable subset of teacher weights or that 10K parameters suffice. No provider integration or external code imported now.

## v0.2 addition update

E007/R011 created D005, 405 training states with balanced designated rule/path cells, all legal positive labels, and 48 full proof holdouts with exact reachability-based train exclusion. Native adapter audit and student training next.
