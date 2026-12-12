// src/pipeline2.mjs -- DG-2 growth pipeline: run-round, accept, finalize, state.
// The Python verifier is the only correctness authority; audit is a second
// implementation and adds distribution checks. Owner: Lead.

import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ensureDir, readJson, writeJson, sha256File, utcNow, isMainModule } from "../../data-growth/src/util.mjs";
import { auditCorpus, auditRows } from "./audit2.mjs";
import { generateRound } from "./gen2.mjs";
import { deriveCorpusPlan, deriveRoundPlan, loadDesignConfig, loadProtocolConfig, ROOT } from "./plan2.mjs";
import { readJsonlGzip, writeJsonlGzip, readJsonl, writeJsonl } from "../../data-growth/src/util.mjs";

export function paths() {
  const cfg = loadDesignConfig();
  const base = ROOT;
  return {
    candidates: path.join(base, cfg.paths.candidates),
    pool: path.join(base, cfg.paths.pool),
    dev: path.join(base, cfg.paths.dev),
    diagnostics: path.join(base, cfg.paths.diagnostics),
    variants: path.join(base, cfg.paths.variants),
    adapters: path.join(base, cfg.paths.adapters),
    manifests: path.join(base, cfg.paths.manifests),
    state: path.join(base, cfg.paths.state),
    reports: path.join(base, cfg.paths.reports),
  };
}

export function roundTag(n) { return "round-" + String(n).padStart(2, "0"); }

export function roundPaths(round) {
  const p = paths();
  const tag = roundTag(round);
  return {
    tag,
    candidatesJsonl: path.join(p.candidates, tag + ".candidates.jsonl"),
    verificationJson: path.join(p.candidates, tag + ".verification.json"),
    auditJson: path.join(p.candidates, tag + ".audit.json"),
    planJson: path.join(p.manifests, tag + ".plan.json"),
    poolJsonlGz: path.join(p.pool, tag + ".jsonl.gz"),
    manifestJson: path.join(p.manifests, tag + ".manifest.json"),
    reportMd: path.join(p.reports, tag + "-growth-report.md"),
  };
}

export function statePath() { return path.join(paths().state, "growth-state.json"); }

export function loadState() {
  const cfg = loadDesignConfig();
  const sp = statePath();
  if (!fs.existsSync(sp)) {
    return {
      protocol: cfg.protocol,
      generator_version: cfg.generator_version,
      config_sha256: sha256File(path.join(ROOT, "config", "design-v2.json")),
      protocol_config_sha256: sha256File(path.join(ROOT, "config", "protocol-v2.json")),
      current_round: 0,
      accepted_rows: 0,
      remaining_to_accepted_total: cfg.corpus.rows,
      pool_manifest_chain: [],
      rounds: {},
      rng_base_seed: cfg.rng_base_seed,
      last_updated_utc: utcNow(),
    };
  }
  return readJson(sp);
}

export function saveState(state) {
  state.last_updated_utc = utcNow();
  ensureDir(path.dirname(statePath()));
  writeJson(statePath(), state);
}

export function poolRowsUpTo(roundInclusive) {
  const state = loadState();
  const rows = [];
  for (const entry of state.pool_manifest_chain) {
    if (entry.round > roundInclusive) continue;
    const file = roundPaths(entry.round).poolJsonlGz;
    if (!fs.existsSync(file)) throw new Error("missing pool shard " + file);
    rows.push(...readJsonlGzip(file));
  }
  return rows;
}

export function runVerifier(inputFile, reportFile, statsFile) {
  const script = path.join(ROOT, "src", "verify", "verify_pool_v2.py");
  if (!fs.existsSync(script)) throw new Error("DG-2 Python verifier not found at " + script + " (independent verifier is required before acceptance)");
  const args = ["-3", script, "--input", inputFile, "--report", reportFile, "--max-failures", "200"];
  if (statsFile) args.push("--stats", statsFile);
  const result = spawnSync("py", args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0 && !fs.existsSync(reportFile)) {
    throw new Error("verifier failed: " + (result.stdout || "") + (result.stderr || ""));
  }
  return readJson(reportFile);
}

