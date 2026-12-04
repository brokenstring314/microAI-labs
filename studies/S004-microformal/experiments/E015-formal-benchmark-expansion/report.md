# E015/R051 — B006 v0.2 validation report

## Counts and diversity
2120 records: H654, E766, R700; 560 positive witnesses, 250 standalone explicit countermodels, 180 complete-step tasks, 518 certificate checks (180 valid, 180 conclusion corruptions, 158 well-formed wrong actions), 270 schema-match tasks, 78 goal switches, 24 axiom path switches, 180 forward-inference tasks, 60 axiom-ablation validity pairs. One pair is one record. Several task views share a source proof; counts are not independent theorems.

H: all three axiom families, identity and nested identity, weakening, contraction, implication composition, double-negation introduction, iterated weakening and an MP chain control. Certificates of 1–161 AX/MP lines. H goal switches select a one-step action on the same given verified ledger.
E: 20 original algebraic rule configurations including associativity, commutativity, idempotence, projections, medial law, self-distribution, flexibility, alternativity, cyclic identities, involution, left/right units and two-operation distribution; 200 witness goals. 90 explicit nonimplications among 12 single-law magmas, plus 60 same-target law ablation pairs with verified two-element countermodels. Synthetic graph pairs at depths 2–6 isolate changes in downstream axioms or goals; these are controlled planning fixtures, not deep mathematical theorem discovery.
R: all ten standard RA axiom families, 60 context/multi-step walk goals and 40 derived-goal instances from E014 (converse, context, distribution). Witnesses of 1–11 rewrite macros. Goal switches use one-step independent subcontexts. Finite models use all binary relations on a two-element base, not arbitrary abstract relation algebras.
Forward tasks selected from the first 60 source goals per family (not balanced across every group); later diversify sampling. Schema-match labels yes/no H51/39 E66/24 R57/33, not exactly balanced.

## Checks
669 positive generation attempts, 109 duplicate proof goals removed using alpha normalization within system ID, 560 accepted, zero over-limit. All positive certificates replay; base validation logs 1350 replay/check events, 59,292 Hilbert/RA semantic assignment checks (RA sampled if >3 variables), 811 finite-magma axiom-assignment checks and 2782 paired successor inspections. Enrichment independently checks 160 binary-magma proof goals in every satisfying two-element model (6372 assignments), obtains 60 countermodels for actual law ablations, validates 158 legal alternative actions with wrong conclusions by replay and checks materialization on all 2120 cases. Finite checks do not replace proofs; positive certificates establish validity. B005 exact same-system positive overlaps H1/R1; alpha overlaps H4/R4; no equivalence-class/world-renaming leakage audit beyond this.

## Cheap baselines
| Family | Direct single rule or identity / total | Not direct | Fixed option 0 /60 | First legal option /60 |
|---|---:|---:|---:|---:|
| H |56/160|104|13|33|
| E |79/200|121|10|32|
| R |112/200|88|7|8|

Direct baseline applied to every derivation; H uses axiom schema matching, E/R identity or one matched rewrite (without a new-variable expansion). 247/560 are direct controls, not difficult theorems. In particular all 20 H MP-chain targets admit direct axiom proofs despite longer witnesses. 313 remaining are only non-direct under this baseline; no general minimality/hardness claim. Fixed and first-legal baselines apply to complete-step options, not proof search. No expanded full-search budget sweep yet. Witness length is upper bound (rewrite macros vs Hilbert proof lines not comparable); paired exact shortest labels limited to declared graph/budget. Candidate legality and goal selection separate.

## Reproduction and limitations
Deterministic seed 20261204, V8 execution, 0 learned parameters. Source fetched and regenerated; frozen summaries matched. Compact records and system specs committed. CLI export separates model-facing input from labels/witnesses; Node CLI filesystem execution not performed in this environment. All data public, no training/validation split. Some obvious conclusion corruptions are easy syntactic checks; stronger wrong-action variants included, but verifier labels are imbalanced. All tests generated from existing local kernel and templates, no external Metamath/TPTP/Equational Theories imports yet. The benchmark is for calibration and identifying capability gaps. Next steps: grouped independent structural/axiom holdouts, expanded bounded-search baseline curves, genuine nontrivial law implications and external normalized proof targets. Preserve B005 and B006 v0.2.
