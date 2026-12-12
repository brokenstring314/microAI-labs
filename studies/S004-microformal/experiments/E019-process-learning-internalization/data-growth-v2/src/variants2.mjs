// src/variants2.mjs -- DG-2 transfer/blanking variants (registered separate corpora).
// Each variant is 16,384 rows (4,096 per task) generated from the same protocol
// and generator under one withheld condition. Never merged into the core pool.

import fs from "node:fs";
import path from "node:path";
import { ensureDir, readJson, writeJson, sha256File, utcNow, readJsonlGzip, writeJsonlGzip } from "../../data-growth/src/util.mjs";
import { generateCellRows } from "./gen2.mjs";
import { loadDesignConfig, ROOT, taskCellWeights, deriveRoundPlan } from "./plan2.mjs";
import { cellIdOf, CONCAT_RELATIONS, AX1_STRUCTURES, TASKS } from "./protocol2.mjs";

export const VARIANT_IDS = ["no-cross-task-formula", "ax1-no-right-nesting", "ax1-withhold-single", "no-cross-task-sharing"];

function variantPlan(task, cfg, variantFlags) {
  const rows = cfg.variant_rows_per_task;
  if (task === "AX1") {
    const weights = [];
    for (const [key, w] of Object.entries(cfg.cell_weights.AX1)) {
      const [band, structure] = key.split("/");
      const excluded = (variantFlags.ax1_exclude_families || []).includes(structure);
      if (!excluded && w > 0) weights.push({ cell: cellIdOf("AX1", band, structure), weight: w });
    }
    const allocated = splitCounts(rows, weights.map((w) => w.weight));
    const cellRows = {};
    weights.forEach((w, i) => { if (allocated[i] > 0) cellRows[w.cell] = allocated[i]; });
    return cellRows;
  }
  if (task === "CONCAT") {
    const weights = [];
    for (const band of Object.keys(cfg.cell_weights.CONCAT_band)) {
      for (const rel of Object.keys(cfg.cell_weights.CONCAT_relation)) {
        weights.push({ cell: cellIdOf("CONCAT", band, rel), weight: cfg.cell_weights.CONCAT_band[band] * cfg.cell_weights.CONCAT_relation[rel] });
      }
    }
    const allocated = splitCounts(rows, weights.map((w) => w.weight));
    const cellRows = {};
    weights.forEach((w, i) => { if (allocated[i] > 0) cellRows[w.cell] = allocated[i]; });
    return cellRows;
  }
  const weights = Object.keys(cfg.cell_weights[task]).map((band) => ({ cell: cellIdOf(task, band, null), weight: cfg.cell_weights[task][band] }));
  const allocated = splitCounts(rows, weights.map((w) => w.weight));
  const cellRows = {};
  weights.forEach((w, i) => { if (allocated[i] > 0) cellRows[w.cell] = allocated[i]; });
  return cellRows;
}

function splitCounts(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let assigned = floors.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, frac: v - floors[i] })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  let cursor = 0;
  while (assigned < total) { floors[order[cursor % order.length].i] += 1; assigned += 1; cursor += 1; }
  return floors;
}