export function runRound(round, options = {}) {
  const cfg = loadDesignConfig();
  const plan = deriveRoundPlan(round, cfg);
  const rp = roundPaths(round);
  ensureDir(path.dirname(rp.candidatesJsonl));
  ensureDir(path.dirname(rp.planJson));
  ensureDir(paths().pool);
  ensureDir(paths().reports);
  writeJson(rp.planJson, plan);

  const previous = poolRowsUpTo(round - 1);
  const used = new Set(previous.map((r) => r.features.row_key));
  const t0 = Date.now();
  const { rows, stats } = generateRound({ round, cfg, used });
  if (rows.length !== plan.rows) throw new Error("generated " + rows.length + " rows, plan says " + plan.rows);
  writeJsonl(rp.candidatesJsonl, rows);
  const candidateSha = sha256File(rp.candidatesJsonl);

  const verification = runVerifier(rp.candidatesJsonl, rp.verificationJson, null);
  if (verification.status !== "pass" || verification.checked !== rows.length || verification.failed !== 0) {
    throw new Error("independent verifier did not pass round " + round + ": " + JSON.stringify({ status: verification.status, checked: verification.checked, failed: verification.failed }));
  }
  const passedIds = new Set(verification.passed_ids || rows.map((r) => r.id));
  const audit = auditRows(rows, { plan, split: "train" });
  writeJson(rp.auditJson, audit);
  if (audit.status === "fail") throw new Error("round " + round + " audit failed: " + JSON.stringify(audit.errors.slice(0, 5)));

  const accepted = rows.filter((r) => passedIds.has(r.id));
  if (accepted.length !== rows.length) throw new Error("row count mismatch after verification: " + accepted.length + "/" + rows.length);
  writeJsonlGzip(rp.poolJsonlGz, accepted);
  const poolSha = sha256File(rp.poolJsonlGz);

  const manifest = {
    protocol: cfg.protocol,
    round,
    rows: accepted.length,
    candidate_sha256: candidateSha,
    pool_sha256: poolSha,
    verifier: { file: path.relative(ROOT, rp.verificationJson), status: verification.status, checked: verification.checked, passed: verification.passed, failed: verification.failed, version: verification.verifier && verification.verifier.version },
    audit_status: audit.status,
    plan: {
      tasks: Object.fromEntries(Object.entries(plan.tasks).map(([task, t]) => [task, { count: t.count, cell_rows: t.cell_rows }])),
    },
    actual: {
      tasks: audit.counts.tasks,
      cell_rows: audit.counts.cells,
      by_cell_min: audit.counts.by_cell_min,
      structure: audit.counts.structure,
      formula_rows: audit.counts.formula_rows,
      i_operand_rows: audit.counts.i_operand_rows,
      anchor_rows: audit.counts.anchor_rows,
      distinct_x_content_ids: audit.counts.distinct_x_content_ids,
      reuse_ratio: audit.counts.reuse_ratio,
    },
    baselines: audit.baselines,
    generated_ms: Date.now() - t0,
    config_sha256: sha256File(path.join(ROOT, "config", "design-v2.json")),
    protocol_config_sha256: sha256File(path.join(ROOT, "config", "protocol-v2.json")),
    generator_version: cfg.generator_version,
    generated_at_utc: utcNow(),
    warnings: audit.warnings,
    stats,
  };
  writeJson(rp.manifestJson, manifest);

  const state = loadState();
  if (state.current_round === round) {
    // idempotent rerun: replace the chain entry for this round
    state.pool_manifest_chain = state.pool_manifest_chain.filter((e) => e.round !== round);
    state.accepted_rows -= (state.rounds[String(round)] && state.rounds[String(round)].rows) || 0;
  } else if (state.current_round !== round - 1) {
    throw new Error("state current_round is " + state.current_round + "; expected " + (round - 1));
  }
  state.pool_manifest_chain.push({ round, rows: accepted.length, sha256: poolSha, candidate_sha256: candidateSha });
  state.pool_manifest_chain.sort((a, b) => a.round - b.round);
  state.current_round = round;
  state.rounds[String(round)] = { status: "accepted", rows: accepted.length, candidate_sha256: candidateSha, verified: verification.checked };
  state.accepted_rows = state.pool_manifest_chain.reduce((a, e) => a + e.rows, 0);
  state.remaining_to_accepted_total = cfg.corpus.rows - state.accepted_rows;
  saveState(state);

  const report = renderRoundReport(round, manifest);
  ensureDir(path.dirname(rp.reportMd));
  fs.writeFileSync(rp.reportMd, report);
  return { manifest, audit, verification };
}

