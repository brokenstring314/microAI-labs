// src/gen/plan.mjs -- deterministic round plan derivation for E019-DG-1.
// Pure data: derives the intended per-strategy / per-cell row distribution from
// strategies/library.json + config/growth.config.json (strategies/SCHEMA.md 2.1,
// SCHEMA.md 2). No randomness, no wall-clock, no IO. Owner: generator-engineer.

import { TASKS, TASK, allCells, bandRange, LENGTH_BANDS } from "../protocol.mjs";
import { splitCounts } from "../rng.mjs";

export const PLAN_VERSION = "plan-1.0.0";

function cfgNum(config, pathParts, fallback) {
  let cur = config;
  for (const p of pathParts) {
    if (cur == null) return fallback;
    cur = cur[p];
  }
  return cur == null ? fallback : cur;
}

function sumOf(xs) {
  let s = 0;
  for (const x of xs) s += x;
  return s;
}

// ---- strategy content-rule interpretation (single source for the generator) --

export const DEFAULT_SEQUENCE_RULES = Object.freeze({
  class_mix: Object.freeze({ primitive: 0.6, repeated: 0.3, periodic: 0.1, uniform: 0 }),
  alphabet_size_range: Object.freeze([10, 10]),
  length_mode: Object.freeze({ mode: "balanced_in_band" }),
});

export const DEFAULT_FORMULA_RULES = Object.freeze({
  x_node_mode: Object.freeze({ mode: "balanced_in_band" }),
  y_node_mode: Object.freeze({ mode: "balanced_in_band" }),
  y_band_mix: Object.freeze({ S: 0.25, M: 0.25, L: 0.25, XL: 0.25 }),
  structure_mix: Object.freeze({ chain_right: 0.25, chain_left: 0.25, balanced: 0.25, mixed: 0.25 }),
  depth_max: 12,
  atom_policy: "uniform",
});

export const DEFAULT_CONCAT_RULES = Object.freeze({
  y_band_mix: Object.freeze({ S: 0.25, M: 0.25, L: 0.25, XL: 0.25 }),
});

function mergeSeqRules(raw) {
  const r = raw || {};
  return {
    class_mix: Object.assign({}, DEFAULT_SEQUENCE_RULES.class_mix, r.class_mix || {}),
    alphabet_size_range: Array.isArray(r.alphabet_size_range) && r.alphabet_size_range.length === 2
      ? [Number(r.alphabet_size_range[0]), Number(r.alphabet_size_range[1])]
      : [10, 10],
    length_mode: Object.assign({ mode: "balanced_in_band" }, r.length_mode || {}),
  };
}

function mergeFormulaRules(raw) {
  const r = raw || {};
  return {
    x_node_mode: Object.assign({ mode: "balanced_in_band" }, r.x_node_mode || {}),
    y_node_mode: Object.assign({ mode: "balanced_in_band" }, r.y_node_mode || {}),
    y_band_mix: Object.assign({}, DEFAULT_FORMULA_RULES.y_band_mix, r.y_band_mix || {}),
    structure_mix: Object.assign({}, DEFAULT_FORMULA_RULES.structure_mix, r.structure_mix || {}),
    depth_max: r.depth_max == null ? 12 : Number(r.depth_max),
    atom_policy: r.atom_policy || "uniform",
  };
}

export function strategyById(library, strategyId) {
  const found = (library && Array.isArray(library.strategies) ? library.strategies : [])
    .find((s) => s.strategy_id === strategyId);
  if (!found) throw new Error("unknown strategy_id " + strategyId + " (library version " + (library && library.library_version) + ")");
  return found;
}

export function sequenceRulesForStrategy(strategy) {
  return mergeSeqRules(strategy.content_rules && strategy.content_rules.sequence);
}

export function formulaRulesForStrategy(strategy) {
  return mergeFormulaRules(strategy.content_rules && strategy.content_rules.formula);
}

export function concatRulesForStrategy(strategy) {
  const raw = strategy.content_rules && strategy.content_rules.concat_pair;
  return { y_band_mix: Object.assign({}, DEFAULT_CONCAT_RULES.y_band_mix, (raw && raw.y_band_mix) || {}) };
}

