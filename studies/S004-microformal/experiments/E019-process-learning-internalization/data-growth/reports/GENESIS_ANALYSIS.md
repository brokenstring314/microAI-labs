# Genesis analysis — why grow the E019 operator corpus, and how (2026-12-12)

Author: Lead AI data researcher (DeepSeek Harness agent), role "AI research module".
Status: genesis design record for growth round 1. This is an **AI analysis and
hypothesis document**, not experimental evidence: every claim is labelled
[VERIFIED] (stated in a committed E019 record and recomputable there) or
[HYPOTHESIS] (a data-side conjecture that must be tested by future training and
by the audits in this directory).

Inputs read: E019 DESIGN.md, README.md, B_PHASE_HANDOFF.md, B_PHASE_RESEARCH_DECISIONS.md,
B0_D5_REPORT.md, B0_B100_FROZEN_DIAGNOSTICS.md, B0_B_D2_FEEDBACK_ADDRESS_REPORT.md,
B0_D10_F100_DIAGNOSTICS.md, B0_D_D7_1_WIDTH_CAPACITY_REPORT.md,
B0_CE_THREE_HYPOTHESES_REPORT.md, B0_CE_COMMON_SHORTCUT_AUDIT.md,
B0_G_D1_REPORT.md, B0_G_D2_REPORT.md, B0_HI_DIAGNOSTICS.md, and the E019
data manifests. The D3 corpus itself and its generator are external archives
(SHA256 0c47c94d...), not present in Git; the reconstruction constraints are in
PROTOCOL.md section 1.

## 1. What the B-phase record actually shows (failure taxonomy)

| Id | Observation | Evidence status | Source |
|---|---|---|---|
| F1 | Many architectures stop at a fixed internal depth/length: long REPEAT/CONCAT end at len(X)+5 / len(X)+10, very-long REPEAT first non-CONS at depth 5, long AX1 zero. | [VERIFIED] frozen diagnostics; architecture-specific | B0_D10_F100_DIAGNOSTICS.md, B0_D13, B0_G_D2 |
| F2 | A shared shortcut reuses the same source address for the first two AX1 outputs, and copy-template-I routes exist; canonical X2 address hits 0/524 in one family; 64/64 long CONCAT premature EOS. | [VERIFIED] teacher-forced address counts and paired audits | B0_CE_COMMON_SHORTCUT_AUDIT.md, B0_B100_FROZEN_DIAGNOSTICS.md, B0_B_D2 |
| F3 | Length is learned as a threshold, not a rule: long COPY exact only 5/11 at length 6 and 0/41 at 8-10 (one family); new-shape gains are role-specific (all 19 RoPE new-shape successes are Y-changed, X-changed 0/32). | [VERIFIED] per-length and per-role panels | B0_D10, B0_D_D3_POSITION_REPORT.md |
| F4 | Atomic AX1 rows fail at the first output token: C atom first-two jointly correct in none, first I 67/86; reweighting AX1 loss mass to 128/group partially fixes C; role coding helps E but not C. | [VERIFIED] eight-arm matched pilot | B0_CE_THREE_HYPOTHESES_REPORT.md |
| F5 | Train fit and new-structure generalization separate: B100 perfect train fit but new shape 7/64; F100 new shape 64/64 but REPEAT/CONCAT ~0; capacity alone (1M) gave unstable, task-specific gains. | [VERIFIED] capacity and continuation runs | B0_D5, B0_D_D7_1 |
| F6 | The frozen input is only 1,024 rows, 256 per task, and the documented length regimes are short (2-5), long (6-10), very-long (11-20); the exact per-length and per-content distributions of D3 are not recoverable. | [VERIFIED] counts; distribution partly [INFERRED] | B_PHASE_RESEARCH_DECISIONS.md, B0_D10 |
| F7 | Optimization/architecture/data are confounded in the pilot record: some failures are at 16/32 epochs, one seed, small width; the owner explicitly warned not to eliminate architectures from one run. | [VERIFIED] research decisions | B_PHASE_RESEARCH_DECISIONS.md |

These are **architecture-conditional** observations. The data-side question this
round asks is: which of F1-F5 could be made less reachable by a different
corpus, holding the protocol semantics fixed? No training is done here, so the
answer is necessarily a design hypothesis with auditable proxies.

## 2. Data-side diagnosis ([HYPOTHESIS], with the evidence that motivates it)

D1. **Length distribution was too narrow and too implicit.** If most rows are
short and lengths are not a controlled variable, a threshold/count shortcut fits
the training loss and fails OOD. [Motivated by F1, F3, F6.] Design lever:
balanced bands 1-24, boundary emphasis, explicit XL mass (DG-S01, DG-S04, DG-S06).

D2. **Access-address patterns were stable across rows.** Fixed layouts give every
row the same canonical source addresses for its roles; if lengths barely vary,
a fixed-address policy can fit short rows. [Motivated by F2; note fixed layout is
inherent to the protocol.] Design lever: wide length variation (addresses shift
with operand length), boundary cells, scarcity content that changes token
statistics (DG-S01, DG-S04, DG-S05) and a measured address-fixity audit.

