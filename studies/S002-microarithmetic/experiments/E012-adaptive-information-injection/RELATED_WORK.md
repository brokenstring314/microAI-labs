# E012 — Related Work and Research Notes / 相关研究与阅读记录

Date: 2026-12-03. Status: literature reconnaissance, not an experiment or run.
Context: [E012 design](DESIGN.md), E011/R034–R045 and R046, and prior R006/R007 dynamics diagnostics. This note records the literature discussion and proposed follow-up ideas without modifying the registered protocol, pilot defaults, model IDs or historical results. The cited primary abstract/landing pages were checked on this date; this is not an exhaustive literature review, a full-text replication audit, or a priority claim. Paper results below are author-reported; proposed E012 adaptations are our own hypotheses.

## 1. Directly relevant 2026 work

### 1.1 Towards Looped Models Done Right, Part II: Rethinking at Fixed Points
Huang et al., 2026-10-05, arXiv v1. [Paper](https://arxiv.org/abs/2610.06833) · [Code/checkpoints](https://github.com/ifm-ai/xllm-loop).

- The authors study fixed-point behavior, learned recurrence-depth priors and input injection in looped LMs. Their orthogonal injection removes a state component parallel to the injected input, addressing amplification/cancellation; they report improved perplexity across 100M–1.6B scales relative to their injection baselines.
- E012 connection: R046 suggests an empirical need to distinguish accumulation in the memory direction from other state changes. Injection direction, not only timing or magnitude, is a candidate independent variable.
- Transfer limitation: latent-depth loops on LM representations differ from GRU transitions that consume successive path tokens. Perplexity gains do not establish tree-addressing or systematic length generalization at 10K parameters.

### 1.2 Parcae: Scaling Laws For Stable Looped Language Models
Prairie, Novack, Berg-Kirkpatrick and Fu, 2026-04-14, arXiv v1. [Paper](https://arxiv.org/abs/2604.12946).

- Models recurrent residual streams as nonlinear time-varying systems. A linear approximation links large injection-parameter spectral norms to instability; the proposed architecture constrains these parameters using a discretized negative diagonal parameterization.
- E012 connection: distinguish coefficients for intermediate computation and source memory, e.g. h = A q + B m, rather than enforcing A=(1-g)I and B=gI. Start with scalars or diagonal operators for low parameter overhead. Examine sensitivity and spectral norms rather than only score accuracy.
- Transfer limitation: their stability analysis is architecture-specific. Bounds on A and B alone do not establish contraction of a nonlinear GRU with state-dependent gates.

### 1.3 A Mechanistic Analysis of Looped Reasoning Language Models
Blayney et al., 2026-04-13; v2 2026-11-16, accepted NeurIPS 2026 per arXiv. [Paper v2](https://arxiv.org/abs/2604.11791v2).

- Analyzes recurrent latent trajectories and layer behavior; reports that in many studied models layers converge to distinct fixed points within a recurrent cycle, with stabilized attention behavior.
- E012 connection: reuse the laboratory's existing R007 numerical fixed-point, Jacobian and perturbation methodology. Extend it to frozen injected recurrence, gate behavior and actual switched ROOT/LEFT/RIGHT/INNER sequences.
- Transfer limitation: fixed points of repeated identical tokens, periodic trajectories and arbitrary switched paths are different phenomena. A local root or local Jacobian cannot prove global tree-navigation invariance.

### 1.4 Looped Transformers with Source-Centered State Evolution
Kim et al., 2026-07-30, arXiv v1. [Paper](https://arxiv.org/abs/2607.27656).

- SCSE separates an input-conditioned anchor from recurrent deviations and constructs exact anchor invariance when deviation is zero. Authors report gains in recurrent language modeling and transfer comparisons.
- E012 connection: represent memory and ongoing computation separately (h=m+delta as a conceptual coordinate decomposition). Consider a source-centered transition that does not forcibly move the state merely because memory is present.
- Transfer limitation: h=m+delta alone guarantees nothing; the transition must actually enforce the desired invariance. Peano path tokens can require meaningful motion away from the anchor. This is a possible future arm, not a direct implementation of SCSE.

### 1.5 Closing the Loop: Practical Training Recipes for Looped Language Models
Marchenko et al., 2026-09-30; v2 2026-11-23. [Paper v2](https://arxiv.org/abs/2610.00673v2).

- Reports matched recurrent/dense training comparisons and a minimal dense-to-looped conversion using a learned input-mixing scalar plus a smoothed exit loss; evaluated on Qwen3-1.7B-Base.
- E012 connection: a learned global scalar is an inexpensive control between fixed B2 and state-dependent B6. It can test whether dynamic state dependence adds value beyond learning a single mixing strength.
- Transfer limitation: a global mixing scalar and a halting gate are not equivalent to E012's per-step state-conditioned read gate.

### 1.6 Fixed-Point Reasoners: Stable and Adaptive Deep Looped Transformers
Movahedi et al., 2026-06-16; v2 2026-11-23; NeurIPS 2026 per arXiv. [Paper v2](https://arxiv.org/abs/2606.18206v2).

- Uses pre-normalization and residual scaling to improve signal propagation, then fixed-point convergence for adaptive halting in recurrent reasoning. Evaluates Sudoku, maze, state tracking and ARC-AGI.
- E012 connection: future adaptive compute experiments could measure state change and termination alongside gate usage. Use independent correctness verification: numerical convergence need not mean a valid rewrite.
- Transfer limitation: halting variable latent computation is distinct from consuming a mandatory sequence of path tokens. Do not silently skip path tokens.

## 2. Foundational and complementary studies

| Reference | Mechanism / useful lesson for E012 | Important distinction |
|---|---|---|
| Krueger et al., [Zoneout](https://arxiv.org/abs/1606.01305) (2016) | Randomly retain hidden activations; motivates stochastic regularization and B4 controls. | Retains previous state, not a fixed encoded expression. |
| Campos et al., [Skip RNN](https://arxiv.org/abs/1708.06834) (2017) | Learns to skip recurrent updates with a budget constraint; informs B6/B7 and future hard gates. | B7 penalizes soft mixing, not executed updates. |
| Graves, [Adaptive Computation Time for Recurrent Neural Networks](https://arxiv.org/abs/1603.08983) (2016) | Learns compute depth between inputs and outputs; includes synthetic integer addition and other algorithmic tasks. | Adaptive depth is separate from adaptive memory reinjection. |
| Miller & Hardt, [Stable Recurrent Models](https://arxiv.org/abs/1805.10369) (2018; ICLR 2019) | Stable recurrent models and finite-history approximations; clarifies stability versus long memory. | Strong contraction may erase distinctions needed for algorithms; boundedness alone is weaker. |
| Li et al., [ARMIN: Towards a More Efficient and Light-weight Recurrent Memory Network](https://doi.org/10.24963/ijcai.2019/408) (IJCAI 2019) | Lightweight memory-augmented recurrent processing, motivated by memory-addressing overhead. | External memory addressing is not the same as re-reading one vector. |
| Goyal et al., [Recurrent Independent Mechanisms](https://arxiv.org/abs/1909.10893) (2019) | Selective activation of recurrent modules with sparse communication; motivates later specialized memory/computation modules. | Changes architecture and parameter allocation; outside first E012 pilot. |
| Krishnamurthy, Can & Schwab, [Theory of Gating in Recurrent Neural Networks](https://doi.org/10.1103/PhysRevX.12.011011) (PRX 2022) | Dynamical-systems perspective on gates, timescales and state-space organization. | Large-network theoretical regimes need not directly predict a trained 48-dimensional GRU. |
| Kaiser & Sutskever, [Neural GPUs Learn Algorithms](https://arxiv.org/abs/1511.08228) (2015) | Convolutional gated recurrence and extrapolation from short binary arithmetic examples to longer inputs. | Spatial state and direct arithmetic differ from candidate scoring over Peano trees. |
| Cai, Shin & Song, [Making Neural Programming Architectures Generalize via Recursion](https://arxiv.org/abs/1704.06611) (ICLR 2017) | Explicit recursive decomposition improves program generalization and makes verification more tractable. | Explicit recursive structure is an inductive bias; not proof of learned generic navigation in M002. |

## 3. Proposed adaptation: orthogonal injection (tentative B8)

This is a research idea inspired by Section 1.1, not an exact reproduction, accepted E012 arm or new model version.

For the frozen expression memory m and provisional GRU state q, define P_m(q)=(q^T m / (m^T m)) m for nonzero m. Candidate transition:

```
h = q - P_m(q) + alpha * m
```

Use a declared near-zero-memory guard or epsilon-stabilized denominator; report which. In the exact nonzero case, h^T m = alpha ||m||^2. The perpendicular component of q is preserved. This adds zero trainable parameters (9,937 total if otherwise identical to M002), not zero FLOPs. It does not guarantee coordinate bounds or contraction. Removing the parallel component can destroy useful information, including path information encoded in that direction. At alpha=0 this is a projection, not a no-injection control.

A possible softer variant, also not registered, is h=q+beta*(alpha*m-P_m(q)), with beta in [0,1]. This separates projection/replacement strength from target memory amplitude. beta=0 is the identity fusion. First compare frozen interventions on R037/R038/R039 after verified artifact recovery, keeping the original baseline and predeclared diagnostics; any new training needs a separately recorded protocol. Do not select gains on public tests.

## 4. Mechanistic measurements and control suggestions

- Existing evidence: E011 B across seeds 42/43/44 achieved 267/300 local, 61/72 complete proofs, 184/192 old 13–20 pairs and 26/42 RIGHT probes. R046 sampled an incorrect B43 trajectory whose L2 norm grew from about 3.9 to 129; gain-zero lowered the sampled norm to about 5.2 without fixing addressing. These are prior exploratory results, not E012 outcomes.
- Decompose the states by memory direction: signed projection coefficient, parallel/perpendicular norms, cosine similarity, and their relationships to score margins and path depth. Check whether growth concentrates in one direction instead of assuming it does.
- Reuse R007 analysis: numerical fixed points for repeated-token maps, Jacobian spectral radius and singular values, finite perturbation propagation, and products of Jacobians along actual switched paths. Distinguish local stability, bounded state norms, information retention and verified correctness.
- Test information loss: convex fusion preserves coordinate bounds under the stated assumptions, but may repeatedly attenuate useful intermediate state. In a simplified identity-transition model the direct carry coefficient after k constant-g steps is (1-g)^k; this is not a measurement or a theorem about nonlinear GRU representations. Check path-discriminating probes and causal interventions.
- B4: train a deterministic g=.25 control to separate mean mixing strength from randomization (B4 uses g=.5 with probability .5). B5: distance from memory is not a reliable forgetting measure by definition; compare gate usage with task-relevant state distinctions and matched fixed gates. B6: compare to a learned global scalar and mean-matched constant/permuted gates. B7: measure cost-performance frontier, but report gate mass separately from actual reads, FLOPs and wall time.
- Use paired seeds, identical observation/action interfaces and candidate budgets, independent diagnostic panels and exact checkpoint/config/data hashes. Keep symbolic verification separate. Correlation between gates and path tokens does not establish causal necessity.
- Future transfer: test analogous mechanisms on M001 MicroAdder and M006 Recursive Matcher, without assuming fixed-expression memory semantics are identical. Only cross-task evidence would motivate the prospective MicroDynamics study.

## 5. Research positioning and reading priorities

Priority order: orthogonal injection; Parcae; mechanistic analysis; SCSE; gating theory. Skip RNN and ACT are useful for budgeted/hard decisions, and the two algorithm-learning papers for length extrapolation.

Existing literature already covers input reinjection, stochastic and learned gating, stable recurrence, adaptive computation and recursive program generalization. None of these mechanisms alone should be claimed as novel. E012's specific question is how injection timing, strength, direction and state dynamics affect the acquisition and systematic extrapolation of a symbolic algorithm at very small parameter budgets under matched controls. This is a proposed research contribution, not established originality, emergence, generic reasoning or a demonstrated improvement.

No E012 execution, new run ID, benchmark result, model release or new study registration accompanies this note. New arms and controls above are suggestions only; the five-arm, three-seed pilot in DESIGN.md remains the registered plan.
