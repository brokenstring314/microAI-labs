# E019 — Initial design and hypotheses

Status: proposed, not a frozen executable protocol. Owner approved opening this experiment after E018. Numerical pilot decisions below are proposals; do not interpret them as completed data generation or evidence.

## 1. Falsifiable hypotheses

H1 (process acquisition): at a matched architecture and inference interface, supervision of correct intermediate transformations improves held-out free-running process completion relative to endpoint-only supervision.

H2 (transfer): a process-pretrained core, frozen or fine-tuned under a declared common readout budget, improves independent syntactic relation judgment and later entailment/equivalence tasks relative to a matched randomly initialized/end-only core.

H3 (internalization): after verified explicit process competence, gradually removing teacher intermediate inputs or replacing explicit computation tokens with learned recurrent latent steps preserves useful performance on independent endpoints without teacher states, while respecting a declared compute/memory budget. Improvement with extra latent steps and causal perturbations are supporting evidence; a correct endpoint alone is not proof that the latent computation follows a formal derivation.

Null/alternatives: benefit is explained by more labeled tokens, updates, context, external symbolic work, target leakage, memorization, or a particular architecture. A negative result under a declared budget is useful. No claim that reasoning necessarily emerges from process supervision.

## 2. Data design first

Use three Hilbert schemas as data (same symbolic notation as E013) and explicit AX/MP actions. Encode prefix formulas unambiguously with typed metavariables distinct from atoms. Start with no assumptions for theorem generation; separate premise-conditioned tasks later. Distinguish a partial template substitution from a certified theorem line.

P0: learn legal single transformations (instantiate one metavariable consistently throughout a schema; compare/bind repeated occurrences; infer consequent from a supplied valid MP pair). Include variable substitutions of arbitrary bounded subtree size, repeated variables, same-shape mismatches, same-token-multiset swaps and structurally different negatives. Do not let trivial token counts or positions determine labels.

P1: compose transformations. Start from schemas and explicit substitutions, generate complete legal instances; build MP derivation DAGs using prior certified lines. Include AX1/AX2/AX3, multiple uses of a line, varying depth and branching, alternative routes to the same endpoint, and intermediate statements that must be produced rather than selected from a teacher-provided solution ledger. Retain DAG dependency edges and a linearization; do not treat an arbitrary linearization as the unique valid proof.

P2: separately evaluate endpoints (schema-instance relation, derivability and equivalence). For theoremhood/entailment/equivalence negatives, provide genuine semantic countermodels where applicable, not merely failure to find a proof. For classical equivalence use mutual entailment or equal truth functions; two tautologies alone are not an informative equivalence benchmark. Include non-tautological equivalent and non-equivalent formulas. Syntactic nonmatch is a different label.

A process record should distinguish observation from supervision:
- observation: system specification, initial state, optional goal, allowed action interface and budget;
- teacher target: valid next action and/or next state, legal alternative actions when known, trace/certificate;
- private metadata: family, generator seed, split group, dependencies, length/depth, countermodel and provenance.

Example (illustrative only; not a generated record): template A -> (B -> A), substitute A := (p -> q), then B := r, yielding (p -> q) -> (r -> (p -> q)). Verify uniform substitution. Full theorem proof of p -> p uses separate AX and MP steps (E014/E015 examples). A record containing already-instantiated proof lines is not evidence of autonomous instance construction.

### Separation and audits

Split before deriving variants. Group by alpha-normalized goal, underlying theorem/template family, initial context and proof DAG skeleton; keep all siblings, alternative traces, inverses and matched negatives together. Define held-out structure/family and longer-process splits, plus a symbol permutation diagnostic. Independently audit exact and alpha-equivalent overlap, same-system template leakage, intermediate formula overlap and shortcut features. Some shared primitives are necessary; disclose overlap instead of claiming total novelty. Preserve B005/B006; avoid their targets in independent confirmation or treat overlap as calibration only. Validate positive certificates in trusted kernel; independent truth-table/countermodel checks for appropriate small formulas. Keep labels, proof targets and provenance out of inference observations. Test both teacher-forced and autonomous rollout with no ground-truth intermediate state. Report failures rather than silently replacing them with oracle steps.

## 3. Architecture candidates (not selected)

A shared small recurrent transition core with separate input encoding, state-update interface and readout is the starting candidate, not a requirement to retain E017's final-state bottleneck. Compare:
- simple recurrent baseline with fixed internal step budget;
- process-capable recurrent core with a workspace and access to input, optionally explicit state/token generation;
- same core performing recurrent latent updates without teacher-provided intermediate states.

Explicit memory/pointers, external parsing, attention, input re-read, rule execution and search must be counted and separated from learned capabilities. Consider B-style residual readout only as a candidate, with clean random-init control. Do not blindly transfer old Peano weights or assume same encoding protocol. Report all trainable/frozen parameters, including embeddings/heads/adapters; ceiling 50K. Report external memory size, state width, recurrent steps, neural forwards/tokens, symbolic calls and timing. Exact model ID and parameter counts after architecture is implemented.

## 4. Supervision comparison

Proposed arms (only execute after common protocol is frozen):
- A endpoint-only: common process-capable architecture, same observations, endpoint loss, no intermediate labels.
- B explicit process: verified action/next-state/token supervision, with endpoint evaluation via free rollout. Explicit intermediate outputs are allowed; measure their cost.
- C process pretrain then endpoint readout/fine-tuning: separate frozen-core and adapted evaluations if feasible. Include endpoint-only baseline with matched additional update budget.
- D process-to-latent: start from the same explicitly competent checkpoint as a control; gradually replace teacher step inputs with model outputs/latent updates; evaluate without teacher intermediates. Compare against explicit rollout, endpoint-only latent core with matched inference steps, and continued explicit training.

Define common endpoint loss, process action/state/token losses and weights before execution. Include random/irrelevant intermediate-target control where well-defined and comparable, to separate extra supervision from useful structure. Training labels contain more information in process arms by design; match raw source problems, parameter budget, compute proxies and test interface as closely as possible, report unavoidable differences. Equal updates alone do not imply equal compute. For an equivalence classification test, all relevant arms must have identical test inputs; do not give one arm the answer-derived certificate. A frozen readout fit is not zero-shot reasoning.

## 5. Evaluation and stopping gates

Gate 0: verified corpus, sample inspection, split and shortcut audits; no training until a runnable protocol is frozen.
Gate 1: local operation accuracy and exact transformation generation, including structural OOD.
Gate 2: free-running exact proof/trace validity, not teacher-forced accuracy alone; count distinct derived conclusions separately from axiom instances. Search/certificate checker may reject outputs, but must not repair them unnoticed.
Gate 3: independent endpoint transfer (paired balanced judgments, relation-specific accuracy, loss/calibration and OOD). Do not claim reasoning internalization from classification alone.
Gate 4: latent-step ablations, intervention, readouts and compute-vs-accuracy curves; compare learned states with random and explicit controls. Report uncertainty across at least three seeds if resources permit. Public development metrics vs sealed independent confirmation clearly separated.

Primary metrics and numerical acceptance thresholds must be set with corpus and budget before training, not selected from results. Use symbolic exact operations, random/heuristic policy and appropriate bounded proof search controls; acknowledge different access to symbolic tools. Halt and diagnose failures at each gate, rather than extending training or adding parameters automatically.

## 6. Boundary with E018

E018 documented failure of a final-label GRU under specific data/budget, not proof that endpoint supervision cannot work. P3–P8 remain unexecuted; they can be revisited as controls. E019 is a new experiment because the hypothesis, data and intended computational process differ materially. No completed E019 runs, model, dataset, or verified outcome yet.
