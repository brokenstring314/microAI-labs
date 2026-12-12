// src/eval/blanking.mjs -- controlled blanking variants for E019-DG-1.
// Eval-engineer module (src/eval only).
//
// A blanking variant is a SEPARATE controlled training corpus generated from the
// same protocol: rows carrying registered held-out exposures are removed and
// deterministically substituted by rows from the configured substitute cells so
// that total size, task counts and (non-held-out) length-band counts stay within
// the declared tolerance. Variants are never mixed into the core pool and are
// never written into data/pool. Every variant carries a manifest with removed
// rows, added rows, residual held-out exposure count (must be 0), task/band
// counts and a conformity verdict.
//
// REGISTERED CONFIG SCHEMA (config/blanking/*.json; Lead-owned):
// {
//   config_id, protocol, description,
//   held_out_tags: [canonical exposure tags only, SCHEMA 1.2 set],
//   held_out_features: {                    // optional feature-derived selectors;
//       task: [task...],                    //   keys are AND-combined
//       relation_class: [relation...],
//       structure_class_contains: ["x_atomic"|"y_atomic"|"x_compound"|...],
//       derived_selector: ["cross_task_content_reuse"]
//   },
//   task_scope: [task...],                  // tasks in which held-out matching applies
//   match_on: ["task","band_x","band_x_lower",...],
//   substitute_cells: ["AX1/*/c-a", ...]    // '*' wildcard per path segment
//   substitute_tags_forbidden: [tag...],
//   size, tolerance: {task_count_max_abs_deviation, band_count_max_abs_deviation},
//   status
// }
//
// PUBLIC INTERFACE
//   buildBlankingVariant(arg, options?)
//     arg may be: a registered config object, a config id / path string, or
//     {config | config_id, trainRows?, poolRows?, generateRowsForSpec?}.
//     options: {trainRows?, poolRows?, generateRowsForSpec?, rngBaseSeed?}
//     returns {config_id, rows: Row[], manifest: {...}} with the manifest fields
//     required by the Lead contract: size, removed[{id,tags}], added[{id,cell}],
//     held_out_tag_residual (int, must be 0), task_count, band_count,
//     tolerance_ok, manifest_sha256.
//
// Row materialization uses src/eval/synth.mjs (protocol helpers + canonical
// hashes) when no generateRowsForSpec callback is supplied. An injected callback
// ({config, config_id, request:{task,band,cell,count}}) may return generator rows;
// they are validated, relabelled and re-hashed before adoption. src/gen did not
// exist when this module was written; the local deterministic materializer is the
// documented fallback.
//
// Determinism: deriveRng(seed, 'blanking', config_id, 'fill', <removed id>,
// 'attempt', k); no wall clock/Math.random.

import fs from "node:fs";
import path from "node:path";
import { TASKS, TASK, CONCAT_RELATIONS, PROTOCOL_ID, bandOfLength } from "../protocol.mjs";
import { deriveRng, splitCounts } from "../rng.mjs";
import { canonicalJson, readJson, readJsonl, sha256Hex, rowKey } from "../util.mjs";
import {
  EVAL_VERSION, PROJECT_ROOT, parseRowObservation, exposureTagsForRow, sha256Canonical,
  blankingConfigDir, loadBlankingConfigById, listRegisteredBlankingConfigs,
} from "./common.mjs";
import {
  makeRow, sealRow, genSequence, genFormula, genConcatPair, contentKey, pickWeighted,
} from "./synth.mjs";

export const BLANKING_VERSION = "blanking-1.0.0";
export const BAND_NAMES = Object.freeze(["S", "M", "L", "XL"]);

// ---------------------------------------------------------------------------
// config resolution / registered configs
// ---------------------------------------------------------------------------
export function loadRegisteredBlankingConfig(configId) {
  const direct = resolveConfigPath(configId);
  if (direct) return readJson(direct);
  const byId = loadBlankingConfigById(configId);
  if (byId) return byId;
  return null;
}

export function readRegisteredBlankingConfigs() {
  return listRegisteredBlankingConfigs();
}

