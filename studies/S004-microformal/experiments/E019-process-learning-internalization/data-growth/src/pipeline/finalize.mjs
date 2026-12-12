// src/pipeline/finalize.mjs -- freeze the 65,536-row corpus: combined shard, full
// independent verification, final audit, determinism check, dev/diag panels,
// export views and FINAL-CORPUS manifest.
// Usage: node src/pipeline/finalize.mjs [--skip-panels] [--skip-determinism]
// Owned by Lead.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  ROOT, paths, roundPaths, loadConfig, loadState, readJsonlGzip,
  writeAtomicJson, writeAtomicGzip, sha256File, rowsSha256,
} from "./lib.mjs";
import { writeJsonl, writeJson, utcNow, readJson, ensureDir } from "../util.mjs";
import { distributionSummary } from "../stats/summary.mjs";
import { TASKS } from "../protocol.mjs";
import { isMainModule } from "./lib.mjs";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) out[argv[i].slice(2)] = true;
  }
  return out;
}

async function loadOptional(relPath, exportName) {
  try { const mod = await import(relPath); return typeof mod[exportName] === "function" ? mod[exportName] : null; }
  catch { return null; }
}

export async function finalize(opts) {
  const config = loadConfig();
  const state = loadState();
  const total = config.rounds.total * config.rounds.accepted_per_round;
  if (state.current_round !== config.rounds.total) throw new Error("cannot finalize: current_round " + state.current_round + " != " + config.rounds.total);
  if (state.accepted_rows !== total) throw new Error("cannot finalize: accepted_rows " + state.accepted_rows + " != " + total);

  // 1. Assemble the canonical corpus in round order.
  const poolRows = [];
  const chain = [];
  for (let r = 1; r <= config.rounds.total; r++) {
    const rp = roundPaths(r);
    const rows = readJsonlGzip(rp.poolJsonlGz);
    if (rows.length !== config.rounds.accepted_per_round) throw new Error("round " + r + " shard has " + rows.length + " rows");
    poolRows.push(...rows);
    const manifest = readJson(rp.manifestJson);
    chain.push({ round: r, rows: rows.length, shard_sha256: sha256File(rp.poolJsonlGz), manifest_sha256: sha256File(rp.manifestJson), plan_identity_sha256: manifest.plan_identity_sha256 || null });
  }
  if (poolRows.length !== total) throw new Error("pool row count " + poolRows.length + " != " + total);
  const combinedPath = path.join(paths().pool, "train-" + total + ".jsonl.gz");
  writeAtomicGzip(combinedPath, poolRows);
  const combinedSha = sha256File(combinedPath);
  const contentSha = rowsSha256(poolRows);

  // 2. Full independent verification of the accepted corpus.
  const tmpDir = path.join(paths().candidates, "_freeze-tmp");
  ensureDir(tmpDir);
  const tmpJsonl = path.join(tmpDir, "train-" + total + ".jsonl");
  writeJsonl(tmpJsonl, poolRows);
  const finalVerificationPath = path.join(paths().manifests, "final-verification.json");
  const ver = spawnSync("py", ["-3", path.join(ROOT, "src", "verify", "verify_pool.py"),
    "--input", tmpJsonl, "--output", finalVerificationPath], { encoding: "utf8", cwd: ROOT });
  if (ver.status !== 0) throw new Error("final independent verification failed: " + (ver.stderr || "").slice(-2000));
  const verification = readJson(finalVerificationPath);
  if (verification.status !== "pass") throw new Error("final independent verification status=" + verification.status);
  const verificationSummary = { checked: verification.checked, passed: verification.passed, failed: verification.failed, sha_file: sha256File(finalVerificationPath) };

  // 3. Panels (dev + diagnostics), if the eval module exposes a materializer.
  let panels = null;
  if (!opts.skipPanels) {
    const buildAllPanels = await loadOptional("../eval/panels.mjs", "buildAllPanels");
    const generateCandidates = await loadOptional("../gen/index.mjs", "generateCandidates");
    const derivePlan = await loadOptional("../gen/plan.mjs", "derivePlan");
    const makeContentRegistry = await loadOptional("../content/registry.mjs", "makeContentRegistry");
    if (buildAllPanels && generateCandidates && makeContentRegistry) {
      const result = buildAllPanels({ config, generateCandidates, derivePlan, makeContentRegistry, poolRows, paths: paths() });
      panels = result;
    }
    if (!panels) panels = { status: "not_materialized", reason: "eval panels module/matrializer unavailable at freeze time" };
  } else {
    panels = { status: "skipped_by_flag" };
  }

  // 3b. Determinism first (auditPool consumes the round-level hash checks).
  let determinism = { status: "skipped" };
  let regeneratedRowsForAudit = null;
  if (!opts.skipDeterminism) {
    const reproduceRound = await loadOptional("../tools/reproduce.mjs", "reproduceRound");
    if (reproduceRound) {
      determinism = { status: "run", rounds: [] };
      const regeneratedRows = [];
      for (let r = 1; r <= config.rounds.total; r++) {
        const res = await reproduceRound(r, { returnRows: true });
        determinism.rounds.push({ round: res.round, plan_match: res.plan_match, match: res.match, reproduced_candidate_sha256: res.reproduced_candidate_sha256 });
        if (res.rows) regeneratedRows.push(...res.rows);
      }
      determinism.all_match = determinism.rounds.every((x) => x.match === true);
      determinism.regenerated_rows = regeneratedRows.length;
      determinism.regenerated_pool_sha256 = rowsSha256(regeneratedRows);
      regeneratedRowsForAudit = regeneratedRows;
    } else {
      determinism = { status: "unavailable", reason: "reproduce tool missing" };
    }
  }

  // 4. Final audit (pool + splits + baselines), if audit module provides auditPool.
  const auditPool = await loadOptional("../audit/index.mjs", "auditPool");
  const evaluateBaselines = await loadOptional("../eval/baselines.mjs", "evaluateBaselines");
  let finalAudit;
  if (auditPool) {
    const devRows = readSplitRows(paths().dev);
    const diagRows = readSplitRows(paths().diagnostics);
    const baselines = evaluateBaselines ? evaluateBaselines(poolRows) : { available: false };
    const regenerationChecks = determinism.status === "run"
      ? determinism.rounds.map((x) => ({ round: x.round, hash_match: Boolean(x.match) }))
      : null;
    finalAudit = auditPool({ poolRows, devRows, diagRows, config, baselines, planChain: chain, panels, regenerationChecks, regeneratedRows: regeneratedRowsForAudit, verification });
  } else {
    finalAudit = { status: "audit module unavailable", rows: poolRows.length, warnings: ["auditIndexet missing"] };
  }
  const finalAuditPath = path.join(paths().manifests, "final-audit.json");
  writeJson(finalAuditPath, finalAudit);

  // 5. Determinism record.
  const determinismPath = path.join(paths().manifests, "final-determinism.json");
  writeJson(determinismPath, determinism);

  // 6. Export views.
  const exportViews = await loadOptional("../tools/export.mjs", "exportViews");
  let exports = null;
  if (exportViews) {
    const full = exportViews();
    exports = { rows: full.rows, files: full.files, created_utc: full.created_utc, non_claims: full.non_claims };
  }

  // 7. Pack candidates for repository storage (gzip; keep content hash for reproduction).
  const packedCandidates = [];
  for (let r = 1; r <= config.rounds.total; r++) {
    const rp = roundPaths(r);
    const src = rp.candidatesJsonl;
    if (!fs.existsSync(src)) { packedCandidates.push({ round: r, status: "missing_uncompressed", note: "regenerate via reproduce tool if needed" }); continue; }
    const gzPath = src.replace(/\.jsonl$/, ".jsonl.gz");
    const rows = readJsonFromJsonl(src);
    writeAtomicGzip(gzPath, rows);
    packedCandidates.push({
      round: r,
      candidates_gz: path.relative(ROOT, gzPath),
      candidates_gz_sha256: sha256File(gzPath),
      candidates_content_sha256: sha256File(src),
      rows: rows.length,
    });
    fs.unlinkSync(src);
  }

  // 8. Freeze manifest.
  const dist = distributionSummary(poolRows);
  const freeze = {
    protocol: config.protocol,
    status: "frozen_for_research_lead_review",
    total_rows: poolRows.length,
    combined_shard: { path: path.relative(ROOT, combinedPath), sha256: combinedSha, content_sha256: contentSha },
    chain,
    distribution: {
      task_counts: dist.by_task.counts,
      cell_counts: dist.by_cell.counts,
      band_counts: dist.by_band.counts,
      class_counts: dist.by_class.counts,
      strategy_rows: dist.by_strategy.counts,
      relation_counts: dist.by_relation.counts,
      distinct_content: dist.distinct_content,
      operand_length: dist.operand_length,
      target_length: dist.target_length,
    },
    verification: verificationSummary,
    final_audit: { path: path.relative(ROOT, finalAuditPath), sha256: sha256File(finalAuditPath) },
    determinism: { path: path.relative(ROOT, determinismPath), sha256: sha256File(determinismPath), all_match: determinism.all_match === true, status: determinism.status },
    panels: { status: panels.status, detail: panels },
    exports,
    packed_candidates: packedCandidates,
    config_sha256: sha256File(path.join(ROOT, "config", "growth.config.json")),
    protocol_sha256: sha256File(path.join(ROOT, "PROTOCOL.md")),
    strategy_library_version: state.strategy_library_version,
    strategy_library_sha256: sha256File(path.join(ROOT, "strategies", "library.json")),
    generator_version: config.generator_version,
    verifier_version: config.verifier_version,
    created_utc: utcNow(),
    non_claims: [
      "No sealed final test set exists; dev/diag panels are public correlated diagnostics.",
      "The corpus is a declared compatible reconstruction of the external D3 protocol, not a bit-exact reproduction.",
      "No training experiment has been run on this corpus; learning value is untested.",
      "AI review of this corpus does not certify improved capability.",
    ],
    checklist: {
      independent_verification_pass: verification.status === "pass",
      determinism_all_match: determinism.all_match === true,
      exact_65_536: poolRows.length === total,
      final_audit_present: fs.existsSync(finalAuditPath),
      dev_panel_present: fs.existsSync(paths().dev),
      diag_panels_present: fs.existsSync(paths().diagnostics),
      export_views_present: exports !== null,
    },
  };
  const freezePath = path.join(paths().manifests, "FINAL-CORPUS.json");
  writeJson(freezePath, freeze);

  if (opts.cleanTmp !== false) {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  return freeze;
}

function readJsonFromJsonl(filePath) {
  const rows = [];
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split("\n")) if (line.trim()) rows.push(JSON.parse(line));
  return rows;
}

function readSplitRows(dir) {
  if (!fs.existsSync(dir)) return [];
  const rows = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl.gz")).sort()) {
    rows.push(...readJsonlGzip(path.join(dir, file)));
  }
  return rows;
}

if (isMainModule(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  finalize({ skipPanels: Boolean(args["skip-panels"]) || Boolean(args["skip"]), skipDeterminism: Boolean(args["skip-determinism"]) })
    .then((freeze) => console.log(JSON.stringify({
      total_rows: freeze.total_rows,
      combined_sha256: freeze.combined_shard.sha256,
      verification: freeze.verification,
      determinism: freeze.determinism,
      checklist: freeze.checklist,
    }, null, 2)))
    .catch((err) => { console.error(err && err.stack ? err.stack : err); process.exit(1); });
}
