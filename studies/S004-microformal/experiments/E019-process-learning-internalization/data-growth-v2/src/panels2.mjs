// src/panels2.mjs -- DG-2 public dev/diag panels (correlated diagnostics, not sealed tests).
// dev: 512 rows (128 per task). diag: structure-OOD AX1 panels whose X instances
// are verified absent from the training pool's X token strings.

import fs from "node:fs";
import path from "node:path";
import { ensureDir, readJsonlGzip, sha256File, utcNow, writeJson, writeJsonlGzip } from "../../data-growth/src/util.mjs";
import { generateCellRows } from "./gen2.mjs";
import { loadDesignConfig, ROOT } from "./plan2.mjs";
import { cellIdOf } from "./protocol2.mjs";
import { splitCounts as split } from "../../data-growth/src/rng.mjs";

function alloc(total, weights) { return split(total, weights); }

export function generateDev() {
  const cfg = loadDesignConfig();
  const cells = [];
  for (const task of ["COPY", "REPEAT"]) {
    for (const band of ["S", "M", "L", "XL"]) cells.push({ task, cell: cellIdOf(task, band, null), n: 32 });
  }
  const concatCells = alloc(128, new Array(24).fill(1));
  let k = 0;
  for (const band of ["S", "M", "L", "XL"]) for (const rel of ["equal", "contained_xy", "contained_yx", "overlap_prefix", "overlap_suffix", "disjoint"]) {
    cells.push({ task: "CONCAT", cell: cellIdOf("CONCAT", band, rel), n: concatCells[k++] });
  }
  const ax1Plan = [["S", "atom", 16], ["S", "single", 16], ["S", "left", 16], ["S", "right", 16], ["M", "left", 16], ["M", "right", 16], ["L", "balanced", 16], ["XL", "mixed", 16]];
  for (const [band, st, n] of ax1Plan) cells.push({ task: "AX1", cell: cellIdOf("AX1", band, st), n });
  if (cells.reduce((a, c) => a + c.n, 0) !== 512) throw new Error("dev plan does not sum to 512");
  const trainKeys = trainRowKeySet();
  const trainX = trainXTokenStrings();
  return genPanel({ cfg, cells, split: "dev", splitPrefix: "dv", seedSalt: "dev-panel", idPrefix: "dg2-dev", outDir: path.join(ROOT, cfg.paths.dev, ""), name: "dev-512", trainKeys, trainX });
}

function genPanel({ cfg, cells, split, splitPrefix, seedSalt, idPrefix, outDir, name, filter = null, trainKeys = null, trainX = null }) {
  const flags = { seedSalt, seedOffset: 999331, idPrefix, split, splitPrefix, anchors: false, variant: null, createdBy: "deterministic-generator", standalone: true, panel: true };
  const used = new Set();
  let rowIdx = 0;
  let rows = [];
  const rejected = [];
  for (const c of cells) {
    const extra = trainKeys || filter ? Math.max(96, 4 * c.n) : 0;
    const r = generateCellRows({ task: c.task, cellRows: c.n + extra, cellId: c.cell, split, splitPrefix, round: 1, cfg, flags, used, baseOrdinal: 0, rowIdCounter: rowIdx });
    rowIdx = r.nextRowIdCounter;
    let taken = 0;
    for (const row of r.rows) {
      if (taken >= c.n) break;
      if (trainKeys && trainKeys.has(row.features.row_key)) { rejected.push(row); continue; }
      if (trainX && (row.task === "COPY" || row.task === "REPEAT")) {
        const lay = row.observation.layout;
        const xstr = row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join("");
        if (trainX.has(xstr)) { rejected.push(row); continue; }
      }
      if (filter && !filter(row)) { rejected.push(row); continue; }
      rows.push(row); taken += 1;
    }
    if (taken < c.n) throw new Error("panel " + name + " cell " + c.cell + " short: " + taken + "/" + c.n);
  }
  ensureDir(outDir);
  const file = path.join(outDir, name + ".jsonl.gz");
  writeJsonlGzip(file, rows);
  const manifest = {
    protocol: cfg.protocol, split, rows: rows.length, file: path.relative(ROOT, file), sha256: sha256File(file),
    cells: cells.map((c) => ({ cell: c.cell, planned: c.n })), rejected_by_filter: rejected.length,
    generator_version: cfg.generator_version, created_at_utc: utcNow(),
    note: split === "dev"
      ? "Public model-selection panel; correlated with training content, not an independent confirmation set; no sealed test exists."
      : "Public structure-OOD diagnostic; X instances are verified absent from training-pool X token strings; not a sealed test.",
  };
  writeJson(path.join(outDir, name + ".manifest.json"), manifest);
  return { file, manifest, rows };
}