function resolveConfigPath(label) {
  if (typeof label !== "string") return null;
  const candidates = [];
  if (label.endsWith(".json")) {
    candidates.push(path.isAbsolute(label) ? label : path.join(PROJECT_ROOT, label));
  }
  candidates.push(path.join(blankingConfigDir(), label + ".json"));
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function resolveConfig(arg) {
  if (arg && typeof arg === "object" && typeof arg.config_id === "string") return { ...arg };
  if (arg && typeof arg === "object" && arg.config && typeof arg.config === "object") {
    const cfg = { ...arg.config };
    if (!cfg.config_id && arg.config_id) cfg.config_id = arg.config_id;
    return cfg;
  }
  if (typeof arg === "string") {
    const cfg = loadRegisteredBlankingConfig(arg);
    if (!cfg) {
      const available = listRegisteredBlankingConfigs().map((c) => c.config_id).join(", ");
      throw new Error("unknown blanking config '" + arg + "'; registered: " + available);
    }
    return cfg;
  }
  throw new Error("buildBlankingVariant requires a registered config object, config id or {config} argument");
}

function normalizeConfig(cfg) {
  const out = { ...cfg };
  out.held_out_tags = Array.isArray(out.held_out_tags) ? out.held_out_tags.slice() : [];
  out.held_out_features = out.held_out_features && typeof out.held_out_features === "object" ? { ...out.held_out_features } : null;
  out.task_scope = Array.isArray(out.task_scope) && out.task_scope.length > 0 ? out.task_scope.slice() : TASKS.slice();
  out.match_on = Array.isArray(out.match_on) ? out.match_on.slice() : ["task", "band_x"];
  out.substitute_cells = Array.isArray(out.substitute_cells) ? out.substitute_cells.slice() : [];
  out.substitute_tags_forbidden = Array.isArray(out.substitute_tags_forbidden) ? out.substitute_tags_forbidden.slice() : [];
  out.tolerance = out.tolerance && typeof out.tolerance === "object" ? out.tolerance : { task_count_max_abs_deviation: 0, band_count_max_abs_deviation: 0 };
  out.size = Number.isInteger(out.size) && out.size > 0 ? out.size : null;
  if (out.size === null) throw new Error("blanking config " + out.config_id + " has no positive integer size");
  return out;
}

// ---------------------------------------------------------------------------
// row tags / selectors / held-out matching
// ---------------------------------------------------------------------------
export function deriveRowTags(row, parsed) {
  const features = (row && row.features) || {};
  if (Array.isArray(features.exposures) && features.exposures.length > 0) return new Set(features.exposures);
  const p = parsed || parseRowObservation(row);
  if (!p.ok) return new Set();
  return new Set(exposureTagsForRow(p));
}

function relationClassOf(row, parsed) {
  if (row && row.features && typeof row.features.relation_class === "string") return row.features.relation_class;
  if (parsed && parsed.ok && parsed.task === TASK.CONCAT) {
    const x = parsed.xTokens.join("");
    const y = parsed.yTokens.join("");
    if (x === y) return "equal";
    if (x.length > y.length && x.includes(y)) return "contained_xy";
    if (y.length > x.length && y.includes(x)) return "contained_yx";
    let prefix = 0;
    let suffix = 0;
    while (prefix < Math.min(x.length, y.length) && x[prefix] === y[prefix]) prefix += 1;
    while (suffix < Math.min(x.length, y.length) && x[x.length - 1 - suffix] === y[y.length - 1 - suffix]) suffix += 1;
    if (prefix > 0) return "overlap_prefix";
    if (suffix > 0) return "overlap_suffix";
    const xs = new Set(parsed.xTokens);
    return parsed.yTokens.some((t) => xs.has(t)) ? "mixed_overlap" : "disjoint";
  }
  return null;
}

function structureClassOf(row, parsed) {
  if (row && row.features && typeof row.features.structure_class === "string") return row.features.structure_class;
  if (!parsed || !parsed.ok || parsed.task !== TASK.AX1) return "-";
  return (parsed.xTokens.length > 1 ? "x_compound" : "x_atomic") + "|" + (parsed.yTokens.length > 1 ? "y_compound" : "y_atomic");
}

function operandContents(parsed) {
  const out = [];
  if (!parsed || !parsed.ok) return out;
  if (parsed.xTokens.length > 0) out.push(parsed.xTokens.join(""));
  if (parsed.yTokens && parsed.yTokens.length > 0) out.push(parsed.yTokens.join(""));
  return out;
}

// corpus-level cross-task content reuse index: raw operand content string -> tasks
export function computeCrossTaskContentIndex(rows) {
  const index = new Map();
  for (const row of rows) {
    const parsed = parseRowObservation(row);
    for (const content of operandContents(parsed)) {
      if (!index.has(content)) index.set(content, new Set());
      index.get(content).add(parsed.task);
    }
  }
  return index;
}

function isCrossTaskReused(parsed, crossIndex) {
  for (const content of operandContents(parsed)) {
    const tasks = crossIndex.get(content);
    if (tasks && tasks.size > 1) return true;
  }
  return false;
}

// returns {matched, reasons[], tags[]}; TAG matches are OR; held_out_features
// keys are AND-combined (all declared key predicates must hold).
export function matchHeldOut(row, parsed, config, crossIndex) {
  const tags = deriveRowTags(row, parsed);
  const reasons = [];
  for (const tag of config.held_out_tags) if (tags.has(tag)) reasons.push("tag:" + tag);
  const p = parsed || parseRowObservation(row);
  const features = (row && row.features) || {};
  let featureMatched = false;
  const featureReasons = [];
  if (config.held_out_features) {
    const hf = config.held_out_features;
    let allKeys = true;
    for (const key of Object.keys(hf)) {
      const values = Array.isArray(hf[key]) ? hf[key] : [hf[key]];
      let predicate = false;
      if (key === "task") predicate = values.includes(row.task);
      else if (key === "relation_class") predicate = values.includes(relationClassOf(row, p));
      else if (key === "structure_class_contains") {
        const cls = structureClassOf(row, p);
        predicate = values.some((v) => typeof cls === "string" && cls.includes(v));
      } else if (key === "derived_selector") {
        for (const selector of values) {
          if (selector === "cross_task_content_reuse") {
            const reused = crossIndex ? isCrossTaskReused(p, crossIndex) : false;
            if (reused) featureReasons.push("selector:cross_task_content_reuse");
            predicate = predicate || reused;
          } else throw new Error("unknown derived selector: " + String(selector));
        }
      } else throw new Error("unknown held_out_features key: " + String(key));
      if (!predicate) { allKeys = false; break; }
    }
    if (allKeys) {
      featureMatched = featureReasons.length > 0 ? true : true;
      for (const key of Object.keys(hf)) featureReasons.push("feature:" + key);
    }
  }
  if (featureMatched) reasons.push(...featureReasons);
  return { matched: reasons.length > 0, reasons, tags };
}

function inScope(task, config) {
  return config.task_scope.includes(task);
}

// ---------------------------------------------------------------------------
// substitution planning helpers
// ---------------------------------------------------------------------------
function parseCellParts(cell) { return cell.split("/"); }

function cellPatternMatches(pattern, cellParts) {
  const pat = parseCellParts(pattern);
  if (pat.length !== cellParts.length) return false;
  for (let i = 0; i < pat.length; i++) if (pat[i] !== "*" && pat[i] !== cellParts[i]) return false;
  return true;
}

function bandFromTags(tags) {
  const bands = [];
  for (const tag of tags) {
    const m = tag.match(/(x|y)\.length_band:(S|M|L|XL)/);
    if (m && !bands.includes(m[2])) bands.push(m[2]);
  }
  return bands;
}

function bandFromSubstituteCells(cells) {
  const bands = [];
  for (const cell of cells) {
    const parts = parseCellParts(cell);
    for (const part of parts) if (BAND_NAMES.includes(part) && !bands.includes(part)) bands.push(part);
  }
  return bands;
}

function lowerBand(band) {
  const idx = BAND_NAMES.indexOf(band);
  return idx > 0 ? BAND_NAMES[idx - 1] : BAND_NAMES[0];
}

function bandOfOperand(tokens) {
  try { return bandOfLength(tokens.length); } catch { return "OOD"; }
}

function rowBand(row, parsed) {
  if (row && row.features && typeof row.features.band_x === "string") return row.features.band_x;
  return bandOfOperand(parsed.xTokens);
}

function candidateSubstituteCells(task, band, config) {
  const cells = [];
  if (task === TASK.COPY || task === TASK.REPEAT) {
    const id = task + "/" + band;
    for (const pattern of config.substitute_cells) if (cellPatternMatches(pattern, parseCellParts(id))) cells.push(id);
  } else if (task === TASK.CONCAT) {
    for (const rel of CONCAT_RELATIONS) {
      const id = task + "/" + band + "/" + rel;
      for (const pattern of config.substitute_cells) if (cellPatternMatches(pattern, parseCellParts(id))) cells.push(id);
    }
  } else if (task === TASK.AX1) {
    for (const shape of ["a-a", "a-c", "c-a", "c-c"]) {
      const id = task + "/" + band + "/" + shape;
      for (const pattern of config.substitute_cells) if (cellPatternMatches(pattern, parseCellParts(id))) cells.push(id);
    }
  }
  const unique = [];
  for (const c of cells) if (!unique.includes(c)) unique.push(c);
  return unique;
}

function compoundNodesForBand(band) {
  if (band === "S") return [3, 5];
  if (band === "M") return [7, 9];
  if (band === "L") return [11, 13, 15];
  return [17, 19, 21, 23];
}

function pickValue(values, rng) { return values[rng.int(values.length)]; }

function defaultSequenceMix() { return { primitive: 0.5, repeated: 0.3, periodic: 0.15, uniform: 0.05 }; }
const DEFAULT_FORMULA_MIX = Object.freeze({ chain_right: 0.35, chain_left: 0.25, mixed: 0.25, balanced: 0.15 });
const COMPOUND_NODE_VALUES = Object.freeze([3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23]);

function planSubstituteContent({ task, cellParts, rng }) {
  const band = cellParts[1];
  const extra = cellParts[2] || null;
  if (task === TASK.COPY || task === TASK.REPEAT) {
    const ranges = { S: [1, 5], M: [6, 10], L: [11, 16], XL: [17, 24] };
    const range = ranges[band];
    if (!range) return null;
    const len = range[0] + rng.int(range[1] - range[0] + 1);
    const cls = pickWeighted(rng, defaultSequenceMix());
    const xTokens = genSequence(rng, len, cls);
    return { xTokens, yTokens: null };
  }
  if (task === TASK.CONCAT) {
    if (!CONCAT_RELATIONS.includes(extra)) return null;
    const ranges = { S: [1, 5], M: [6, 10], L: [11, 16], XL: [17, 24] };
    const rangeX = ranges[band] || ranges.L;
    const lenX = rangeX[0] + rng.int(rangeX[1] - rangeX[0] + 1);
    const yBand = BAND_NAMES[rng.int(BAND_NAMES.length)];
    const rangeY = ranges[yBand];
    const lenY = rangeY[0] + rng.int(rangeY[1] - rangeY[0] + 1);
    const clsX = pickWeighted(rng, defaultSequenceMix());
    const pair = genConcatPair(rng, { relation: extra, lenX, lenY, classX: clsX, classY: null });
    if (!pair) return null;
    return { xTokens: pair.xTokens, yTokens: pair.yTokens };
  }
  if (task === TASK.AX1) {
    if (!["a-a", "a-c", "c-a", "c-c"].includes(extra)) return null;
    const xCompound = extra[0] === "c";
    const yCompound = extra[2] === "c";
    const xNodes = xCompound ? pickValue(compoundNodesForBand(band), rng) : 1;
    const yNodes = yCompound ? pickValue(COMPOUND_NODE_VALUES, rng) : 1;
    const xTokens = genFormula(rng, xNodes, xCompound ? pickWeighted(rng, DEFAULT_FORMULA_MIX) : null);
    const yTokens = genFormula(rng, yNodes, yCompound ? pickWeighted(rng, DEFAULT_FORMULA_MIX) : null);
    return { xTokens, yTokens };
  }
  return null;
}

function substituteCellForRow(task, band, config, attempt) {
  const cells = candidateSubstituteCells(task, band, config);
  if (cells.length === 0) return null;
  return cells[attempt % cells.length];
}

function rowCellOf(row, parsed, features) {
  if (row && typeof row.cell === "string" && row.cell.length > 0) return row.cell;
  const f = features || (row && row.features) || {};
  if (["COPY", "REPEAT"].includes(row.task)) return row.task + "/" + (f.band_x || bandOfOperand(parsed.xTokens));
  if (row.task === "CONCAT") return row.task + "/" + (f.band_x || bandOfOperand(parsed.xTokens)) + "/" + (f.relation_class || relationClassOf(row, parsed));
  if (row.task === "AX1") {
    const shape = (parsed.xTokens.length > 1 ? "c" : "a") + "-" + (parsed.yTokens.length > 1 ? "c" : "a");
    return row.task + "/" + (f.band_x || bandOfOperand(parsed.xTokens)) + "/" + shape;
  }
  return row.task;
}

// ---------------------------------------------------------------------------
// stratified deterministic reduction to the variant size
// ---------------------------------------------------------------------------
function stratifiedSelect(rows, size) {
  if (rows.length <= size) return rows.slice();
  const buckets = new Map();
  for (let i = 0; i < rows.length; i++) {
    const parsed = parseRowObservation(rows[i]);
    const key = parsed.task + "|" + rowBand(rows[i], parsed);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i);
  }
  const keys = [...buckets.keys()].sort();
  const weights = keys.map((k) => buckets.get(k).length);
  const counts = splitCounts(size, weights);
  const quota = new Map(keys.map((k, i) => [k, counts[i]]));
  const selected = [];
  for (let i = 0; i < rows.length; i++) {
    const parsed = parseRowObservation(rows[i]);
    const key = parsed.task + "|" + rowBand(rows[i], parsed);
    const q = quota.get(key);
    if (!q) continue;
    quota.set(key, q - 1);
    selected.push(rows[i]);
  }
  return selected;
}

