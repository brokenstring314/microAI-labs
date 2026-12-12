# AI review interface (v1) — how an AI researcher plugs into the growth loop

This file is the contract between the growth pipeline and the **AI research
module**. It must be possible to replace the current agent with an external
LLM API or a different local agent without changing the pipeline: the pipeline
only reads/writes the JSON records specified here.

## 1. Roles

- **Pipeline** (deterministic code, Lead-owned): generates candidates, runs the
  independent verifier and audits, builds the bounded **review packet**, applies
  the adjudicated plan to the next round, accepts rows, writes pool/manifests/state.
- **AI reviewer** (AI agent; currently a fresh-context team agent plus the Lead):
  reads the packet, writes review.json, proposals.json, review.md.
- **Lead adjudicator** (AI agent with the integrated project view): reads review +
  proposals, decides which proposals are applied, edits strategy library/config
  (with a recorded diff), writes decision.json. The Lead may also author the
  genesis plan and final synthesis; per-round reviewer output stays attributable
  to its actor.

No agent may edit accepted data directly. Data changes happen only by regenerating
a round from a changed plan.

## 2. Review packet (research/round-XX/packet.json)

Built by node src/pipeline/build-packet.mjs --round XX. It contains **only**
bounded evidence:

~~~json
{
  "packet_version": 1,
  "round": 1,
  "generated_utc": "...",
  "protocol": "E019-DG-1",
  "library_version": 1,
  "plan_sha256": "...",
  "totals": {"candidates": 9400, "verified": 9100, "accepted": 8192, "pool_after": 8192},
  "distribution": {
    "task_counts": {}, "band_counts": {}, "cell_counts": {},
    "class_counts": {}, "length_value_counts": {},
    "strategy_rows": {}, "relation_counts": {}
  },
  "delta_vs_previous_pool": { "cell_share_change": {}, "class_share_change": {} },
  "uniqueness": {"exact_duplicates": 0, "row_key_duplicates": 0,
                 "content_reuse": {"distinct_contents": 0, "max_reuse": 0}},
  "split_isolation": {"dev_collisions": 0, "diag_collisions": 0,
                      "note": "no sealed test exists"},
  "shortcut_baselines": {
    "unigram": {"COPY": {}, "REPEAT": {}, "CONCAT": {}, "AX1": {}},
    "copy_shift": {}, "first_match": {}, "length_only": {},
    "symbolic_reference": {"reported_as": "host computation, not a capability"}
  },
  "address_fixity": {"AX1.x1": 1.0, "AX1.x2": 1.0, "note": "..."},
  "anomalies": [ {"id": "...", "why": "boundary cell / near-duplicate / max exposure"} ],
  "sample": [ {"id": "...", "task": "...", "observation": [...], "target": [...],
               "features": {...}, "strategy_id": "...", "why_sampled": "..."} ],
  "previous_rounds": [ {"round": 0, "review_status": "...", "applied_changes": []} ],
  "open_questions": [ "..." ],
  "review_budget": {"max_sample_rows": 80, "max_anomalies": 20,
                    "instruction": "do not request the full corpus; aggregate + sample only"}
}
~~~

Sampling: deterministic stratified by task x cell x strategy x shortcut-risk
feature bucket, plus anomaly rows; <= 80 total rows by config.

## 3. Reviewer output (review.json)

~~~json
{
  "review_version": 1,
  "round": 1,
  "actor": {"role": "AI-reviewer", "implementation": "deepseek-harness-agent",
            "context": "fresh", "reviewed_packet_sha256": "..."},
  "verdict": "accept_with_changes | accept | reject_round",
  "findings": [
    {"id": "R1-F1", "kind": "verified_metric", "metric": "...",
     "observed": "...", "interpretation": "...", "confidence": 0.8}
  ],
  "decisions": [
    {"id": "R1-D1", "action": "reweight_cells", "target": {"task":"AX1"},
     "change": {"AX1/S/a-c": "+10%"}, "reason": "...", "evidence_refs": ["R1-F1"],
     "expected_effect": "...", "confidence": 0.6}
  ],
  "proposals": ["DP-1" ],
  "unresolved": [ {"question": "...", "why_not_settled": "..."} ],
  "non_claims": ["No claim that this data improves learning; requires training."]
}
~~~

kind must be verified_metric (recomputable from the packet) or hypothesis
(learning-value speculation). An action without a reason and evidence reference
is invalid.

## 4. Proposal record (proposals.json)

Each proposal is a candidate strategy or mutation, in library schema:

~~~json
{
  "proposal_id": "DP-2",
  "type": "add_strategy | mutate_strategy | retire_strategy | cell_policy",
  "status": "proposed",
  "author": "AI-reviewer",
  "round": 2,
  "strategy": { "library strategy record": "see strategies/SCHEMA.md" },
  "motivation": "...", "targeted_failure_modes": ["..."],
  "evidence_refs": ["R1-F1"], "expected_effect": "...", "risk": "...",
  "verifiable_expectations": [ {"metric": "...", "expected": "..."} ],
  "capacity_check": {"note": "small-cell capacity must be checked by plan guard"}
}
~~~

## 5. Adjudication (decision.json, Lead)

~~~json
{
  "decision_version": 1, "round": 1, "decided_by": "Lead-adjudicator",
  "review_sha256": "...", "accepted_proposals": ["DP-2"],
  "rejected_proposals": [{"id": "DP-3", "reason": "..."}],
  "library_version_before": 1, "library_version_after": 2,
  "config_changes": [ {"path": "round_overrides.2", "from": null, "to": "..."} ],
  "next_round_plan_note": "...", "config_diff_sha256": "...",
  "rationale": "..."
}
~~~

The Lead applies accepted proposals to strategies/library.json (bumping
library_version) and/or config/growth.config.json, writes the diff hash, records
the change in STRATEGY_EVOLUTION.md, and only then runs the next round.

## 6. Budgets and anti-context-bloat rules

- One packet per round; <= 80 sampled rows; <= 20 anomalies.
- Findings cite packet fields; the reviewer must not ask for full data dumps.
- High-value families (AX1 atomic mass, CONCAT overlap relations, boundary cells,
  XL cells) get dedicated sample strata.
- The pipeline refuses a review.json that lacks non_claims or contains decisions
  without reason + evidence_refs.
- Token/time budget: review is a bounded step per round; if the AI budget is
  exhausted, the Lead records a reduced-review decision with reasons rather than
  pretending a review happened.

## 7. Actor attribution and future model swap

actor records role, implementation label and context. To swap in a future
LLM API or local agent: point it at packet.json, require the same output
schema, and write review.json with the new actor metadata. The pipeline is
agnostic. Do not record a review as performed by an actor that did not see the
packet. Do not let a reviewer declare data accepted: acceptance is the pipeline's
deterministic act after adjudication.
