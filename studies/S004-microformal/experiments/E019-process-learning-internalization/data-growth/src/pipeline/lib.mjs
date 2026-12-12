// src/pipeline/lib.mjs -- shared pipeline plumbing (paths, config, state, atomic IO).
// Owned by Lead.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ensureDir, readJson, writeJson, sha256File, sha256Hex, utcNow,
  readJsonl, readJsonlGzip, writeJsonl, writeJsonlGzip, canonicalJson,
} from "../util.mjs";

// Re-export the shared utility surface so pipeline modules can import it from
// one place. (Audit/eval modules import src/util.mjs directly.)
export {
  sha256Hex, sha256File, readJson, writeJson, readJsonl, writeJsonl,
  writeJsonlGzip, readJsonlGzip, canonicalJson, ensureDir, utcNow, roundTo,
  joinTokens, isMainModule,
} from "../util.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function paths() {
  const config = loadConfig();
  const p = config.paths;
  const out = {
    candidates: path.join(ROOT, p.candidates),
    pool: path.join(ROOT, p.pool),
    dev: path.join(ROOT, p.dev),
    diagnostics: path.join(ROOT, p.diagnostics),
    blanking: path.join(ROOT, p.blanking),
    manifests: path.join(ROOT, p.manifests),
    state: path.join(ROOT, p.state),
    research: path.join(ROOT, p.research),
    reports: path.join(ROOT, p.reports),
  };
  return out;
}

export function loadConfig() {
  return readJson(path.join(ROOT, "config", "growth.config.json"));
}

export function loadProtocolConfig() {
  return readJson(path.join(ROOT, "config", "protocol-v1.json"));
}

export function loadLibrary() {
  return readJson(path.join(ROOT, "strategies", "library.json"));
}

export function librarySha256() {
  return sha256File(path.join(ROOT, "strategies", "library.json"));
}

export function configSha256() {
  return sha256File(path.join(ROOT, "config", "growth.config.json"));
}

export function initialState(config) {
  return {
    protocol: config.protocol,
    generator_version: config.generator_version,
    verifier_version: config.verifier_version,
    config_sha256: configSha256(),
    current_round: 0,
    accepted_rows: 0,
    remaining_to_accepted_total: config.rounds.total * config.rounds.accepted_per_round,
    strategy_library_version: loadLibrary().library_version,
    strategy_library_sha256: librarySha256(),
    pool_manifest_chain: [],
    rounds: {},
    rng_base_seed: config.rng_base_seed,
    last_updated_utc: utcNow(),
  };
}

export function loadState() {
  const p = paths().state;
  if (!fs.existsSync(p)) return initialState(loadConfig());
  return readJson(p);
}

export function saveState(state) {
  state.last_updated_utc = utcNow();
  const p = paths().state;
  ensureDir(path.dirname(p));
  writeJson(p, state);
}

export function roundTag(round) {
  return "round-" + String(round).padStart(2, "0");
}

export function roundPaths(round) {
  const p = paths();
  const tag = roundTag(round);
  return {
    tag,
    candidatesJsonl: path.join(p.candidates, tag + ".candidates.jsonl"),
    verificationJson: path.join(p.candidates, tag + ".verification.json"),
    auditJson: path.join(p.candidates, tag + ".audit.json"),
    candidateMetaJson: path.join(p.candidates, tag + ".candidate-meta.json"),
    planJson: path.join(p.manifests, tag + ".plan.json"),
    poolJsonlGz: path.join(p.pool, tag + ".jsonl.gz"),
    manifestJson: path.join(p.manifests, tag + ".manifest.json"),
    researchDir: path.join(p.research, tag),
    packetJson: path.join(p.research, tag, "packet.json"),
    reviewJson: path.join(p.research, tag, "review.json"),
    proposalsJson: path.join(p.research, tag, "proposals.json"),
    decisionJson: path.join(p.research, tag, "decision.json"),
    reviewMd: path.join(p.research, tag, "review.md"),
    reportMd: path.join(p.reports, tag + "-growth-report.md"),
  };
}