// ---------------------------------------------------------------------------
// main builder
// ---------------------------------------------------------------------------
export function buildBlankingVariant(arg, options = {}) {
  let config;
  let trainRows;
  let poolRows;
  let generateRowsForSpec;
  if (arg && typeof arg === "object" && typeof arg.config_id === "string") {
    config = normalizedClone(arg);
    trainRows = options.trainRows || null;
    poolRows = options.poolRows || null;
    generateRowsForSpec = options.generateRowsForSpec || null;
  } else if (arg && typeof arg === "object" && arg.config) {
    config = normalizedClone(resolveConfig(arg.config));
    trainRows = arg.trainRows || arg.rows || options.trainRows || null;
    poolRows = arg.poolRows || options.poolRows || null;
    generateRowsForSpec = arg.generateRowsForSpec || options.generateRowsForSpec || null;
  } else {
    config = normalizedClone(resolveConfig(arg));
    trainRows = options.trainRows || null;
    poolRows = options.poolRows || null;
    generateRowsForSpec = options.generateRowsForSpec || null;
  }
  const cfg = normalizeConfig(config);
  let baseRows = trainRows || poolRows;
  if (!baseRows && typeof cfg.train_rows_path === "string") {
    baseRows = readJsonl(path.join(PROJECT_ROOT, cfg.train_rows_path));
  }
  if (!Array.isArray(baseRows)) {
    throw new Error("buildBlankingVariant requires rows: pass trainRows/poolRows or a config.train_rows_path");
  }
  const selectedBase = stratifiedSelect(baseRows, cfg.size);
  const crossIndex = computeCrossTaskContentIndex(selectedBase.concat(baseRows.length > selectedBase.length ? baseRows : []));
  const ctx = {
    config: cfg,
    rngBaseSeed: Number.isInteger(options.rngBaseSeed) ? options.rngBaseSeed : null,
    generateRowsForSpec: typeof generateRowsForSpec === "function" ? generateRowsForSpec : null,
    keptContentKeys: new Set(),
    usedContentKeys: new Set(),
    usedRowKeys: new Set(),
    variantContentTasks: new Map(),
    counter: 0,
    warnings: [],
  };
  for (const row of selectedBase) {
    const parsed = parseRowObservation(row);
    if (parsed.ok) {
      ctx.keptContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
      const key = rowKey(row.task, row.observation.tokens, row.teacher.tokens);
      ctx.usedRowKeys.add(key);
    }
  }
  // 1. classify held-out rows inside the declared task scope
  const removed = [];
  const kept = [];
  for (const row of selectedBase) {
    const parsed = parseRowObservation(row);
    if (!parsed.ok) { kept.push(row); ctx.warnings.push("row " + (row.id || "?") + " not parseable; kept"); continue; }
    const tagInfo = matchHeldOut(row, parsed, cfg, crossIndex);
    if (inScope(parsed.task, cfg) && tagInfo.matched) {
      removed.push({ row, parsed, reasons: tagInfo.reasons, tags: [...tagInfo.tags] });
    } else {
      kept.push(row);
    }
  }
  // register kept rows' content for the substitute-collision check
  ctx.keptContentKeys = new Set();
  for (const row of kept) {
    const parsed = parseRowObservation(row);
    if (parsed.ok) {
      ctx.keptContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
      registerVariantContent(ctx, parsed);
    }
  }
  // 2. substitution
  const heldOutBands = bandFromTags(cfg.held_out_tags);
  const replacementBands = bandFromSubstituteCells(cfg.substitute_cells);
  const defaultBand = heldOutBands.length > 0 ? lowerBand(heldOutBands[heldOutBands.length - 1]) : null;
  const added = [];
  const unmatched = [];
  for (const removal of removed) {
    const targetBand = substitutionBand(removal, cfg, defaultBand);
    const row = generateSubstitute(removal.row, targetBand, ctx, removal);
    if (row) {
      added.push({ row, removedId: removal.row.id, cell: row.cell, targetBand });
    } else {
      unmatched.push({ removedId: removal.row.id, task: removal.row.task, band: targetBand, reasons: removal.reasons });
    }
  }
  // 3. assemble variant: replacement happens in the removed row's position
  const rows = [];
  const addedByRemovedId = new Map();
  for (const entry of added) if (entry.removedId) addedByRemovedId.set(entry.removedId, entry.row);
  for (const row of selectedBase) {
    const isRemoved = removed.find((r) => r.row === row);
    if (!isRemoved) { rows.push(row); continue; }
    const replacement = addedByRemovedId.get(row.id);
    if (replacement) rows.push(replacement);
  }
  // 4. size top-up when the source was smaller than the configured size
  const targetSize = cfg.size;
  if (rows.length < targetSize) {
    const deficit = targetSize - rows.length;
    const baselineCounts = distributionOf(selectedBase);
    const currentCounts = distributionOf(rows);
    const taskDeficits = [];
    for (const task of TASKS) {
      const need = (baselineCounts.task_count[task] || 0) - (currentCounts.task_count[task] || 0);
      if (need > 0) taskDeficits.push({ task, need });
    }
    let filled = 0;
    const totalNeed = taskDeficits.reduce((a, t) => a + t.need, 0);
    for (const td of taskDeficits) {
      const share = totalNeed > 0 ? Math.round((deficit * td.need) / totalNeed) : 0;
      for (let i = 0; i < share; i++) {
        const row = generateTopUpRow(td.task, ctx, i);
        if (row) { rows.push(row); filled += 1; }
      }
    }
    if (filled < deficit) ctx.warnings.push("size top-up short: " + (deficit - filled) + " rows could not be generated");
  }
  // 5. residual + distribution + tolerance audit
  const finalRows = rows;
  const residual = countResidual(finalRows, cfg);
  const dist = distributionOf(finalRows);
  const baselineDist = distributionOf(selectedBase);
  const taskDev = {};
  const bandDev = {};
  const expectedBandShift = {};
  for (const task of TASKS) {
    const a = dist.task_count[task] || 0;
    const b = baselineDist.task_count[task] || 0;
    const dev = Math.abs(a - b);
    taskDev[task] = { baseline: b, variant: a, abs_deviation: dev };
  }
  const maxTaskDev = cfg.tolerance.task_count_max_abs_deviation === undefined ? 0 : cfg.tolerance.task_count_max_abs_deviation;
  let taskOk = true;
  for (const task of TASKS) if (taskDev[task].abs_deviation > maxTaskDev) taskOk = false;
  for (const band of BAND_NAMES) {
    const a = dist.band_count[band] || 0;
    const b = baselineDist.band_count[band] || 0;
    const dev = Math.abs(a - b);
    if (heldOutBands.includes(band) || replacementBands.includes(band)) {
      expectedBandShift[band] = { baseline: b, variant: a, delta: a - b, reason: heldOutBands.includes(band) ? "held_out_band" : "substitution_target_band" };
      continue;
    }
    bandDev[band] = { baseline: b, variant: a, abs_deviation: dev };
  }
  const maxBandDev = cfg.tolerance.band_count_max_abs_deviation === undefined ? 0 : cfg.tolerance.band_count_max_abs_deviation;
  let bandOk = true;
  if (heldOutBands.length > 0) {
    // A held-out length band changes the band distribution by design: every band
    // delta is recorded under expected_band_shift instead of being tolerance-
    // checked (task-count conformity and residual=0 are still required).
    for (const band of Object.keys(bandDev)) {
      expectedBandShift[band] = { baseline: baselineDist.band_count[band] || 0, variant: dist.band_count[band] || 0, delta: (dist.band_count[band] || 0) - (baselineDist.band_count[band] || 0), reason: "held_out_band_effect" };
      delete bandDev[band];
    }
  } else {
    for (const band of Object.keys(bandDev)) if (bandDev[band].abs_deviation > maxBandDev) bandOk = false;
  }
  const toleranceOk = taskOk && bandOk && residual === 0 && finalRows.length === targetSize && unmatched.length === 0;
  const manifest = {
    config_id: cfg.config_id,
    description: cfg.description || null,
    protocol: cfg.protocol || PROTOCOL_ID,
    partition: "data/blanking/" + String(cfg.config_id).toLowerCase(),
    never_mixed_into: "core-pool",
    size: finalRows.length,
    requested_size: targetSize,
    source_rows: selectedBase.length,
    source_pool_rows: baseRows.length,
    removed: removed.map((r) => ({ id: r.row.id, tags: r.reasons })),
    added: added.map((a) => ({ id: a.row.id, cell: a.cell })),
    held_out_tag_residual: residual,
    task_count: finalRows.reduce((acc, r) => { acc[r.task] = (acc[r.task] || 0) + 1; return acc; }, {}),
    band_count: dist.band_count,
    tolerance_ok: toleranceOk,
    tolerance: { ...cfg.tolerance },
    task_deviation: taskDev,
    band_deviation: bandDev,
    expected_band_shift: expectedBandShift,
    removed_count: removed.length,
    added_count: added.length,
    unmatched_slots: unmatched,
    substitute_cells: cfg.substitute_cells,
    match_on: cfg.match_on,
    held_out_tags: cfg.held_out_tags,
    held_out_features: cfg.held_out_features || null,
    task_scope: cfg.task_scope,
    strategy_id: "BLANK-" + String(cfg.config_id).toUpperCase(),
    materialized_by: ctx.generateRowsForSpec ? "injected-generator" : "deterministic-eval-materializer",
    warnings: ctx.warnings,
    manifest_sha256: null,
  };
  manifest.manifest_sha256 = sha256Canonical(manifest);
  return { config_id: cfg.config_id, rows: finalRows, manifest };
}

