// src/audit2.mjs -- DG-2 audit: plan fidelity, layout/feature/hash consistency,
// uniqueness, coverage, cross-task sharing, shortcut baselines. Independent
// correctness authority is the Python verifier; this audit is a second,
// different implementation of the same documented rules plus distribution checks.

import {
  ALPHABET, CAPS, I_TOKEN, TASKS, TEMPLATE_STRING, buildObservation, buildTarget,
  canonicalLayoutObject, computeFeatures, formulaClass, isWellFormedFormula, parseCellId, relationClass,
} from "./protocol2.mjs";
import { inputSha256, targetSha256, rowSha256, rowKey } from "../../data-growth/src/util.mjs";
import { anchorFormula, anchorSizeFor, basicFormulaAt, DEEP_FAMILIES } from "./content2.mjs";

function sortObject(obj) {
  const out = {};
  for (const k of Object.keys(obj).sort()) out[k] = obj[k];
  return out;
}

export function auditRows(rows, { plan = null, split = "train", expectedProtocol = "E019-DG-2" } = {}) {
  const errors = [];
  const warnings = [];
  const info = [];
  const cellCounts = {};
  const taskCounts = {};
  const structureCounts = {};
  const bandCounts = {};
  const relationCounts = {};
  const kindCounts = { formula: 0, sequence: 0 };
  const anchorRows = {};
  const formulaRows = {};
  const iOperandRows = {};
  const anyIOperandRows = {};
  const xContentIds = new Map();
  const rowKeys = new Set();
  const rowIds = new Set();
  const duplicateRowKeys = [];
  const duplicateIds = [];
  const duplicateRows = new Set();
  const failuresByReason = {};
  const taskTargetTokens = {};
  const taskMaxToken = {};
  const taskObsCov = {};
  const taskOutcomes = {};
  let templateMismatch = 0;
  let layoutMismatch = 0;
  let featureMismatch = 0;
  let hashMismatch = 0;
  let targetMismatch = 0;
  let cellMismatch = 0;

  function record(reason) { failuresByReason[reason] = (failuresByReason[reason] || 0) + 1; }
  function err(id, reason, detail) { record(reason); if (errors.length < 40) errors.push({ id, reason, detail }); }

  for (const row of rows) {
    const id = row.id;
    if (typeof id !== "string" || id.length === 0) err("missing_id", "");
    else if (rowIds.has(id)) { duplicateIds.push(id); err(id, "duplicate_row_id", ""); } else rowIds.add(id);
    if (row.protocol !== expectedProtocol) err(id, "protocol_mismatch", String(row.protocol));
    if (row.split !== split) err(id, "split_mismatch", row.split);
    if (!TASKS.includes(row.task)) { err(id, "unknown_task", row.task); continue; }
    taskCounts[row.task] = (taskCounts[row.task] || 0) + 1;
    cellCounts[row.cell] = (cellCounts[row.cell] || 0) + 1;

    const obs = row.observation.tokens;
    const teacher = row.teacher.tokens;
    const layout = row.observation.layout;
    if (!Array.isArray(obs) || obs.length === 0) { err(id, "missing_observation", ""); continue; }
    if (!Array.isArray(teacher) || teacher.length < 2 || teacher[teacher.length - 1] !== "<eos>") { err(id, "eos_error", ""); continue; }
    if (obs.length > CAPS.maxObservationByTask[row.task]) err(id, "observation_cap", obs.length + " > " + CAPS.maxObservationByTask[row.task]);
    if (teacher.length > CAPS.maxTargetByTask[row.task]) err(id, "target_cap", teacher.length + " > " + CAPS.maxTargetByTask[row.task]);

    const expectedTemplate = TEMPLATE_STRING[row.task];
    if (row.observation.template !== expectedTemplate) { templateMismatch += 1; err(id, "bad_template", row.observation.template); }
    const expectedTokens = [row.task, ...expectedTemplateTokens(row.task), "SEP", "x"];
    if (obs.slice(0, expectedTokens.length).join("|") !== expectedTokens.join("|")) { layoutMismatch += 1; err(id, "bad_task_marker", obs.slice(0, 6).join("|")); continue; }
    const x = obs.slice(layout.x_start, layout.x_start + layout.x_len);
    const hasY = row.task === "CONCAT" || row.task === "AX1";
    const y = hasY ? obs.slice(layout.y_start, layout.y_start + layout.y_len) : null;
    const expectedLayout = canonicalLayoutObject(row.task, layout.x_len, layout.y_len);
    if (JSON.stringify(layout) !== JSON.stringify(expectedLayout)) { layoutMismatch += 1; err(id, "layout_mismatch", JSON.stringify(layout)); }
    if (!hasY && (layout.y_start !== null || layout.y_len !== null)) err(id, "layout_mismatch", "y fields must be null");
    if (x.length === 0 || (hasY && (!y || y.length === 0))) err(id, "empty_operand", "");
    if (x.length > CAPS.maxOperandTokens || (y && y.length > CAPS.maxOperandTokens)) err(id, "operand_cap_violation", x.length + "/" + (y ? y.length : 0));
    if (row.task === "AX1") {
      if (!isWellFormedFormula(x) || !isWellFormedFormula(y)) err(id, "malformed_ax1_formula", "");
      else if (x.length > CAPS.maxFormulaNodes || y.length > CAPS.maxFormulaNodes) err(id, "formula_cap_violation", "");
    }
    if (x.includes(I_TOKEN) && !["COPY","REPEAT","CONCAT","AX1"].includes(row.task)) err(id, "bad_operand_token", "");
    for (const t of obs) if (!OBSERVATION_VALUES.has(t)) err(id, "bad_operand_token", t);
    for (const t of teacher.slice(0, -1)) if (!TARGET_VALUES.has(t)) err(id, "bad_target_token", t);

    // target recomputation
    const expectedTarget = buildTarget({ task: row.task, xTokens: x, yTokens: y });
    if (expectedTarget.join("|") !== teacher.join("|")) { targetMismatch += 1; err(id, "target_mismatch", ""); }

    // features
    const expectedObs = buildObservation({ task: row.task, xTokens: x, yTokens: y });
    if (expectedObs.join("|") !== obs.join("|")) { layoutMismatch += 1; err(id, "layout_mismatch", "observation tokens do not rebuild"); }
    const feat = computeFeatures({ task: row.task, xTokens: x, yTokens: y });
    feat.row_key = rowKey(row.task, obs, teacher);
    for (const key of ["len_x","len_y","len_out","band_x","band_y","x_kind","y_kind","x_structure","y_structure","content_class_x","content_class_y","structure_class","relation_class","template"]) {
      if (JSON.stringify(row.features[key]) !== JSON.stringify(feat[key])) { featureMismatch += 1; err(id, "feature_mismatch", key); break; }
    }
    const gotExposures = new Set(row.features.exposures);
    const expExposures = new Set(feat.exposures);
    if (gotExposures.size !== expExposures.size || [...expExposures].some((e) => !gotExposures.has(e))) { featureMismatch += 1; err(id, "exposure_mismatch", ""); }
    const expectedCell = row.task === "COPY" || row.task === "REPEAT"
      ? row.task + "/" + feat.band_x
      : row.task + "/" + feat.band_x + "/" + (row.task === "CONCAT" ? feat.relation_class : feat.x_structure);
    if (row.cell !== expectedCell) { cellMismatch += 1; err(id, "cell_mismatch", row.cell + " != " + expectedCell); }
    if (row.features.row_key !== feat.row_key) err(id, "row_key_mismatch", "");
    if (inputSha256(obs) !== row.hashes.input_sha256) { hashMismatch += 1; err(id, "hash_mismatch", "input"); }
    if (targetSha256(teacher) !== row.hashes.target_sha256) { hashMismatch += 1; err(id, "hash_mismatch", "target"); }
    if (rowSha256(row) !== row.hashes.row_sha256) { hashMismatch += 1; err(id, "hash_mismatch", "row"); }
    if (feat.x_kind === "formula") {
      const cid = (feat.x_kind === "formula" ? "fml-" : "seq-") + x.join("");
      if (!row.provenance.content_ids || row.provenance.content_ids.x !== cid) err(id, "content_id_mismatch", "x");
      formulaRows[row.task] = (formulaRows[row.task] || 0) + 1;
      if (row.provenance.content_anchors && row.provenance.content_anchors.x) anchorRows[row.task] = (anchorRows[row.task] || 0) + 1;
      if (row.task === "AX1") structureCounts[feat.x_structure] = (structureCounts[feat.x_structure] || 0) + 1;
    }
    bandCounts[row.task + "." + feat.band_x] = (bandCounts[row.task + "." + feat.band_x] || 0) + 1;
    if (feat.relation_class) relationCounts[feat.relation_class] = (relationCounts[feat.relation_class] || 0) + 1;
    kindCounts[feat.x_kind] = (kindCounts[feat.x_kind] || 0) + 1;
    if (x.includes(I_TOKEN)) iOperandRows[row.task] = (iOperandRows[row.task] || 0) + 1;
    if (x.includes(I_TOKEN) || (yTokensPresent(row) && row.observation.tokens.slice(row.observation.layout.y_start, row.observation.layout.y_start + row.observation.layout.y_len).includes(I_TOKEN))) {
      anyIOperandRows[row.task] = (anyIOperandRows[row.task] || 0) + 1;
    }
    xContentIds.set(row.provenance.content_ids.x, (xContentIds.get(row.provenance.content_ids.x) || 0) + 1);

    if (rowKeys.has(feat.row_key)) { duplicateRowKeys.push(row.id); } else rowKeys.add(feat.row_key);
    const rowHash = row.hashes.row_sha256;
    if (duplicateRows.has(rowHash)) err(id, "exact_duplicate", ""); else duplicateRows.add(rowHash);

    // baselines: unigram and position-copy token accuracy (teacher tokens excl eos)
    for (const tok of teacher.slice(0, -1)) taskTargetTokens[row.task] = (taskTargetTokens[row.task] || new Map()).set(tok, ((taskTargetTokens[row.task] || new Map()).get(tok) || 0) + 1);
  }

  // unigram baselines
  const unigram = {};
  for (const task of TASKS) {
    const counts = taskTargetTokens[task] || new Map();
    let best = 0; let bestTok = null;
    for (const [tok, n] of counts.entries()) if (n > best) { best = n; bestTok = tok; }
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    unigram[task] = { token: bestTok, tokens: total, correctness: total > 0 ? round4(best / total) : 0 };
  }
  // position copy baseline: teacher[i] predicted from observation[i] (over rows)
  const positionCopy = {};
  const positionStats = {};
  for (const row of rows) {
    if (!row.teacher || !row.observation) continue;
    const task = row.task;
    const obs = row.observation.tokens;
    const teacher = row.teacher.tokens;
    let hits = 0; let total = 0;
    for (let i = 0; i < teacher.length - 1; i++) {
      total += 1;
      if (i < obs.length && i > 0 && obs[i] === teacher[i]) hits += 1;
    }
    const st = positionStats[task] || { hits: 0, total: 0 };
    st.hits += hits; st.total += total;
    positionStats[task] = st;
    taskObsCov[task] = Math.max(taskObsCov[task] || 0, obs.length);
  }
  for (const task of TASKS) {
    const st = positionStats[task] || { hits: 0, total: 0 };
    positionCopy[task] = { correctness: st.total > 0 ? round4(st.hits / st.total) : 0, tokens: st.total };
  }

  // plan fidelity
  const planFidelity = { planned_rows: {}, actual_cell_rows: sortObject(cellCounts), shortfalls: [] };
  if (plan) {
    for (const task of TASKS) {
      planFidelity.planned_rows[task] = plan.tasks[task].count;
      for (const [cell, n] of Object.entries(plan.tasks[task].cell_rows)) {
        if ((cellCounts[cell] || 0) !== n) planFidelity.shortfalls.push({ cell, planned: n, actual: cellCounts[cell] || 0 });
      }
    }
  }

  const counts = {
    rows: rows.length,
    tasks: taskCounts,
    cells: cellCounts,
    by_cell_min: Math.min(...Object.values(cellCounts)),
    by_band: bandCounts,
    structure: structureCounts,
    relations: relationCounts,
    kinds: kindCounts,
    formula_rows: formulaRows,
    i_operand_rows: iOperandRows,
    any_i_operand_rows: anyIOperandRows,
    anchor_rows: anchorRows,
    distinct_x_content_ids: xContentIds.size,
    reuse_ratio: rows.length > 0 ? round4(rows.length / Math.max(1, xContentIds.size)) : 0,
    duplicate_row_keys: duplicateRowKeys.length,
    duplicate_row_ids: duplicateIds.length,
    distinct_row_ids: rowIds.size,
    templates: { mismatches: templateMismatch },
  };

  const status = errors.length > 0 ? "fail" : warnings.length > 0 ? "warn" : "pass";
  return {
    protocol: "E019-DG-2",
    rows: rows.length,
    status,
    errors, warnings, info,
    failures_by_reason: failuresByReason,
    counts,
    plan_fidelity: planFidelity,
    baselines: { unigram, position_copy: positionCopy },
  };
}

