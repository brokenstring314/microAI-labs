# MicroMath v0.1 design notes

## 1. Trusted mathematical kernel

Formula grammar:

`F ::= Atom | Bot | Imp(F,F)`

Classical Hilbert axioms:

- AX1(A,B) = A → (B → A)
- AX2(A,B,C) = (A → (B → C)) → ((A → B) → (A → C))
- AX3(A,B) = ((A → ⊥) → (B → ⊥)) → (B → A)
- MP(proof(A), proof(A → B)) = proof(B)

A, B and C are references to constructed formulas; they need not already be provable. MP must reference already proven propositions, not arbitrary formulas. The initial proof library is empty. There are no assumptions, truth-table solving, automatic unification or goal-specific tactics. Axiom instances use explicit arguments. Only the first proof of each concrete formula is retained. Automatic theorem-schema abstraction and parameterized proof macros are not implemented.

The exported certificate contains a topologically ordered formula DAG and proof records. Replay reconstructs the arena and checks every inference step. Python objects are not a security sandbox: untrusted policy code must not be executed in-process. The kernel is a proof-validation boundary, not process isolation.

## 2. Complexity contract

Structural hash-consing gives each formula node a canonical integer ID. Each axiom template creates a fixed number of nodes; MP checks premise IDs and an implication node. Under a fixed-word RAM model, these kernel operations are expected/amortized O(1), not a worst-case guarantee for Python hash tables.

Formula printing, candidate enumeration, hash-table resizing, proof replay, evaluation and full structural matching are outside this claim. The current environment also uses list removal, candidate deduplication and snapshots with linear costs. The O(1) statement applies only to the primitive kernel operations, not to searching for a useful action or discovering a theorem.

## 3. Search environment and fairness

The default formula pool contains p, q, ⊥ and the nine first-level implications among these three terms: 12 formulas total. Initial axiom candidates are 2×12² + 12³ = 2,016. This is a finite search restriction in v0.1, not a limitation of the underlying logic. Newly derived formulas can be used as MP premises but are not added as AX arguments in this version.

The environment incrementally indexes proven implications and their antecedents, exposing the same legal MP candidates to every policy. This is an explicit symbolic prior. Policies use `choose(env) -> Action | None`; `env.choices()` returns snapshots; `env.step(action)` returns (proof_id, is_new). Action operands are formula IDs for AX and proof IDs for MP.

Future neural policies should receive a read-only observation API, not arbitrary Python objects. A shared candidate-scoring interface and stable formula encoding should avoid expanding the neural output layer as the theorem library grows.

## 4. Reference policies

- **random:** when both action families are non-empty, selects AX or MP with equal probability, then uniformly selects within the chosen family.
- **agenda:** prioritizes MP, otherwise takes the first AX candidate. This is not breadth-first search.
- **small:** prioritizes MP, then uses a hand-designed formula-size heuristic. It scores many candidates and is substantially more expensive than the other two policies.

The current 500-action budget aligns environment steps, not total compute. Formal comparisons must also account for candidate inspections, scoring, kernel operations, wall time, memory and neural FLOPs.

## 5. Metrics

- `steps = ax_steps + mp_steps`
- `theorems`: distinct concrete formulas with a proof, including direct axiom instances
- `derived`: distinct formulas first proved by MP, excluding direct axiom instances
- `duplicates`: repeated conclusions
- `ax_candidates`: initial axiom-instantiation pool size
- `mp_candidates`: cumulative legal MP actions generated
- `mp_index_checks`: explicit index checks, not all internal comparisons
- `choice_entries`: candidate entries read by policies
- `policy_scores`: heuristic candidate scoring operations
- `seconds`: exploration-loop time only; excludes initialization, serialization and evaluation

Certificate size is also an external knowledge cost. Current evaluation uses seven public smoke-test targets with reachability limits. They are not a hidden generalization benchmark. Variable-renamed instances are not yet normalized into theorem schemas.

## 6. Next phases

### Phase 1.1 — Dynamic but bounded expression space
- Add a bounded dynamic pool for AX arguments.
- Add replayable theorem-schema instantiation and proof macros.
- Canonicalize variable renamings.
- Control expression growth and invalid candidate explosion.

### Phase 2 — Evaluation protocol
- Separate train, validation, test and OOD targets.
- Keep target identities and target-specific hints away from policies.
- Add stronger symbolic baselines, including bounded proof-depth search.
- Use multiple seeds and multiple compute budgets.

### Phase 3 — RQ1: minimum scale
- Add a shared candidate-scoring network.
- Explore 100, 1K, 5K, 10K, 25K and 50K trainable parameters.
- Count all trainable parameters.
- Use autonomously generated proof feedback rather than human proof corpora.
- Preserve initialization and training checkpoints.
- Compare untrained, learned, shuffled-weight and symbolic controls.

### Phase 4 — RQ2: transfer
- Define system-independent action semantics and representations.
- Freeze weights between training and transfer systems.
- Start with symbol renaming, then introduce new formal systems/rules.
- Ensure that the symbolic kernel is not doing the task attributed to the neural policy.

### Phase 5 — RQ3: internal mechanism
- Inspect checkpoint activations and representations.
- Use probes, ablations, causal replacements and pruning.
- Distinguish decodable features from causally used circuits.

## 7. Scope of the current result

v0.1 is a reproducible research substrate and baseline, not a new theorem-discovery algorithm and not evidence of emergent intelligence. Prior research must be reviewed independently; this implementation does not claim novelty or reproduce another paper's code.