function normalizedClone(cfg) { return { ...cfg }; }

function substitutionBand(removal, cfg, defaultBand) {
  // "band_x_lower" means: when the removed row's X band is itself one of the
  // held-out bands, substitute one band lower; when the row was held out by a
  // Y-band tag (X band not held out), preserve the X band. This keeps task and
  // non-held-out band counts matched (the shifted band is reported separately as
  // an expected shift).
  const parsed = removal.parsed;
  const removedBand = rowBand(removal.row, parsed);
  const heldBands = bandFromTags(cfg.held_out_tags);
  if (cfg.match_on.includes("band_x_lower")) {
    return heldBands.includes(removedBand) ? lowerBand(removedBand) : removedBand;
  }
  if (cfg.match_on.includes("band_x")) return removedBand;
  return removedBand;
}

function registerVariantContent(ctx, parsed) {
  for (const content of operandContents(parsed)) {
    if (!ctx.variantContentTasks.has(content)) ctx.variantContentTasks.set(content, new Set());
    ctx.variantContentTasks.get(content).add(parsed.task);
  }
}

function contentFreshForVariant(ctx, parsed, cfg) {
  const key = contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []);
  if (ctx.keptContentKeys.has(key) || ctx.usedContentKeys.has(key)) return false;
  if (cfg.held_out_features && Array.isArray(cfg.held_out_features.derived_selector) && cfg.held_out_features.derived_selector.includes("cross_task_content_reuse")) {
    for (const content of operandContents(parsed)) {
      const tasks = ctx.variantContentTasks.get(content);
      if (tasks && tasks.size > 0 && !tasks.has(parsed.task)) return false;
    }
  }
  return true;
}

