# Existing benchmarks and research

Checked 2026-12-04. These resources inform the design; no external problem text, proof corpus, or code was imported in R050. Exact axiom/definition compatibility and licensing must be checked before a future adapter.

## Hilbert / propositional proof
- Ota, Osa, Harada, *Self-Supervised Theorem Discovery in a Formal Axiomatic System* (2026), https://arxiv.org/abs/2606.28747 . Starts with a small formal axiom system; alternates proof search and extraction of reusable theorems; evaluates human-written problems. The current E013 explicit-schema/MP interface is not their full stack unification machine.
- Ando et al., *Evaluation of Pure Proof Generation Ability of Large Language Models: A Benchmark Based on the Hilbert System of Propositional Logic* (2026), https://doi.org/10.11517/pjsai.JSAI2026.0_2YinB51 . Direct proof generation without an external prover/library.
- *Generating Theorems by Generating Proof Structures* (2026), https://doi.org/10.1007/978-3-032-32589-1_3 . Extracts classical propositional problems from Metamath, measures difficulty using multiple ATPs and time budgets; especially relevant to budget curves and proof structure.
- Metamath propositional core, https://us.metamath.org/mpeuni/mmtheorems1.html . TPTP LCL condensed-detachment problems and related alternate axiom systems, https://tptp.org/ . Condensed detachment is not the same as one MP action; translate proofs and account for unification.

## Configurable equational logic
- The Equational Theories Project, https://teorth.github.io/equational_theories/ ; paper https://arxiv.org/abs/2512.07087 . 4,694 laws with at most four magma operations; 22,028,942 ordered non-self implication edges classified and Lean-validated in the unrestricted setting. Especially useful for same-signature/different-axiom positives and countermodels, unlike assuming all familiar algebraic identities simultaneously. Distinguish finite-magma implications from unrestricted implications.
- TPTP UEQ / CASC, https://tptp-manual.tptp.org/ ; Twee: An Equational Theorem Prover, https://doi.org/10.1007/978-3-030-79876-5_35 . Ordered completion/superposition methods are stronger reference baselines, but not the same action/cost model as the local matched rewrite environment.

## Tarski relation algebra
- TPTP REL domain, https://tptp.org/Seminars/TPTP/Synopsis.html ; REL contains relation algebra problems. Filter to pure equations and compatible axioms before adapting; not all REL tasks fit our signature.
- Isabelle AFP Relation Algebra, https://isa-afp.org/entries/Relation_Algebra.html ; formal test lemmas https://isa-afp.org/browser_info/current/AFP/Relation_Algebra/Relation_Algebra_Tests.html . Useful human-meaningful targets and proof references, not directly portable proofs in ten-equation Tarski basis.
- Cristiá and Rossi, *Proof Automation in the Theory of Finite Sets and Finite Set Relation Algebra*, https://arxiv.org/abs/2101.07700 . Finite set relation reasoning, not identical to abstract relation algebra; compare scope carefully.
- Relation-algebra ATP experiments at RAMiCS, https://www.ens-lyon.fr/LIP/PLUME/RAMiCS17/insa_ramics_abstract.pdf . Compare alternative axiom systems and saturation provers.

## Design consequences
Adopt two tracks: (a) deliberately generated small controlled fixtures, matched observations and actions, counterfactuals and explicit negative witnesses; (b) external mathematical targets independently normalized and replay-verified. Do not use external prover success as proof of the neural policy's reasoning. Use several budgets and separate certificate size from solver work. Do not mix oracle-derived optimal labels with policy input.
