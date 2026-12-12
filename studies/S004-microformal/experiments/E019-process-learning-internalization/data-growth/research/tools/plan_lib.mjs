// research/tools/plan_lib.mjs -- reviewer-side independent re-derivation of the
// E019-DG-1 round plan from strategies/library.json + config/growth.config.json.
//
// Source of truth for the algorithm: strategies/SCHEMA.md sections 2.1 and 2.3.
// This module is NOT used by the pipeline. It exists so that the genesis review
// and later round reviews can check the generator's src/gen/plan.mjs output
// against the written contract, and so that reviewers can reason about the
// planned cell/strategy/length composition before rows exist.
//
// Read-only imports from Lead-owned modules: src/rng.mjs (splitCounts),
// src/protocol.mjs (TASKS, allCells) and src/util.mjs (canonicalJson, the frozen
// sorted-key canonicalization used for the plan identity hash). No pipeline file
// is modified.
//
// Determinism: pure functions of (library JSON, config JSON, round); no clock,
// no randomness, no environment reads other than the two input files.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { splitCounts } from "../../src/rng.mjs";
import { allCells, TASKS } from "../../src/protocol.mjs";
import { canonicalJson } from "../../src/util.mjs";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DATA_GROWTH_ROOT = path.resolve(HERE, "../..");

export const PLAN_ALGORITHM_ID = "review-plan-derivation-1.0.0";

export const CLOSED_FORM_CELL_CAPACITY = Object.freeze({
  // strategies/SCHEMA.md section 2.3 "Capacity model": AX1 cells are the only
  // ones with tight closed-form capacity in v1.
  "AX1/S/a-a": 100,
  "AX1/S/a-c": 21000,
  "AX1/S/c-a": 21000,
  "AX1/S/c-c": 21000,
  "AX1/M/c-a": 500000,
  "AX1/M/c-c": 500000,
  "AX1/L/c-a": 500000,
  "AX1/L/c-c": 500000,
  "AX1/XL/c-a": 500000,
  "AX1/XL/c-c": 500000,
});

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function loadLibrary(root = DATA_GROWTH_ROOT) {
  return readJsonFile(path.join(root, "strategies", "library.json"));
}

export function loadConfig(root = DATA_GROWTH_ROOT) {
  return readJsonFile(path.join(root, "config", "growth.config.json"));
}

export function strategyShare(strategy, task, roundOverrides) {
  const override = roundOverrides && roundOverrides.strategy_shares
    ? roundOverrides.strategy_shares[strategy.strategy_id]
    : undefined;
  if (typeof override === "number" && override > 0) return override;
  const raw = strategy.task_shares ? strategy.task_shares[task] : undefined;
  return typeof raw === "number" && raw > 0 ? raw : 0;
}

export function isStrategyActive(strategy, round) {
  if (strategy.status !== "active" && strategy.status !== "probation") return false;
  if (typeof strategy.introduced_round === "number" && strategy.introduced_round > round) return false;
  if (strategy.retired_round !== null && strategy.retired_round !== undefined && strategy.retired_round < round) return false;
  return true;
}

export function cellsForTask(task) {
  return allCells().filter((c) => c.task === task);
}

function cellParts(cellId) {
  return cellId.split("/");
}

function matchesExclude(cellId, excludePattern) {
  const cell = cellParts(cellId);
  const pattern = cellParts(excludePattern);
  if (pattern.length !== cell.length) return false;
  for (let i = 0; i < pattern.length; i += 1) {
    if (pattern[i] === "*") continue;
    if (pattern[i] !== cell[i]) return false;
  }
  return true;
}

export function isCellExcluded(cellId, excludes) {
  return (excludes || []).some((pattern) => matchesExclude(cellId, pattern));
}

// SCHEMA.md 2.2: cell_weights is optional; omitted means equal over the task's
// cells. When a non-empty map is present, cells absent from the map carry
// weight 0 (otherwise a strategy could not restrict itself to XL cells).
// This reading is stated explicitly in the genesis review because the schema
// does not spell it out; see research/GENESIS_APPENDIX.md finding S-05.
export function cellWeightMap(strategy, task) {
  const hasWeights = strategy.cell_weights && Object.keys(strategy.cell_weights).length > 0;
  const cells = cellsForTask(task).filter((c) => !isCellExcluded(c.cell, strategy.cell_excludes));
  const weights = cells.map((c) => (hasWeights ? Number(strategy.cell_weights[c.cell] || 0) : 1));
  return { cells: cells.map((c) => c.cell), weights };
}