const BAND_NODE_RANGES = Object.freeze({
  S: { min: 2, max: 3 },
  M: { min: 4, max: 5 },
  L: { min: 6, max: 8 },
  XL: { min: 9, max: 12 },
});

// boundary sets per strategies/SCHEMA.md 2.2:
//   boundary_emphasis -> {min, min+1, max-1, max} deduped (v1 behaviour, frozen)
//   edge_emphasis     -> {min, max} only (added after the round-1 packet showed the
//                        4-value set covered most interior lengths and made
//                        pool.boundary_row_share non-discriminative)
function boundarySet(keys) { return boundarySetForMode(keys, "boundary_emphasis"); }
function boundarySetForMode(keys, mode) {
  if (keys.length === 0) return [];
  if (mode === "edge_emphasis") return [...new Set([keys[0], keys[keys.length - 1]])];
  const out = [];
  for (const k of [keys[0], keys[0] + 1, keys[keys.length - 1] - 1, keys[keys.length - 1]]) {
    if (keys.includes(k) && !out.includes(k)) out.push(k);
  }
  return out;
}

function weightedByMode(mode, keys) {
  const m = mode || {};
  if (keys.length === 0) return [];
  if (keys.length === 1) return [{ key: keys[0], weight: 1 }];
  const bset = boundarySetForMode(keys, m.mode);
  if (m.mode === "boundary_emphasis" || m.mode === "edge_emphasis") {
    const b = Math.max(0, Math.min(1, m.boundary_share == null ? 0.7 : Number(m.boundary_share)));
    const interior = keys.filter((k) => !bset.includes(k));
    const map = new Map();
    const bMass = interior.length === 0 ? 1 : b;
    for (const k of bset) map.set(k, bMass / bset.length);
    const interiorMass = (1 - bMass) / (interior.length || 1);
    for (const k of interior) map.set(k, interiorMass);
    return keys.map((k) => ({ key: k, weight: map.get(k) || 0 }));
  }
  if (m.mode === "favor_lengths" || m.mode === "favor_values") {
    const values = (m.values || m.favor_values || []).map(Number);
    const share = Math.max(0, Math.min(1, m.share == null ? 0.5 : Number(m.share)));
    const chosen = keys.filter((k) => values.includes(Number(k)));
    const rest = keys.filter((k) => !values.includes(Number(k)));
    const map = new Map();
    if (chosen.length > 0) {
      for (const k of chosen) map.set(k, share / chosen.length);
      if (rest.length > 0) for (const k of rest) map.set(k, (1 - share) / rest.length);
    }
    if (chosen.length === 0) {
      for (const k of keys) map.set(k, 1 / keys.length);
    }
    return keys.map((k) => ({ key: Number(k), weight: map.get(k) || 0 }));
  }
  const w = 1 / keys.length;
  return keys.map((k) => ({ key: k, weight: w }));
}

export function lengthWeightsForBand(bandName, lengthMode) {
  const r = bandRange(bandName);
  const lengths = [];
  for (let len = r.min; len <= r.max; len++) lengths.push(len);
  return weightedByMode(lengthMode, lengths);
}

export function nodeCountWeightsForBand(bandName, nodeMode) {
  const mode = nodeMode || {};
  if (mode.mode === "fixed_atom") return [{ nodeCount: 1, weight: 1 }];
  const nr = BAND_NODE_RANGES[bandName];
  if (!nr) throw new Error("unknown band for node counts: " + bandName);
  const counts = [];
  for (let n = nr.min; n <= nr.max; n++) counts.push(n);
  return weightedByMode(mode, counts);
}

export function bandMixWeights(bandMix, allowedBands) {
  const bands = allowedBands || LENGTH_BANDS.map((x) => x.name);
  const total = bands.reduce((acc, b) => acc + Number(bandMix[b] || 0), 0);
  if (!(total > 0)) return [];
  const out = [];
  for (const b of bands) {
    const w = Number(bandMix[b] || 0);
    if (w > 0) out.push({ band: b, weight: w / total });
  }
  return out;
}