export function renderRoundReport(round, m) {
  const a = m.actual;
  const fmt = (o) => Object.entries(o).map(([k, v]) => "| " + k + " | " + v + " |").join("\n");
  return [
    "# DG-2 round " + String(round).padStart(2, "0") + " growth report",
    "",
    "Protocol E019-DG-2, generator " + m.generator_version + ", config " + m.config_sha256.slice(0, 12) + ".",
    "Rows accepted: **" + m.rows + "**; independent verifier " + m.verifier.status + " (" + m.verifier.passed + "/" + m.verifier.checked + "); audit " + m.audit_status + ".",
    "",
    "## Task rows",
    "| task | rows |",
    "|---|---:|",
    fmt(m.plan.tasks && Object.fromEntries(Object.entries(m.actual.tasks))),
    "",
    "## AX1 X structure (this round)",
    "| structure | rows |",
    "|---|---:|",
    fmt(a.structure),
    "",
    "## Formula / I-containing operand rows",
    "| task | formula rows | I-containing operand rows |",
    "|---|---:|---:|",
    TASK_ORDER().map((t) => "| " + t + " | " + (a.formula_rows[t] || 0) + " | " + (a.i_operand_rows[t] || 0) + " |").join("\n"),
    "",
    "## Content reuse",
    "Distinct X content ids: " + a.distinct_x_content_ids + "; rows per distinct id: " + a.reuse_ratio + " (reuse is deliberate).",
    "",
    "## Shortcut baselines (token accuracy)",
    "| baseline | " + TASK_ORDER().join(" | ") + " |",
    "|---|" + TASK_ORDER().map(() => "---:|").join("") ,
    "| unigram | " + TASK_ORDER().map((t) => (m.baselines.unigram[t] || {}).correctness ?? 0).join(" | ") + " |",
    "| position-copy | " + TASK_ORDER().map((t) => (m.baselines.position_copy[t] || {}).correctness ?? 0).join(" | ") + " |",
    "",
    "Baselines are zero-parameter shortcut probes; COPY's position-copy score is structurally inherent and is not a defect measure.",
    "",
    "## Artifacts",
    "- candidates: data/candidates/" + roundTag(round) + ".candidates.jsonl (sha256 " + m.candidate_sha256.slice(0, 16) + "...)",
    "- pool shard: data/pool/" + roundTag(round) + ".jsonl.gz (sha256 " + m.pool_sha256.slice(0, 16) + "...)",
    "- verification: data/candidates/" + roundTag(round) + ".verification.json",
    "- audit: data/candidates/" + roundTag(round) + ".audit.json",
    "",
    "Non-claims: this report verifies construction, not learning value.",
  ].join("\n");
}

function TASK_ORDER() { return ["COPY", "REPEAT", "CONCAT", "AX1"]; }

