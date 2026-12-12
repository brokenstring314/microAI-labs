// src/pipeline/build-packet.mjs -- builds the bounded AI review packet for a round.
// Owned by Lead. Packet schema: research/REVIEW_INTERFACE.md section 2.

import fs from "node:fs";
import path from "node:path";
import {
  loadConfig, loadLibrary, loadState, paths, roundPaths, readPoolRows, readCandidateRows,
  writeAtomicJson, rowKeyOfRow, contentKeyOfRow,
} from "./lib.mjs";
import { TASKS, LENGTH_BANDS } from "../protocol.mjs";
import {
  distributionSummary, deltaSummary, countBy, stratifiedSample, anomalyRows,
  contentReuseRows, coverageAgainstPlan,
} from "../stats/summary.mjs";
import { readJson, utcNow, roundTo, sha256Hex } from "../util.mjs";

export function addressFixityStats(rows) {
  const out = {};
  for (const task of ["AX1", "CONCAT"]) {
    const taskRows = rows.filter((r) => r.task === task);
    if (taskRows.length === 0) continue;
    const roles = task === "AX1" ? ["x1", "x2", "y"] : ["x_first", "x_last", "y"];
    for (const role of roles) {
      const map = {};
      for (const row of taskRows) {
        const layout = row.observation.layout;
        const start = role === "y" ? layout.y_start : layout.x_start;
        const len = role === "y" ? layout.y_len : layout.x_len;
        increment(map, String(start) + ":" + String(len));
      }
      const keys = Object.keys(map);
      const values = keys.map((k) => map[k]).sort((a, b) => b - a);
      out[task + "." + role] = {
        rows: taskRows.length,
        distinct_address_pairs: keys.length,
        modal_share: roundTo(values[0] / taskRows.length, 6),
        note: "address pair is (start,len); low distinct count or high modal share means fixed-address shortcuts are cheap",
      };
    }
  }
  return out;
}

function increment(map, key) { map[key] = (map[key] || 0) + 1; }

// Metric dictionary helpers (research/METRIC_DICTIONARY.md). All verified
// computations on materialised rows; never learning-value claims.
const SEQUENCE_BOUNDARY = { S: [1, 2, 4, 5], M: [6, 7, 9, 10], L: [11, 12, 15, 16], XL: [17, 18, 23, 24] };
const FORMULA_BOUNDARY_NODES = { S: [1, 2, 3], M: [4, 5], L: [6, 7, 8], XL: [9, 10, 11, 12] };
const NODE_BOUNDARY = { S: [1, 2, 3], M: [4, 5], L: [6, 7, 8], XL: [9, 10, 11, 12] };

export function boundaryLengthsFor(task, band) {
  if (task === "AX1") {
    const nodes = FORMULA_BOUNDARY_NODES[band];
    return nodes.map((n) => 2 * n - 1);
  }
  return SEQUENCE_BOUNDARY[band];
}

// Edge-only contrast set (resolution C-07 amendment): the 4-value boundary sets cover
// most lengths in S/M bands, so pool.boundary_row_share is not discriminative on its own.
// Edge share uses only {band.min, band.max} (formula: min/max node counts mapped to tokens).
export function edgeLengthsFor(task, band) {
  if (task === "AX1") {
    const nodes = FORMULA_BOUNDARY_NODES[band];
    return [2 * nodes[0] - 1, 2 * nodes[nodes.length - 1] - 1];
  }
  const seq = SEQUENCE_BOUNDARY[band];
  return [seq[0], seq[seq.length - 1]];
}