export function relationLengthFeasible(relation, xLen, yLen) {
  if (yLen < 1 || yLen > 24) return false;
  if (relation === "equal") return yLen === xLen;
  if (relation === "contained_xy") return yLen < xLen;
  if (relation === "contained_yx") return yLen > xLen;
  return true;
}

// Candidate Y lengths for a CONCAT cell: band mix first, balanced within band,
// filtered by relation feasibility against X length.
export function concatYLengthWeights(concatRules, xLen, relation) {
  if (relation === "equal") return (xLen >= 1 && xLen <= 24) ? [{ yLen: xLen, weight: 1 }] : [];
  const entries = [];
  for (const entry of bandMixWeights(concatRules.y_band_mix)) {
    const r = bandRange(entry.band);
    const lengths = [];
    for (let len = r.min; len <= r.max; len++) lengths.push(len);
    const base = entry.weight / lengths.length;
    for (const yLen of lengths) {
      if (!relationLengthFeasible(relation, xLen, yLen)) continue;
      entries.push({ yLen, weight: base });
    }
  }
  if (entries.length === 0) return [];
  const total = sumOf(entries.map((e) => e.weight));
  return entries.map((e) => ({ yLen: e.yLen, weight: e.weight / total }));
}

// ---- row plan -------------------------------------------------------------

export function cellCapacityModel(cellIdString) {
  const parts = cellIdString.split("/");
  const task = parts[0];
  const band = parts[1];
  if (task === TASK.COPY || task === TASK.REPEAT) {
    return { S: 1e5, M: 1e6, L: 1e11, XL: 1e17 }[band];
  }
  if (task === TASK.CONCAT) return band === "S" ? 1e3 : 1e4;
  if (task === TASK.AX1) {
    const shape = parts[2];
    if (band === "S") return shape === "a-a" ? 100 : 21000;
    return 500000;
  }
  throw new Error("unknown cell in capacity model: " + cellIdString);
}

function planGuard(config, library) {
  const cfgFill = Number(cfgNum(config, ["budgets", "max_plan_capacity_fill_ratio"], 0.9));
  const cfgRounds = Number(cfgNum(config, ["rounds", "total"], 8));
  const cg = library && library.plan_rules && library.plan_rules.capacity_guard ? library.plan_rules.capacity_guard : null;
  const fill = cg && Number.isFinite(Number(cg.max_fill_ratio)) ? Number(cg.max_fill_ratio) : cfgFill;
  const rounds = cg && Number.isFinite(Number(cg.rounds_total)) ? Number(cg.rounds_total) : cfgRounds;
  return { fill, rounds, totalRounds: cfgRounds };
}

function roundOverrideFor(library, round) {
  const overrides = (library && library.round_overrides) || {};
  return overrides[String(round)] || null;
}

function effectiveShare(strategy, task, override) {
  let share = Number((strategy.task_shares && strategy.task_shares[task]) || 0);
  if (override && override.strategy_shares && override.strategy_shares[strategy.strategy_id] != null) {
    const ov = override.strategy_shares[strategy.strategy_id];
    if (typeof ov === "number") share = Number(ov);
    else if (ov && typeof ov === "object" && ov[task] != null) share = Number(ov[task]);
  }
  return share;
}

export function activeStrategies(library, task, round) {
  const override = roundOverrideFor(library, round);
  const out = [];
  for (const s of (library && Array.isArray(library.strategies) ? library.strategies : [])) {
    if (!(s.status === "active" || s.status === "probation")) continue;
    if (s.introduced_round != null && s.introduced_round > round) continue;
    if (s.retired_round != null && s.retired_round <= round) continue;
    const share = effectiveShare(s, task, override);
    if (!(share > 0)) continue;
    out.push({ strategy: s, share });
  }
  out.sort((a, b) => (a.strategy.strategy_id < b.strategy.strategy_id ? -1 : 1));
  return out;
}

export function cellMatchesExclude(cellIdString, pattern) {
  if (pattern === cellIdString) return true;
  const cp = cellIdString.split("/");
  const pp = pattern.split("/");
  if (cp.length !== pp.length) return false;
  for (let i = 0; i < cp.length; i++) {
    if (pp[i] === "*") continue;
    if (pp[i] !== cp[i]) return false;
  }
  return true;
}