export function generateVariant(variantId) {
  const cfg = loadDesignConfig();
  const definition = cfg.variants[variantId];
  if (!definition) throw new Error("unknown variant " + variantId);
  const flags = {
    seedSalt: "variant:" + variantId,
    idPrefix: "dg2v",
    split: "variant",
    splitPrefix: "vr",
    anchors: definition.anchors !== false,
    standalone: true,
    formulaShareNonAx1: definition.formula_share_non_ax1 != null ? definition.formula_share_non_ax1 : cfg.formula_share_non_ax1,
    ax1ExcludeFamilies: definition.ax1_exclude_families || [],
    variant: variantId,
    createdBy: "deterministic-generator",
  };
  const used = new Set();
  const rows = [];
  const stats = { by_task: {}, by_cell: {}, structure: {}, formula_rows: {}, i_operand_rows: {}, anchor_rows: {}, distinct_x: 0 };
  let rowIdx = 0;
  for (const task of TASKS) {
    const cellRows = variantPlan(task, cfg, definition);
    for (const [cellId, n] of Object.entries(cellRows).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const r = generateCellRows({ task, cellRows: n, cellId, split: "variant", splitPrefix: "vr", round: 1, cfg, flags, used, baseOrdinal: 0, rowIdCounter: rowIdx });
      rowIdx = r.nextRowIdCounter;
      for (const row of r.rows) {
        rows.push(row);
        stats.by_task[task] = (stats.by_task[task] || 0) + 1;
        stats.by_cell[cellId] = (stats.by_cell[cellId] || 0) + 1;
        if (row.features.x_structure) stats.structure[row.features.x_structure] = (stats.structure[row.features.x_structure] || 0) + 1;
        if (row.features.x_kind === "formula") stats.formula_rows[task] = (stats.formula_rows[task] || 0) + 1;
        const lay = row.observation.layout;
        const x = row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len);
        if (x.includes("I")) stats.i_operand_rows[task] = (stats.i_operand_rows[task] || 0) + 1;
        if (row.provenance.content_anchors && row.provenance.content_anchors.x) stats.anchor_rows[task] = (stats.anchor_rows[task] || 0) + 1;
      }
    }
  }
  if (rows.length !== cfg.variant_rows_per_task * 4) throw new Error("variant row count " + rows.length);

  const dir = path.join(ROOT, "data", "variants", variantId);
  ensureDir(dir);
  const outFile = path.join(dir, "train-" + rows.length + ".jsonl.gz");
  writeJsonlGzip(outFile, rows);
  const sha = sha256File(outFile);

  // content overlap with the frozen core pool (same X token string), reported not hidden
  const coreX = coreXTokenSet();
  let overlapRows = 0;
  for (const row of rows) {
    const lay = row.observation.layout;
    const xstr = row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join("");
    if (coreX.has(xstr)) overlapRows += 1;
  }
  stats.core_x_overlap_rows = overlapRows;
  stats.distinct_x_token_strings = new Set(rows.map((row) => {
    const lay = row.observation.layout;
    return row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join("");
  })).size;

  const manifest = {
    protocol: cfg.protocol,
    variant: variantId,
    condition: definition,
    rows: rows.length,
    rows_per_task: cfg.variant_rows_per_task,
    file: path.relative(ROOT, outFile),
    sha256: sha,
    cell_rows: stats.by_cell,
    task_rows: stats.by_task,
    structure_rows: stats.structure,
    formula_rows: stats.formula_rows,
    i_operand_rows: stats.i_operand_rows,
    anchor_rows: stats.anchor_rows,
    core_x_overlap_rows: overlapRows,
    distinct_x_token_strings: stats.distinct_x_token_strings,
    generator_version: cfg.generator_version,
    config_sha256: sha256File(path.join(ROOT, "config", "design-v2.json")),
    created_at_utc: utcNow(),
    note: "Separate training condition, generated from the DG-2 protocol under one withheld condition; never mixed into the core pool and not evidence about learning value.",
  };
  writeJson(path.join(dir, "variant-manifest.json"), manifest);
  return manifest;
}

function coreXTokenSet() {
  const cfg = loadDesignConfig();
  const dir = path.join(ROOT, cfg.paths.pool);
  const files = fs.readdirSync(dir).filter((f) => /^round-\d{2}\.jsonl\.gz$/i.test(f)).sort();
  const set = new Set();
  for (const f of files) {
    for (const row of readJsonlGzip(path.join(dir, f))) {
      const lay = row.observation.layout;
      set.add(row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join(""));
    }
  }
  return set;
}

if (process.argv[1] && process.argv[1].endsWith("variants2.mjs")) {
  const ids = process.argv[2] ? [process.argv[2]] : VARIANT_IDS;
  for (const id of ids) {
    const m = generateVariant(id);
    console.log(JSON.stringify({ variant: id, rows: m.rows, overlap: m.core_x_overlap_rows, sha256: m.sha256.slice(0, 16) }));
  }
}