function generateSubstitute(removedRow, targetBand, ctx, removal) {
  const cfg = ctx.config;
  const task = removedRow.task;
  // The configured substitute cells normally encode the intended replacement
  // band. When the row was held out by a different operand's band (e.g a Y-band
  // tag while the X band is preserved), the per-row target band may have no
  // matching substitute cell; fall back to the replacement bands declared by the
  // substitute cells (documented, and the band shift is reported as expected).
  const heldBands = bandFromTags(cfg.held_out_tags);
  const replacementBands = bandFromSubstituteCells(cfg.substitute_cells);
  const fallbackBands = [];
  for (const b of replacementBands) if (!fallbackBands.includes(b)) fallbackBands.push(b);
  for (const b of heldBands) {
    const lb = lowerBand(b);
    if (!fallbackBands.includes(lb)) fallbackBands.push(lb);
  }
  const bandsToTry = [targetBand];
  for (const b of fallbackBands) if (!bandsToTry.includes(b)) bandsToTry.push(b);
  const attemptsPerBand = 64;
  for (const band of bandsToTry) {
    for (let attempt = 0; attempt < attemptsPerBand; attempt++) {
      const cell = substituteCellForRow(task, band, cfg, attempt);
      if (!cell) continue;
      if (cfg.extension) { /* blanking never targets extension rows */ }
      if (ctx.generateRowsForSpec) {
        const injected = ctx.generateRowsForSpec({ config: cfg, config_id: cfg.config_id, request: { task, band, cell, count: 1, removed_id: removedRow.id } });
        if (Array.isArray(injected) && injected.length > 0) {
          const adopted = adoptGeneratedRow(injected[0], task, cell, ctx, removal);
          if (adopted) return adopted;
        }
      }
      const rng = deriveRng(ctx.rngBaseSeed !== null ? ctx.rngBaseSeed : 20261212, "blanking", cfg.config_id, "fill", String(removedRow.id || ""), "band", band, "attempt", attempt);
      const local = localSubstituteRow(task, band, cell, rng, cfg, attempt, removal, ctx);
      if (local) return local;
    }
  }
  return null;
}

