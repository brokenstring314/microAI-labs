// src/tools/compact-candidates.mjs -- store per-round candidate files gzipped.
// The raw candidate sha256 (recorded at generation time in the manifest) is
// checked before compression; the gz file and its sha are added to the manifest.

import fs from "node:fs";
import path from "node:path";
import { readJsonl, writeJsonlGzip, readJson, writeJson, sha256File, sha256Hex } from "../../../data-growth/src/util.mjs";
import { loadDesignConfig, ROOT } from "../plan2.mjs";

const cfg = loadDesignConfig();
const out = [];
for (let round = 1; round <= cfg.corpus.rounds; round++) {
  const tag = "round-" + String(round).padStart(2, "0");
  const raw = path.join(ROOT, cfg.paths.candidates, tag + ".candidates.jsonl");
  const gz = path.join(ROOT, cfg.paths.candidates, tag + ".candidates.jsonl.gz");
  const manifestFile = path.join(ROOT, cfg.paths.manifests, tag + ".manifest.json");
  if (!fs.existsSync(raw)) {
    out.push({ round, skipped: true, reason: "raw candidate file absent" });
    continue;
  }
  const manifest = readJson(manifestFile);
  const rawSha = sha256File(raw);
  if (manifest.candidate_sha256 && rawSha !== manifest.candidate_sha256) throw new Error("round " + round + " raw candidate sha mismatch");
  const rows = readJsonl(raw);
  writeJsonlGzip(gz, rows);
  const gzSha = sha256File(gz);
  manifest.candidate_file = path.relative(ROOT, gz);
  manifest.candidate_gz_sha256 = gzSha;
  manifest.candidate_sha256 = rawSha;
  writeJson(manifestFile, manifest);
  fs.unlinkSync(raw);
  out.push({ round, rows: rows.length, raw_sha256: rawSha.slice(0, 16), gz_sha256: gzSha.slice(0, 16) });
}
console.log(JSON.stringify({ compacted: out }));