export function commandFinalize(options = {}) {
  const cfg = loadDesignConfig();
  const state = loadState();
  if (state.current_round !== cfg.corpus.rounds) throw new Error("cannot finalize at round " + state.current_round + "/" + cfg.corpus.rounds);
  const p = paths();
  const rows = poolRowsUpTo(cfg.corpus.rounds);
  if (rows.length !== cfg.corpus.rows) throw new Error("pool rows " + rows.length + " != " + cfg.corpus.rows);
  const combined = path.join(p.pool, "train-" + cfg.corpus.rows + ".jsonl.gz");
  writeJsonlGzip(combined, rows);
  const combinedSha = sha256File(combined);

  // determinism: regenerate every round from config + accumulated keys and compare
  const regenerated = [];
  const used = new Set();
  for (let r = 1; r <= cfg.corpus.rounds; r++) {
    const { rows: rr } = generateRound({ round: r, cfg, used });
    for (const row of rr) used.add(row.features.row_key);
    regenerated.push(...rr);
  }
  const regenSha = sha256OfRows(regenerated);
  const poolShaOfRows = sha256OfRows(rows);
  const determinism = {
    rounds: cfg.corpus.rounds,
    regenerated_rows: regenerated.length,
    pool_rows: rows.length,
    regenerated_sha256: regenSha,
    pool_rows_sha256: poolShaOfRows,
    byte_identical_jsonl: regenSha === poolShaOfRows,
    status: regenSha === poolShaOfRows ? "match" : "mismatch",
  };
  writeJson(path.join(manifestsJsonDir(), "final-determinism.json"), determinism);
  if (determinism.status !== "match") throw new Error("determinism mismatch: regenerated pool differs");

  // final independent verification of the combined pool
  const finalVerification = runVerifier(combined, path.join(manifestsJsonDir(), "final-verification.json"), path.join(manifestsJsonDir(), "final-verification-stats.json"));
  if (finalVerification.status !== "pass" || finalVerification.checked !== rows.length) throw new Error("final pool verification failed");

  const devRows = readDirGzipDir(path.join(p.dev));
  const diagRows = readDirGzipDir(path.join(p.diagnostics));
  const finalAudit = auditCorpus(rows, cfg, { plan: deriveCorpusPlan(cfg), devRows, diagRows, variants: readVariantManifests() });
  writeJson(path.join(manifestsJsonDir(), "final-audit.json"), finalAudit);
  writeJson(path.join(manifestsJsonDir(), "FINAL-CORPUS.json"), {
    protocol: cfg.protocol,
    rows: rows.length,
    combined_file: path.relative(ROOT, combined),
    combined_sha256: combinedSha,
    plan: { tasks: Object.fromEntries(Object.entries(deriveCorpusPlan(cfg).tasks).map(([t, v]) => [t, v.count])) },
    state_rounds: state.rounds,
    final_verification: path.relative(ROOT, path.join(manifestsJsonDir(), "final-verification.json")),
    final_audit: path.relative(ROOT, path.join(manifestsJsonDir(), "final-audit.json")),
    determinism,
    dev_rows: devRows.length,
    diag_rows: diagRows.length,
    final_audit_status: finalAudit.status,
    frozen_at_utc: utcNow(),
  });
  return { combined, combinedSha, finalVerification, finalAudit, determinism };
}

function manifestsJsonDir() { return paths().manifests; }

function readDirGzipDir(dir) {
  if (!fs.existsSync(dir)) return [];
  const rows = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".jsonl.gz")).sort()) {
    rows.push(...readJsonlGzip(path.join(dir, f)));
  }
  return rows;
}

function readVariantManifests() {
  const dir = paths().variants;
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const v of fs.readdirSync(dir).sort()) {
    const mf = path.join(dir, v, "variant-manifest.json");
    if (fs.existsSync(mf)) out.push(readJson(mf));
  }
  return out;
}
function sha256OfRows(rows) {
  return crypto.createHash("sha256").update(rows.map((r) => JSON.stringify(r)).join("\n") + "\n").digest("hex");
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const roundArg = Number(args[1] === "--round" ? args[2] : args[1]) || null;
  if (cmd === "run-round" && roundArg) {
    const r = runRound(roundArg);
    console.log(JSON.stringify({ round: roundArg, rows: r.manifest.rows, verifier: r.verification.status, audit: r.audit.status }));
  } else if (cmd === "finalize") {
    const r = commandFinalize();
    console.log(JSON.stringify({ combined: path.relative(ROOT, r.combined), rows: r.finalAudit.rows, audit: r.finalAudit.status, verification: r.finalVerification.status, determinism: r.determinism.status }));
  } else {
    console.log("usage: node src/pipeline2.mjs run-round --round N | finalize");
    process.exit(1);
  }
}
