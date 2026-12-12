# E019-DG-1 -- data growth system design (v1)

Status: v1, prepared 2026-12-12 by the Lead AI data researcher, before round 1.
This round produces data and audits only; no model training is performed or
authorized by this document.

## 1. Why this system exists

E019's B-phase pilots observed a 1,024-row synthetic corpus (COPY, REPEAT,
CONCAT, AX1) that many architectures fit quickly but failed to generalize on:
fixed-depth termination, address reuse, template/position memory, length bias,
atomic AX1 failures, and near-perfect train fit with poor new-shape transfer.
These are data/environment symptoms as much as architecture symptoms. The
research question for this round is whether an AI-designed, audited, growing
corpus can be produced that reduces those shortcut opportunities while covering
the four documented task semantics -- and which design decisions the AI actually
made along the way.

The system is not a fixed random generator. It is a loop with four functions:

1. AI research module -- analyses historical failures, current corpus statistics,
   shortfalls, redundancy and shortcut exposure; proposes strategies and
   experiment hypotheses.
2. Dynamic strategy library -- versioned strategies with motivation, target
   capability, targeted failure modes, generation rules, limitations and
   verifiable expectations; addable/modifiable/combinable/retirable.
3. Deterministic generator -- turns strategy plans into candidate rows;
   expression construction, task execution and formal checks are programmatic.
4. AI review module + deterministic verifier/audit -- AI review decides on
   value/redundancy/shortcuts from bounded structured evidence; the independent
   verifier and audits decide on correctness, uniqueness, leakage and coverage.
   The two never substitute for each other.

## 2. Directory layout

~~~
data-growth/
  PROTOCOL.md SCHEMA.md SYSTEM_DESIGN.md BUILD_CONTRACT.md README.md HANDOFF.md
  RESEARCH_LOG.md STRATEGY_EVOLUTION.md
  config/            growth config, protocol-v1.json, blanking configs
  strategies/        library.json + cards + evolution snapshot
  research/          genesis analysis, per-round packets/reviews/proposals/decisions
  reports/           round growth reports, final audit, final research report
  src/protocol.mjs rng.mjs util.mjs
  src/gen/ src/content/ src/verify/ src/audit/ src/eval/ src/pipeline/ src/stats/ src/tools/
  data/candidates/ data/pool/ data/dev/ data/diagnostics/ data/blanking/ data/manifests/
  state/growth-state.json
~~~

## 3. Growth loop (one round)

~~~
(A) AI analysis  : packet from previous accepted pool + round results
                   -> review.json / proposals.json (AI reviewer)
(B) Adjudication : Lead applies accepted proposals to strategy library + config,
                   records decision.json, bumps library version
(C) Generation   : deterministic generator builds candidate batch from plan
                   (8,192 accepted target + pre-declared over-generation margin)
(D) Verification : independent Python verifier accepts/rejects each candidate
(E) Audit        : uniqueness, coverage, distribution, leakage, shortcut baselines
(F) AI review    : reviewer inspects round audit + stratified sample <=80 rows
                   (bounded context; never the full corpus); verdict + reasons
(G) Acceptance   : pipeline accepts rows that passed verification, are unique and
                   match the reviewed plan; fills the 8,192 quota from extra
                   candidates; writes pool shard + manifest + state
(H) Reporting    : round growth report (reviewer draft + Lead numbers), pool
                   distribution delta, strategy observed-effect update
~~~

Rounds: 8 x 8,192 = 65,536 accepted rows. The plan can add recovery rounds if
verification/audit rejects more than the over-generation margin, but accepted
total remains exactly 65,536 and every deviation is recorded.

## 4. AI participation protocol (the part that must be real)

AI participation is not an interface stub. Every round writes actual records:

- Review packet (pipeline-generated, bounded): structured statistics (counts,
  cell coverage vs quotas, uniqueness, cross-split collisions, baseline shortcut
  scores, address-fixity, novelty), a deterministic stratified sample of at most
  80 rows with full tokens, anomaly rows (boundary cells, near-duplicates,
  highest shortcut-exposure rows), previous-round deltas, and open questions.