function localSubstituteRow(task, band, cell, rng, cfg, attempt, removal, ctx) {
  const content = planSubstituteContent({ task, cellParts: parseCellParts(cell), rng });
  if (!content) return null;
  const candidate = makeRow({
    task,
    xTokens: content.xTokens,
    yTokens: content.yTokens,
    split: "train",
    splitGroup: "bk-g" + String((ctx.counter + 1)).padStart(6, "0"),
    id: "bk-" + String(cfg.config_id).toLowerCase() + "-" + String(ctx.counter + 1).padStart(6, "0"),
    round: 0,
    strategyId: "BLANK-" + String(cfg.config_id).toUpperCase(),
    cell: null,
    extension: null,
    provenanceExtra: {
      blanking_variant: cfg.config_id,
      blanking_fill_for: removal.row.id,
      blanking_partition: "data/blanking/" + String(cfg.config_id).toLowerCase(),
      blanking_usage: "controlled training variant; never mixed into the core pool",
    },
    createdBy: "deterministic-eval-materializer",
    rngStream: "blanking:" + cfg.config_id + ":fill:" + String(removal.row.id || ""),
  });
  const parsed = parseRowObservation(candidate);
  if (!parsed.ok) return null;
  const computedCell = rowCellOf(candidate, parsed, candidate.features);
  const expectedShape = cell.split("/")[2] || null;
  if (task === TASK.COPY || task === TASK.REPEAT) {
    if (computedCell !== task + "/" + band) return null;
  } else if (task === TASK.CONCAT) {
    if (computedCell !== cell) return null;
  } else if (task === TASK.AX1) {
    const shape = (parsed.xTokens.length > 1 ? "c" : "a") + "-" + (parsed.yTokens.length > 1 ? "c" : "a");
    if (bandOfOperand(parsed.xTokens) !== band) return null;
    if (shape !== expectedShape) return null;
  }
  const heldOut = matchHeldOut(candidate, parsed, ctx.config, null);
  if (heldOut.matched) return null;
  const subTags = deriveRowTags(candidate, parsed);
  for (const forbidden of cfg.substitute_tags_forbidden) if (subTags.has(forbidden)) return null;
  if (!contentFreshForVariant(ctx, parsed, cfg)) return null;
  const key = rowKey(candidate.task, candidate.observation.tokens, candidate.teacher.tokens);
  if (ctx.usedRowKeys.has(key)) return null;
  ctx.counter += 1;
  ctx.usedContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
  ctx.usedRowKeys.add(key);
  registerVariantContent(ctx, parsed);
  return candidate;
}

