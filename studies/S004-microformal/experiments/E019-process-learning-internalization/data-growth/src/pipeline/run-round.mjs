// src/pipeline/run-round.mjs -- generate, independently verify, audit, packet (pre-acceptance).
// Usage: node src/pipeline/run-round.mjs --round 1 [--force]
// Owned by Lead. Does NOT accept rows; acceptance is a separate adjudicated step.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  ROOT, loadConfig, loadLibrary, loadState, saveState, paths, roundPaths, ensureRoundDirs,
  readPoolRows, writeAtomicJsonl, writeAtomicJson, sha256File, sha256Hex, rowKeyOfRow,
  writeJsonl, planIdentitySha,
} from "./lib.mjs";
import { TASKS } from "../protocol.mjs";
import { readJson, utcNow } from "../util.mjs";
import { buildPacket } from "./build-packet.mjs";
import { pipelineSelfCheck } from "./selfcheck.mjs";
import { projectAcceptance } from "./acceptance.mjs";
import { isMainModule } from "./lib.mjs";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) { out[key] = next; i += 1; } else out[key] = true;
    }
  }
  return out;
}

function assertRoundOrder(round, state, force) {
  const expected = state.current_round + 1;
  if (!force && round !== expected) {
    throw new Error("round " + round + " out of order: state.current_round=" + state.current_round + " (expected " + expected + ")");
  }
  if (state.rounds[round] && state.rounds[round].status === "accepted" && !force) {
    throw new Error("round " + round + " already accepted; refusing to overwrite (use --force only for a documented recovery)");
  }
}

async function loadOptional(relPath, exportName) {
  try {
    const mod = await import(relPath);
    if (typeof mod[exportName] === "function") return mod[exportName];
    return null;
  } catch (err) {
    return null;
  }
}

