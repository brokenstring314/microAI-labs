// src/plan2.mjs -- DG-2 growth plan derivation (authoritative cell quotas).
// The plan is a pure function of config/design-v2.json + round; plan files are
// frozen per round for reproducibility. Owner: Lead.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { splitCounts } from "../../data-growth/src/rng.mjs";
import { allCells2, cellIdOf, CONCAT_RELATIONS, AX1_STRUCTURES, TASKS } from "./protocol2.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadDesignConfig() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "config", "design-v2.json"), "utf8"));
}
export function loadProtocolConfig() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "config", "protocol-v2.json"), "utf8"));
}

function cellWeightsFor(task, cfg) {
  const weights = [];
  if (task === "COPY" || task === "REPEAT") {
    for (const band of Object.keys(cfg.cell_weights[task])) {
      weights.push({ cell: cellIdOf(task, band, null), weight: cfg.cell_weights[task][band] });
    }
  } else if (task === "CONCAT") {
    for (const band of Object.keys(cfg.cell_weights.CONCAT_band)) {
      for (const rel of Object.keys(cfg.cell_weights.CONCAT_relation)) {
        weights.push({
          cell: cellIdOf("CONCAT", band, rel),
          weight: cfg.cell_weights.CONCAT_band[band] * cfg.cell_weights.CONCAT_relation[rel],
        });
      }
    }
  } else if (task === "AX1") {
    for (const [key, weight] of Object.entries(cfg.cell_weights.AX1)) {
      const [band, structure] = key.split("/");
      weights.push({ cell: cellIdOf("AX1", band, structure), weight });
    }
  } else {
    throw new Error("unknown task " + task);
  }
  return weights;
}

export function taskCellWeights(task, cfg = loadDesignConfig()) {
  return cellWeightsFor(task, cfg);
}

export function deriveRoundPlan(round, cfg = loadDesignConfig()) {
  if (!Number.isInteger(round) || round < 1 || round > cfg.corpus.rounds) throw new Error("round out of range: " + round);
  const perTask = cfg.corpus.rows_per_task_per_round;
  const tasks = {};
  for (const task of TASKS) {
    const weights = taskCellWeights(task, cfg);
    const rows = splitCounts(perTask, weights.map((w) => w.weight));
    const cellRows = {};
    weights.forEach((w, i) => { if (rows[i] > 0) cellRows[w.cell] = rows[i]; });
    const sum = Object.values(cellRows).reduce((a, b) => a + b, 0);
    if (sum !== perTask) throw new Error("plan cell rows do not sum to " + perTask + " for " + task);
    tasks[task] = { count: perTask, cell_rows: cellRows };
  }
  return {
    protocol: cfg.protocol,
    round,
    generator_version: cfg.generator_version,
    rows: cfg.corpus.rows_per_round,
    tasks,
    recipe: {
      formula_share_non_ax1: cfg.formula_share_non_ax1,
      nonax1_s_family_mix: cfg.nonax1_s_family_mix,
      deep_family_mix: cfg.deep_family_mix,
      ax1_s_family_mix: cfg.ax1_s_family_mix,
      y_band_mix: cfg.y_band_mix,
      y_s_family_mix: cfg.y_s_family_mix,
      sequence_class_mix: cfg.sequence_class_mix,
      anchor: cfg.anchor,
    },
  };
}

export function deriveCorpusPlan(cfg = loadDesignConfig()) {
  const rounds = [];
  for (let r = 1; r <= cfg.corpus.rounds; r++) rounds.push(deriveRoundPlan(r, cfg));
  const tasks = {};
  for (const task of TASKS) {
    const cellRows = {};
    let count = 0;
    for (const rp of rounds) {
      count += rp.tasks[task].count;
      for (const [cell, n] of Object.entries(rp.tasks[task].cell_rows)) cellRows[cell] = (cellRows[cell] || 0) + n;
    }
    tasks[task] = { count, cell_rows: cellRows };
  }
  const cellRows = {};
  for (const t of TASKS) for (const [cell, n] of Object.entries(tasks[t].cell_rows)) cellRows[cell] = (cellRows[cell] || 0) + n;
  return {
    protocol: cfg.protocol,
    rounds: cfg.corpus.rounds,
    rows_per_round: cfg.corpus.rows_per_round,
    rows: cfg.corpus.rows,
    tasks,
    cell_rows: cellRows,
    cells: allCells2().length,
  };
}

// Number of rows already generated in earlier rounds for a given cell, so that
// anchor/local cycling and row variation are corpus-scoped (not round-scoped).
export function cellBaseRows(round, cfg = loadDesignConfig()) {
  const base = {};
  for (let r = 1; r < round; r++) {
    const plan = deriveRoundPlan(r, cfg);
    for (const task of TASKS) {
      for (const [cell, n] of Object.entries(plan.tasks[task].cell_rows)) base[cell] = (base[cell] || 0) + n;
    }
  }
  return base;
}

export function roundCellOrder(task, cfg = loadDesignConfig()) {
  return taskCellWeights(task, cfg).map((w) => w.cell);
}