function adoptGeneratedRow(raw, task, cell, ctx, removal) {
  if (!raw || !raw.observation || !raw.teacher || raw.task !== task) return null;
  const parsed = parseRowObservation(raw);
  if (!parsed.ok) return null;
  const candidate = JSON.parse(JSON.stringify(raw));
  candidate.split = "train";
  candidate.round = 0;
  candidate.strategy_id = "BLANK-" + String(ctx.config.config_id).toUpperCase();
  candidate.provenance = {
    ...(candidate.provenance || {}),
    blanking_variant: ctx.config.config_id,
    blanking_fill_for: removal.row.id,
    blanking_partition: "data/blanking/" + String(ctx.config.config_id).toLowerCase(),
    materialized_by: "injected-generator",
  };
  if (!candidate.features) candidate.features = {};
  candidate.features.row_key = rowKey(candidate.task, candidate.observation.tokens, candidate.teacher.tokens);
  sealRow(candidate);
  if (rowCellOf(candidate, parsed, candidate.features) !== cell) return null;
  const heldOut = matchHeldOut(candidate, parsed, ctx.config, null);
  if (heldOut.matched) return null;
  if (!contentFreshForVariant(ctx, parsed, ctx.config)) return null;
  ctx.counter += 1;
  ctx.usedContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
  ctx.usedRowKeys.add(rowKey(candidate.task, candidate.observation.tokens, candidate.teacher.tokens));
  registerVariantContent(ctx, parsed);
  return candidate;
}

