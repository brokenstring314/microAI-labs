// src/adapter2.mjs -- DG-1 -> DG-2 template-compatibility adapter.
// Re-encodes frozen E019-DG-1 rows into the template-restored DG-2 layout without
// regenerating operands. Output is a separate registered compatibility view.

import fs from "node:fs";
import path from "node:path";
import { ensureDir, readJsonlGzip, writeJson, writeJsonlGzip, sha256File, utcNow } from "../../data-growth/src/util.mjs";
import {
  TASKS, TEMPLATES, TEMPLATE_STRING, buildTarget, canonicalLayoutObject, computeFeatures, isWellFormedFormula,
} from "./protocol2.mjs";
import { inputSha256, targetSha256, rowSha256, rowKey } from "../../data-growth/src/util.mjs";
import { loadDesignConfig, ROOT } from "./plan2.mjs";
import { runVerifier } from "./pipeline2.mjs";

const DG1 = path.resolve(ROOT, "..", "data-growth");

export function adaptDg1Rows() {
  const cfg = loadDesignConfig();
  const poolDir = path.join(DG1, "data", "pool");
  const shards = fs.readdirSync(poolDir).filter((f) => /^round-\d{2}\.jsonl\.gz$/i.test(f)).sort();
  const rows = [];
  const sourceShards = [];
  for (const shard of shards) {
    const file = path.join(poolDir, shard);
    const shardRows = readJsonlGzip(file);
    sourceShards.push({ shard, rows: shardRows.length, sha256: sha256File(file) });
    for (const old of shardRows) {
      const task = old.task;
      if (!TASKS.includes(task)) throw new Error("adapter: unknown task " + task);
      const oldTokens = old.observation.tokens;
      if (oldTokens[0] !== task) throw new Error("adapter: v1 marker mismatch for " + old.id);
      const alreadyTemplate = oldTokens.slice(1, 1 + TEMPLATES[task].length).join("\u001f") === TEMPLATES[task].join("\u001f");
      const tokens = alreadyTemplate ? oldTokens.slice() : [task, ...TEMPLATES[task], ...oldTokens.slice(1)];
      const lenX = old.features.len_x;
      const lenY = old.features.len_y || 0;
      const layout = canonicalLayoutObject(task, lenX, lenY);
      const features = computeFeatures({ task, xTokens: tokens.slice(layout.x_start, layout.x_start + lenX), yTokens: lenY > 0 ? tokens.slice(layout.y_start, layout.y_start + lenY) : null });
      features.row_key = rowKey(task, tokens, old.teacher.tokens);
      const expectedTarget = buildTarget({ task, xTokens: tokens.slice(layout.x_start, layout.x_start + lenX), yTokens: lenY > 0 ? tokens.slice(layout.y_start, layout.y_start + lenY) : null });
      if (expectedTarget.join("\u001f") !== old.teacher.tokens.join("\u001f")) throw new Error("adapter: target changed for " + old.id);
      // content ids: v2 recipe (kind-based); recompute defensively
      const xKind = features.x_kind;
      const xContent = (xKind === "formula" ? "fml-" : "seq-") + tokens.slice(layout.x_start, layout.x_start + lenX).join("");
      const yContent = lenY > 0 ? ((features.y_kind === "formula" ? "fml-" : "seq-") + tokens.slice(layout.y_start, layout.y_start + lenY).join("")) : null;
      const cell = task === "COPY" || task === "REPEAT"
        ? task + "/" + features.band_x
        : task + "/" + features.band_x + "/" + (task === "CONCAT" ? features.relation_class : features.x_structure);
      const row = {
        id: old.id,
        protocol: "E019-DG-2",
        task,
        split: old.split,
        split_group: old.split_group,
        round: old.round,
        cell,
        observation: { task_marker: task, template: TEMPLATE_STRING[task], tokens, layout },
        teacher: old.teacher,
        features,
        provenance: {
          generator_version: old.provenance.generator_version,
          content_ids: yContent ? { x: xContent, y: yContent } : { x: xContent },
          content_anchors: {"x": false, "y": false},
          rng_stream: old.provenance.rng_stream,
          created_by: "template-adapter",
          adapter: {
            source_protocol: "E019-DG-1",
            source_row_id: old.id,
            source_row_sha256: old.hashes.row_sha256,
            source_observation_sha256: old.hashes.input_sha256,
            transformation: "insert task template after marker; keep SEP/regions/operands/target; recompute layout, features, row_key, hashes",
          },
        },
        hashes: {},
      };
      row.hashes.input_sha256 = inputSha256(tokens);
      row.hashes.target_sha256 = targetSha256(old.teacher.tokens);
      row.hashes.row_sha256 = rowSha256(row);
      rows.push(row);
    }
  }
  const outDir = path.join(ROOT, cfg.paths.adapters);
  ensureDir(outDir);
  const outFile = path.join(outDir, "dg1-template-view.jsonl.gz");
  writeJsonlGzip(outFile, rows);
  const sha = sha256File(outFile);
  const reportFile = path.join(outDir, "dg1-template-view.verification.json");
  const verification = runVerifier(outFile, reportFile, null);
  const manifest = {
    protocol: cfg.protocol,
    artifact: "dg1-template-view",
    source_protocol: "E019-DG-1",
    rows: rows.length,
    file: path.relative(ROOT, outFile),
    sha256: sha,
    source_shards: sourceShards,
    verifier: { status: verification.status, checked: verification.checked, passed: verification.passed, failed: verification.failed, report: path.relative(ROOT, reportFile) },
    transformation: "marker+template restoration; operands, targets, splits and ids preserved; AX1 cell ids re-derived under the v2 structure-family rule (DG-1 used a-a/a-c/c-a/c-c shapes)",
    config_sha256: sha256File(path.join(ROOT, "config", "design-v2.json")),
    created_at_utc: utcNow(),
    note: "Compatibility view of the frozen DG-1 corpus under the DG-2 template convention; not a new training corpus and not merged into the DG-2 pool.",
  };
  writeJson(path.join(outDir, "adapter-manifest.json"), manifest);
  return manifest;
}

if (process.argv[1] && process.argv[1].endsWith("adapter2.mjs")) {
  const m = adaptDg1Rows();
  console.log(JSON.stringify({ artifact: m.artifact, rows: m.rows, verifier: m.verifier, sha256: m.sha256.slice(0, 16) }));
}
