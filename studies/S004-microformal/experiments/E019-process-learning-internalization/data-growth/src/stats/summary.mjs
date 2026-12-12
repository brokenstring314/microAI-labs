// src/stats/summary.mjs -- distribution summaries, deltas and bounded sampling.
// Owned by Lead; consumed by packet builder, audit reports and round reports.

import { deriveRng } from "../rng.mjs";
import { TASKS } from "../protocol.mjs";
import { roundTo, summarizeNumbers } from "../util.mjs";

function increment(map, key) {
  map[key] = (map[key] || 0) + 1;
}

export function countBy(rows, keyFn) {
  const out = {};
  for (const row of rows) increment(out, keyFn(row));
  const total = rows.length;
  const shares = {};
  for (const [k, v] of Object.entries(out)) shares[k] = roundTo(v / total, 6);
  return { counts: out, shares, total };
}

export function distributionSummary(rows) {
  const byTask = countBy(rows, (r) => r.task);
  const byCell = countBy(rows, (r) => r.cell || "unknown");
  const byBand = countBy(rows, (r) => (r.features ? r.features.band_x : "unknown"));
  const byClass = countBy(rows, (r) => r.task + "." + (r.features ? r.features.content_class_x : "unknown"));
  const byLength = countBy(rows, (r) => r.task + ".x" + (r.features ? r.features.len_x : "?"));
  const byStrategy = countBy(rows, (r) => r.strategy_id || "unknown");
  const byRelation = countBy(rows.filter((r) => r.task === "CONCAT"), (r) => (r.features ? r.features.relation_class : "unknown"));
  const byExposure = {};
  for (const row of rows) for (const tag of row.features ? row.features.exposures || [] : []) increment(byExposure, tag);
  const byStructure = countBy(rows.filter((r) => r.features && r.features.structure_class !== "-"), (r) => r.features.structure_class);
  const lengths = rows.map((r) => r.features.len_x);
  const outLengths = rows.map((r) => r.features.len_out);
  const targetLength = summarizeNumbers(outLengths);
  const operandLength = summarizeNumbers(lengths);
  return {
    rows: rows.length,
    by_task: byTask,
    by_cell: byCell,
    by_band: byBand,
    by_class: byClass,
    by_length_value: byLength,
    by_strategy: byStrategy,
    by_relation: byRelation,
    by_structure: byStructure,
    exposure_tag_counts: byExposure,
    operand_length: operandLength,
    target_length: targetLength,
    distinct_content: countDistinctContent(rows),
  };
}

export function countDistinctContent(rows) {
  const content = new Map();
  for (const row of rows) {
    const layout = row.observation.layout;
    const toks = row.observation.tokens;
    const x = toks.slice(layout.x_start, layout.x_start + layout.x_len).join("");
    const y = row.features.len_y > 0 ? toks.slice(layout.y_start, layout.y_start + layout.y_len).join("") : "";
    const key = row.task + "|" + x + "|" + y;
    content.set(key, (content.get(key) || 0) + 1);
  }
  let maxReuse = 0;
  let maxKey = null;
  for (const [k, v] of content) if (v > maxReuse) { maxReuse = v; maxKey = k; }
  return { distinct: content.size, max_reuse: maxReuse, max_reuse_key: maxKey };
}

export function deltaSummary(previousRows, newRows) {
  const prev = distributionSummary(previousRows);
  const next = distributionSummary(newRows);
  function shareDelta(a, b) {
    const out = {};
    const keys = new Set([...Object.keys(a.shares), ...Object.keys(b.shares)]);
    for (const k of [...keys].sort()) out[k] = roundTo((b.shares[k] || 0) - (a.shares[k] || 0), 6);
    return out;
  }
  return {
    previous_rows: previousRows.length,
    new_rows: newRows.length,
    cell_share_change: shareDelta(prev.by_cell, next.by_cell),
    class_share_change: shareDelta(prev.by_class, next.by_class),
    band_share_change: shareDelta(prev.by_band, next.by_band),
    strategy_share: next.by_strategy.shares,
  };
}