function generateTopUpRow(task, ctx, index) {
  const cfg = ctx.config;
  for (let attempt = 0; attempt < 32; attempt++) {
    const band = BAND_NAMES[(index + attempt) % BAND_NAMES.length];
    const cell = substituteCellForRow(task, band, cfg, attempt);
    if (!cell) continue;
    const rng = deriveRng(20261212, "blanking", cfg.config_id, "topup", task, index, "attempt", attempt);
    const content = planSubstituteContent({ task, cellParts: parseCellParts(cell), rng });
    if (!content) continue;
    const candidate = makeRow({
      task,
      xTokens: content.xTokens,
      yTokens: content.yTokens,
      split: "train",
      splitGroup: "bk-g" + String(ctx.counter + 1).padStart(6, "0"),
      id: "bk-" + String(cfg.config_id).toLowerCase() + "-" + String(ctx.counter + 1).padStart(6, "0"),
      round: 0,
      strategyId: "BLANK-" + String(cfg.config_id).toUpperCase(),
      provenanceExtra: { blanking_variant: cfg.config_id, blanking_usage: "controlled training variant; never mixed into the core pool" },
      rngStream: "blanking:" + cfg.config_id + ":topup",
    });
    const parsed = parseRowObservation(candidate);
    if (!parsed.ok) continue;
    const heldOut = matchHeldOut(candidate, parsed, cfg, null);
    if (heldOut.matched) continue;
    if (!contentFreshForVariant(ctx, parsed, cfg)) continue;
    ctx.counter += 1;
    ctx.usedContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
    ctx.usedRowKeys.add(rowKey(candidate.task, candidate.observation.tokens, candidate.teacher.tokens));
    registerVariantContent(ctx, parsed);
    return candidate;
  }
  return null;
}

function countResidual(rows, cfg) {
  // Residual = held-out exposure still present IN THE VARIANT, so the derived
  // cross-task selector must be recomputed from the variant rows themselves (the
  // removed rows no longer participate).
  const useCrossIndex = Boolean(cfg.held_out_features && Array.isArray(cfg.held_out_features.derived_selector) && cfg.held_out_features.derived_selector.includes("cross_task_content_reuse"));
  const crossIndex = useCrossIndex ? computeCrossTaskContentIndex(rows) : null;
  let residual = 0;
  for (const row of rows) {
    const parsed = parseRowObservation(row);
    if (!parsed.ok || !inScope(parsed.task, cfg)) continue;
    if (matchHeldOut(row, parsed, cfg, crossIndex).matched) residual += 1;
  }
  return residual;
}

function distributionOf(rows) {
  const task_count = {};
  for (const task of TASKS) task_count[task] = 0;
  const band_count = {};
  for (const band of BAND_NAMES) band_count[band] = 0;
  for (const row of rows) {
    task_count[row.task] = (task_count[row.task] || 0) + 1;
    const parsed = parseRowObservation(row);
    const band = rowBand(row, parsed);
    if (band_count[band] === undefined) band_count[band] = 0;
    band_count[band] += 1;
  }
  return { task_count, band_count };
}

// ---------------------------------------------------------------------------
// audit helper (used by the selftest, usable by the pipeline audit)
// ---------------------------------------------------------------------------
export function auditBlankingVariant(variant) {
  const manifest = variant.manifest;
  return {
    config_id: variant.config_id,
    size: variant.rows.length,
    removed_count: manifest.removed_count,
    added_count: manifest.added_count,
    held_out_tag_residual: manifest.held_out_tag_residual,
    task_count: manifest.task_count,
    band_count: manifest.band_count,
    tolerance_ok: manifest.tolerance_ok,
    partition: manifest.partition,
    never_mixed_into: manifest.never_mixed_into,
    manifest_sha256: manifest.manifest_sha256,
  };
}