export function strategyCellSpecs(strategy, task, round, config) {
  const excludes = Array.isArray(strategy.cell_excludes) ? strategy.cell_excludes.slice() : [];
  // recovery rounds must not add rows in exhausted cells (config.coverage.recovery_rounds_cell_excludes)
  const totalRounds = Number(cfgNum(config, ["rounds", "total"], 8));
  if (round > totalRounds) {
    for (const p of (cfgNum(config, ["coverage", "recovery_rounds_cell_excludes"], []) || [])) excludes.push(p);
  }
  const taskCells = allCells().filter((c) => c.task === task);
  const available = taskCells.filter((c) => !excludes.some((p) => cellMatchesExclude(c.cell, p)));
  const weights = strategy.cell_weights || {};
  const hasWeights = Object.keys(weights).length > 0;
  const specs = hasWeights
    ? available.filter((c) => Number(weights[c.cell]) > 0).map((c) => ({ cell: c.cell, weight: Number(weights[c.cell]) }))
    : available.map((c) => ({ cell: c.cell, weight: 1 }));
  if (specs.length === 0) {
    throw new Error("plan: strategy " + strategy.strategy_id + " has no cells for task " + task + " in round " + round);
  }
  return specs;
}

// Deterministic strategy/cell allocation for one task; single source of truth for
// derivePlan and the generator.
export function deriveTaskCellAllocation(library, config, round, task) {
  const count = Number(config.rounds.counts_per_task[task]);
  if (!Number.isInteger(count) || count <= 0) throw new Error("invalid counts_per_task for " + task);
  const active = activeStrategies(library, task, round);
  if (active.length === 0) throw new Error("plan: no active strategies for task " + task + " in round " + round);
  const rowsPerStrategy = splitCounts(count, active.map((a) => a.share));
  const strategyRows = {};
  const strategyCellRows = {};
  const cellRows = {};
  const cellSources = {};
  for (let i = 0; i < active.length; i++) {
    const strategy = active[i].strategy;
    const rows = rowsPerStrategy[i];
    const specs = strategyCellSpecs(strategy, task, round, config);
    const split = splitCounts(rows, specs.map((sp) => sp.weight));
    const perCell = {};
    for (let j = 0; j < specs.length; j++) {
      const n = split[j];
      const cell = specs[j].cell;
      perCell[cell] = (perCell[cell] || 0) + n;
      cellRows[cell] = (cellRows[cell] || 0) + n;
      if (!cellSources[cell]) cellSources[cell] = {};
      cellSources[cell][strategy.strategy_id] = (cellSources[cell][strategy.strategy_id] || 0) + n;
    }
    strategyRows[strategy.strategy_id] = rows;
    strategyCellRows[strategy.strategy_id] = perCell;
  }
  const cells = allCells().filter((c) => c.task === task);
  for (const c of cells) if (cellRows[c.cell] == null) cellRows[c.cell] = 0;
  const orderedCellRows = {};
  for (const c of cells.slice().sort((a, b) => (a.cell < b.cell ? -1 : a.cell > b.cell ? 1 : 0))) {
    orderedCellRows[c.cell] = cellRows[c.cell] || 0;
  }
  const orderedStrategyRows = {};
  for (const sid of Object.keys(strategyRows).sort()) orderedStrategyRows[sid] = strategyRows[sid];
  const orderedCellSources = {};
  for (const cell of Object.keys(cellSources).sort()) {
    const out = {};
    for (const sid of Object.keys(cellSources[cell]).sort()) out[sid] = cellSources[cell][sid];
    orderedCellSources[cell] = out;
  }
  const sumCell = sumOf(Object.values(orderedCellRows));
  const sumStrategy = sumOf(Object.values(orderedStrategyRows));
  if (sumStrategy !== count) throw new Error("plan invariant: strategy rows " + sumStrategy + " != " + count + " for " + task);
  if (sumCell !== count) throw new Error("plan invariant: cell rows " + sumCell + " != " + count + " for " + task);
  return {
    count,
    strategy_rows: orderedStrategyRows,
    cell_rows: orderedCellRows,
    strategy_cell_rows: strategyCellRows,
    cell_sources: orderedCellSources,
  };
}