export function computePacketMetrics(rows) {
  const metrics = {};
  const byBand = countBy(rows, (r) => r.features.band_x);
  metrics["pool.length_band_share"] = byBand.shares;
  let boundaryRows = 0;
  let edgeRows = 0;
  let nearEdgeRows = 0;
  const lenCounts = {};
  for (const row of rows) {
    const band = row.features.band_x;
    if (boundaryLengthsFor(row.task, band).includes(row.features.len_x)) boundaryRows += 1;
    const edges = edgeLengthsFor(row.task, band);
    if (edges.includes(row.features.len_x)) edgeRows += 1;
    else if (edges.some((e) => Math.abs(e - row.features.len_x) === 1)) nearEdgeRows += 1;
    increment(lenCounts, row.task + "." + row.features.len_x);
  }
  metrics["pool.boundary_row_share"] = rows.length ? roundTo(boundaryRows / rows.length, 6) : 0;
  metrics["pool.length_edge_row_share"] = rows.length ? roundTo(edgeRows / rows.length, 6) : 0;
  metrics["pool.near_edge_row_share"] = rows.length ? roundTo(nearEdgeRows / rows.length, 6) : 0;
  metrics["pool.length_value_counts"] = lenCounts;
  metrics["pool.length_value_min"] = lengthValueMin(rows);
  const relationRows = rows.filter((r) => r.task === "CONCAT");
  const mixed = relationRows.filter((r) => r.features.relation_class === "mixed_overlap").length;
  metrics["pool.mixed_overlap_rows"] = mixed;
  const ax1Rows = rows.filter((r) => r.task === "AX1");
  const ax1Atomic = ax1Rows.filter((r) => r.features.len_x === 1).length;
  metrics["pool.ax1.x_atomic_rows"] = ax1Atomic;
  metrics["pool.ax1.x_atomic_share"] = ax1Rows.length ? roundTo(ax1Atomic / ax1Rows.length, 6) : 0;
  metrics["pool.scarcity_rows"] = rows.filter((r) => r.strategy_id === "DG-S05").length;
  metrics["pool.strategy_rows"] = countBy(rows, (r) => r.strategy_id).counts;
  const strategyBand = {};
  for (const row of rows) {
    const sid = row.strategy_id;
    strategyBand[sid] = strategyBand[sid] || {};
    increment(strategyBand[sid], row.features.band_x);
  }
  const strategyBandShare = {};
  for (const [sid, bands] of Object.entries(strategyBand)) {
    const total = Object.values(bands).reduce((a, b) => a + b, 0);
    strategyBandShare[sid] = {};
    for (const [band, n] of Object.entries(bands)) strategyBandShare[sid][band] = roundTo(n / total, 6);
  }
  metrics["pool.strategy_band_share"] = strategyBandShare;
  metrics["pool.content_reuse_concentration"] = contentReuseConcentration(rows);
  return metrics;
}

function lengthValueMin(rows) {
  const byTask = {};
  for (const task of ["COPY", "REPEAT", "CONCAT", "AX1"]) {
    const taskRows = rows.filter((r) => r.task === task);
    if (taskRows.length === 0) { byTask[task] = null; continue; }
    const allowed = task === "AX1" ? [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23] : Array.from({ length: 24 }, (_, i) => i + 1);
    const counts = {};
    for (const row of taskRows) increment(counts, row.features.len_x);
    const mins = allowed.filter((len) => len > 1).map((len) => counts[len] || 0);
    byTask[task] = mins.length ? Math.min(...mins) : null;
  }
  const vals = Object.values(byTask).filter((v) => v !== null);
  return { by_task: byTask, min: vals.length ? Math.min(...vals) : null };
}

function contentReuseConcentration(rows) {
  const perTask = {};
  for (const task of ["COPY", "REPEAT", "CONCAT", "AX1"]) {
    const taskRows = rows.filter((r) => r.task === task);
    const map = new Map();
    for (const row of taskRows) {
      const layout = row.observation.layout;
      const toks = row.observation.tokens;
      const x = toks.slice(layout.x_start, layout.x_start + layout.x_len).join("");
      const y = row.features.len_y > 0 ? toks.slice(layout.y_start, layout.y_start + layout.y_len).join("") : "";
      const key = x + "|" + y;
      map.set(key, (map.get(key) || 0) + 1);
    }
    let max = 0;
    let maxKey = null;
    for (const [k, v] of map) if (v > max) { max = v; maxKey = k; }
    perTask[task] = taskRows.length ? { max_reuse: max, max_key: maxKey, distinct_contents: map.size } : null;
  }
  return perTask;
}

async function tryBaselines(rows) {
  try {
    const mod = await import("../eval/baselines.mjs");
    if (typeof mod.evaluateBaselines === "function") {
      const result = mod.evaluateBaselines(rows);
      return { available: true, metrics: result };
    }
    return { available: false, reason: "evaluateBaselines export missing" };
  } catch (err) {
    return { available: false, reason: String(err && err.message ? err.message : err) };
  }
}

function splitIsolation(expectedTrainRows, devRows, diagRows) {
  if (!devRows.length && !diagRows.length) {
    return {
      dev_collisions: null, diag_collisions: null,
      note: "dev/diag panels not materialized yet at packet time; final audit enforces them",
    };
  }
  const trainKeys = new Set(expectedTrainRows.map(rowKeyOfRow));
  const trainContent = new Set(expectedTrainRows.map(contentKeyOfRow));
  const devColl = devRows.filter((r) => trainKeys.has(rowKeyOfRow(r)) || trainContent.has(contentKeyOfRow(r))).length;
  const diagColl = diagRows.filter((r) => trainKeys.has(rowKeyOfRow(r)) || trainContent.has(contentKeyOfRow(r))).length;
  return {
    dev_collisions: devColl,
    diag_collisions: diagColl,
    dev_rows: devRows.length,
    diag_rows: diagRows.length,
    note: "exact row_key or canonical content collision counts; sealed test: none exists",
  };
}

