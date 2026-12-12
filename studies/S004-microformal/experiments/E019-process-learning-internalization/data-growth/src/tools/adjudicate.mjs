// src/tools/adjudicate.mjs -- apply a Lead adjudication patch to the strategy library,
// write research/round-XX/decision.json, append STRATEGY_EVOLUTION.md and validate the
// next round's plan.
// Usage: node src/tools/adjudicate.mjs --round 1 --patch <patch.json> [--dry-run]
// Owned by Lead. The patch is the machine-readable judgment; review.json/proposals.json
// are the reviewer's evidence and must already exist (or a reduced-review reason recorded).

import fs from "node:fs";
import path from "node:path";
import {
  ROOT, paths, roundPaths, loadConfig, loadLibrary, readJson, sha256File,
  writeAtomicJson,
} from "../pipeline/lib.mjs";
import { canonicalJson, sha256Hex, utcNow, writeJson } from "../util.mjs";
import { isMainModule } from "../pipeline/lib.mjs";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const k = argv[i].slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) { out[k] = next; i += 1; } else out[k] = true;
    }
  }
  return out;
}

function setPath(obj, dottedPath, value) {
  const parts = dottedPath.split(".");
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (cursor[part] === undefined || cursor[part] === null) cursor[part] = {};
    if (typeof cursor[part] !== "object") throw new Error("cannot descend into non-object at " + parts.slice(0, i + 1).join("."));
    cursor = cursor[part];
  }
  cursor[parts[parts.length - 1]] = value;
}

function formatList(list) {
  return list.length === 0 ? "none" : list.join(", ");
}