export function deriveRoundPlan({ library, config, round }) {
  if (!Number.isInteger(round) || round < 1) throw new Error("round must be a positive integer");
  const tasks = {};
  const warnings = { coverage: [], capacity: [], cell_round_caps: [], allocation: [] };
  const roundOverrides = library.round_overrides ? library.round_overrides[String(round)] : undefined;
  const strategyPoolRows = {};
  const perRoundCellMin = config.coverage.per_round_cell_min;
  const fillRatio = config.budgets.max_plan_capacity_fill_ratio;
  const roundsTotal = config.rounds.total;

  for (const task of TASKS) {
    const count = config.rounds.counts_per_task[task];
    if (!Number.isInteger(count) || count < 0) throw new Error("missing counts_per_task for " + task);
    const active = library.strategies.filter(
      (s) => isStrategyActive(s, round) && strategyShare(s, task, roundOverrides) > 0,
    );
    if (active.length === 0) throw new Error("no active strategy covers task " + task + " at round " + round);

    const shares = active.map((s) => strategyShare(s, task, roundOverrides));
    const strategyRows = splitCounts(count, shares);
    const strategy_rows = {};
    const cell_rows = {};
    const cellSources = {};

    active.forEach((strategy, idx) => {
      const rows = strategyRows[idx];
      strategy_rows[strategy.strategy_id] = rows;
      strategyPoolRows[strategy.strategy_id] = (strategyPoolRows[strategy.strategy_id] || 0) + rows;
      if (rows === 0) return;
      const { cells, weights } = cellWeightMap(strategy, task);
      if (cells.length === 0) throw new Error("strategy " + strategy.strategy_id + " has no cells for task " + task);
      const weightSum = weights.reduce((a, b) => a + b, 0);
      if (weightSum <= 0) throw new Error("strategy " + strategy.strategy_id + " has zero total cell weight for task " + task);
      const cellAlloc = splitCounts(rows, weights);
      cells.forEach((cell, j) => {
        cell_rows[cell] = (cell_rows[cell] || 0) + cellAlloc[j];
        if (!cellSources[cell]) cellSources[cell] = [];
        if (cellAlloc[j] > 0) cellSources[cell].push({ strategy_id: strategy.strategy_id, rows: cellAlloc[j] });
      });
    });

    // Coverage floor: every required task cell gets >= per_round_cell_min rows.
    const allTaskCells = cellsForTask(task).map((c) => c.cell);
    const emptyCells = allTaskCells.filter((c) => (cell_rows[c] || 0) === 0);
    if (emptyCells.length > 0) warnings.coverage.push({ task, reason: "empty_cells", cells: emptyCells });
    for (const cell of allTaskCells) {
      const got = cell_rows[cell] || 0;
      if (got > 0 && got < perRoundCellMin) {
        warnings.coverage.push({ task, cell, rows: got, per_round_cell_min: perRoundCellMin, reason: "below_per_round_cell_min" });
      }
    }

    // Closed-form capacity guard (SCHEMA.md 2.1 item 4 + section 2.3).
    for (const cell of allTaskCells) {
      const cap = CLOSED_FORM_CELL_CAPACITY[cell];
      if (cap === undefined) continue;
      const perRoundGuard = (cap / roundsTotal) * fillRatio;
      const requested = cell_rows[cell] || 0;
      const record = {
        cell,
        closed_form_capacity: cap,
        per_round_guard: round4(perRoundGuard),
        requested_round_rows: requested,
        total_projection: requested * roundsTotal,
        ok: requested <= perRoundGuard,
      };
      if (!record.ok) warnings.capacity.push({ ...record, reason: "exceeds_capacity_guard" });
      else warnings.capacity.push(record);
    }

    const cellTotal = Object.values(cell_rows).reduce((a, b) => a + b, 0);
    if (cellTotal !== count) warnings.allocation.push({ task, expected: count, allocated: cellTotal });

    tasks[task] = { count, strategy_rows, cell_rows, cell_sources: cellSources };
  }

  // Adjudicated per-round cell caps (config.coverage.cell_round_caps; see the Lead
  // adjudication C-10 in research/CONTRACT_RESOLUTION_ROUND1.md: AX1/S/a-a must
  // receive <= 10 planned rows/round and recovery rounds may not add a-a rows).
  // Checked on the whole-round aggregate; cells are task-scoped so absent tasks contribute 0.
  const roundCaps = config.coverage.cell_round_caps || {};
  for (const [cell, cap] of Object.entries(roundCaps)) {
    const requested = Object.values(tasks).reduce((acc, taskPlan) => acc + (taskPlan.cell_rows[cell] || 0), 0);
    warnings.cell_round_caps.push({
      cell,
      adjudicated_round_cap: cap,
      requested_round_rows: requested,
      eight_round_projection: requested * roundsTotal,
      ok: requested <= cap,
      recovery_excluded: (config.coverage.recovery_rounds_cell_excludes || []).includes(cell),
    });
  }

  const plan = {
    algorithm: PLAN_ALGORITHM_ID,
    round,
    tasks,
    strategy_pool_rows: strategyPoolRows,
    warnings,
  };
  plan.checks = planChecks(plan, config);
  return plan;
}