function perStrategyAcceptance(candidateRows, acceptedRows) {
  const cand = new Map();
  for (const row of candidateRows) cand.set(row.strategy_id, (cand.get(row.strategy_id) || 0) + 1);
  const acc = new Map();
  for (const row of acceptedRows) acc.set(row.strategy_id, (acc.get(row.strategy_id) || 0) + 1);
  const out = {};
  for (const sid of [...cand.keys()].sort()) {
    const c = cand.get(sid) || 0;
    const a = acc.get(sid) || 0;
    out[sid] = { candidates: c, accepted: a, acceptance_rate: c ? roundTo(a / c, 6) : 0 };
  }
  return out;
}

export function buildPacket({ round, plan, acceptedCandidates, allCandidates, poolRowsBefore, acceptedProjectedRows, devRows, diagRows, auditReport, baselines, decisionContext }) {
  const config = loadConfig();
  const library = loadLibrary();
  const state = loadState();
  const rp = roundPaths(round);
  const projectedPool = [...poolRowsBefore, ...acceptedProjectedRows];

  const distribution = distributionSummary(acceptedProjectedRows);
  const poolDistribution = distributionSummary(projectedPool);
  const candidateDist = distributionSummary(allCandidates);

  const delta = deltaSummary(poolRowsBefore, projectedPool);
  const coverage = coverageAgainstPlan(projectedPool, plan, config);

  const rowKeys = new Map();
  let exactDuplicates = 0;
  for (const row of allCandidates) {
    const key = rowKeyOfRow(row);
    if (rowKeys.has(key)) exactDuplicates += 1;
    rowKeys.set(key, (rowKeys.get(key) || 0) + 1);
  }
  const reuse = contentReuseRows(allCandidates, 10);

  const cellsWithZero = Object.entries(coverage).filter(([, v]) => v.actual_pool < v.floor_per_round).map(([c]) => c);
  const budget = config.review;

  const sample = stratifiedSample(acceptedProjectedRows, {
    maxRows: Math.min(budget.sample_rows, config.budgets.max_ai_review_rows),
    salt: budget.sample_salt,
    baseSeed: config.rng_base_seed,
  });
  const anomalies = anomalyRows(acceptedProjectedRows, { limit: budget.anomaly_rows });

  const strategyObserved = {};
  for (const [sid, entry] of Object.entries(distribution.by_strategy.counts)) strategyObserved[sid] = entry;
  const planStrategyRows = {};
  const plannedCellStrategy = {};
  for (const taskPlan of Object.values(plan.tasks || {})) {
    const scr = taskPlan.strategy_cell_rows;
    if (scr) {
      for (const [sid, cells] of Object.entries(scr)) {
        planStrategyRows[sid] = (planStrategyRows[sid] || 0);
        plannedCellStrategy[sid] = plannedCellStrategy[sid] || {};
        for (const [cell, n] of Object.entries(cells)) {
          planStrategyRows[sid] += n;
          plannedCellStrategy[sid][cell] = (plannedCellStrategy[sid][cell] || 0) + n;
        }
      }
    } else {
      for (const [sid, rows] of Object.entries(taskPlan.strategy_rows || {})) {
        planStrategyRows[sid] = (planStrategyRows[sid] || 0) + rows;
      }
    }
  }
  const candidateStrategyRows = {};
  for (const row of allCandidates) candidateStrategyRows[row.strategy_id] = (candidateStrategyRows[row.strategy_id] || 0) + 1;
  // Over-generation is allocated at the (cell, strategy) level, then arrival/duplicate
  // rejection reshuffles rows across strategies. Fidelity is therefore computed on the
  // PREVIEW-ACCEPTED rows (projected quotas), not on the raw candidate counts, and
  // candidate counts are reported for transparency only.
  const acceptedStrategyRows = {};
  for (const row of acceptedProjectedRows) acceptedStrategyRows[row.strategy_id] = (acceptedStrategyRows[row.strategy_id] || 0) + 1;
  const fidelityDeviations = [];
  for (const sid of Object.keys(planStrategyRows).sort()) {
    const planned = planStrategyRows[sid];
    const accepted = acceptedStrategyRows[sid] || 0;
    if (accepted !== planned) fidelityDeviations.push({ strategy_id: sid, planned, accepted, reason: "accepted_strategy_rows_mismatch" });
  }

  const openQuestions = [];
  if (cellsWithZero.length) openQuestions.push("Cells below per-round coverage floor after projection: " + cellsWithZero.join(", "));
  for (const task of TASKS) {
    const n = distribution.by_task.counts[task] || 0;
    if (n !== config.rounds.counts_per_task[task]) openQuestions.push("Task row count deviation for " + task + ": " + n + " vs " + config.rounds.counts_per_task[task]);
  }
  if (exactDuplicates > 0) openQuestions.push("Candidate exact row_key duplicates: " + exactDuplicates + " (should be 0)");
  const rules = library.strategies.filter((s) => s.status !== "retired");
  for (const s of rules) {
    const obs = distribution.by_strategy.counts[s.strategy_id] || 0;
    if (obs === 0) openQuestions.push("Strategy " + s.strategy_id + " produced zero accepted rows this round (plan/weight conflict?)");
  }
  if (reuse.length > 0 && reuse[0].count > config.audit.max_near_duplicate_pairs) {
    openQuestions.push("High content reuse concentration: " + reuse[0].key + " x" + reuse[0].count);
  }

  const packet = {
    packet_version: 1,
    round,
    generated_utc: utcNow(),
    protocol: config.protocol,
    library_version: library.library_version,
    library_sha256: state.strategy_library_sha256,
    plan_sha256: sha256Hex(JSON.stringify(plan)),
    totals: {
      candidates: allCandidates.length,
      accepted_projected: acceptedProjectedRows.length,
      pool_before: poolRowsBefore.length,
      pool_projected_after: projectedPool.length,
      round_target: config.rounds.accepted_per_round,
    },
    distribution: {
      task_counts: distribution.by_task.counts,
      band_counts: distribution.by_band.counts,
      cell_counts: distribution.by_cell.counts,
      class_counts: distribution.by_class.counts,
      length_value_counts: distribution.by_length_value.counts,
      strategy_rows: distribution.by_strategy.counts,
      relation_counts: distribution.by_relation.counts,
      structure_counts: distribution.by_structure.counts,
      operand_length: distribution.operand_length,
      target_length: distribution.target_length,
      distinct_content: distribution.distinct_content,
    },
    candidate_distribution: {
      task_counts: candidateDist.by_task.counts,
      cell_counts: candidateDist.by_cell.counts,
      strategy_rows: candidateDist.by_strategy.counts,
    },
    coverage_vs_plan: coverage,
    delta_vs_previous_pool: delta,
    uniqueness: {
      exact_duplicates: exactDuplicates,
      content_reuse_top: reuse.map((e) => ({ key: e.key, count: e.count, sample_id: e.row.id })),
    },
    split_isolation: splitIsolation(projectedPool, devRows, diagRows),
    shortcut_baselines: baselines,
    address_fixity: addressFixityStats(acceptedProjectedRows),
    metrics: computePacketMetrics(acceptedProjectedRows),
    per_strategy_acceptance: perStrategyAcceptance(allCandidates, acceptedProjectedRows),
    plan_fidelity: {
      planned_strategy_rows: planStrategyRows,
      candidate_strategy_rows: candidateStrategyRows,
      accepted_strategy_rows: acceptedStrategyRows,
      planned_cell_strategy_rows: plannedCellStrategy,
      deviations: fidelityDeviations,
    },
    anomalies,
    sample,
    previous_rounds: state.pool_manifest_chain.map((e) => ({ round: e.round, rows: e.rows, sha256: e.sha256 })),
    decision_context: decisionContext || null,
    audit_reference: auditReport ? { path: rp.auditJson, summary: auditReport } : null,
    open_questions: openQuestions,
    review_budget: {
      max_sample_rows: config.budgets.max_ai_review_rows,
      max_anomalies: budget.anomaly_rows,
      instruction: "Use aggregate stats + sample + anomalies only. Do not request the full corpus. Label every finding verified_metric or hypothesis. Write review.json + proposals.json + review.md per research/REVIEW_INTERFACE.md.",
    },
    non_claims: [
      "The packet is bounded evidence, not the full corpus.",
      "Shortcut baselines are zero-parameter heuristics, not model capabilities.",
      "AI review cannot establish learning value; training experiments are required.",
    ],
  };
  writeAtomicJson(rp.packetJson, packet);
  return packet;
}
