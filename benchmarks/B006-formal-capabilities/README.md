# B006 — MicroFormal capability benchmark v0.2

Public calibration suite, not a sealed test. Exactly three foundational environments: classical propositional Hilbert calculus, configurable equational logic, Tarski relation algebra. Equational configurations are variations of one engine, not additional mathematical foundations. B005 remains immutable.

| Task | H | E | R | Total |
|---|---:|---:|---:|---:|
| derive |160|200|200|560|
| countermodel |80|90|80|250|
| complete_step |60|60|60|180|
| verify_certificate |180|158|180|518|
| schema_match |90|90|90|270|
| goal_switch |24|24|30|78|
| axiom_switch |0|24|0|24|
| forward_inference |60|60|60|180|
| axiom_switch_validity |0|60|0|60|
| Total |654|766|700|2120|

Source, compact archived cases, and exact configuration: [E015](../../studies/S004-microformal/experiments/E015-formal-benchmark-expansion/README.md).

## Use and scoring
Materialize observations without labels using the E015 build script. The archive JSONL is a compact reference/index, NOT model input: it contains answers, provenance, proof references and edits. Score full derivations by independent trusted replay against the supplied system and exact goal. Countermodels must satisfy all provided axioms and refute the goal. Complete-step and schema matching support multiple correct actions/bindings. Forward inference scores the exact conclusion. Certificate checking tests validity and, for invalid proofs, the first incorrect line. Goal switches and axiom switches score both answers in the pair; exact bounded first actions apply to rewrite graph cases, not general shortest proofs. Axiom-switch validity requires a proof under the original law set and a countermodel after ablation. A missing finite countermodel or search timeout is not proof of validity or invalidity.

## Independence and difficulty
560 alpha-deduplicated derivation goals within system IDs; 2120 task records include multiple views of the same proof. 87 system configurations include 20 original equational law worlds, 48 synthetic graph worlds, 17 axiom-ablation worlds, Hilbert and RA. Group by source proof, generation template, and law families before making a split. This public suite has 2 exact and 8 same-system alpha-overlapping positive goals with B005 (the exact overlaps are included in the alpha count). No held-out split or training corpus created. Task grouping and generated proof lengths are not hardness labels: a verified direct-rule baseline solves 247/560. Do not claim 313 remaining goals are intrinsically hard. See E015 report.
