// src/tools/export.mjs -- export inference-only and supervision views of the frozen pool.
// Usage: node src/tools/export.mjs
// The observation view is the only thing a model may read at inference; teacher
// targets and metadata are physically separate files.
// Owned by Lead.

import fs from "node:fs";
import path from "node:path";
import { ROOT, paths, loadState, readJsonlGzip, roundPaths } from "../pipeline/lib.mjs";
import { writeJsonlGzip, ensureDir, sha256Hex, canonicalJson } from "../util.mjs";
import { isMainModule } from "../pipeline/lib.mjs";

export function exportViews() {
  const state = loadState();
  const rows = [];
  for (let r = 1; r <= state.current_round; r++) {
    for (const row of readJsonlGzip(roundPaths(r).poolJsonlGz)) rows.push(row);
  }
  const exportDir = path.join(paths().pool, "exports");
  ensureDir(exportDir);
  const inference = rows.map((row) => ({
    id: row.id,
    task: row.task,
    observation: { tokens: row.observation.tokens },
  }));
  const supervision = rows.map((row) => ({
    id: row.id,
    task: row.task,
    observation: { tokens: row.observation.tokens },
    teacher: { tokens: row.teacher.tokens },
    features: row.features,
  }));
  const inferencePath = path.join(exportDir, "inference-view.jsonl.gz");
  const supervisionPath = path.join(exportDir, "supervision-view.jsonl.gz");
  writeJsonlGzip(inferencePath, inference);
  writeJsonlGzip(supervisionPath, supervision);
  const poolPath = path.join(paths().pool, "train-" + rows.length + ".jsonl.gz");
  const manifest = {
    protocol: "E019-DG-1",
    rows: rows.length,
    files: {
      inference: { path: path.relative(ROOT, inferencePath), sha256: sha256Hex(fs.readFileSync(inferencePath)), note: "id + observation only; no target/metadata" },
      supervision: { path: path.relative(ROOT, supervisionPath), sha256: sha256Hex(fs.readFileSync(supervisionPath)), note: "observation + teacher + features; model input must strip teacher/features" },
      full: { path: path.relative(ROOT, poolPath), sha256: sha256Hex(fs.readFileSync(poolPath)), note: "full accepted records including provenance/hashes (canonical frozen pool shard; not duplicated in exports/)" },
    },
    created_utc: new Date().toISOString(),
    non_claims: [
      "No sealed evaluation set exists.",
      "Exports are for future training experiments; this round trains nothing.",
    ],
  };
  fs.writeFileSync(path.join(exportDir, "EXPORT-MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

if (isMainModule(import.meta.url)) {
  const manifest = exportViews();
  console.log(JSON.stringify(manifest, null, 2));
}