function expectedTemplateTokens(task) {
  if (task === "COPY") return ["x"];
  if (task === "REPEAT") return ["x", "x"];
  if (task === "CONCAT") return ["x", "y", "x"];
  if (task === "AX1") return ["I", "x", "I", "y", "x"];
  throw new Error("unknown task");
}
const OBSERVATION_VALUES = new Set(["SEP", "x", "y", "I", ...ALPHABET, "COPY", "REPEAT", "CONCAT", "AX1"]);
const TARGET_VALUES = new Set(["I", ...ALPHABET]);
function round4(x) { return Math.round(x * 10000) / 10000; }
function yTokensPresent(row) {
  return row.task === "CONCAT" || row.task === "AX1";
}


// ---- corpus-scope audit: coverage floors, cross-task anchors, alpha families ----

function structureTokensFor(formulaTokens) {
  const map = new Map();
  let next = 0;
  return formulaTokens.map((tok) => {
    if (tok === "I") return "I";
    if (!map.has(tok)) { map.set(tok, String(next)); next += 1; }
    return map.get(tok);
  }).join("");
}

function skeletonKey(task, x, y) {
  const xs = structureTokensFor(x);
  const ys = y ? structureTokensFor(y) : "-";
  return task + "|" + xs + "|" + ys;
}