export function planAllTasks(library, config, round) {
  const tasks = {};
  for (const task of TASKS) tasks[task] = deriveTaskCellAllocation(library, config, round, task);
  return tasks;
}

export function validatePlan(plan, config, library) {
  const guard = planGuard(config, library);
  const perCellMin = Number(cfgNum(config, ["coverage", "per_round_cell_min"], 8));
  const cellCaps = cfgNum(config, ["coverage", "cell_round_caps"], {}) || {};
  const errors = [];
  const warnings = [];
  const coverageWarnings = [];
  const seenCells = new Set();
  for (const task of TASKS) {
    const t = plan.tasks[task];
    if (!t) { errors.push("plan missing task " + task); continue; }
    for (const cell of Object.keys(t.cell_rows || {})) {
      const rows = t.cell_rows[cell];
      seenCells.add(cell);
      if (!(rows > 0)) {
        coverageWarnings.push(cell + ": empty cell (0 rows planned in round " + plan.round + ")");
        continue;
      }
      if (rows < perCellMin) coverageWarnings.push(cell + ": " + rows + " rows < per_round_cell_min " + perCellMin);
      const capOverride = cellCaps[cell];
      if (capOverride != null && rows > Number(capOverride)) {
        errors.push(cell + ": " + rows + " rows exceeds config.coverage.cell_round_caps " + capOverride);
      }
      const capacity = cellCapacityModel(cell);
      const perRoundBudget = (capacity * guard.fill) / guard.rounds;
      const cumulative = rows * guard.rounds;
      const cumulativeBudget = capacity * guard.fill;
      if (rows > perRoundBudget + 1e-9) {
        errors.push(cell + ": " + rows + " rows/round exceeds capacity budget " + perRoundBudget.toFixed(2)
          + " (capacity " + capacity + ", fill " + guard.fill + ", rounds " + guard.rounds + ")");
      }
      if (cumulative > cumulativeBudget + 1e-9) {
        errors.push(cell + ": cumulative " + cumulative + " rows exceeds " + cumulativeBudget.toFixed(2) + " of capacity " + capacity);
      }
      const usage = cumulative / cumulativeBudget;
      if (usage > 0.75) {
        warnings.push(cell + ": cumulative " + cumulative + "/" + cumulativeBudget.toFixed(1) + " = "
          + (usage * 100).toFixed(1) + "% of guarded capacity (" + rows + " rows/round; per-round budget "
          + perRoundBudget.toFixed(2) + ") near saturation");
      }
    }
  }
  const totalCells = allCells().length;
  if (seenCells.size !== totalCells) {
    const missing = allCells().filter((c) => !seenCells.has(c.cell)).map((c) => c.cell);
    coverageWarnings.push("plan does not populate all " + totalCells + " canonical cells; missing: " + missing.join(", "));
  }
  for (const task of TASKS) {
    const t = plan.tasks[task];
    if (!t) continue;
    const expected = Number(config.rounds.counts_per_task[task]);
    if (t.count !== expected) errors.push("task " + task + ": count " + t.count + " != config " + expected);
    const sumCells = sumOf(Object.values(t.cell_rows || {}));
    if (sumCells !== t.count) errors.push("task " + task + ": cell_rows sum " + sumCells + " != count " + t.count);
  }
  return { ok: errors.length === 0, errors, warnings, coverage_warnings: coverageWarnings };
}

export function derivePlan({ round, config, library }) {
  if (!Number.isInteger(round) || round <= 0) throw new Error("derivePlan: round must be a positive integer");
  if (!config || !library) throw new Error("derivePlan requires config and library");
  const tasks = planAllTasks(library, config, round);
  const plan = { round, tasks, capacity_warnings: [], coverage_warnings: [] };
  const validation = validatePlan(plan, config, library);
  if (!validation.ok) {
    throw new Error("plan capacity validation failed (rows are not silently capped):\n  " + validation.errors.join("\n  "));
  }
  plan.capacity_warnings = validation.warnings.map((w) => "capacity: " + w);
  plan.coverage_warnings = validation.coverage_warnings.map((w) => "coverage: " + w);
  return plan;
}
