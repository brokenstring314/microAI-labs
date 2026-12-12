# E019 data-growth — AI-assisted growth of the synthetic operator corpus

Status: in progress (started 2026-12-12, branch research/e019-data-growth).
This directory builds an AI-participating data growth system for the four
documented E019 B-phase operator tasks (COPY, REPEAT, CONCAT, AX1), grows the
first 65,536-row training corpus in rounds and audits it independently. No
model training is performed or authorized by this round.

## What is here

| Path | What it is |
|---|---|
| PROTOCOL.md | E019-DG-1 reconstructed compatibility protocol (vocabulary, layouts, targets, caps, splits, extensions, blanking) |
| SCHEMA.md | row / verification / audit / research-record schemas, canonical feature and hash recipes |
| SYSTEM_DESIGN.md | growth loop, module roles, AI participation protocol, budgets |
| BUILD_CONTRACT.md | file ownership and frozen module interfaces for the build team |
| reports/GENESIS_ANALYSIS.md | genesis AI analysis: historical failure taxonomy -> data hypotheses -> genesis strategies |
| strategies/ | dynamic strategy library (machine-readable), schema, human-readable cards, evolution log |
| research/ | AI review interface, per-round packets/reviews/proposals/decisions, research log |
| src/ | protocol, deterministic generator + content registry, independent Python verifier, audit, eval/diagnostics, pipeline, tools |
| data/ | candidates, accepted pool shards, dev/diagnostics panels, manifests, exports |
| state/growth-state.json | resumable growth state (append-only per round) |

## Requirements

- Node.js 24 (ESM, standard library only; no npm dependencies).
- Python 3.13 via the Windows launcher as py -3 (standard library only).
- No network is used by the pipeline.

## Quick start (local)

Run module self-tests first:

    node src/gen/selftest.mjs
    node src/audit/selftest.mjs
    node src/eval/selftest.mjs
    py -3 src/verify/selftest.py

One growth round (candidates -> independent verification -> audit -> AI review packet):

    node src/pipeline/run-round.mjs --round 1

After the AI review and Lead adjudication (research/round-01/review.json,
proposals.json, decision.json), accept the round:

    node src/pipeline/accept.mjs --round 1

After 8 rounds (65,536 accepted rows), freeze and audit:

    node src/pipeline/finalize.mjs
    node src/tools/verify-pool.mjs --combined
    node src/tools/reproduce.mjs --all
    node src/tools/export.mjs

## Round workflow (the research loop)

1. run-round.mjs derives the deterministic plan from strategies/library.json +
   config, generates candidates, runs the independent Python verifier on every
   candidate, runs the audit, and writes a bounded AI review packet
   (research/round-XX/packet.json).
2. The AI reviewer (see research/REVIEW_INTERFACE.md) reads the packet and writes
   review.json / proposals.json / review.md. Every finding is labelled
   verified_metric or hypothesis; decisions cite evidence.
3. The Lead adjudicator writes decision.json, applies accepted proposals to the
   strategy library (bumping library_version) and/or config, records the diff in
   STRATEGY_EVOLUTION.md, then runs accept.mjs.
4. accept.mjs re-runs the structural self-check, applies the decision acceptance
   filters, dedupes against the pool, fills the exact 8,192-row quota by cell,
   snapshots the library/config used, writes the pool shard + manifest, advances
   state and emits reports/round-XX-growth-report.md.

Rounds: 8 x 8,192 = 65,536 accepted rows; every deviation is recorded.

## Data and hash conventions

- Rows are JSONL; accepted shards are gzip JSONL. Every row keeps the model
  observation, the teacher target and private metadata in separate members
  (SCHEMA.md section 1).
- Canonical row_key, input/target/row hashes are defined in SCHEMA.md section 1.3
  and implemented in src/util.mjs. The independent verifier recomputes them.
- Per-round plan, candidate hash, verification report, audit, review, decision
  and library/config snapshots are recorded in data/manifests/.
- data/pool/exports/ contains physically separate inference-only and supervision
  views for future training; the inference view contains id + observation only.

## Splits and diagnostics

- train = the 65,536-row pool. dev = 512-row public model-selection panel.
  diag = public internal diagnostics (~1,500 rows: length-OOD DGX-LEN-OOD,
  structure-OOD, matched shape controls, template-collision probes).
- Cross-split exact/content collisions are forbidden and audited. No sealed
  final test exists; dev/diag are public correlated diagnostics, not independent
  confirmation.
- The blanking facility (src/eval/blanking.mjs + config/blanking/) generates
  separate controlled training variants for cross-role-transfer experiments;
  they are never mixed into the core pool.

## Reproducibility

- Every round is a pure function of (config, strategy library snapshot, plan,
  generator version, seed). library/config snapshots are stored under
  data/manifests/snapshots/round-XX/.
- node src/tools/reproduce.mjs --all regenerates every round and compares the
  candidate content SHA256; node src/tools/verify-pool.mjs --combined re-runs
  the independent verifier on the frozen corpus.

## Governance and non-claims

- Historical E019 experiments, models and archives are untouched.
- This round makes no claim about learning value, emergence, or improved
  capability. Only a future training experiment can test that.
- The protocol is a declared compatibility reconstruction, not a bit-exact D3
  reproduction (PROTOCOL.md section 1).
- AI review records distinguish measured facts from learning-value hypotheses.

## Research records (where the AI decisions live)

- reports/GENESIS_ANALYSIS.md — genesis design analysis and falsifiable expectations.
- strategies/cards/ — strategy cards (motivation, failure modes, limitations, expectations).
- STRATEGY_EVOLUTION.md — every library version and change decision.
- research/round-XX/ — packet, review, proposals, decision, review.md per round.
- research/ROUND_INDEX.md — index of rounds and statuses.
- RESEARCH_LOG.md — chronological narrative of what the AI changed and why.
- reports/ — per-round growth reports, FINAL_DATA_AUDIT.md, FINAL_RESEARCH_REPORT.md.
- HANDOFF.md — handoff to the research lead (review guide, remaining risks).

## Status snapshot (2026-12-12) — first batch complete

- Engine complete: deterministic generator + content registry (src/gen, src/content),
  independent Python verifier (src/verify), audit suite (src/audit), eval facility
  (src/eval: six zero-parameter baselines, dev/diag panels, blanking variants),
  growth pipeline (src/pipeline) and reproducible tools (src/tools).
- **65,536 verified rows accepted** in 8 documented rounds:
  data/pool/train-65536.jsonl.gz
  sha256 504620dd67d9858957a77e8be77c55eccd2f0901b41567fc10bdd542b121609c.
- Independent verifier: 65,536/65,536 pass. Final audit: pass (0 errors,
  0 warnings, 6 informational). Determinism: 8/8 rounds byte-identical.
- Dev 512 + 1,500 public diagnostic rows; inference-only and supervision export
  views in data/pool/exports/.
- No model training was performed. The branch is pushed to
  origin/research/e019-data-growth for research-lead review (see HANDOFF.md);
  main is untouched.
