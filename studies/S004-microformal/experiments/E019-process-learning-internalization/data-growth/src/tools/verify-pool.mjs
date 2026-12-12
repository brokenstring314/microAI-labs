// src/tools/verify-pool.mjs -- verify every accepted pool shard and the combined corpus
// with the independent Python verifier.
// Usage: node src/tools/verify-pool.mjs [--round N] [--combined]
// Owned by Lead.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  ROOT, paths, roundPaths, loadState, readJsonlGzip, sha256File,
} from "../pipeline/lib.mjs";
import { writeJsonl, writeJson, ensureDir } from "../util.mjs";
import { isMainModule } from "../pipeline/lib.mjs";

function verifyFile(inputPath, outputPath) {
  const res = spawnSync("py", ["-3", path.join(ROOT, "src", "verify", "verify_pool.py"),
    "--input", inputPath, "--output", outputPath], { encoding: "utf8", cwd: ROOT });
  if (res.status !== 0) throw new Error("verifier failed: " + (res.stderr || "").slice(-1000));
  const report = JSON.parse(fs.readFileSync(outputPath, "utf8"));
  return { report, stderr: res.stderr };
}

export function verifyPool(roundsToCheck) {
  const state = loadState();
  const results = [];
  const tmpDir = path.join(paths().candidates, "_verify-tmp");
  ensureDir(tmpDir);
  for (const round of roundsToCheck) {
    const rp = roundPaths(round);
    const rows = readJsonlGzip(rp.poolJsonlGz);
    const tmp = path.join(tmpDir, "round-" + String(round).padStart(2, "0") + ".jsonl");
    writeJsonl(tmp, rows);
    const out = path.join(tmpDir, "round-" + String(round).padStart(2, "0") + ".verification.json");
    const { report } = verifyFile(tmp, out);
    results.push({ round, checked: report.checked, failed: report.failed, status: report.status, report_path: out });
    if (report.status !== "pass") throw new Error("accepted pool shard round " + round + " failed independent verification");
  }
  return results;
}

if (isMainModule(import.meta.url)) {
  const argv = process.argv.slice(2);
  let round = null;
  for (let i = 0; i < argv.length; i++) if (argv[i] === "--round") round = Number(argv[i + 1]);
  const state = loadState();
  const rounds = round ? [round] : Array.from({ length: state.current_round }, (_, i) => i + 1);
  const results = verifyPool(rounds);
  const combined = argv.includes("--combined");
  let combinedReport = null;
  if (combined) {
    const tmpDir = path.join(paths().candidates, "_verify-tmp");
    const rows = [];
    for (const r of rounds) rows.push(...readJsonlGzip(roundPaths(r).poolJsonlGz));
    const tmp = path.join(tmpDir, "combined.jsonl");
    writeJsonl(tmp, rows);
    const out = path.join(paths().manifests, "final-verification.json");
    ensureDir(path.dirname(out));
    const base = verifyFile(tmp, out).report;
    combinedReport = { ...base, combined_rows: rows.length, rows_sha256: sha256File(tmp) };
    writeJson(out, combinedReport);
  }
  console.log(JSON.stringify({ per_round: results, combined: combinedReport }, null, 2));
  if (results.some((r) => r.status !== "pass")) process.exit(1);
  if (combinedReport && combinedReport.status !== "pass") process.exit(1);
}