export async function adjudicate(round, patchPath, { dryRun }) {
  const config = loadConfig();
  const library = loadLibrary();
  const rp = roundPaths(round);
  const patch = readJson(patchPath);
  if (patch.round !== round) throw new Error("patch.round " + patch.round + " != --round " + round);
  if (!Array.isArray(patch.accepted_proposals)) throw new Error("patch.accepted_proposals missing");
  if (!Array.isArray(patch.rejected_proposals)) throw new Error("patch.rejected_proposals missing");
  if (!patch.rationale) throw new Error("patch.rationale missing");

  let review = null;
  if (fs.existsSync(rp.reviewJson)) {
    review = readJson(rp.reviewJson);
    if (review.round !== round) throw new Error("review.round mismatch");
  } else if (!patch.reduced_review_reason) {
    throw new Error("review.json missing; record patch.reduced_review_reason to adjudicate without a review");
  }
  let proposalsFile = null;
  if (fs.existsSync(rp.proposalsJson)) {
    proposalsFile = readJson(rp.proposalsJson);
    const list = Array.isArray(proposalsFile) ? proposalsFile : proposalsFile.proposals || [];
    const known = new Set(list.map((p) => p.proposal_id));
    for (const id of patch.accepted_proposals) if (!known.has(id)) throw new Error("accepted proposal not found in proposals.json: " + id);
    for (const item of patch.rejected_proposals) if (!known.has(item.id) && !item.foreign) throw new Error("rejected proposal id unknown: " + item.id);
  } else if (patch.accepted_proposals.length > 0) {
    throw new Error("accepted proposals but proposals.json missing");
  }

  const noLibraryChange = Boolean(patch.no_library_change) && !(patch.strategy_updates || []).length
    && !(patch.new_strategies || []).length && !(patch.retire_strategies || []).length
    && !(patch.library_set || []).length && !patch.round_override;
  const before = JSON.parse(JSON.stringify(library));
  const strategyIndex = new Map(library.strategies.map((s, i) => [s.strategy_id, i]));

  for (const update of patch.strategy_updates || []) {
    const idx = strategyIndex.get(update.strategy_id);
    if (idx === undefined) throw new Error("strategy_update unknown strategy: " + update.strategy_id);
    const target = library.strategies[idx];
    for (const [dotted, value] of Object.entries(update.set || {})) setPath(target, dotted, value);
    if (update.append_note) {
      target.observed_effect = target.observed_effect || { round: null, metrics: {} };
      target.observed_effect.round = round;
      target.observed_effect.note = update.append_note;
    }
  }
  for (const set of patch.library_set || []) {
    setPath(library, set.path, set.value);
  }
  for (const newStrategy of patch.new_strategies || []) {
    if (!newStrategy.strategy_id) throw new Error("new strategy missing strategy_id");
    if (strategyIndex.has(newStrategy.strategy_id)) throw new Error("strategy id already exists: " + newStrategy.strategy_id);
    library.strategies.push(newStrategy);
    strategyIndex.set(newStrategy.strategy_id, library.strategies.length - 1);
  }
  for (const retire of patch.retire_strategies || []) {
    const idx = strategyIndex.get(retire.strategy_id);
    if (idx === undefined) throw new Error("retire unknown strategy: " + retire.strategy_id);
    const s = library.strategies[idx];
    s.status = "retired";
    s.retired_round = round;
    s.retired_reason = retire.reason || "retired by adjudication";
  }
  if (patch.round_override) {
    library.round_overrides = library.round_overrides || {};
    library.round_overrides[String(patch.round_override.round_key || patch.round + 1)] = patch.round_override.value;
  }
  if (patch.delete_strategy_ids) {
    for (const id of patch.delete_strategy_ids) {
      const idx = strategyIndex.get(id);
      if (idx === undefined) throw new Error("delete unknown strategy: " + id);
      library.strategies.splice(idx, 1);
      // rebuild index after splice
      strategyIndex.clear();
      library.strategies.forEach((s2, i2) => strategyIndex.set(s2.strategy_id, i2));
    }
  }

  if (!noLibraryChange) library.library_version = library.library_version + 1;
  library.updated_utc = utcNow();
  library.history = library.history || [];
  if (!noLibraryChange) library.history.push({
    library_version: library.library_version,
    round,
    change: patch.evolution_summary || ("Adjudicated round " + round + " changes"),
    authored_by: "Lead-adjudicator",
    accepted_proposals: patch.accepted_proposals,
    rejected_proposals: patch.rejected_proposals,
    evidence: patch.evidence_note || null,
  });

  const libraryDiff = diffLibrary(before, library);
  const patchSha = sha256Hex(canonicalJson(patch));
  const decision = {
    decision_version: 1,
    round,
    decided_by: patch.adjudicated_by || "Lead-adjudicator",
    review_sha256: review ? sha256File(rp.reviewJson) : null,
    proposals_sha256: proposalsFile ? sha256File(rp.proposalsJson) : null,
    reduced_review_reason: patch.reduced_review_reason || null,
    accepted_proposals: patch.accepted_proposals,
    rejected_proposals: patch.rejected_proposals,
    library_version_before: before.library_version,
    library_version_after: library.library_version,
    config_changes: patch.config_changes || [],
    config_diff_sha256: sha256Hex(canonicalJson(libraryDiff)),
    acceptance: patch.acceptance || { reject_cells: [], reject_strategy_ids: [], reject_ids: [] },
    next_round_plan_note: patch.next_round_plan_note || null,
    rationale: patch.rationale,
    patch_sha256: patchSha,
    created_utc: utcNow(),
    non_claims: patch.non_claims || ["AI review/adjudication is not evidence of learning value."],
  };

  if (dryRun) {
    return { dry_run: true, library_version_before: before.library_version, library_version_after: library.library_version, decision, diff: libraryDiff };
  }

  if (!noLibraryChange) writeAtomicJson(path.join(ROOT, "strategies", "library.json"), library);
  writeAtomicJson(rp.decisionJson, decision);

  // Append the strategy-evolution entry (human-readable record, Lead-owned file).
  if (!noLibraryChange) {
  const evoPath = path.join(ROOT, "STRATEGY_EVOLUTION.md");
  const entry = [
    "",
    "## Version " + library.library_version + " — applied for round " + (round + 1) + " (adjudicated after round " + round + ")",
    "",
    "- Decision: " + patch.rationale,
    "- Accepted proposals: " + formatList(patch.accepted_proposals),
    "- Rejected proposals: " + formatList((patch.rejected_proposals || []).map((p) => p.id + " (" + p.reason + ")")),
    "- Strategy updates: " + formatList((patch.strategy_updates || []).map((u) => u.strategy_id)),
    "- New strategies: " + formatList((patch.new_strategies || []).map((s) => s.strategy_id)),
    "- Retired: " + formatList((patch.retire_strategies || []).map((r) => r.strategy_id)),
    "- Library diff sha256: " + decision.config_diff_sha256,
    "- Evidence: " + (patch.evidence_note || "review packet research/round-" + String(round).padStart(2, "0") + "/packet.json"),
    "",
  ].join("\n");
  fs.appendFileSync(evoPath, entry, "utf8");
  }

  // Preview the next round's plan with the updated library (may import the generator module).
  let planPreview = null;
  try {
    const mod = await import("../gen/plan.mjs");
    if (typeof mod.derivePlan === "function" && round + 1 <= config.rounds.total) {
      planPreview = mod.derivePlan({ round: round + 1, config, library });
      writeAtomicJson(path.join(paths().manifests, "preview-round-" + String(round + 1).padStart(2, "0") + ".plan.json"), planPreview);
    }
  } catch { planPreview = null; }

  return {
    decision,
    library_version_after: library.library_version,
    plan_preview_warnings: planPreview ? { capacity: planPreview.capacity_warnings || [], coverage: planPreview.coverage_warnings || [] } : null,
    library_path: path.join(ROOT, "strategies", "library.json"),
  };
}

function diffLibrary(before, after) {
  // Structural diff enough to hash/report: strategies by id, versions, status, order,
  // round_overrides and library_version. Not a textual diff.
  const strategySummary = (lib) => lib.strategies.map((s) => ({
    strategy_id: s.strategy_id, version: s.version, status: s.status,
    retired_round: s.retired_round || null,
  }));
  return {
    library_version_before: before.library_version,
    library_version_after: after.library_version,
    strategies_before: strategySummary(before),
    strategies_after: strategySummary(after),
    round_overrides: after.round_overrides || {},
  };
}

if (isMainModule(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const round = Number(args.round);
  if (!Number.isInteger(round) || round <= 0 || !args.patch) {
    console.error("usage: node src/tools/adjudicate.mjs --round N --patch <patch.json> [--dry-run]");
    process.exit(2);
  }
  adjudicate(round, args.patch, { dryRun: Boolean(args["dry-run"]) })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => { console.error(err && err.stack ? err.stack : err); process.exit(1); });
}