export function trainRowKeySet() {
  const cfg = loadDesignConfig();
  const dir = path.join(ROOT, cfg.paths.pool);
  const set = new Set();
  for (const f of fs.readdirSync(dir).filter((x) => /^round-\d{2}\.jsonl\.gz$/i.test(x)).sort()) {
    for (const row of readJsonlGzip(path.join(dir, f))) set.add(row.features.row_key);
  }
  return set;
}

export function trainXTokenStrings() {
  const cfg = loadDesignConfig();
  const dir = path.join(ROOT, cfg.paths.pool);
  const set = new Set();
  for (const f of fs.readdirSync(dir).filter((x) => /^round-\d{2}\.jsonl\.gz$/i.test(x)).sort()) {
    for (const row of readJsonlGzip(path.join(dir, f))) {
      const lay = row.observation.layout;
      set.add(row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join(""));
    }
  }
  return set;
}

export function generateDiag() {
  const cfg = loadDesignConfig();
  const trainX = trainXTokenStrings();
  const trainKeys = trainRowKeySet();
  const baseFlags = { split: "diag", splitPrefix: "dg", idPrefix: "dg2-diag", anchors: false, standalone: true };
  const panels = [
    { name: "ax1-right-nested-heldout", salt: "diag-right", cells: [["M", "right"], ["L", "right"], ["XL", "right"]], want: 256 },
    { name: "ax1-balanced-heldout", salt: "diag-balanced", cells: [["M", "balanced"], ["L", "balanced"]], want: 256 },
    { name: "ax1-deep-left-heldout", salt: "diag-deep", cells: [["XL", "left"], ["XL", "mixed"]], want: 256 },
  ];
  const out = [];
  for (const panel of panels) {
    const want = panel.want;
    const collected = [];
    let attempt = 0;
    while (collected.length < want && attempt < 8) {
      attempt += 1;
      const per = Math.ceil(want / panel.cells.length) + 24 * attempt;
      const used = new Set();
      const flags = { ...baseFlags, seedSalt: panel.salt + "-" + attempt, seedOffset: 777 * attempt };
      let rowIdx = 0;
      for (const [band, st] of panel.cells) {
        const r = generateCellRows({ task: "AX1", cellRows: per, cellId: cellIdOf("AX1", band, st), split: "diag", splitPrefix: "dg", round: 1, cfg, flags, used, baseOrdinal: 0, rowIdCounter: rowIdx });
        rowIdx = r.nextRowIdCounter;
        for (const row of r.rows) {
          if (collected.length >= want) continue;
          const lay = row.observation.layout;
          const xstr = row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join("");
          if (trainX.has(xstr)) continue;
          if (trainKeys.has(row.features.row_key)) continue;
          collected.push(row);
        }
      }
    }
    if (collected.length < want) throw new Error("could not collect held-out panel " + panel.name + ": " + collected.length + "/" + want);
    const dir = path.join(ROOT, cfg.paths.diagnostics, "");
    ensureDir(dir);
    const file = path.join(dir, panel.name + ".jsonl.gz");
    writeJsonlGzip(file, collected);
    const manifest = {
      protocol: cfg.protocol, split: "diag", panel: panel.name, rows: collected.length, file: path.relative(ROOT, file),
      sha256: sha256File(file), heldout_rule: "X token string absent from all training pool rows",
      cells: panel.cells.map(([band, st]) => cellIdOf("AX1", band, st)),
      generator_version: cfg.generator_version, created_at_utc: utcNow(),
    };
    writeJson(path.join(dir, panel.name + ".manifest.json"), manifest);
    out.push(manifest);
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith("panels2.mjs")) {
  const which = process.argv[2] || "all";
  if (which === "dev" || which === "all") { const d = generateDev(); console.log(JSON.stringify({ panel: "dev", rows: d.rows.length, sha256: d.manifest.sha256.slice(0, 16) })); }
  if (which === "diag" || which === "all") { for (const m of generateDiag()) console.log(JSON.stringify({ panel: m.panel, rows: m.rows, sha256: m.sha256.slice(0, 16) })); }
}
