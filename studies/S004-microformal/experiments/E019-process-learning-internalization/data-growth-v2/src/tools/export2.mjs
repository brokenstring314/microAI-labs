// src/tools/export2.mjs -- DG-2 training/eval export views.
// inference-view: only the observation object may be shown to a model.
// supervision-view: observation + teacher tokens (labels stripped by loaders).

import fs from "node:fs";
import path from "node:path";
import { readJsonlGzip, writeJsonlGzip, writeJson, sha256File } from "../../../data-growth/src/util.mjs";
import { loadDesignConfig, ROOT } from "../plan2.mjs";

const cfg = loadDesignConfig();
const poolFile = path.join(ROOT, cfg.paths.pool, "train-" + cfg.corpus.rows + ".jsonl.gz");
const rows = readJsonlGzip(poolFile);
const outDir = path.join(ROOT, cfg.paths.pool, "exports");
fs.mkdirSync(outDir, { recursive: true });

const infer = rows.map((r) => ({ id: r.id, split: r.split, task: r.task, observation: r.observation }));
const supervision = rows.map((r) => ({ id: r.id, split: r.split, task: r.task, observation: r.observation, teacher: r.teacher }));

const inferFile = path.join(outDir, "inference-view.jsonl.gz");
const supervFile = path.join(outDir, "supervision-view.jsonl.gz");
writeJsonlGzip(inferFile, infer);
writeJsonlGzip(supervFile, supervision);
const manifest = {
  protocol: cfg.protocol,
  rows: rows.length,
  source: path.relative(ROOT, poolFile),
  source_sha256: sha256File(poolFile),
  inference_view: { file: path.relative(ROOT, inferFile), rows: infer.length, sha256: sha256File(inferFile) },
  supervision_view: { file: path.relative(ROOT, supervFile), rows: supervision.length, sha256: sha256File(supervFile) },
  note: "The inference view contains only the observation object (task marker, template, tokens, layout). Teacher tokens and metadata are supervision-only.",
  created_at_utc: new Date().toISOString(),
};
writeJson(path.join(outDir, "EXPORT-MANIFEST.json"), manifest);
console.log(JSON.stringify({ rows: manifest.rows, inference: manifest.inference_view.sha256.slice(0, 16), supervision: manifest.supervision_view.sha256.slice(0, 16) }));