function anchorTokenStrings(cfg) {
  const anchors = [];
  for (let i = 0; i < cfg.anchor.basic.atom; i++) anchors.push(basicFormulaAt("atom", i).join(""));
  for (let i = 0; i < cfg.anchor.basic.single; i++) anchors.push(basicFormulaAt("single", i).join(""));
  for (let i = 0; i < cfg.anchor.basic.left_s; i++) anchors.push(basicFormulaAt("left", i).join(""));
  for (let i = 0; i < cfg.anchor.basic.right_s; i++) anchors.push(basicFormulaAt("right", i).join(""));
  for (const band of ["M", "L"]) {
    for (const family of DEEP_FAMILIES) {
      for (let i = 0; i < cfg.anchor.deep_per_band_family; i++) anchors.push(anchorFormula({ band, family, index: i, cfg }).join(""));
    }
  }
  for (const family of ["left", "right", "mixed"]) {
    for (let i = 0; i < cfg.anchor.deep_per_band_family; i++) anchors.push(anchorFormula({ band: "XL", family, index: i, cfg }).join(""));
  }
  return [...new Set(anchors)];
}

function xTokenOf(row) {
  const lay = row.observation.layout;
  return row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len).join("");
}

export function auditCorpus(rows, cfg, extras = {}) {
  const base = auditRows(rows, { plan: extras.plan || null, split: "train" });
  const errors = [...base.errors];
  const warnings = [...base.warnings];
  const info = [...base.info];
  const coverage = { cell_floors: { floor: cfg.coverage.min_cell_rows, below: [] }, structure: {}, structure_floors: {}, band: {}, band_floors: {}, i_operand: {}, i_operand_floor: cfg.coverage.nonax1_i_operand_min };
  function err(reason, detail) { errors.push({ reason, detail }); }
  function warn(reason, detail) { warnings.push({ reason, detail }); }

  // cell floors
  for (const [cell, n] of Object.entries(base.counts.cells)) {
    if (n < cfg.coverage.min_cell_rows) coverage.cell_floors.below.push({ cell, rows: n });
  }
  if (coverage.cell_floors.below.length > 0) err("cell_floor", JSON.stringify(coverage.cell_floors.below));

  // AX1 structure + band floors
  const corpusStructure = {};
  const corpusBand = {};
  for (const row of rows) {
    if (row.task !== "AX1") continue;
    const f = row.features;
    corpusStructure[f.x_structure] = (corpusStructure[f.x_structure] || 0) + 1;
    corpusBand[f.band_x] = (corpusBand[f.band_x] || 0) + 1;
  }
  coverage.structure = corpusStructure;
  for (const [k, floor] of Object.entries(cfg.coverage.ax1_structure_floors)) {
    coverage.structure_floors[k] = { floor, actual: corpusStructure[k] || 0, ok: (corpusStructure[k] || 0) >= floor };
    if ((corpusStructure[k] || 0) < floor) err("structure_floor", k + " " + (corpusStructure[k] || 0) + " < " + floor);
  }
  coverage.band = corpusBand;
  for (const [k, floor] of Object.entries(cfg.coverage.ax1_band_floors)) {
    coverage.band_floors[k] = { floor, actual: corpusBand[k] || 0, ok: (corpusBand[k] || 0) >= floor };
    if ((corpusBand[k] || 0) < floor) err("band_floor", k + " " + (corpusBand[k] || 0) + " < " + floor);
  }

  // I-containing operand rows per non-AX1 task
  const iRows = base.counts.i_operand_rows || {};
  for (const task of ["COPY", "REPEAT", "CONCAT"]) {
    coverage.i_operand[task] = iRows[task] || 0;
    if ((iRows[task] || 0) < cfg.coverage.nonax1_i_operand_min) err("i_operand_floor", task + " " + (iRows[task] || 0));
  }

  // cross-task anchor coverage (X token string identity)
  const anchors = anchorTokenStrings(cfg);
  const perTask = {};
  for (const task of TASKS) {
    const set = new Set();
    for (const row of rows) if (row.task === task) set.add(xTokenOf(row));
    perTask[task] = set;
  }
  const anchorStats = { anchors: anchors.length, all_tasks: 0, tasks_distribution: { 1: 0, 2: 0, 3: 0, 4: 0 }, missing_in: {}, rows: {} };
  for (const anchor of anchors) {
    const tasks = TASKS.filter((task) => perTask[task].has(anchor));
    anchorStats[tasks.length] = undefined;
    anchorStats.tasks_distribution[tasks.length] = (anchorStats.tasks_distribution[tasks.length] || 0) + 1;
    if (tasks.length === 4) anchorStats.all_tasks += 1;
    else for (const task of TASKS) if (!perTask[task].has(anchor)) anchorStats.missing_in[task] = (anchorStats.missing_in[task] || 0) + 1;
  }
  coverage.anchor = anchorStats;
  if (anchorStats.tasks_distribution[4] < anchors.length) {
    warn("anchor_coverage_partial", anchorStats.tasks_distribution[4] + "/" + anchors.length + " anchors in all four tasks; distribution " + JSON.stringify(anchorStats.tasks_distribution));
  }

  // alpha-normalised family counts (the independent review's family metric)
  const families = new Set();
  for (const row of rows) {
    const lay = row.observation.layout;
    const x = row.observation.tokens.slice(lay.x_start, lay.x_start + lay.x_len);
    const y = row.features.len_y > 0 ? row.observation.tokens.slice(lay.y_start, lay.y_start + lay.y_len) : null;
    families.add(skeletonKey(row.task, x, y));
  }
  coverage.alpha = { rows: rows.length, families: families.size, rows_per_family: rows.length / Math.max(1, families.size) };

  // cross-split leakage (dev/diag are public correlated diagnostics)
  const leakage = { dev: null, diag: null };
  for (const [split, splitRows] of [["dev", extras.devRows], ["diag", extras.diagRows]]) {
    if (!splitRows || splitRows.length === 0) continue;
    const trainKeys = new Set(rows.map((r) => r.features.row_key));
    const trainX = new Map();
    for (const row of rows) {
      const x = xTokenOf(row);
      trainX.set(x, true);
    }
    let exact = 0; let content = 0;
    for (const row of splitRows) {
      if (trainKeys.has(row.features.row_key)) exact += 1;
      if (trainX.has(xTokenOf(row))) content += 1;
    }
    leakage[split] = { rows: splitRows.length, exact_row_key_overlap: exact, x_content_overlap: content };
    if (exact > 0) err("cross_split_exact_duplicate", split + " " + exact);
    if (content > 0) info.push({ reason: "cross_split_content_overlap", detail: split + " " + content + "/" + splitRows.length + " rows share an X token string with train (public correlated diagnostic)" });
  }

  const status = errors.length > 0 ? "fail" : warnings.length > 0 ? "warn" : "pass";
  return {
    ...base,
    status,
    errors, warnings, info,
    coverage,
    leakage,
    non_claims: [
      "This audit verifies construction and declared distributions; it makes no claim about learning value.",
      "Dev/diag panels are public correlated diagnostics; no sealed test set exists.",
      "Cross-task anchor sharing is deliberate design; its effect on learning must be measured by training experiments.",
    ],
  };
}