function round4(value) {
  return Math.round(value * 1e4) / 1e4;
}

export function planChecks(plan, config) {
  const totalTaskRows = TASKS.reduce((a, t) => a + (plan.tasks[t] ? plan.tasks[t].count : 0), 0);
  const poolRows = TASKS.reduce((a, t) => a + (plan.tasks[t] ? plan.tasks[t].count : 0), 0);
  const cell_rows = Object.values(plan.tasks).reduce(
    (acc, task) => {
      for (const [cell, rows] of Object.entries(task.cell_rows)) acc[cell] = rows;
      return acc;
    },
    {},
  );
  return {
    per_round_pool_rows: poolRows,
    expected_per_round_pool_rows: config.rounds.accepted_per_round,
    rounds_total: config.rounds.total,
    projected_pool_rows: poolRows * config.rounds.total,
    expected_final_pool_rows: config.rounds.accepted_per_round * config.rounds.total,
    total_task_rows: totalTaskRows,
    per_task_counts_match: TASKS.every((t) => plan.tasks[t] && plan.tasks[t].count === config.rounds.counts_per_task[t] && Object.values(plan.tasks[t].cell_rows).reduce((a, b) => a + b, 0) === config.rounds.counts_per_task[t]),
    coverage_warnings: plan.warnings.coverage.length,
    capacity_violations: plan.warnings.capacity.filter((w) => w.ok === false).length,
    round_cap_violations: plan.warnings.cell_round_caps.filter((w) => w.ok === false).length,
    allocation_warnings: plan.warnings.allocation.length,
    cell_round_caps: plan.warnings.cell_round_caps,
    cell_rows,
  };
}

// Per-strategy realized allocation, derived from the aggregated cell_rows'
// provenance (cell_sources). Used by the card builder so each card can show
// exactly what the round-1 plan asks that strategy to contribute.
export function strategyCellRows(plan) {
  const out = {};
  for (const task of TASKS) {
    const taskPlan = plan.tasks[task];
    for (const [cell, sources] of Object.entries(taskPlan.cell_sources)) {
      for (const source of sources) {
        if (!out[source.strategy_id]) out[source.strategy_id] = { task_rows: {}, cell_rows: {} };
        const record = out[source.strategy_id];
        record.task_rows[task] = (record.task_rows[task] || 0) + source.rows;
        const key = task + "::" + cell;
        record.cell_rows[key] = (record.cell_rows[key] || 0) + source.rows;
      }
    }
  }
  return out;
}

export function canonicalPlanJson(plan) {
  // Deterministic serialization of the FULL plan object, including warning
  // bookkeeping. Informational: two independent implementations are unlikely to
  // agree on warning record shapes, so pipeline-vs-reviewer comparisons should
  // use the plan identity hash below.
  return JSON.stringify(plan);
}

// Plan identity: exactly the round and its allocation content (task counts,
// strategy rows per task, cell rows per task). FROZEN HASH RECIPE (Lead decision,
// 2026-12-12): plan_identity_sha256 = sha256Hex(canonicalJson(planIdentity(plan)))
// where canonicalJson is src/util.mjs canonicalJson (compact JSON, object keys
// sorted lexicographically at every level, arrays in order, no whitespace).
// Warning bookkeeping, implementation labels and derivation metadata are
// deliberately excluded. The pipeline's src/gen/plan.mjs must produce the same
// value for the same library/config/round.
export function planIdentity(plan) {
  const tasks = {};
  for (const task of TASKS) {
    const taskPlan = plan.tasks[task];
    tasks[task] = { count: taskPlan.count, strategy_rows: taskPlan.strategy_rows, cell_rows: taskPlan.cell_rows };
  }
  // Minimal agreement surface: round + counts + strategy rows + cell rows.
  // Algorithm labels and warning bookkeeping are implementation metadata and
  // are deliberately excluded so two independent implementations can compare.
  return { round: plan.round, tasks };
}