D3. **Operand relations were accidental, not factorial.** CONCAT rows in D3 were
generated without a relation design; a copy-by-first-match policy can fit most
rows. [Motivated by F2 and F5's split between fit and structure.] Design lever:
six-class relation factorial (equal, contained both ways, prefix/suffix overlap,
disjoint) so the wrong copy route is wrong on a known fraction of rows (DG-S02).

D4. **AX1 shape mass was uneven and atomic rows underweighted.** Atomic X makes
the first target I non-copyable, which is exactly the route the shared shortcut
exploits; D3 atomic mass is reported at about 34%. [Motivated by F4, F2.]
Design lever: shape factorial plus explicit atomic mass (DG-S03, DG-S07), with
the a-a capacity limit disclosed and the atomic mass concentrated in a-c rows.

D5. **Content redundancy and symbol identity did the work.** Ten symbols and
mostly distinct sequences let token-identity memorisation substitute for
counting; identical-symbol probes (e.g. 20 x 'a' COPY) produced pathological
80-token non-terminating outputs. [Motivated by F1, F5.] Design lever: small
alphabets (2-3) with repeated/periodic classes, and an audit of unigram
baselines (DG-S05).

D6. **XL rows were residual, not designed.** Every documented architecture was
~0 on very-long exact; with few XL rows nobody can distinguish cannot from
never-practised. [Motivated by F1, F5, F6.] Design lever: explicit XL density
and a length-OOD diagnostic panel (DG-S06, DGX-LEN-OOD).

D7. **Single corpus mixes task frequencies implicitly.** 256 rows per task
(some rebalanced later by loss weights) means per-task data mass was never
varied as an independent variable. [Motivated by F4's loss-weight experiment
and F5's task-specific gains.] Design lever: explicit per-round task counts and
strategy shares recorded in the plan, plus e.g. AX1 atomic mass as a declared
fraction (DG-S07). This round keeps 2048/task/round; variation is a future
controlled experiment, not silently applied here.

## 3. What is genuinely new in this design (not present in D3)

1. **Relation-factorial CONCAT** with verified relation classification (six
   classes, audited) rather than accidental string pairs.
2. **AX1 shape factorial with declared atomic mass** and a disclosed capacity
   starvation of the atomic-atomic cell.
3. **Boundary-length emphasis** as an explicit anti-threshold lever.
4. **Symbol-scarcity subpopulation** as an anti-memorisation lever with its own
   measurable share.
5. **XL density as a controlled design variable** with a declared target share.
6. **A measurable shortcut-exposure audit** (zero-parameter baselines, address
   fixity, n-gram/local-copy statistics) attached to every round, so diversity
   becomes a number with a method.
7. **Growth with recorded AI decisions**: plans, reviews, adjudications and
   evolution entries, so a later training comparison can attribute outcomes to
   declared data changes rather than an opaque corpus swap.

## 4. Falsifiable expectations for round 1 (checked by pipeline audit, not by training)

- E1. Every one of the 42 protocol cells is populated in round 1 and across the
  final pool, with the disclosed small-cell exceptions (AX1/S/a-a <= 100 total).
  [audit: coverage matrix]
- E2. Content-class coverage: no algorithmic task family below 256 rows per
  class where capacity allows; uniform-class rows are capacity-limited and
  reported separately. [audit: class coverage]
- E3. Relation coverage: all six CONCAT relation classes >= 10% of CONCAT rows.
  [audit: relation distribution]
- E4. AX1 atomic-X rows >= 20-25% of AX1 rows, with a-a <= 100. [audit]
- E5. Zero exact row duplicates and zero cross-split exact/content collisions
  between train and the planned dev/diag panels. [audit]
- E6. Shortcut baselines: on content-bearing tasks, the best content-blind
  baseline exact accuracy is <= 0.10; copy_shift on CONCAT/AX1 is <= 0.15;
  these numbers depend on the baseline definitions and are reviewed each round.
  [audit + eval baselines]
- E7. Determinism: regenerating round 1 from config+library yields byte-identical
  rows. [audit determinism job]

If E1-E7 fail, the round is rejected or regenerated with recorded reasons; the
AI reviewer may propose cell/strategy changes but may not hand-edit data.

## 5. What the AI review must judge each round (and what it must not claim)

Judged from bounded evidence: (a) whether the intended plan was materialized
(coverage and share deltas), (b) whether duplication/reuse is degrading effective
information, (c) whether any cell content is dominated by one template that a
local heuristic can exploit, (d) whether shortcut baselines rose, (e) whether a
strategy's rows are observable in the pool at all (observed_effect), (f) anomalies
in the stratified sample. The reviewer must label verified measurements vs
learning-value hypotheses and must not claim that reviewed data improves
reasoning; only future training experiments can test that.

## 6. Still-unverified after this round

- Whether any of the design levers actually reduces architecture-conditional
  shortcut behaviour under training (all of D1-D7 are hypotheses).
- Whether the reconstructed protocol is compatible enough with D3 that historical
  checkpoints/ablations transfer; this round explicitly declares it a new data
  condition.
- Whether XL/boundary/scarcity mass is helpful or dead weight; it is measurable
  and reweightable in later rounds, not settled.