export async function runRound(round, opts) {
  const config = loadConfig();
  const library = loadLibrary();
  const state = loadState();
  assertRoundOrder(round, state, opts.force);
  const rp = ensureRoundDirs(round);
  const startedAt = Date.now();
  const timings = {};

  // 1. Plan
  const derivePlan = await loadOptional("../gen/plan.mjs", "derivePlan");
  if (!derivePlan) throw new Error("src/gen/plan.mjs derivePlan not available; generator engineer deliverable missing");
  const plan = derivePlan({ round, config, library });
  writeAtomicJson(rp.planJson, plan);
  // Snapshot the exact library/config used to generate this round so reproduction
  // does not depend on later adjudications. Snapshot is taken BEFORE any review edits.
  const snapshotDir = path.join(paths().manifests, "snapshots", rp.tag);
  ensureRoundDirs(round);
  fs.mkdirSync(snapshotDir, { recursive: true });
  writeAtomicJson(path.join(snapshotDir, "library.json"), library);
  writeAtomicJson(path.join(snapshotDir, "growth.config.json"), config);
  const librarySnapshotSha256 = sha256File(path.join(snapshotDir, "library.json"));
  const planIdentitySha256 = planIdentitySha(plan);
  timings.plan_ms = Date.now() - startedAt;
  assertPlanSane(plan, config);

  // 2. Generate
  const generateCandidates = await loadOptional("../gen/index.mjs", "generateCandidates");
  if (!generateCandidates) throw new Error("src/gen/index.mjs generateCandidates not available");
  const makeContentRegistry = await loadOptional("../content/registry.mjs", "makeContentRegistry");
  if (!makeContentRegistry) throw new Error("src/content/registry.mjs makeContentRegistry not available");
  const contentRegistry = makeContentRegistry({ seedSalt: "content-v1", config });
  const genStart = Date.now();
  const generated = generateCandidates({ round, config, library, plan, contentRegistry, protocol: await import("../protocol.mjs") });
  const rows = generated.rows;
  timings.generate_ms = Date.now() - genStart;
  if (!Array.isArray(rows) || rows.length !== generated.rows.length) throw new Error("generator returned invalid rows array");
  writeAtomicJsonl(rp.candidatesJsonl, rows);
  writeAtomicJson(rp.candidateMetaJson, {
    round, candidates: rows.length, generator_version: config.generator_version,
    generator_stats: generated.stats || null, candidate_sha256: sha256File(rp.candidatesJsonl),
    plan_identity_sha256: planIdentitySha256,
  });

  // 3. Independent verifier
  const verStart = Date.now();
  const verifier = spawnSync("py", ["-3", path.join(ROOT, "src", "verify", "verify_pool.py"),
    "--input", rp.candidatesJsonl, "--output", rp.verificationJson], { encoding: "utf8", cwd: ROOT });
  timings.verify_ms = Date.now() - verStart;
  if (verifier.status !== 0) {
    throw new Error("independent verifier failed (exit " + verifier.status + "): " + (verifier.stderr || "").slice(-2000));
  }
  if (!fs.existsSync(rp.verificationJson)) throw new Error("verifier exited 0 but wrote no report");
  const verification = readJson(rp.verificationJson);
  if (verification.status !== "pass") throw new Error("verification report status is not pass");
  const verifiedIds = new Set(verification.passed_ids || []);
  if (verifiedIds.size === 0) throw new Error("verifier passed zero rows");

  // 4. Pipeline self-check (defence in depth; does not replace the verifier)
  const rejectedBySelfCheck = [];
  const passedRows = [];
  const seenKeys = new Set();
  for (const row of rows) {
    if (!verifiedIds.has(row.id)) continue;
    const reasons = pipelineSelfCheck(row);
    const key = rowKeyOfRow(row);
    if (seenKeys.has(key)) reasons.push("duplicate row_key within candidate batch");
    else seenKeys.add(key);
    if (reasons.length) rejectedBySelfCheck.push({ id: row.id, reasons });
    else passedRows.push(row);
  }
  if (rejectedBySelfCheck.length > 0) {
    writeAtomicJson(path.join(paths().candidates, rp.tag + ".selfcheck-rejections.json"), {
      round, count: rejectedBySelfCheck.length,
      note: "Rows passed the independent verifier but failed pipeline recomputation; never accepted.",
      samples: rejectedBySelfCheck.slice(0, 20),
    });
  }
  const rejectedVerified = rows.length - verifiedIds.size;

  // 5. Audit pre-acceptance (optional module; fallback minimal unique check)
  const auditRound = await loadOptional("../audit/index.mjs", "auditRound");
  let auditReport;
  const evaluateBaselines = await loadOptional("../eval/baselines.mjs", "evaluateBaselines");
  const baselines = evaluateBaselines ? evaluateBaselines(passedRows) : { available: false, reason: "eval baselines module not available" };
  if (auditRound) {
    const audStart = Date.now();
    auditReport = auditRound({ round, newRows: passedRows, poolRows: readPoolRows(), devRows: [], diagRows: [], config, plan, baselines });
    timings.audit_ms = Date.now() - audStart;
  } else {
    auditReport = { round, fallback: "audit module unavailable", rows: passedRows.length, warnings: ["audit module unavailable"] };
  }
  writeAtomicJson(rp.auditJson, auditReport);

  // 6. Projected acceptance set (for the packet): deterministic order, quota-aware preview.
  const projected = projectAcceptance(passedRows, plan, config);
  const packet = buildPacket({
    round, plan,
    acceptedCandidates: projected.rows,
    allCandidates: rows,
    poolRowsBefore: readPoolRows(),
    acceptedProjectedRows: projected.rows,
    devRows: [], diagRows: [],
    auditReport,
    baselines,
    decisionContext: { flow: "candidates -> verify -> audit -> packet -> AI review -> adjudicate -> accept" },
  });

  const timing = { ...timings, total_ms: Date.now() - startedAt };
  const summary = {
    round, status: "candidates_ready",
    candidates: rows.length,
    verified: verifiedIds.size,
    rejected_by_verifier: rejectedVerified,
    rejected_by_selfcheck: rejectedBySelfCheck.length,
    projected_accept: projected.rows.length,
    projected_shortfall: projected.shortfall,
    pool_before: packet.totals.pool_before,
    plan_sha256: sha256File(rp.planJson),
    plan_identity_sha256: planIdentitySha256,
    library_version_used: library.library_version,
    library_snapshot_sha256: librarySnapshotSha256,
    candidate_sha256: sha256File(rp.candidatesJsonl),
    verification_sha256: sha256File(rp.verificationJson),
    audit_sha256: sha256File(rp.auditJson),
    packet_sha256: sha256File(rp.packetJson),
    timings: timing,
    completed_utc: utcNow(),
  };
  writeAtomicJson(path.join(paths().candidates, rp.tag + ".run-summary.json"), summary);

  state.rounds[round] = {
    status: "candidates_ready",
    candidate_sha256: summary.candidate_sha256,
    verification_sha256: summary.verification_sha256,
    audit_sha256: summary.audit_sha256,
    packet_sha256: summary.packet_sha256,
    plan_sha256: summary.plan_sha256,
    plan_identity_sha256: planIdentitySha256,
    library_version_used: library.library_version,
    library_snapshot_sha256: librarySnapshotSha256,
    candidates: rows.length,
    verified: verifiedIds.size,
    projected_accept: projected.rows.length,
    timings: timing,
    updated_utc: utcNow(),
  };
  saveState(state);
  return summary;
}

function assertPlanSane(plan, config) {
  if (!plan || !plan.tasks) throw new Error("plan has no tasks");
  for (const task of TASKS) {
    const t = plan.tasks[task];
    if (!t) throw new Error("plan missing task " + task);
    const expected = config.rounds.counts_per_task[task];
    if (t.count !== expected) throw new Error("plan count mismatch for " + task + ": " + t.count + " vs " + expected);
    const sum = Object.values(t.cell_rows || {}).reduce((a, b) => a + b, 0);
    if (sum !== expected) throw new Error("plan cell row sum mismatch for " + task + ": " + sum + " vs " + expected);
  }
  if (!Array.isArray(plan.capacity_warnings)) plan.capacity_warnings = [];
  if (!Array.isArray(plan.coverage_warnings)) plan.coverage_warnings = [];
}

if (isMainModule(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const round = Number(args.round);
  if (!Number.isInteger(round) || round <= 0) {
    console.error("usage: node src/pipeline/run-round.mjs --round N [--force]");
    process.exit(2);
  }
  runRound(round, { force: Boolean(args.force) })
    .then((s) => { console.log(JSON.stringify(s, null, 2)); })
    .catch((err) => { console.error(err && err.stack ? err.stack : err); process.exit(1); });
}