- AI review (AI agent, fresh or continuing context): every finding is labelled
  verified_metric (recomputable from the packet) or hypothesis (about learning
  value, cannot be settled without training); decisions are accept /
  reject_candidates / reweight_cells / add_strategy / retire_strategy /
  regenerate, each with a reason and confidence.
- Lead adjudication: which proposals are applied, with the concrete config diff
  and library version; rejected proposals keep their reasons.
- Prompt/record interface: research/REVIEW_INTERFACE.md documents the exact
  packet schema and required output so a future external LLM API or local agent
  can replace or supplement the current agent without changing the pipeline.

Budget control: review packets are bounded in rows and tokens; high-value
families and shortcut-risk families get extra review rows; the full corpus is
never pushed into context (only SHA256s, aggregates and small samples).

## 5. Deterministic verification and audit (the part AI cannot replace)

- Independent Python verifier (separate implementation from the JS generator).
- Audit suite: exact/row_key duplicates, cross-split exact and content
  collisions, coverage matrix against quotas, length/structure distributions,
  content reuse, exposure tags, zero-parameter shortcut baselines (unigram,
  copy-shift, first-match, length-only), address-fixity metrics, determinism
  regeneration.
- Symbolic reference solver is a baseline reported separately; it is not
  evidence of learned capability and its cost is accounted as host computation.

## 6. Strategy library and evolution

strategies/library.json is the machine-readable current state (versioned);
strategies/cards/*.md are the human-readable cards; STRATEGY_EVOLUTION.md
records every version: proposals, accept/reject, weight changes, observed
effects, retirements. Strategies are cell-weight plans plus content construction
rules; they are not arbitrary code. New content/family ideas that need new code
must add a registered generator module and a protocol extension note.

## 7. Splits, diagnostics, blanking

- The 65,536-row pool is train only.
- dev 512 rows and diag ~1,500 matched rows are generated by the same engine
  from reserved streams/content and audited for cross-split collisions.
- diag includes length-OOD (DGX-LEN-OOD), structure-OOD, matched shape-control
  pairs and template-collision probes; each carries its own registration note.
- Blanking configs generate controlled training variants (separate partitions)
  to preserve cross-role-transfer blanking; never mixed into the core pool.
- No sealed final test is produced this round. If later required, it must be
  generated and frozen by an independent custodian protocol; this round's audit
  explicitly says none exists.

## 8. Resource and interruption policy

- Local CPU only: Node 24 for generation/audit, Python 3.13 for the independent
  verifier; no network, no model training.
- Budget: 8 documented growth rounds, <= 30 minutes wall per round for
  generation+verification+audit; candidate over-generation <= 20%; AI review
  bounded to <= 80 sampled rows and <= 1 review packet per round.
- Interruption/resume: state file + per-round artifacts. Rerunning a round with
  the same config must be byte-identical; otherwise the state refuses to advance.
- All long-running commands are foreground and logged; no background farm.

## 9. Outputs (per GenData.md section 10)

1. Runnable AI-assisted growth system (this directory + README commands).
2. 65,536 independently verified core training rows (+ manifests and hashes).
3. Dev/diagnostic panels, zero-parameter baselines, blanking facility.
4. Strategy library with versioned human-readable cards.
5. Actual AI research records: genesis analysis, per-round reviews, proposals,
   adjudications, evolution log, research narrative.
6. Per-round growth and review reports (reports/round-*.md).
7. Data quality/coverage/leakage audit reports (audit JSON + final MD).
8. Reproducible configs (config/) and data checklist; generator/verifier versions.
9. Local run instructions (README.md) and research handoff (HANDOFF.md).
10. Git commits per research stage on research/e019-data-growth, pushed for
    research-lead review.

## 10. Explicit non-claims

- AI review is not a certificate of learning value; only future training
  experiments can test that.
- The reconstructed protocol is not bit-exact with external D3; it is a declared
  compatible reconstruction (PROTOCOL.md section 1).
- Dev/diag panels are public correlated diagnostics, not independent confirmation.
- No capability, emergence, or parameter-scaling claim is made in this round.