export function canonicalPlanIdentityJson(plan) {
  // Frozen recipe: sorted-key compact JSON (src/util.mjs canonicalJson), not
  // insertion-order JSON.stringify. Verified to agree with the pipeline identity
  // object's sorted-canonical hash for round-1 library_version 1.
  return canonicalJson(planIdentity(plan));
}

export function projectionMetrics(plan, config) {
  const tasks = plan.tasks;
  const poolRows = TASKS.reduce((a, t) => a + tasks[t].count, 0);
  const perTask = {};
  for (const task of TASKS) {
    const byBand = {};
    for (const [cell, rows] of Object.entries(tasks[task].cell_rows)) {
      const parts = cell.split("/");
      const band = parts[1];
      byBand[band] = (byBand[band] || 0) + rows;
    }
    perTask[task] = byBand;
  }
  const relationRows = {};
  for (const [cell, rows] of Object.entries(tasks.CONCAT.cell_rows)) {
    const parts = cell.split("/");
    relationRows[parts[2]] = (relationRows[parts[2]] || 0) + rows;
  }
  const atomicAx1Rows = (tasks.AX1.cell_rows["AX1/S/a-a"] || 0) + (tasks.AX1.cell_rows["AX1/S/a-c"] || 0);
  const compoundAx1Rows = (tasks.AX1.cell_rows["AX1/S/c-a"] || 0) + (tasks.AX1.cell_rows["AX1/S/c-c"] || 0)
    + (tasks.AX1.cell_rows["AX1/M/c-a"] || 0) + (tasks.AX1.cell_rows["AX1/M/c-c"] || 0)
    + (tasks.AX1.cell_rows["AX1/L/c-a"] || 0) + (tasks.AX1.cell_rows["AX1/L/c-c"] || 0)
    + (tasks.AX1.cell_rows["AX1/XL/c-a"] || 0) + (tasks.AX1.cell_rows["AX1/XL/c-c"] || 0);
  const bandRows = {};
  for (const task of TASKS) for (const [band, rows] of Object.entries(perTask[task])) bandRows[band] = (bandRows[band] || 0) + rows;
  return {
    per_round_pool_rows: poolRows,
    band_rows: bandRows,
    band_share: Object.fromEntries(Object.entries(bandRows).map(([b, r]) => [b, round4(r / poolRows)])),
    per_task_band_share: Object.fromEntries(TASKS.map((task) => [task, Object.fromEntries(Object.entries(perTask[task]).map(([b, r]) => [b, round4(r / tasks[task].count)]) )])),
    concat_relation_rows: relationRows,
    concat_relation_share: Object.fromEntries(Object.entries(relationRows).map(([rel, r]) => [rel, round4(r / tasks.CONCAT.count)])),
    ax1_atomic_rows: atomicAx1Rows,
    ax1_atomic_share: round4(atomicAx1Rows / tasks.AX1.count),
    ax1_compound_rows: compoundAx1Rows,
    strategy_pool_share: Object.fromEntries(Object.entries(plan.strategy_pool_rows).map(([id, r]) => [id, round4(r / poolRows)])),
    ax1_a_a_capacity_projection: {
      capacity: CLOSED_FORM_CELL_CAPACITY["AX1/S/a-a"],
      adjudicated_round_cap: config && config.coverage.cell_round_caps ? config.coverage.cell_round_caps["AX1/S/a-a"] : null,
      per_round_rows: tasks.AX1.cell_rows["AX1/S/a-a"] || 0,
      eight_round_rows: (tasks.AX1.cell_rows["AX1/S/a-a"] || 0) * 8,
      fill_of_capacity: round4(((tasks.AX1.cell_rows["AX1/S/a-a"] || 0) * 8) / CLOSED_FORM_CELL_CAPACITY["AX1/S/a-a"]),
    },
  };
}
