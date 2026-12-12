// src/pipeline/acceptance.mjs -- deterministic cell/strategy quota acceptance planning.
// Shared by run-round (preview) and accept (authoritative). Owned by Lead.

// Length-stratified selection inside a (cell,strategy) quota. Candidate rows are
// generated grouped by bucket (length), so taking the first N ids clips the tail
// lengths (e.g. CONCAT/L len16 disappeared from the accepted pool). Allocate the
// quota across lengths proportionally to candidate availability with deterministic
// largest remainder, then take ids in ascending order inside each length group.
function pickLengthStratified(list, take) {
  if (take <= 0) return [];
  if (take >= list.length) return list.slice(0, take);
  const groups = new Map();
  for (const row of list) {
    const len = row.features.len_x;
    if (!groups.has(len)) groups.set(len, []);
    groups.get(len).push(row);
  }
  const lens = [...groups.keys()].sort((a, b) => a - b);
  for (const len of lens) groups.get(len).sort((a, b) => a.id.localeCompare(b.id));
  const total = list.length;
  const exact = lens.map((len) => (take * groups.get(len).length) / total);
  const alloc = exact.map(Math.floor);
  let assigned = alloc.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || lens[a.i] - lens[b.i]);
  let cursor = 0;
  while (assigned < take) {
    alloc[order[cursor % order.length].i] += 1;
    assigned += 1;
    cursor += 1;
  }
  const out = [];
  for (let i = 0; i < lens.length; i++) out.push(...groups.get(lens[i]).slice(0, alloc[i]));
  return out;
}

export function projectAcceptance(passedRows, plan, config, filters) {
  const f = filters || {};
  const rejectIds = new Set(f.reject_ids || []);
  const rejectCells = new Set(f.reject_cells || []);
  const rejectStrategies = new Set(f.reject_strategy_ids || []);
  const eligible = passedRows.filter((row) =>
    !rejectIds.has(row.id) &&
    !rejectCells.has(row.cell) &&
    !rejectStrategies.has(row.strategy_id));

  const targetPerTask = {};
  for (const [task, taskPlan] of Object.entries(plan.tasks)) targetPerTask[task] = taskPlan.count;
  const target = Object.values(targetPerTask).reduce((a, b) => a + b, 0);

  // Build quota map. Prefer per (cell,strategy) quotas from plan.strategy_cell_rows so
  // the accepted pool reproduces the planned strategy attribution exactly; fall back to
  // per-cell quotas when the plan does not carry strategy-cell detail.
  const quota = new Map(); // key -> {cell, strategy, planned}
  for (const [task, taskPlan] of Object.entries(plan.tasks)) {
    const scr = taskPlan.strategy_cell_rows;
    if (scr && typeof scr === "object") {
      for (const sid of Object.keys(scr).sort()) {
        for (const cell of Object.keys(scr[sid]).sort()) {
          const n = scr[sid][cell] || 0;
          if (n <= 0) continue;
          quota.set(cell + "|" + sid, { cell, strategy: sid, planned: n, task });
        }
      }
    } else {
      for (const [cell, n] of Object.entries(taskPlan.cell_rows || {})) {
        quota.set(cell + "|*", { cell, strategy: null, planned: n, task });
      }
    }
  }

  const byKey = new Map();
  const keyOf = (row, useStrategy) => (useStrategy ? row.cell + "|" + row.strategy_id : row.cell + "|*");
  const useStrategy = [...quota.values()].some((q) => q.strategy !== null);
  for (const row of eligible) {
    const key = keyOf(row, useStrategy);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(row);
  }
  for (const list of byKey.values()) list.sort((a, b) => a.id.localeCompare(b.id));

  const accepted = [];
  const used = new Set();
  const cellFill = {};
  const strategyFill = {};
  let quotaShortfall = 0;
  for (const key of [...quota.keys()].sort()) {
    const q = quota.get(key);
    const list = byKey.get(key) || [];
    const take = Math.min(q.planned, list.length);
    const selected = pickLengthStratified(list, take);
    quotaShortfall += q.planned - take;
    const cf = cellFill[q.cell] || (cellFill[q.cell] = { planned: 0, accepted: 0 });
    cf.planned += q.planned;
    cf.accepted += take;
    if (q.strategy) {
      const sf = strategyFill[q.strategy] || (strategyFill[q.strategy] = { planned: 0, accepted: 0 });
      sf.planned += q.planned;
      sf.accepted += take;
    }
    for (const row of selected) { accepted.push(row); used.add(row.id); }
  }
  for (const cf of Object.values(cellFill)) cf.shortfall = cf.planned - cf.accepted;
  for (const sf of Object.values(strategyFill)) sf.shortfall = sf.planned - sf.accepted;

  // Fill any deficit from remaining eligible rows in deterministic id order (recorded deviation).
  const remaining = eligible.filter((r) => !used.has(r.id)).sort((a, b) => a.id.localeCompare(b.id));
  for (const row of remaining) {
    if (accepted.length >= target) break;
    accepted.push(row);
    used.add(row.id);
  }
  accepted.sort((a, b) => a.id.localeCompare(b.id));

  const taskFill = {};
  for (const [task, planned] of Object.entries(targetPerTask)) {
    const got = accepted.filter((r) => r.task === task).length;
    taskFill[task] = { planned, accepted: got, shortfall: planned - got };
  }
  const strategyAccepted = {};
  for (const row of accepted) strategyAccepted[row.strategy_id] = (strategyAccepted[row.strategy_id] || 0) + 1;
  return {
    rows: accepted,
    target,
    quota_shortfall: quotaShortfall,
    cell_fill: cellFill,
    strategy_fill: strategyFill,
    strategy_accepted: strategyAccepted,
    task_fill: taskFill,
    rejected_by_filters: passedRows.length - eligible.length,
    eligible: eligible.length,
    deficit: Math.max(0, target - accepted.length),
  };
}