export function ensureRoundDirs(round) {
  const rp = roundPaths(round);
  ensureDir(path.dirname(rp.candidatesJsonl));
  ensureDir(path.dirname(rp.planJson));
  ensureDir(rp.researchDir);
  ensureDir(path.dirname(rp.reportMd));
  ensureDir(paths().pool);
  return rp;
}

export function readPoolRows(upToRoundInclusive) {
  const state = loadState();
  const rows = [];
  for (const entry of state.pool_manifest_chain) {
    if (upToRoundInclusive !== undefined && entry.round > upToRoundInclusive) continue;
    const file = path.join(paths().pool, roundTag(entry.round) + ".jsonl.gz");
    if (!fs.existsSync(file)) throw new Error("missing pool shard " + file);
    for (const row of readJsonlGzip(file)) rows.push(row);
  }
  return rows;
}

export function readCandidateRows(round) {
  return readJsonl(roundPaths(round).candidatesJsonl);
}

export function rowKeyOfRow(row) {
  // features.row_key is authoritative; recompute defensively if absent.
  if (row.features && row.features.row_key) return row.features.row_key;
  return row.task + "\u001e" + row.observation.tokens.join("\u001f") + "\u001e" + row.teacher.tokens.join("\u001f");
}

export function contentKeyOfRow(row) {
  // canonical content identity: task + operand token sequences
  const layout = row.observation.layout || {};
  const toks = row.observation.tokens;
  const x = toks.slice(layout.x_start, layout.x_start + layout.x_len).join("");
  const y = row.features && row.features.len_y > 0 ? toks.slice(layout.y_start, layout.y_start + layout.y_len).join("") : "";
  return row.task + "|" + x + "|" + y;
}

// Canonical plan identity hash (frozen recipe used by both the pipeline and the
// independent reviewer derivation): sha256Hex(canonicalJson(plan identity)),
// identity = {round, tasks:{task:{count, strategy_rows, cell_rows}}}, with
// canonicalJson sorting object keys lexicographically at every level.
export function planIdentity(plan) {
  const identity = { round: plan.round, tasks: {} };
  for (const [task, t] of Object.entries(plan.tasks)) {
    identity.tasks[task] = { count: t.count, strategy_rows: t.strategy_rows, cell_rows: t.cell_rows };
  }
  return identity;
}

export function planIdentitySha(plan) {
  return sha256Hex(canonicalJson(planIdentity(plan)));
}

export function rowsSha256(rows) {
  return sha256Hex(rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

export function writeAtomicJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  const tmp = filePath + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, filePath);
}

export function writeAtomicJsonl(filePath, rows) {
  ensureDir(path.dirname(filePath));
  const tmp = filePath + ".tmp";
  writeJsonl(tmp, rows);
  fs.renameSync(tmp, filePath);
}

export function writeAtomicGzip(filePath, rows) {
  ensureDir(path.dirname(filePath));
  const tmp = filePath + ".tmp";
  writeJsonlGzip(tmp, rows);
  fs.renameSync(tmp, filePath);
}

export function readVerification(round) {
  return readJson(roundPaths(round).verificationJson);
}

export function readPlan(round) {
  return readJson(roundPaths(round).planJson);
}

export function readManifest(round) {
  return readJson(roundPaths(round).manifestJson);
}

export function readDevRows() {
  const dir = paths().dev;
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl.gz")).sort();
  const rows = [];
  for (const f of files) rows.push(...readJsonlGzip(path.join(dir, f)));
  return rows;
}

export function readDiagRows() {
  const dir = paths().diagnostics;
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl.gz")).sort();
  const rows = [];
  for (const f of files) rows.push(...readJsonlGzip(path.join(dir, f)));
  return rows;
}

export function listPoolShards() {
  const dir = paths().pool;
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl.gz") && /^round-\d{2}\.jsonl\.gz$/i.test(f)).sort();
}