export function coverageAgainstPlan(poolRows, plan, config) {
  const cells = distributionSummary(poolRows).by_cell.counts;
  const perRound = Object.values(plan.tasks || {}).reduce((acc, t) => {
    for (const [cell, n] of Object.entries(t.cell_rows || {})) increment(acc, cell);
    return acc;
  }, {});
  const perRoundExpected = {};
  for (const [cell, n] of Object.entries(perRound)) perRoundExpected[cell] = n;
  const allCells = Object.keys(perRoundExpected).sort();
  const out = {};
  for (const cell of allCells) {
    out[cell] = {
      expected_this_round: perRoundExpected[cell],
      actual_pool: cells[cell] || 0,
      floor_per_round: config.coverage.per_round_cell_min,
      floor_final: config.coverage.final_cell_min,
      missing_final_floor: (cells[cell] || 0) < config.coverage.final_cell_min,
    };
  }
  return out;
}

function stratumKey(row) {
  return row.task + "|" + (row.cell || "?") + "|" + (row.strategy_id || "?");
}

export function stratifiedSample(rows, { maxRows, salt, baseSeed }) {
  const rng = deriveRng(baseSeed, "review-sample", salt || "default");
  const groups = new Map();
  for (const row of rows) {
    const key = stratumKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const keys = [...groups.keys()].sort();
  for (const key of keys) groups.get(key).sort((a, b) => a.id.localeCompare(b.id));
  // Round-robin across sorted strata for deterministic spread.
  const picked = [];
  let cursor = 0;
  while (picked.length < maxRows) {
    let added = false;
    for (const key of keys) {
      if (picked.length >= maxRows) break;
      const arr = groups.get(key);
      if (arr.length === 0) continue;
      picked.push(arr[cursor % arr.length]);
      added = true;
    }
    if (!added) break;
    cursor += 1;
  }
  return picked.map((row) => ({
    id: row.id, task: row.task, cell: row.cell, strategy_id: row.strategy_id,
    observation: row.observation.tokens, target: row.teacher.tokens,
    features: {
      len_x: row.features.len_x, len_y: row.features.len_y, len_out: row.features.len_out,
      band_x: row.features.band_x, band_y: row.features.band_y,
      content_class_x: row.features.content_class_x, content_class_y: row.features.content_class_y,
      structure_class: row.features.structure_class, relation_class: row.features.relation_class,
      exposures: row.features.exposures,
    },
    why_sampled: "stratum " + stratumKey(row),
  }));
}


export function anomalyRows(rows, { limit }) {
  if (rows.length === 0 || limit <= 0) return [];
  const picked = [];
  const used = new Set();
  function take(row, why) {
    if (!row || used.has(row.id) || picked.length >= limit) return;
    used.add(row.id);
    picked.push({ id: row.id, why, task: row.task, cell: row.cell, len_x: row.features.len_x, len_y: row.features.len_y, len_out: row.features.len_out });
  }
  const byLen = [...rows].sort((a, b) => b.features.len_out - a.features.len_out);
  take(byLen[0], "longest target");
  take(byLen[byLen.length - 1], "shortest target");
  const reuse = contentReuseRows(rows);
  for (const r of reuse.slice(0, 5)) take(r.row, "high content reuse (" + r.count + ")");
  const boundary = rows.filter((r) => r.features.len_x === 5 || r.features.len_x === 6 || r.features.len_x === 10 || r.features.len_x === 11 || r.features.len_x === 16 || r.features.len_x === 17);
  for (const r of boundary.slice(0, 6)) take(r, "boundary length");
  const ax1Atomic = rows.filter((r) => r.task === "AX1" && r.features.len_x === 1);
  take(ax1Atomic[0], "AX1 atomic X");
  const concatEqual = rows.filter((r) => r.task === "CONCAT" && r.features.relation_class === "equal");
  take(concatEqual[0], "CONCAT equal relation");
  const scarcity = rows.filter((r) => (r.features.exposures || []).some((t) => t.startsWith("content.x:uniform")));
  take(scarcity[0], "uniform content");
  return picked;
}

export function contentReuseRows(rows, topN) {
  const map = new Map();
  for (const row of rows) {
    const layout = row.observation.layout;
    const toks = row.observation.tokens;
    const x = toks.slice(layout.x_start, layout.x_start + layout.x_len).join("");
    const y = row.features.len_y > 0 ? toks.slice(layout.y_start, layout.y_start + layout.y_len).join("") : "";
    const key = row.task + "|" + x + "|" + y;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return [...map.entries()]
    .map(([key, list]) => ({ key, count: list.length, row: list[0] }))
    .filter((e) => e.count > 1)
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, topN || 10);
}
