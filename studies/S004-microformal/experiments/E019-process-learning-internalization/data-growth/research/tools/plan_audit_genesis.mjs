// research/tools/plan_audit_genesis.mjs -- print the reviewer-side round plan
// and the genesis composition projections for the current strategy library.
//
// Usage:  node research/tools/plan_audit_genesis.mjs [--round N] [--json]
//   default: human-readable tables + canonical plan/summary hashes
//   --round N: derive that round's plan (default 1)
//   --json: print one deterministic JSON object instead of tables
//
// Deterministic: no clock, no randomness, stable key order. Run twice and the
// output must be byte-identical (this is the phase-A determinism selftest).

import crypto from "node:crypto";
import { TASKS } from "../../src/protocol.mjs";
import {
  deriveRoundPlan,
  loadConfig,
  loadLibrary,
  projectionMetrics,
  canonicalPlanJson,
  canonicalPlanIdentityJson,
  DATA_GROWTH_ROOT,
} from "./plan_lib.mjs";

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function parseArgs(argv) {
  const args = { round: 1, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--round") {
      args.round = Number(argv[i + 1]);
      i += 1;
    } else if (argv[i] === "--json") {
      args.json = true;
    } else {
      throw new Error("unknown argument: " + argv[i]);
    }
  }
  if (!Number.isInteger(args.round) || args.round < 1) throw new Error("--round must be a positive integer");
  return args;
}

const args = parseArgs(process.argv.slice(2));
const library = loadLibrary();
const config = loadConfig();
const plan = deriveRoundPlan({ library, config, round: args.round });
const projections = projectionMetrics(plan, config);
const summary = {
  root: "data-growth",
  library_version: library.library_version,
  protocol: library.protocol,
  round: args.round,
  algorithm: plan.algorithm,
  plan_checks: plan.checks,
  projections,
  warnings: plan.warnings,
  canonical_plan_sha256: sha256(canonicalPlanJson(plan)),
  plan_identity_sha256: sha256(canonicalPlanIdentityJson(plan)),
  canonical_summary_sha256: sha256(JSON.stringify(summaryWithoutHash())),
};

function summaryWithoutHash() {
  return { library_version: library.library_version, round: args.round, checks: plan.checks, projections, warnings: plan.warnings };
}

if (args.json) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  const out = [];
  out.push("E019-DG-1 genesis plan audit (reviewer-side, independent of src/gen/plan.mjs)");
  out.push("library_version: " + library.library_version + "   protocol: " + library.protocol + "   round: " + args.round);
  out.push("algorithm: " + plan.algorithm);
  out.push("");
  out.push("== per-task strategy rows ==");
  for (const task of TASKS) {
    out.push(task + " (count " + plan.tasks[task].count + "): " + Object.entries(plan.tasks[task].strategy_rows).map(([id, rows]) => id + "=" + rows).join(", "));
  }
  out.push("");
  out.push("== cell rows ==");
  for (const task of TASKS) {
    out.push("- " + task + ":");
    for (const [cell, rows] of Object.entries(plan.tasks[task].cell_rows)) {
      out.push("    " + cell + ": " + rows + "  [" + plan.tasks[task].cell_sources[cell].map((s) => s.strategy_id + ":" + s.rows).join(", ") + "]");
    }
  }
  out.push("");
  out.push("== checks ==");
  out.push(JSON.stringify(plan.checks, null, 2));
  out.push("");
  out.push("== coverage warnings ==");
  out.push(plan.warnings.coverage.length === 0 ? "none" : JSON.stringify(plan.warnings.coverage, null, 2));
  out.push("");
  out.push("== capacity records ==");
  for (const record of plan.warnings.capacity) out.push(JSON.stringify(record));
  out.push("");
  out.push("== adjudicated cell round caps (C-10) ==");
  for (const record of plan.warnings.cell_round_caps) out.push(JSON.stringify(record));
  out.push("");
  out.push("== projections ==");
  out.push(JSON.stringify(projections, null, 2));
  out.push("");
  out.push("canonical_plan_sha256: " + summary.canonical_plan_sha256 + "   (full plan object, insertion-order JSON; informational)");
  out.push("plan_identity_sha256: " + summary.plan_identity_sha256 + "   (FROZEN recipe: sha256Hex(canonicalJson({round,tasks})); use for pipeline comparison)");
  out.push("canonical_summary_sha256: " + summary.canonical_summary_sha256);
  console.log(out.join("\n"));
}
