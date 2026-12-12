// src/pipeline/validate-records.mjs -- structural validation of AI review records
// and adjudications against research/REVIEW_INTERFACE.md. Accept refuses invalid records.
// Owned by Lead.

const VERDICTS = new Set(["accept", "accept_with_changes", "reject_round"]);
const ACTIONS = new Set(["accept", "reject_candidates", "reweight_cells", "add_strategy", "retire_strategy", "regenerate", "modify_cell_policy"]);
const PROPOSAL_TYPES = new Set(["add_strategy", "mutate_strategy", "retire_strategy", "cell_policy"]);

export function validateReview(review, round) {
  const errors = [];
  if (!review || typeof review !== "object") return { ok: false, errors: ["review is not an object"] };
  if (review.review_version !== 1) errors.push("review_version must be 1");
  if (review.round !== round) errors.push("review.round mismatch: " + review.round + " vs " + round);
  if (!review.actor || typeof review.actor !== "object") errors.push("missing actor");
  else {
    if (typeof review.actor.role !== "string") errors.push("actor.role missing");
    if (typeof review.actor.implementation !== "string") errors.push("actor.implementation missing");
  }
  if (!VERDICTS.has(review.verdict)) errors.push("invalid verdict: " + review.verdict);
  if (!Array.isArray(review.findings) || review.findings.length === 0) errors.push("findings must be a non-empty array");
  else {
    for (const f of review.findings) {
      if (typeof f.id !== "string") errors.push("finding without id");
      if (f.kind !== "verified_metric" && f.kind !== "hypothesis") errors.push("finding " + f.id + " kind must be verified_metric or hypothesis");
      if (typeof f.interpretation !== "string" || f.interpretation.length === 0) errors.push("finding " + f.id + " missing interpretation");
    }
  }
  if (!Array.isArray(review.decisions)) errors.push("decisions must be an array");
  else {
    for (const d of review.decisions) {
      if (typeof d.id !== "string") errors.push("decision without id");
      if (!ACTIONS.has(d.action)) errors.push("decision " + d.id + " invalid action " + d.action);
      if (!d.reason || String(d.reason).length === 0) errors.push("decision " + d.id + " missing reason");
      if (!Array.isArray(d.evidence_refs) || d.evidence_refs.length === 0) errors.push("decision " + d.id + " missing evidence_refs");
    }
  }
  if (!Array.isArray(review.proposals)) errors.push("proposals must be an array (may be empty)");
  if (!Array.isArray(review.unresolved)) errors.push("unresolved must be an array (may be empty)");
  if (!Array.isArray(review.non_claims) || review.non_claims.length === 0) errors.push("non_claims must be a non-empty array");
  return { ok: errors.length === 0, errors };
}

export function validateProposals(proposalsFile, round) {
  const errors = [];
  const list = Array.isArray(proposalsFile) ? proposalsFile : proposalsFile && Array.isArray(proposalsFile.proposals) ? proposalsFile.proposals : null;
  if (!list) return { ok: false, errors: ["proposals must be an array or {proposals: []}"], proposals: [] };
  for (const p of list) {
    if (typeof p.proposal_id !== "string") errors.push("proposal without proposal_id");
    if (!PROPOSAL_TYPES.has(p.type)) errors.push("proposal " + p.proposal_id + " invalid type " + p.type);
    if (!p.strategy || typeof p.strategy !== "object") errors.push("proposal " + p.proposal_id + " missing strategy record");
    else {
      if (typeof p.strategy.strategy_id !== "string") errors.push("proposal " + p.proposal_id + " strategy missing strategy_id");
      if (typeof p.strategy.name !== "string") errors.push("proposal " + p.proposal_id + " strategy missing name");
    }
    if (!Array.isArray(p.evidence_refs) || p.evidence_refs.length === 0) errors.push("proposal " + p.proposal_id + " missing evidence_refs");
    if (!p.motivation) errors.push("proposal " + p.proposal_id + " missing motivation");
  }
  return { ok: errors.length === 0, errors, proposals: list };
}

export function validateDecision(decision, round) {
  const errors = [];
  if (!decision || typeof decision !== "object") return { ok: false, errors: ["decision is not an object"] };
  if (decision.round !== round) errors.push("decision.round mismatch");
  if (!decision.decided_by) errors.push("missing decided_by");
  if (!Number.isInteger(decision.library_version_before)) errors.push("library_version_before must be an integer");
  if (!Number.isInteger(decision.library_version_after)) errors.push("library_version_after must be an integer");
  if (!Array.isArray(decision.accepted_proposals)) errors.push("accepted_proposals must be an array");
  if (!Array.isArray(decision.rejected_proposals)) errors.push("rejected_proposals must be an array");
  else for (const p of decision.rejected_proposals) if (!p.id || !p.reason) errors.push("rejected proposal needs id and reason");
  if (!Array.isArray(decision.config_changes)) errors.push("config_changes must be an array");
  if (!decision.rationale || String(decision.rationale).length === 0) errors.push("missing rationale");
  if (decision.review_sha256 !== undefined && typeof decision.review_sha256 !== "string") errors.push("review_sha256 must be a string");
  if (decision.acceptance !== undefined && typeof decision.acceptance !== "object") errors.push("acceptance must be an object if present");
  return { ok: errors.length === 0, errors };
}
