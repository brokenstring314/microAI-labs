// src/tools/reproduce2.mjs -- independent regeneration check for the frozen DG-2 corpus.
// Regenerates all 8 rounds from config + protocol + accumulated pool row keys and
// compares the row stream (JSONL) with the frozen pool and combined file.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readJson, readJsonlGzip, sha256File } from "../../../data-growth/src/util.mjs";
import { generateRound } from "../gen2.mjs";
import { loadDesignConfig, ROOT } from "../plan2.mjs";

const cfg = loadDesignConfig();
const stateFile = path.join(ROOT, cfg.paths.state, "growth-state.json");
const state = readJson(stateFile);

const regenerated = [];
const used = new Set();
const perRound = [];
for (let round = 1; round <= cfg.corpus.rounds; round++) {
  const { rows } = generateRound({ round, cfg, used });
  for (const row of rows) used.add(row.features.row_key);
  perRound.push({ round, rows: rows.length, sha256: sha256OfRows(rows) });
  regenerated.push(...rows);
}

const poolRows = [];
const poolDir = path.join(ROOT, cfg.paths.pool);
for (let round = 1; round <= cfg.corpus.rounds; round++) {
  const file = path.join(poolDir, "round-" + String(round).padStart(2, "0") + ".jsonl.gz");
  const rows = readJsonlGzip(file);
  poolRows.push(...rows);
}
const combinedFile = path.join(poolDir, "train-" + cfg.corpus.rows + ".jsonl.gz");
const combinedRows = fs.existsSync(combinedFile) ? readJsonlGzip(combinedFile) : [];

const result = {
  protocol: cfg.protocol,
  rounds: cfg.corpus.rounds,
  regenerated_rows: regenerated.length,
  pool_rows: poolRows.length,
  combined_rows: combinedRows.length,
  regenerated_sha256: sha256OfRows(regenerated),
  pool_rows_sha256: sha256OfRows(poolRows),
  combined_rows_sha256: sha256OfRows(combinedRows),
  combined_file_sha256: fs.existsSync(combinedFile) ? sha256File(combinedFile) : null,
  per_round: perRound,
  config_sha256_current: sha256File(path.join(ROOT, "config", "design-v2.json")),
  protocol_config_sha256_current: sha256File(path.join(ROOT, "config", "protocol-v2.json")),
  state: {
    config_sha256_at_build: state.config_sha256,
    protocol_config_sha256_at_build: state.protocol_config_sha256,
    accepted_rows: state.accepted_rows,
    pool_manifest_chain: state.pool_manifest_chain.map((e) => ({ round: e.round, rows: e.rows, sha256: e.sha256 })),
  },
  status: null,
  note: "config/design-v2.json carries post-freeze annotations (cell count and audit floors only); generation-relevant sections are unchanged, so regeneration is expected to match.",
};
result.status = result.regenerated_sha256 === result.pool_rows_sha256 && result.pool_rows_sha256 === result.combined_rows_sha256 ? "match" : "mismatch";
const outFile = path.join(ROOT, cfg.paths.manifests, "reproduce-check.json");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 1));
if (result.status !== "match") process.exit(2);

function sha256OfRows(rows) {
  return crypto.createHash("sha256").update(rows.map((r) => JSON.stringify(r)).join("\n") + "\n").digest("hex");
}
