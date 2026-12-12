// src/audit/index.mjs -- deterministic audit suite for E019-DG-1 data-growth.
//
// Source of truth: SCHEMA.md section 4 (report shape), SCHEMA.md 1.2/1.3/7/8,
// PROTOCOL.md, BUILD_CONTRACT.md 2.4 (updated audit interface), 2.6 (pinned
// baselines shape), research/METRIC_DICTIONARY.md (frozen metric names),
// research/CONTRACT_RESOLUTION_ROUND1.md (C-03/C-04/C-07/C-10), and
// config/growth.config.json. Owned by audit-engineer; Node stdlib only.
//
// Interface:
//   auditRound({ round, newRows, poolRows, devRows, diagRows, config, plan,
//                baselines, verification, regenerationChecks, recoveryRound,
//                contentRegistry, regeneratedRows }) -> auditReport
//   auditPool({ poolRows, devRows, diagRows, config, baselines, planChain,
//               panels, plan, verification, regenerationChecks,
//               contentRegistry, regeneratedRows }) -> finalAuditReport
//
// Measurement-only: never repairs/rejects rows, never reads the clock, never
// uses randomness. Baselines are injected by src/eval/baselines.mjs; the audit
// only normalises/reports them. The Python verifier is the only authority on
// row correctness; hashes are presence-checked, never recomputed here.
//
// Determinism: report arrays are explicitly sorted, dynamic-key objects are
// built in sorted key order, no Date/clock/RNG/environment fields exist.

import {
  PROTOCOL_ID, TASKS, LENGTH_BANDS,
  SEP, EOS, PAD, X_TOKEN, Y_TOKEN, TEMPLATE_TOKENS,
  bandOfLength, taskUsesY, buildObservation, buildTarget,
  isSequenceOperand, isWellFormedFormula, formulaMetrics,
  relationClass, computeFeatures, allCells, CONCAT_RELATIONS,
} from "../protocol.mjs";
import { sha256Hex, canonicalJson, joinTokens, rowKey, TOKEN_SEP, roundTo } from "../util.mjs";

export const AUDIT_VERSION = "audit-1.1.0";
export const REPORT_VERSION = 1;

// METRIC_DICTIONARY.md section "Shortcut baselines": these four are the scored
// zero-parameter shortcut policies; symbolic_reference is host computation and
// is reported separately, never as a shortcut.
export const BASELINE_POLICIES = ["unigram", "copy_shift", "first_match", "length_only"];
export const BASELINE_SECONDARY = "symbolic_reference";
export const SPLIT_ORDER = ["train", "dev", "diag", "other"];

// strategies/SCHEMA.md section 2.3 closed-form AX1/S/a-a capacity.
export const A_A_CAPACITY = 100;
// CONTRACT_RESOLUTION_ROUND1 C-10: <= 80 of the 100-row capacity total.
export const A_A_PLANNED_HEADROOM_ROWS = 80;
export const SCARCITY_STRATEGY_ID = "DG-S05";

// CONTRACT_RESOLUTION_ROUND1 C-07 boundary sets.
export const BOUNDARY_SETS = {
  sequence: {},
  formula_node: {},
};
for (const band of LENGTH_BANDS) BOUNDARY_SETS.sequence[band.name] = dedupeSorted([band.min, band.min + 1, band.max - 1, band.max]);
const NODE_BANDS = [["S", 1, 3], ["M", 4, 5], ["L", 6, 8], ["XL", 9, 12]];
for (const [name, min, max] of NODE_BANDS) BOUNDARY_SETS.formula_node[name] = dedupeSorted([min, min + 1, max - 1, max]);

export function isBoundaryXLength(task, lenX) {
  if (task === "AX1") {
    const nodes = (lenX + 1) / 2; // formula token length 2n-1 -> generator node count n
    for (const entry of NODE_BANDS) {
      if (nodes >= entry[1] && nodes <= entry[2]) return BOUNDARY_SETS.formula_node[entry[0]].indexOf(nodes) >= 0;
    }
    return false;
  }
  const band = bandOfLength(lenX);
  return BOUNDARY_SETS.sequence[band].indexOf(lenX) >= 0;
}

const ROW_CONTENT_SEP = "|";
const FORMULA_CLASSES = ["atom", "chain_right", "chain_left", "balanced", "mixed"];
const SEQUENCE_CLASSES = ["primitive", "repeated", "periodic", "uniform"];

const FEATURE_FIELDS = [
  "len_x", "len_y", "len_out", "band_x", "band_y",
  "content_class_x", "content_class_y", "structure_class", "relation_class",
];

const CELL_IDS = allCells().map((cell) => cell.cell).sort();
const CELL_SET = new Set(CELL_IDS);
const CELL_BY_TASK = new Map(TASKS.map((task) => [task, allCells().filter((cell) => cell.task === task).map((cell) => cell.cell).sort()]));
const BAND_NAMES = LENGTH_BANDS.map((band) => band.name);

const AX1_CONSTRUCTIBLE_X_LENGTHS = Array.from({ length: 12 }, (_, index) => 2 * index + 1);
const SEQUENCE_CONSTRUCTIBLE_X_LENGTHS = Array.from({ length: 24 }, (_, index) => index + 1);

export const REPORT_TOP_LEVEL_KEYS = [
  "audit_version", "protocol", "mode", "round", "pool_size_after", "status",
  "summary", "inputs", "distribution", "uniqueness", "coverage",
  "class_distribution", "length_distribution", "length_detail",
  "structure_distribution", "relation_distribution",
  "formula_node_count_distribution", "formula_depth_distribution",
  "strategy_mix", "pool_metrics", "content_reuse", "novelty", "leakage",
  "split_isolation", "exposure_summary", "address_fixity",
  "address_fixity_detail", "address_fixity_metrics", "shortcut_baselines",
  "shortcut_baselines_by_metric", "shortcut_baseline_detail",
  "near_duplicates", "split_groups", "determinism", "verification",
  "feature_integrity", "warnings",
];

// ---------------------------------------------------------------------------
// deterministic helpers
// ---------------------------------------------------------------------------

function dedupeSorted(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const out = [];
  for (const value of sorted) if (out.length === 0 || out[out.length - 1] !== value) out.push(value);
  return out;
}

function increment(map, key, by) {
  map.set(key, (map.get(key) || 0) + (by === undefined ? 1 : by));
}

function sortedKeys(map) {
  return [...map.keys()].sort();
}

function sortedObject(map) {
  const out = {};
  for (const key of sortedKeys(map)) out[key] = map.get(key);
  return out;
}

function sortNumberObject(obj) {
  const out = {};
  for (const key of Object.keys(obj).sort()) out[key] = obj[key];
  return out;
}

function sortedStringObject(mapOfNumbers) {
  const out = {};
  for (const key of sortedKeys(mapOfNumbers)) out[key] = mapOfNumbers.get(key);
  return out;
}

function numericKeyObject(map) {
  const out = {};
  for (const key of [...map.keys()].sort((a, b) => a - b)) out[String(key)] = map.get(key);
  return out;
}

function histogramFromCounts(counts) {
  const map = new Map();
  for (const count of counts) increment(map, count);
  return numericKeyObject(map);
}

function round6(x) {
  return roundTo(x, 6);
}

function share(n, d) {
  return d > 0 ? round6(n / d) : 0;
}

function summarize(values) {
  if (values.length === 0) return { count: 0, min: null, max: null, mean: null, median: null };
  let min = values[0];
  let max = values[0];
  let sum = 0;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
    sum += value;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return { count: values.length, min, max, mean: round6(sum / values.length), median };
}

function bySampleId(a, b) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function featureEquals(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function rowsSha256(rows) {
  return sha256Hex(rows.length === 0 ? "" : rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
}

function canonicalSha(value) {
  return value === null || value === undefined ? null : sha256Hex(canonicalJson(value));
}

function splitRank(split) {
  const index = SPLIT_ORDER.indexOf(split);
  return index === -1 ? SPLIT_ORDER.length : index;
}

function splitPairKey(a, b) {
  const left = splitRank(a) <= splitRank(b) ? a : b;
  const right = splitRank(a) <= splitRank(b) ? b : a;
  return left + "|" + right;
}

function sortWarningsList(list) {
  list.sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || (a.message < b.message ? -1 : a.message > b.message ? 1 : 0));
  return list;
}

// ---------------------------------------------------------------------------
// row analysis
// ---------------------------------------------------------------------------

function normalizeSplit(split, fallback) {
  return typeof split === "string" && SPLIT_ORDER.indexOf(split) >= 0 ? split : fallback;
}

function contentKeyOperand(task, tokens) {
  return (task === "AX1" ? "fml:" : "seq:") + joinTokens(tokens);
}

function skeletonKeyOperand(task, tokens) {
  const first = new Map();
  const normalized = [];
  for (const token of tokens) {
    if (task === "AX1" && token === "I") { normalized.push("I"); continue; }
    if (!first.has(token)) first.set(token, first.size);
    normalized.push("#" + first.get(token));
  }
  return task + ":" + normalized.join(TOKEN_SEP);
}

function rowContentKey(a) {
  if (!a.parseOk) return null;
  return a.task + ROW_CONTENT_SEP + a.contentKeys.x + ROW_CONTENT_SEP + (a.contentKeys.y === null ? "" : a.contentKeys.y);
}

function parseObservation(row) {
  const task = row.task;
  if (!TASKS.includes(task)) throw new Error("unknown task: " + JSON.stringify(task));
  const observations = row.observation ? row.observation.tokens : null;
  if (!Array.isArray(observations) || observations.length === 0) throw new Error("missing observation.tokens");
  for (const token of observations) if (typeof token !== "string") throw new Error("non-string observation token");

  let xTokens;
  let yTokens = null;
  if (task === "COPY" || task === "REPEAT") {
    if (!(observations.length >= 4 && observations[1] === SEP && observations[2] === X_TOKEN)) throw new Error("bad single-operand layout");
    xTokens = observations.slice(3);
  } else if (task === "CONCAT") {
    if (!(observations.length >= 6 && observations[1] === SEP && observations[2] === X_TOKEN)) throw new Error("bad CONCAT layout");
    const sepIndex = observations.indexOf(SEP, 3);
    if (sepIndex < 0 || sepIndex <= 3) throw new Error("bad CONCAT layout: missing second SEP");
    if (observations[sepIndex + 1] !== Y_TOKEN || sepIndex + 2 > observations.length - 1) throw new Error("bad CONCAT layout: missing y region");
    xTokens = observations.slice(3, sepIndex);
    yTokens = observations.slice(sepIndex + 2);
    if (yTokens.length === 0) throw new Error("empty Y operand");
  } else {
    if (observations.length < 10) throw new Error("bad AX1 layout: too short");
    for (let i = 0; i < TEMPLATE_TOKENS.length; i += 1) {
      if (observations[1 + i] !== TEMPLATE_TOKENS[i]) throw new Error("bad AX1 template at index " + (1 + i));
    }
    if (observations[6] !== SEP || observations[7] !== X_TOKEN) throw new Error("bad AX1 layout after template");
    const sepIndex = observations.indexOf(SEP, 8);
    if (sepIndex < 0 || sepIndex <= 8) throw new Error("bad AX1 layout: missing operand SEP");
    if (observations[sepIndex + 1] !== Y_TOKEN || sepIndex + 2 > observations.length - 1) throw new Error("bad AX1 layout: missing y region");
    xTokens = observations.slice(8, sepIndex);
    yTokens = observations.slice(sepIndex + 2);
    if (yTokens.length === 0) throw new Error("empty Y operand");
  }
  if (xTokens.length === 0) throw new Error("empty X operand");
  if (task === "AX1") {
    if (!isWellFormedFormula(xTokens)) throw new Error("X is not a well-formed prefix formula");
    if (!isWellFormedFormula(yTokens)) throw new Error("Y is not a well-formed prefix formula");
  } else {
    if (!isSequenceOperand(xTokens)) throw new Error("X is not a valid sequence operand (alphabet/cap)");
    if (yTokens !== null && !isSequenceOperand(yTokens)) throw new Error("Y is not a valid sequence operand (alphabet/cap)");
  }
  const expectedObservation = buildObservation({ task, xTokens, yTokens: yTokens === null ? null : yTokens });
  if (joinTokens(expectedObservation) !== joinTokens(observations)) throw new Error("observation does not match the canonical layout");
  const features = computeFeatures({ task, xTokens, yTokens: taskUsesY(task) ? yTokens : null });
  return { task, xTokens, yTokens, features };
}

function computeCell(task, xTokens, yTokens) {
  const band = bandOfLength(xTokens.length);
  if (task === "COPY" || task === "REPEAT") return { cell: task + "/" + band, relation: null };
  if (task === "CONCAT") {
    const relation = relationClass(xTokens, yTokens);
    if (!CONCAT_RELATIONS.includes(relation)) return { cell: null, relation };
    return { cell: "CONCAT/" + band + "/" + relation, relation };
  }
  const shape = (xTokens.length === 1 ? "a" : "c") + "-" + (yTokens.length === 1 ? "a" : "c");
  return { cell: "AX1/" + band + "/" + shape, relation: null };
}

function layoutOf(task, lenX, lenY) {
  if (task === "AX1") return { x_start: 8, x_len: lenX, y_start: 8 + lenX + 2, y_len: lenY };
  if (task === "CONCAT") return { x_start: 3, x_len: lenX, y_start: 3 + lenX + 2, y_len: lenY };
  return { x_start: 3, x_len: lenX, y_start: null, y_len: null };
}

function analyzeRow(row, fallbackSplit) {
  const analysis = {
    row,
    id: typeof row.id === "string" ? row.id : String(row.id === undefined ? "" : row.id),
    task: row.task,
    split: normalizeSplit(row.split, fallbackSplit),
    strategy_id: typeof row.strategy_id === "string" && row.strategy_id.length > 0 ? row.strategy_id : null,
    declared_cell: typeof row.cell === "string" ? row.cell : null,
    protocol: typeof row.protocol === "string" ? row.protocol : null,
    parseOk: false,
    parseError: null,
    xTokens: null,
    yTokens: null,
    features: null,
    formulaX: null,
    formulaY: null,
    cell: null,
    relation: null,
    layoutMatches: true,
    declaredRowKey: null,
    canonicalRowKey: null,
    effectiveRowKey: null,
    contentKeys: { x: null, y: null },
    skeletonKeys: { x: null, y: null },
    eosIssues: [],
    targetMatches: null,
    issues: [],
    fieldMismatches: [],
    missingFeatureFields: [],
    exposureMismatches: [],
    rowKeyDeclaredPresent: false,
    rowKeyDeclaredMatches: null,
  };
  const observations = row.observation && Array.isArray(row.observation.tokens) ? row.observation.tokens : null;
  const targets = row.teacher && Array.isArray(row.teacher.tokens) ? row.teacher.tokens : null;
  if (observations && targets && observations.length > 0 && targets.length > 0) analysis.canonicalRowKey = rowKey(row.task, observations, targets);
  const declaredFeatures = row.features && typeof row.features === "object" ? row.features : null;
  if (declaredFeatures && typeof declaredFeatures.row_key === "string" && declaredFeatures.row_key.length > 0) {
    analysis.declaredRowKey = declaredFeatures.row_key;
    analysis.rowKeyDeclaredPresent = true;
    analysis.rowKeyDeclaredMatches = analysis.canonicalRowKey === declaredFeatures.row_key;
  }
  analysis.effectiveRowKey = analysis.declaredRowKey !== null ? analysis.declaredRowKey : analysis.canonicalRowKey;
  if (row.teacher && row.teacher.eos !== undefined && row.teacher.eos !== true) analysis.eosIssues.push("teacher.eos is not true");
  try {
    const parsed = parseObservation(row);
    analysis.parseOk = true;
    analysis.xTokens = parsed.xTokens;
    analysis.yTokens = parsed.yTokens;
    analysis.features = parsed.features;
    analysis.contentKeys.x = contentKeyOperand(row.task, parsed.xTokens);
    analysis.skeletonKeys.x = skeletonKeyOperand(row.task, parsed.xTokens);
    if (parsed.yTokens !== null) {
      analysis.contentKeys.y = contentKeyOperand(row.task, parsed.yTokens);
      analysis.skeletonKeys.y = skeletonKeyOperand(row.task, parsed.yTokens);
    }
    const cellInfo = computeCell(row.task, parsed.xTokens, parsed.yTokens);
    analysis.cell = cellInfo.cell;
    analysis.relation = cellInfo.relation;
    if (row.task === "AX1") {
      analysis.formulaX = formulaMetrics(parsed.xTokens);
      analysis.formulaY = formulaMetrics(parsed.yTokens);
    }
    const expectedLayout = layoutOf(row.task, parsed.xTokens.length, parsed.yTokens === null ? 0 : parsed.yTokens.length);
    const declaredLayout = row.observation && row.observation.layout;
    if (!declaredLayout || typeof declaredLayout !== "object") {
      analysis.layoutMatches = false;
      analysis.issues.push("missing observation.layout");
    } else {
      for (const key of Object.keys(expectedLayout)) {
        if (expectedLayout[key] !== null && declaredLayout[key] !== expectedLayout[key]) analysis.layoutMatches = false;
      }
    }
    const expectedTarget = buildTarget({ task: row.task, xTokens: parsed.xTokens, yTokens: parsed.yTokens });
    if (targets) {
      analysis.targetMatches = joinTokens(expectedTarget) === joinTokens(targets);
      if (!analysis.targetMatches) analysis.issues.push("teacher tokens do not match the protocol target recomputation");
      if (targets[targets.length - 1] !== EOS) analysis.eosIssues.push("teacher does not end with <eos>");
      if (targets.indexOf(EOS) !== targets.length - 1) analysis.eosIssues.push("teacher has <eos> not exactly once at end");
      if (targets.includes(PAD)) analysis.eosIssues.push("teacher contains <pad>");
    } else {
      analysis.eosIssues.push("missing teacher.tokens");
    }
    if (!declaredFeatures) {
      analysis.missingFeatureFields = FEATURE_FIELDS.slice();
      analysis.issues.push("missing features object");
    } else {
      for (const field of FEATURE_FIELDS) {
        const has = Object.prototype.hasOwnProperty.call(declaredFeatures, field) && declaredFeatures[field] !== undefined;
        if (!has) analysis.missingFeatureFields.push(field);
        else if (!featureEquals(declaredFeatures[field], parsed.features[field])) {
          analysis.fieldMismatches.push({ field, declared: declaredFeatures[field], recomputed: parsed.features[field] });
        }
      }
      if (Array.isArray(declaredFeatures.exposures)) {
        const declaredSorted = [...declaredFeatures.exposures].sort();
        const recomputedSorted = [...parsed.features.exposures].sort();
        if (joinTokens(declaredSorted) !== joinTokens(recomputedSorted)) analysis.exposureMismatches.push({ declared: declaredSorted, recomputed: recomputedSorted });
      } else {
        analysis.missingFeatureFields.push("exposures");
      }
    }
    if (analysis.declaredRowKey === null) analysis.missingFeatureFields.push("row_key");
    if (analysis.declared_cell !== null && analysis.cell !== null && analysis.declared_cell !== analysis.cell) analysis.issues.push("declared cell differs from recomputation");
  } catch (err) {
    analysis.parseOk = false;
    analysis.parseError = String(err && err.message ? err.message : err);
  }
  if (row.protocol !== PROTOCOL_ID) analysis.issues.push("row protocol is not " + PROTOCOL_ID);
  return analysis;
}

function analyzeRows(rows, fallbackSplit) {
  const out = [];
  for (const row of rows) out.push(analyzeRow(row, fallbackSplit));
  return out;
}

function parsedRows(analyses) {
  return analyses.filter((analysis) => analysis.parseOk);
}

// ---------------------------------------------------------------------------
// uniqueness
// ---------------------------------------------------------------------------

function duplicateStats(analyses, keyFn) {
  const groups = new Map();
  for (const analysis of analyses) {
    const key = keyFn(analysis);
    if (key === null) continue;
    if (!groups.has(key)) groups.set(key, { key, rows: [] });
    groups.get(key).rows.push(analysis);
  }
  let duplicateRows = 0;
  let duplicateGroups = 0;
  const samples = [];
  for (const entry of groups.values()) {
    if (entry.rows.length <= 1) continue;
    duplicateGroups += 1;
    duplicateRows += entry.rows.length - 1;
    samples.push(entry);
  }
  samples.sort((a, b) => (b.rows.length - a.rows.length) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return {
    duplicateRows,
    duplicateGroups,
    samples: samples.slice(0, 20).map((entry) => ({
      row_key: entry.key,
      count: entry.rows.length,
      splits: [...new Set(entry.rows.map((analysis) => analysis.split))].sort(),
      sample_ids: entry.rows.map((analysis) => analysis.id).sort().slice(0, 10),
    })),
  };
}

function computeUniqueness(analyses) {
  const exact = duplicateStats(analyses, (analysis) => analysis.canonicalRowKey);
  const declaredKey = duplicateStats(analyses, (analysis) => analysis.effectiveRowKey);
  let declaredPresent = 0;
  let declaredMatches = 0;
  let declaredMismatches = 0;
  const mismatchSamples = [];
  for (const analysis of analyses) {
    if (!analysis.rowKeyDeclaredPresent) continue;
    declaredPresent += 1;
    if (analysis.rowKeyDeclaredMatches) declaredMatches += 1;
    else {
      declaredMismatches += 1;
      if (mismatchSamples.length < 10) mismatchSamples.push({ id: analysis.id, declared: analysis.declaredRowKey, recomputed: analysis.canonicalRowKey });
    }
  }
  return {
    rows_checked: analyses.length,
    exact_duplicate_rows: exact.duplicateRows,
    row_key_duplicate_rows: declaredKey.duplicateRows,
    row_key_duplicates: declaredMismatches,
    exact_duplicate_groups: exact.duplicateGroups,
    row_key_duplicate_groups: declaredKey.duplicateGroups,
    duplicate_groups: exact.samples,
    row_key_duplicate_groups_sample: declaredKey.samples,
    row_key_consistency: {
      canonical_form: "util.rowKey: task + U+001E + joinTokens(observation.tokens) + U+001E + joinTokens(teacher.tokens)",
      declared_present: declaredPresent,
      declared_matches_canonical: declaredMatches,
      declared_mismatches: declaredMismatches,
      mismatch_samples: mismatchSamples,
      metric_dictionary_names: {
        "uniqueness.exact_duplicate_rows": "canonical row_key duplicate extra rows",
        "uniqueness.row_key_duplicates": "declared features.row_key disagrees with recomputation",
      },
      effective_key_source: "declared features.row_key when present (matches src/pipeline/lib.mjs rowKeyOfRow), else canonical util.rowKey recomputation",
    },
  };
}

// ---------------------------------------------------------------------------
// leakage / split isolation
// ---------------------------------------------------------------------------

function emptySplitPairs() {
  const out = {};
  for (let i = 0; i < SPLIT_ORDER.length; i += 1) {
    for (let j = i + 1; j < SPLIT_ORDER.length; j += 1) out[SPLIT_ORDER[i] + "|" + SPLIT_ORDER[j]] = { keys: 0, rows: 0 };
  }
  return out;
}

function crossSplitStats(analyses, keyFn) {
  const keys = new Map();
  for (const analysis of analyses) {
    const key = keyFn(analysis);
    if (key === null) continue;
    if (!keys.has(key)) keys.set(key, { key, splits: new Map() });
    increment(keys.get(key).splits, analysis.split);
  }
  const byPair = emptySplitPairs();
  const samples = [];
  let crossSplitKeys = 0;
  for (const entry of keys.values()) {
    const present = sortedKeys(entry.splits);
    if (present.length <= 1) continue;
    crossSplitKeys += 1;
    for (let i = 0; i < present.length; i += 1) {
      for (let j = i + 1; j < present.length; j += 1) {
        const pairKey = splitPairKey(present[i], present[j]);
        byPair[pairKey].keys += 1;
        byPair[pairKey].rows += (entry.splits.get(present[i]) || 0) + (entry.splits.get(present[j]) || 0);
      }
    }
    if (samples.length < 20) {
      const rowsInSplit = {};
      for (const split of present) rowsInSplit[split] = entry.splits.get(split) || 0;
      samples.push({ key: entry.key, splits: present, rows_in_split: sortNumberObject(rowsInSplit) });
    }
  }
  samples.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { keys, byPair, crossSplitKeys, samples };
}

function byPairObject(byPair) {
  const out = {};
  for (const key of Object.keys(byPair).sort()) out[key] = byPair[key];
  return out;
}

function forbiddenPair(a, b, cfg) {
  const pair = [a, b];
  return pair.indexOf(cfg.trainTag) >= 0 && (pair.indexOf(cfg.devTag) >= 0 || pair.indexOf(cfg.diagTag) >= 0);
}

function forbiddenKeySet(stats, cfg) {
  const set = new Set();
  for (const entry of stats.keys.values()) {
    const present = sortedKeys(entry.splits);
    for (let i = 0; i < present.length; i += 1) {
      for (let j = i + 1; j < present.length; j += 1) {
        if (forbiddenPair(present[i], present[j], cfg)) { set.add(entry.key); break; }
      }
      if (set.has(entry.key)) break;
    }
  }
  return set;
}

function computeLeakage(analyses, config) {
  const cfg = { trainTag: config.splits.train_tag, devTag: config.splits.dev_tag, diagTag: config.splits.diag_tag };
  const exact = crossSplitStats(analyses, (analysis) => analysis.canonicalRowKey);
  const contentX = crossSplitStats(analyses, (analysis) => (analysis.parseOk ? analysis.contentKeys.x : null));
  const contentY = crossSplitStats(analyses, (analysis) => (analysis.parseOk ? analysis.contentKeys.y : null));
  const rowContent = crossSplitStats(analyses, (analysis) => (analysis.parseOk ? rowContentKey(analysis) : null));
  const skeleton = crossSplitStats(analyses, (analysis) => (analysis.parseOk ? analysis.skeletonKeys.x : null));
  const forbiddenContentKeys = new Set([...forbiddenKeySet(contentX, cfg), ...forbiddenKeySet(contentY, cfg)]);
  const forbiddenRowContentKeys = forbiddenKeySet(rowContent, cfg);
  const unionContentKeys = new Set([...forbiddenContentKeys, ...forbiddenRowContentKeys]);
  let forbiddenContentRows = 0;
  for (const analysis of analyses) {
    if (analysis.split !== cfg.devTag && analysis.split !== cfg.diagTag) continue;
    if (!analysis.parseOk) continue;
    if ([analysis.contentKeys.x, analysis.contentKeys.y].filter((key) => key !== null).some((key) => forbiddenContentKeys.has(key))) forbiddenContentRows += 1;
  }
  const thresholds = config.audit || {};
  const maxExact = typeof thresholds.max_cross_split_exact_collisions === "number" ? thresholds.max_cross_split_exact_collisions : 0;
  const maxContent = typeof thresholds.max_cross_split_content_collisions === "number" ? thresholds.max_cross_split_content_collisions : 0;
  return {
    cross_split_exact: exact.crossSplitKeys,
    cross_split_exact_rows: Object.values(exact.byPair).reduce((sum, pair) => sum + pair.rows, 0),
    cross_split_content: unionContentKeys.size,
    cross_split_content_operand_keys: forbiddenContentKeys.size,
    cross_split_content_row_keys: forbiddenRowContentKeys.size,
    cross_split_content_rows: forbiddenContentRows,
    cross_split_skeleton_keys: skeleton.crossSplitKeys,
    thresholds: { max_cross_split_exact: maxExact, max_cross_split_content: maxContent },
    allowed: { exact: exact.crossSplitKeys <= maxExact, content: unionContentKeys.size <= maxContent },
    by_pair: {
      exact: byPairObject(exact.byPair),
      content_operand_x: byPairObject(contentX.byPair),
      content_operand_y: byPairObject(contentY.byPair),
      content_row: byPairObject(rowContent.byPair),
      skeleton: byPairObject(skeleton.byPair),
    },
    collision_samples: {
      exact: exact.samples,
      content_operand: [...contentX.samples, ...contentY.samples].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).slice(0, 20),
      content_row: rowContent.samples,
      skeleton: skeleton.samples.slice(0, 10),
    },
    notes: [
      "cross_split_exact counts distinct exact row contents (util.rowKey) present in >1 split; cross_split_exact_rows sums per-pair row counts.",
      "cross_split_content counts distinct operand content keys (kind-aware seq:/fml: + joinTokens) and row-level content keys (task|X|Y) found in train and in dev and/or diag; the row-level set is a subset of the operand-level set.",
      "forbidden pairs are train-vs-dev and train-vs-diag (SCHEMA section 7); dev-vs-diag collisions are reported in by_pair but not forbidden.",
      "skeleton overlap is reported and is never a forbidden condition (declared correlated-diagnostic risk, SCHEMA section 7).",
    ],
  };
}

function computeSplitIsolation(analyses, config) {
  const trainTag = config.splits.train_tag;
  const devTag = config.splits.dev_tag;
  const diagTag = config.splits.diag_tag;
  const trainRows = analyses.filter((analysis) => analysis.split === trainTag);
  const devRows = analyses.filter((analysis) => analysis.split === devTag);
  const diagRows = analyses.filter((analysis) => analysis.split === diagTag);
  const trainKeys = new Set(trainRows.map((analysis) => analysis.canonicalRowKey).filter((key) => key !== null));
  const trainRowContent = new Set(trainRows.map((analysis) => rowContentKey(analysis)).filter((key) => key !== null));
  const trainSkeletons = new Set();
  for (const analysis of parsedRows(trainRows)) {
    if (analysis.skeletonKeys.x !== null) trainSkeletons.add(analysis.skeletonKeys.x);
    if (analysis.skeletonKeys.y !== null) trainSkeletons.add(analysis.skeletonKeys.y);
  }
  const collisions = (rows) => rows.filter((analysis) => (analysis.canonicalRowKey !== null && trainKeys.has(analysis.canonicalRowKey)) || (rowContentKey(analysis) !== null && trainRowContent.has(rowContentKey(analysis)))).length;
  const skeletonStats = (rows) => {
    const keys = new Set();
    for (const analysis of parsedRows(rows)) {
      if (analysis.skeletonKeys.x !== null) keys.add(analysis.skeletonKeys.x);
      if (analysis.skeletonKeys.y !== null) keys.add(analysis.skeletonKeys.y);
    }
    let distinct = 0;
    let overlap = 0;
    for (const key of keys) {
      distinct += 1;
      if (trainSkeletons.has(key)) overlap += 1;
    }
    const rowMatches = parsedRows(rows).filter((analysis) => (analysis.skeletonKeys.x !== null && trainSkeletons.has(analysis.skeletonKeys.x)) || (analysis.skeletonKeys.y !== null && trainSkeletons.has(analysis.skeletonKeys.y))).length;
    return { distinct_skeleton_keys: distinct, overlapping_skeleton_keys: overlap, skeleton_key_share: share(overlap, distinct), rows: rows.length, rows_with_overlapping_skeleton: rowMatches, row_share: share(rowMatches, rows.length) };
  };
  return {
    split_isolation: {
      dev_collisions: collisions(devRows),
      diag_collisions: collisions(diagRows),
      dev_rows: devRows.length,
      diag_rows: diagRows.length,
      skeleton_overlap: {
        dev: skeletonStats(devRows),
        diag: skeletonStats(diagRows),
        combined: skeletonStats([...devRows, ...diagRows]),
        note: "share of dev/diag structural skeletons also present in train (reported, not forbidden per SCHEMA section 7)",
      },
      metric_dictionary_names: {
        "split_isolation.dev_collisions": "dev rows whose canonical row_key or row-level canonical content appears in train",
        "split_isolation.diag_collisions": "same for diagnostic panels",
        "split_isolation.skeleton_overlap": "dev/diag structural skeleton overlap share with train",
      },
      note: "no sealed final test exists for this round; dev/diag are public correlated diagnostics",
    },
  };
}

// ---------------------------------------------------------------------------
// coverage and floors
// ---------------------------------------------------------------------------

function requiredCellIds(config, extraWarnings) {
  const required = config.coverage ? config.coverage.required_cells : undefined;
  if (required === "all" || required === undefined || required === null) return CELL_IDS.slice();
  if (Array.isArray(required)) {
    const valid = required.filter((cell) => CELL_SET.has(cell)).sort();
    if (valid.length !== required.length) {
      extraWarnings.push({ code: "COVERAGE_REQUIRED_CELLS_INVALID", severity: "warn", message: "config coverage.required_cells contains unknown cell ids", details: { unknown: required.filter((cell) => !CELL_SET.has(cell)).sort() } });
    }
    return valid;
  }
  return CELL_IDS.slice();
}

function cellCounts(analyses) {
  const map = new Map();
  for (const analysis of analyses) if (analysis.parseOk && analysis.cell !== null) increment(map, analysis.cell);
  return map;
}

function countsObject(map) {
  const out = {};
  for (const cell of CELL_IDS) out[cell] = map.get(cell) || 0;
  return out;
}

function computeCoverage(primary, cumulative, config, mode, extraWarnings, recoveryRound) {
  const required = requiredCellIds(config, extraWarnings);
  const counts = cellCounts(primary);
  const cumulativeCounts = cumulative === null ? null : cellCounts(cumulative);
  const emptyCells = required.filter((cell) => (counts.get(cell) || 0) === 0);
  const observedCells = required.filter((cell) => (counts.get(cell) || 0) > 0).length;
  const requiredValues = required.map((cell) => counts.get(cell) || 0);
  const minOfRequired = requiredValues.length === 0 ? 0 : requiredValues.reduce((min, value) => (value < min ? value : min), requiredValues[0]);
  const maxOfRequired = requiredValues.length === 0 ? 0 : requiredValues.reduce((max, value) => (value > max ? value : max), requiredValues[0]);

  const perRoundFloor = config.coverage.per_round_cell_min;
  const perRoundViolations = required.filter((cell) => (counts.get(cell) || 0) < perRoundFloor).map((cell) => ({ cell, count: counts.get(cell) || 0, floor: perRoundFloor }));
  const floorChecks = {
    per_round_cell_min: { floor: perRoundFloor, checked_against: mode === "round" ? "new_rows" : "pool_rows", violations: perRoundViolations, met: perRoundViolations.length === 0 },
  };
  const poolOnly = { cellsBelowFloor: null, classBelowFloor: null, lengthBelowFloor: null };

  if (mode === "pool") {
    const finalFloor = config.coverage.final_cell_min;
    const finalViolations = required.filter((cell) => (counts.get(cell) || 0) < finalFloor).map((cell) => ({ cell, count: counts.get(cell) || 0, floor: finalFloor }));
    floorChecks.final_cell_min = { floor: finalFloor, checked_against: "pool_rows", violations: finalViolations, met: finalViolations.length === 0 };
    poolOnly.cellsBelowFloor = finalViolations.map((entry) => entry.cell);

    const classFloor = config.coverage.final_class_min_per_task;
    const classOverrides = config.coverage.final_class_floor_overrides || {};
    const classFloorFor = (task, cls) => {
      const keyed = classOverrides[task + "." + cls];
      if (typeof keyed === "number") return keyed;
      return typeof classOverrides[cls] === "number" ? classOverrides[cls] : classFloor;
    };
    const classViolations = [];
    for (const task of TASKS) {
      const classMap = new Map();
      for (const analysis of parsedRows(primary)) {
        if (analysis.task !== task) continue;
        increment(classMap, analysis.features.content_class_x);
      }
      const expectedClasses = task === "AX1" ? FORMULA_CLASSES : SEQUENCE_CLASSES;
      for (const cls of expectedClasses) {
        const got = classMap.get(cls) || 0;
        const floor = classFloorFor(task, cls);
        if (got < floor) classViolations.push({ task, class: cls, count: got, floor });
      }
    }
    floorChecks.final_class_min_per_task = { floor: classFloor, floor_overrides: sortNumberObject(classOverrides), checked_against: "recomputed content_class_x", violations: classViolations, met: classViolations.length === 0, note: "class-specific floors may override the default; the uniform sequence class is capacity-bounded and has a disclosed lower floor" };
    poolOnly.classBelowFloor = classViolations.map((entry) => entry.task + "." + entry.class);

    const lengthFloor = config.coverage.final_length_value_min;
    const lengthOverrides = config.coverage.final_length_value_min_overrides || {};
    const lengthFloorFor = (task, length) => {
      const key = task + "." + length;
      return typeof lengthOverrides[key] === "number" ? lengthOverrides[key] : lengthFloor;
    };
    const lengthViolations = [];
    const constructible = {};
    for (const task of TASKS) {
      const allowed = task === "AX1" ? AX1_CONSTRUCTIBLE_X_LENGTHS : SEQUENCE_CONSTRUCTIBLE_X_LENGTHS;
      constructible[task] = allowed.slice();
      const byLength = new Map();
      for (const analysis of parsedRows(primary)) {
        if (analysis.task !== task) continue;
        increment(byLength, analysis.xTokens.length);
      }
      for (const length of allowed) {
        if (length < 2) continue;
        const got = byLength.get(length) || 0;
        const floor = lengthFloorFor(task, length);
        if (got < floor) lengthViolations.push({ task, length, count: got, floor });
      }
    }
    floorChecks.final_length_value_min = { floor: lengthFloor, checked_against: "recomputed len_x", excluded_lengths: [1], excluded_reason: "length 1 capacity is governed by coverage.final_single_length_floor", constructible_lengths: constructible, violations: lengthViolations, met: lengthViolations.length === 0 };
    poolOnly.lengthBelowFloor = lengthViolations.map((entry) => entry.task + "." + entry.length);

    const singleFloors = config.coverage.final_single_length_floor || {};
    const singleChecks = {};
    const singleViolations = [];
    for (const key of Object.keys(singleFloors).sort()) {
      const dot = key.indexOf(".");
      const task = dot >= 0 ? key.slice(0, dot) : key;
      const spec = dot >= 0 ? key.slice(dot + 1) : "";
      const floor = singleFloors[key];
      let got = 0;
      if (spec === "len1") for (const analysis of parsedRows(primary)) if (analysis.task === task && analysis.xTokens.length === 1) got += 1;
      singleChecks[key] = { task, spec, floor, count: got, met: got >= floor };
      if (got < floor) singleViolations.push({ key, task, spec, count: got, floor });
    }
    floorChecks.final_single_length_floor = { checked_against: "recomputed len_x", checks: sortNumberObject(singleChecks), violations: singleViolations, met: singleViolations.length === 0 };
  }

  const byTask = {};
  for (const task of TASKS) {
    const taskCells = CELL_BY_TASK.get(task);
    const taskCounts = {};
    let taskObserved = 0;
    for (const cell of taskCells) {
      const count = counts.get(cell) || 0;
      taskCounts[cell] = count;
      if (count > 0) taskObserved += 1;
    }
    byTask[task] = { required_cells: taskCells.length, observed_cells: taskObserved, cell_counts: sortNumberObject(taskCounts), empty_cells: taskCells.filter((cell) => (counts.get(cell) || 0) === 0) };
  }

  const unmapped = parsedRows(primary).filter((analysis) => analysis.cell === null);
  const unknownDeclaredCells = new Map();
  for (const analysis of parsedRows(primary)) if (analysis.declared_cell !== null && !CELL_SET.has(analysis.declared_cell)) increment(unknownDeclaredCells, analysis.declared_cell);

  // CONTRACT_RESOLUTION C-10: AX1/S/a-a capacity, per-round cap, headroom.
  const aACell = "AX1/S/a-a";
  const caps = config.coverage.cell_round_caps || {};
  const roundCap = typeof caps[aACell] === "number" ? caps[aACell] : null;
  const recoveryExcludes = Array.isArray(config.coverage.recovery_rounds_cell_excludes) ? config.coverage.recovery_rounds_cell_excludes.slice().sort() : [];
  const aARows = counts.get(aACell) || 0;
  const roundCapViolations = [];
  const plannedRounds = Number(config.rounds && config.rounds.total);
  for (const cell of Object.keys(caps).sort()) {
    const cap = caps[cell];
    if (typeof cap !== "number") continue;
    const rows = counts.get(cell) || 0;
    const effectiveCap = mode === "round" ? cap : cap * plannedRounds;
    if (rows > effectiveCap) roundCapViolations.push({ cell, rows, cap: effectiveCap, round_cap: cap, planned_rounds: plannedRounds, scope: mode === "round" ? "new_rows" : "pool_rows" });
  }
  const recoveryViolations = [];
  if (recoveryRound === true) {
    for (const cell of recoveryExcludes) {
      const rows = counts.get(cell) || 0;
      if (rows > 0) recoveryViolations.push({ cell, rows, reason: "recovery round may not add rows to this cell (CONTRACT_RESOLUTION C-10)" });
    }
  }
  const aA = {
    cell: aACell,
    rows: aARows,
    scope: mode === "round" ? "new_rows" : "pool_rows",
    capacity: A_A_CAPACITY,
    capacity_source: "strategies/SCHEMA.md section 2.3 closed-form AX1/S/a-a capacity",
    round_cap: roundCap,
    round_cap_source: "config.coverage.cell_round_caps",
    planned_headroom_rows: A_A_PLANNED_HEADROOM_ROWS,
    planned_headroom_source: "CONTRACT_RESOLUTION_ROUND1 C-10",
    fill_of_capacity: share(aARows, A_A_CAPACITY),
    headroom_remaining: A_A_CAPACITY - aARows,
    recovery_round_cell_excluded: recoveryExcludes.indexOf(aACell) >= 0,
    round_cap_exceeded: roundCap !== null && aARows > (mode === "round" ? roundCap : roundCap * plannedRounds),
  };
  if (mode === "round") {
    aA.projection_if_every_round_at_cap = roundCap === null ? null : roundCap * config.rounds.total;
    aA.projection_fill_of_capacity = aA.projection_if_every_round_at_cap === null ? null : share(aA.projection_if_every_round_at_cap, A_A_CAPACITY);
  }

  const out = {
    required_cells: required.length,
    observed_cells: observedCells,
    empty_cells: emptyCells,
    cell_counts: countsObject(counts),
    cell_min: minOfRequired,
    min_cell_count: minOfRequired,
    max_cell_count: maxOfRequired,
    cells_below_floor: poolOnly.cellsBelowFloor,
    class_below_floor: poolOnly.classBelowFloor,
    length_below_floor: poolOnly.lengthBelowFloor,
    by_task: byTask,
    floor_checks: floorChecks,
    a_a: aA,
    cell_round_caps: { caps: sortNumberObject(caps), violations: roundCapViolations },
    recovery_round_excludes: { cells: recoveryExcludes, violations: recoveryViolations, recovery_round: recoveryRound === true },
    unmapped_rows: {
      count: unmapped.length,
      note: "rows whose recomputed (task, band, relation/shape) is not a valid v1 cell (mixed_overlap is the only reachable case and is a defect; see pool_metrics.mixed_overlap_rows)",
      samples: unmapped.map((analysis) => ({ id: analysis.id, task: analysis.task, relation: analysis.relation })).sort(bySampleId).slice(0, 20),
    },
    unknown_declared_cells: { count: [...unknownDeclaredCells.values()].reduce((sum, value) => sum + value, 0), values: sortedObject(unknownDeclaredCells) },
    metric_dictionary_names: {
      "coverage.cell_min": "min rows per cell over all 42 cells (pool mode; per_round_cell_min checked separately in round mode)",
      "coverage.cells_below_floor": "cell ids below coverage.final_cell_min",
      "coverage.class_below_floor": "task.class pairs below coverage.final_class_min_per_task",
      "coverage.length_below_floor": "task.length pairs below coverage.final_length_value_min",
    },
  };
  if (cumulativeCounts !== null) out.pool_cell_counts = countsObject(cumulativeCounts);
  return out;
}

// ---------------------------------------------------------------------------
// distributions
// ---------------------------------------------------------------------------

function fixedBandsObject(bands) {
  const out = {};
  for (const band of BAND_NAMES) out[band] = bands[band] || 0;
  return out;
}

function computeLengthDistribution(primary) {
  const lengthDistribution = {};
  const detail = { by_task: {} };
  const boundaryByTask = {};
  const boundaryByValue = new Map();
  let boundaryRows = 0;
  for (const task of TASKS) {
    const bandMap = new Map(BAND_NAMES.map((band) => [band, 0]));
    const xValueMap = new Map();
    const yValueMap = new Map();
    const yBandMap = new Map();
    const targetLengths = [];
    const rows = parsedRows(primary).filter((analysis) => analysis.task === task);
    for (const analysis of rows) {
      bandMap.set(analysis.features.band_x, (bandMap.get(analysis.features.band_x) || 0) + 1);
      increment(xValueMap, analysis.xTokens.length);
      if (analysis.yTokens !== null) {
        increment(yValueMap, analysis.yTokens.length);
        increment(yBandMap, analysis.features.band_y);
      }
      targetLengths.push(analysis.features.len_out);
      if (isBoundaryXLength(task, analysis.xTokens.length)) {
        boundaryRows += 1;
        boundaryByTask[task] = (boundaryByTask[task] || 0) + 1;
        increment(boundaryByValue, task === "AX1" ? (analysis.xTokens.length + 1) / 2 : analysis.xTokens.length);
      }
    }
    const bands = fixedBandsObject(Object.fromEntries(bandMap));
    lengthDistribution[task] = bands;
    const bandShares = {};
    for (const band of BAND_NAMES) bandShares[band] = share(bands[band], rows.length);
    detail.by_task[task] = {
      rows: rows.length,
      x_band_counts: bands,
      x_band_shares: bandShares,
      x_value_counts: numericKeyObject(xValueMap),
      y_band_counts: taskUsesY(task) ? fixedBandsObject(Object.fromEntries(yBandMap)) : null,
      y_value_counts: taskUsesY(task) ? numericKeyObject(yValueMap) : null,
      constructible_x_lengths: task === "AX1" ? AX1_CONSTRUCTIBLE_X_LENGTHS.slice() : SEQUENCE_CONSTRUCTIBLE_X_LENGTHS.slice(),
      target_length: summarize(targetLengths),
    };
  }
  detail.boundary_lengths = {
    definition: "CONTRACT_RESOLUTION C-07: sequence boundary values per band = {min,min+1,max-1,max}; formula node-count boundary per node band {min,min+1,max-1,max} with node bands S 1-3, M 4-5, L 6-8, XL 9-12 (AX1 value recorded here is the generator node count (len_x+1)/2)",
    boundary_sets: { sequence: BOUNDARY_SETS.sequence, formula_node: BOUNDARY_SETS.formula_node },
    rows: boundaryRows,
    share: share(boundaryRows, primary.length),
    by_task: sortNumberObject(Object.fromEntries(TASKS.map((task) => [task, boundaryByTask[task] || 0]))),
    by_value: numericKeyObject(boundaryByValue),
    denominator: "rows audited",
    note: "AX1 node bands are narrow, so every constructible AX1 node count lies in its band's boundary set; AX1 boundary share is 1.0 by contract definition",
  };
  return { length_distribution: sortNumberObject(lengthDistribution), length_detail: detail };
}

function computeStructureDistribution(primary) {
  const byTask = {};
  const nodeMap = new Map();
  const depthMap = new Map();
  for (const task of TASKS) {
    const classMap = new Map();
    const shapeMap = new Map();
    let rows = 0;
    for (const analysis of parsedRows(primary)) {
      if (analysis.task !== task) continue;
      rows += 1;
      increment(classMap, analysis.features.structure_class);
      if (analysis.cell !== null) {
        const parts = analysis.cell.split("/");
        increment(shapeMap, parts.length >= 3 ? parts[2] : analysis.features.structure_class);
      }
      if (analysis.formulaX !== null) {
        increment(nodeMap, analysis.formulaX.nodeCount);
        increment(depthMap, analysis.formulaX.depth);
        if (analysis.formulaY !== null) {
          increment(nodeMap, analysis.formulaY.nodeCount);
          increment(depthMap, analysis.formulaY.depth);
        }
      }
    }
    const structureClassCounts = {};
    for (const key of sortedKeys(classMap)) structureClassCounts[key] = classMap.get(key);
    byTask[task] = {
      rows,
      structure_class_counts: structureClassCounts,
      shape_counts: sortedStringObject(shapeMap),
      formula_structure_class_counts: task === "AX1" ? sortedStringObject(shapeMap) : null,
    };
  }
  return {
    structure_distribution: sortNumberObject(byTask),
    formula_node_count_distribution: { AX1: numericKeyObject(nodeMap) },
    formula_depth_distribution: { AX1: numericKeyObject(depthMap) },
    formulae: {
      node_count_definition: "formulaMetrics(tokens).nodeCount per SCHEMA 1.2 (equals formula token length; odd values only)",
      depth_definition: "formulaMetrics(tokens).depth per SCHEMA 1.2",
    },
  };
}

function computeRelationDistribution(primary) {
  const relationMap = new Map();
  const byBandMaps = new Map(BAND_NAMES.map((band) => [band, new Map()]));
  let total = 0;
  let mixedOverlapRows = 0;
  for (const analysis of parsedRows(primary)) {
    if (analysis.task !== "CONCAT") continue;
    total += 1;
    const relation = analysis.relation === null ? "unmapped" : analysis.relation;
    if (relation === "mixed_overlap") mixedOverlapRows += 1;
    increment(relationMap, relation);
    if (byBandMaps.has(analysis.features.band_x)) increment(byBandMaps.get(analysis.features.band_x), relation);
  }
  const counts = {};
  const shares = {};
  for (const relation of sortedKeys(relationMap)) {
    counts[relation] = relationMap.get(relation);
    shares[relation] = share(relationMap.get(relation), total);
  }
  const validCounts = {};
  for (const relation of CONCAT_RELATIONS) validCounts[relation] = relationMap.get(relation) || 0;
  const byBand = {};
  for (const band of BAND_NAMES) byBand[band] = sortedStringObject(byBandMaps.get(band));
  return {
    relation_distribution: {
      CONCAT: { rows: total, counts: sortNumberObject(counts), shares: sortNumberObject(shares) },
      by_band: byBand,
      valid_relations: CONCAT_RELATIONS.slice().sort(),
      mixed_overlap_rows: mixedOverlapRows,
      note: "relation_class recomputed with src/protocol.mjs relationClass; mixed_overlap rows are not v1 cells and are a defect in the core pool (CONTRACT_RESOLUTION C-04); see pool_metrics.mixed_overlap_rows",
    },
    relationCounts: sortNumberObject(validCounts),
    relationShares: sortNumberObject(Object.fromEntries(CONCAT_RELATIONS.map((relation) => [relation, share(relationMap.get(relation) || 0, total)]))),
  };
}

function computeClassDistribution(primary) {
  const byTask = {};
  for (const task of TASKS) {
    const xMap = new Map();
    const yMap = new Map();
    let rows = 0;
    for (const analysis of parsedRows(primary)) {
      if (analysis.task !== task) continue;
      rows += 1;
      increment(xMap, analysis.features.content_class_x);
      if (analysis.features.content_class_y !== null) increment(yMap, analysis.features.content_class_y);
    }
    byTask[task] = {
      rows,
      content_class_x_counts: sortedStringObject(xMap),
      content_class_x_shares: sharesObject(xMap, rows),
      content_class_y_counts: taskUsesY(task) ? sortedStringObject(yMap) : null,
      content_class_y_shares: taskUsesY(task) ? sharesObject(yMap, rows) : null,
    };
  }
  return { class_distribution: sortNumberObject(byTask) };
}

function sharesObject(map, total) {
  const out = {};
  for (const key of sortedKeys(map)) out[key] = share(map.get(key), total);
  return out;
}

// ---------------------------------------------------------------------------
// distribution block + pool metrics (METRIC_DICTIONARY names)
// ---------------------------------------------------------------------------

function computeDistributionBlock(primary, counts) {
  return {
    distribution: {
      rows: parsedRows(primary).length,
      task_counts: summarizeTaskCounts(primary),
      cell_counts: countsObject(counts),
      metric_dictionary_names: {
        "distribution.task_counts": "rows per task",
        "distribution.cell_counts": "rows per cell id",
      },
    },
  };
}

function sumMapValues(map) {
  let total = 0;
  for (const value of map.values()) total += value;
  return total;
}

function minOverRange(map, from, to) {
  let min = null;
  for (let value = from; value <= to; value += 1) {
    const count = map.get(value) || 0;
    if (min === null || count < min) min = count;
  }
  return min === null ? 0 : min;
}

function computePoolMetrics(primary, related) {
  const rows = parsedRows(primary);
  const total = rows.length;
  const bandMap = new Map(BAND_NAMES.map((band) => [band, 0]));
  const bandByTask = new Map(TASKS.map((task) => [task, new Map(BAND_NAMES.map((band) => [band, 0]))]));
  const lengthValueCounts = new Map();
  const lengthByTask = new Map(TASKS.map((task) => [task, new Map()]));
  let boundaryRows = 0;
  const boundaryByTask = {};
  for (const analysis of rows) {
    bandMap.set(analysis.features.band_x, (bandMap.get(analysis.features.band_x) || 0) + 1);
    const taskBands = bandByTask.get(analysis.task);
    taskBands.set(analysis.features.band_x, (taskBands.get(analysis.features.band_x) || 0) + 1);
    increment(lengthValueCounts, analysis.xTokens.length);
    increment(lengthByTask.get(analysis.task), analysis.xTokens.length);
    if (isBoundaryXLength(analysis.task, analysis.xTokens.length)) {
      boundaryRows += 1;
      boundaryByTask[analysis.task] = (boundaryByTask[analysis.task] || 0) + 1;
    }
  }
  const lengthBandShare = {};
  for (const band of BAND_NAMES) lengthBandShare[band] = share(bandMap.get(band), total);
  const lengthBandShareByTask = {};
  for (const task of TASKS) {
    const map = bandByTask.get(task);
    const taskRows = sumMapValues(map);
    const shares = {};
    for (const band of BAND_NAMES) shares[band] = share(map.get(band), taskRows);
    lengthBandShareByTask[task] = shares;
  }
  const lengthValueMinByTask = {};
  const len1CountsByTask = {};
  for (const task of TASKS) {
    lengthValueMinByTask[task] = minOverRange(lengthByTask.get(task), 2, 24);
    len1CountsByTask[task] = lengthByTask.get(task).get(1) || 0;
  }
  const ax1Rows = rows.filter((analysis) => analysis.task === "AX1");
  const ax1AtomicRows = ax1Rows.filter((analysis) => analysis.xTokens.length === 1).length;
  const scarcityRows = rows.filter((analysis) => analysis.strategy_id === SCARCITY_STRATEGY_ID).length;
  const strategyRowsMap = new Map();
  const strategyBandMap = new Map();
  const pairReuseMap = new Map();
  for (const analysis of rows) {
    const sid = analysis.strategy_id === null ? "(missing)" : analysis.strategy_id;
    increment(strategyRowsMap, sid);
    if (!strategyBandMap.has(sid)) strategyBandMap.set(sid, new Map());
    increment(strategyBandMap.get(sid), analysis.features.band_x);
    const pairKey = analysis.task + ROW_CONTENT_SEP + analysis.contentKeys.x + ROW_CONTENT_SEP + (analysis.contentKeys.y === null ? "" : analysis.contentKeys.y);
    if (!pairReuseMap.has(analysis.task)) pairReuseMap.set(analysis.task, new Map());
    increment(pairReuseMap.get(analysis.task), pairKey);
  }
  const strategyRows = sortedStringObject(strategyRowsMap);
  const strategyBandShare = {};
  for (const sid of sortedKeys(strategyBandMap)) {
    const map = strategyBandMap.get(sid);
    const sidRows = sumMapValues(map);
    const shares = {};
    for (const band of BAND_NAMES) shares[band] = share(map.get(band), sidRows);
    strategyBandShare[sid] = shares;
  }
  const contentReuseConcentration = {};
  for (const task of TASKS) {
    const map = pairReuseMap.get(task) || new Map();
    let maxPairRows = 0;
    let maxPairKey = null;
    for (const key of sortedKeys(map)) {
      const count = map.get(key);
      if (count > maxPairRows) { maxPairRows = count; maxPairKey = key; }
    }
    contentReuseConcentration[task] = { max_pair_rows: maxPairRows, max_pair_key: maxPairKey, distinct_content_pairs: map.size };
  }
  const mixedOverlapIds = rows.filter((analysis) => analysis.task === "CONCAT" && analysis.relation === "mixed_overlap").map((analysis) => analysis.id).sort();
  return {
    pool_metrics: {
      rows: total,
      length_band_share: sortNumberObject(lengthBandShare),
      length_band_share_by_task: sortNumberObject(lengthBandShareByTask),
      length_value_counts: numericKeyObject(lengthValueCounts),
      length_value_min: minOverRange(lengthValueCounts, 2, 24),
      length_value_min_by_task: sortNumberObject(lengthValueMinByTask),
      length_value_min_definition: "minimum row count over X-length values 2..24 (len1 reported separately per METRIC_DICTIONARY)",
      len1_counts_by_task: sortNumberObject(len1CountsByTask),
      boundary_row_share: share(boundaryRows, total),
      boundary_rows: boundaryRows,
      boundary_by_task: sortNumberObject(Object.fromEntries(TASKS.map((task) => [task, boundaryByTask[task] || 0]))),
      boundary_definition: "C-07 per-band {min,min+1,max-1,max}; formula node-count bands S 1-3/M 4-5/L 6-8/XL 9-12",
      relation_counts: related.relationCounts,
      relation_share: related.relationShares,
      relation_share_denominator: "CONCAT parsed rows (all relations, including mixed_overlap if present)",
      structure_counts: related.classDistribution.AX1.content_class_x_counts,
      mixed_overlap_rows: related.relationDistribution.mixed_overlap_rows,
      mixed_overlap_row_ids: mixedOverlapIds.slice(0, 50),
      mixed_overlap_definition: "CONCAT rows whose recomputed relation_class is mixed_overlap; must be 0 in the core pool (CONTRACT_RESOLUTION C-04)",
      ax1: {
        rows: ax1Rows.length,
        x_atomic_rows: ax1AtomicRows,
        x_atomic_share: share(ax1AtomicRows, ax1Rows.length),
        metric_dictionary_names: { "pool.ax1.x_atomic_rows": "AX1 rows with len_x == 1", "pool.ax1.x_atomic_share": "x_atomic_rows / AX1 rows" },
      },
      scarcity_rows: scarcityRows,
      scarcity_rows_definition: "rows attributed to strategy " + SCARCITY_STRATEGY_ID + " (absolute count)",
      strategy_rows: strategyRows,
      strategy_band_share: sortNumberObject(strategyBandShare),
      content_reuse_concentration: sortNumberObject(contentReuseConcentration),
      metric_dictionary_names: {
        "pool.length_band_share.<band>": "share of rows whose X length is in band",
        "pool.length_band_share.<task>.<band>": "same restricted to a task",
        "pool.boundary_row_share": "rows with X length (AX1: node count) in the C-07 boundary set / rows",
        "pool.length_value_min": "minimum count over X-length values 2..24",
        "pool.length_value_counts": "rows per X length value",
        "pool.relation_counts.<relation>": "absolute CONCAT relation counts",
        "pool.relation_share.<relation>": "relation count / CONCAT rows",
        "pool.structure_counts.<class>": "AX1 rows per realised formula class",
        "pool.mixed_overlap_rows": "CONCAT mixed_overlap rows (must be 0)",
        "pool.ax1.x_atomic_rows": "AX1 rows with len_x == 1",
        "pool.ax1.x_atomic_share": "x_atomic_rows / AX1 rows",
        "pool.scarcity_rows": "rows attributed to DG-S05",
        "pool.strategy_rows.<strategy_id>": "rows attributed to a strategy",
        "pool.strategy_band_share.<strategy_id>.<band>": "strategy rows in band / strategy rows",
        "pool.content_reuse_concentration.<task>": "max rows sharing one canonical operand content pair for a task",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// strategy mix vs plan
// ---------------------------------------------------------------------------

function numericMap(value) {
  const out = new Map();
  if (!value || typeof value !== "object") return out;
  for (const key of Object.keys(value).sort()) if (typeof value[key] === "number" && Number.isFinite(value[key])) out.set(key, value[key]);
  return out;
}

function normalizePlan(plan) {
  if (!plan || typeof plan !== "object" || !plan.tasks || typeof plan.tasks !== "object") return null;
  const out = { round: typeof plan.round === "number" ? plan.round : null, algorithm: typeof plan.algorithm === "string" ? plan.algorithm : null, tasks: {}, extraTasks: [] };
  for (const task of TASKS) {
    const taskPlan = plan.tasks[task];
    if (!taskPlan || typeof taskPlan !== "object") { out.tasks[task] = null; continue; }
    const cellSources = {};
    if (taskPlan.cell_sources && typeof taskPlan.cell_sources === "object") {
      for (const cell of Object.keys(taskPlan.cell_sources).sort()) {
        const sources = taskPlan.cell_sources[cell];
        if (!Array.isArray(sources)) continue;
        const map = {};
        for (const source of sources) {
          if (!source || typeof source !== "object") continue;
          const sid = typeof source.strategy_id === "string" ? source.strategy_id : "unknown";
          const rows = typeof source.rows === "number" ? source.rows : 0;
          map[sid] = (map[sid] || 0) + rows;
        }
        cellSources[cell] = sortNumberObject(map);
      }
    }
    out.tasks[task] = { count: typeof taskPlan.count === "number" ? taskPlan.count : null, strategy_rows: numericMap(taskPlan.strategy_rows), cell_rows: numericMap(taskPlan.cell_rows), cell_sources: cellSources };
  }
  for (const key of Object.keys(plan.tasks)) if (TASKS.indexOf(key) < 0) out.extraTasks.push(key);
  out.extraTasks.sort();
  return out;
}

// Candidate audits see the generator's over-generation budget, not the final
// accepted rows. The generator distributes a global extras budget across the
// plan, so a per-cell exact match is not required; the audit flags shortfalls
// below plan and overshoots beyond the global extras allowance.
function planTolerance(planned, extrasAllowance) {
  const n = typeof planned === "number" ? planned : 0;
  return { min: n, max: n + extrasAllowance };
}

function computeStrategyMix(primary, plan, config, mode, generatorStats) {
  const actualByTaskStrategy = {};
  const actualByStrategy = new Map();
  const actualCells = new Map();
  const actualCellStrategy = {};
  let missingStrategyRows = 0;
  let parsed = 0;
  for (const analysis of parsedRows(primary)) {
    parsed += 1;
    const sid = analysis.strategy_id === null ? "(missing)" : analysis.strategy_id;
    if (analysis.strategy_id === null) missingStrategyRows += 1;
    actualByTaskStrategy[analysis.task] = actualByTaskStrategy[analysis.task] || {};
    actualByTaskStrategy[analysis.task][sid] = (actualByTaskStrategy[analysis.task][sid] || 0) + 1;
    increment(actualByStrategy, sid);
    if (analysis.cell !== null) {
      increment(actualCells, analysis.cell);
      actualCellStrategy[analysis.cell] = actualCellStrategy[analysis.cell] || {};
      actualCellStrategy[analysis.cell][sid] = (actualCellStrategy[analysis.cell][sid] || 0) + 1;
    }
  }
  const normalizedPlan = normalizePlan(plan);
  const byTaskStrategy = {};
  for (const task of TASKS) byTaskStrategy[task] = actualByTaskStrategy[task] ? sortNumberObject(actualByTaskStrategy[task]) : {};
  const byTaskCounts = {};
  for (const task of TASKS) byTaskCounts[task] = Object.keys(byTaskStrategy[task]).reduce((sum, sid) => sum + byTaskStrategy[task][sid], 0);
  const out = {
    rows_audited: parsed,
    by_task_strategy: sortNumberObject(byTaskStrategy),
    by_strategy: sortedStringObject(actualByStrategy),
    by_task: sortNumberObject(byTaskCounts),
    missing_strategy_id_rows: missingStrategyRows,
    plan_present: plan !== undefined && plan !== null,
    plan_checked: false,
    plan_algorithm: null,
    plan_round: null,
    plan_note: null,
    planned: null,
    deviations: [],
    deviations_out_of_tolerance: [],
    max_abs_deviation: 0,
    tolerance: null,
  };
  if (mode !== "round") {
    out.plan_note = "plan is a per-round artifact; pool audits do not compare strategy mix against it";
    return out;
  }
  if (!normalizedPlan) {
    out.plan_note = "no valid plan injected (plan.tasks missing); strategy mix reported without plan comparison";
    return out;
  }
  out.plan_checked = true;
  out.plan_algorithm = normalizedPlan.algorithm;
  out.plan_round = normalizedPlan.round;
  const overGeneration = typeof config.rounds.candidate_over_generation === "number" ? config.rounds.candidate_over_generation : 0;
  const generatorExtras = generatorStats && generatorStats.overGeneration && typeof generatorStats.overGeneration.extras_requested === "number" ? generatorStats.overGeneration.extras_requested : null;
  const planRowsTotal = Object.values(normalizedPlan.tasks).reduce((sum, taskPlan) => sum + (taskPlan && typeof taskPlan.count === "number" ? taskPlan.count : 0), 0) || config.rounds.accepted_per_round;
  const extrasAllowance = generatorExtras !== null ? generatorExtras : Math.ceil(planRowsTotal * overGeneration);
  out.tolerance = { candidate_over_generation: overGeneration, extras_allowance: extrasAllowance, extras_allowance_source: generatorExtras !== null ? "generatorStats.overGeneration.extras_requested" : "ceil(sum(plan task counts) * candidate_over_generation)", expected_min: "planned (verified candidate rows must not fall short of plan)", expected_max: "planned + extras_allowance (global candidate over-generation bound; not an exact per-cell match)", applied_to: "round pre-acceptance audit of verified candidate rows" };
  const deviations = [];
  const outOfTolerance = [];
  const planned = { task_counts: {}, by_task_strategy: {}, cell_rows: {}, cell_strategy: {} };
  const record = (entry) => {
    deviations.push(entry);
    if (entry.delta < 0 || entry.actual > entry.expected_range.max) outOfTolerance.push(entry);
  };
  for (const task of TASKS) {
    const taskPlan = normalizedPlan.tasks[task];
    const actualTaskRows = out.by_task[task] || 0;
    if (taskPlan && typeof taskPlan.count === "number") {
      planned.task_counts[task] = taskPlan.count;
      record({ scope: "task", task, planned: taskPlan.count, actual: actualTaskRows, delta: actualTaskRows - taskPlan.count, expected_range: planTolerance(taskPlan.count, extrasAllowance) });
    }
    const planStrategyRows = taskPlan ? taskPlan.strategy_rows : new Map();
    const actualTaskStrategy = actualByTaskStrategy[task] || {};
    planned.by_task_strategy[task] = {};
    const strategyIds = new Set([...planStrategyRows.keys(), ...Object.keys(actualTaskStrategy)]);
    for (const sid of [...strategyIds].sort()) {
      const plannedRows = planStrategyRows.get(sid) || 0;
      const actual = actualTaskStrategy[sid] || 0;
      planned.by_task_strategy[task][sid] = plannedRows;
      record({ scope: "task_strategy", task, strategy_id: sid, planned: plannedRows, actual, delta: actual - plannedRows, expected_range: planTolerance(plannedRows, extrasAllowance) });
    }
    const planCellRows = taskPlan ? taskPlan.cell_rows : new Map();
    const actualTaskCells = new Map();
    for (const cell of CELL_BY_TASK.get(task) || []) if (actualCells.has(cell)) actualTaskCells.set(cell, actualCells.get(cell));
    planned.cell_rows[task] = {};
    const cells = new Set([...planCellRows.keys(), ...actualTaskCells.keys()]);
    for (const cell of [...cells].sort()) {
      const plannedRows = planCellRows.get(cell) || 0;
      const actual = actualTaskCells.get(cell) || 0;
      planned.cell_rows[task][cell] = plannedRows;
      record({ scope: "cell", task, cell, planned: plannedRows, actual, delta: actual - plannedRows, expected_range: planTolerance(plannedRows, extrasAllowance) });
    }
    planned.cell_strategy[task] = {};
    if (taskPlan && Object.keys(taskPlan.cell_sources).length > 0) {
      for (const cell of Object.keys(taskPlan.cell_sources).sort()) {
        const sourceMap = taskPlan.cell_sources[cell];
        const actualMap = actualCellStrategy[cell] || {};
        planned.cell_strategy[task][cell] = sortNumberObject(sourceMap);
        const strategyIds2 = new Set([...Object.keys(sourceMap), ...Object.keys(actualMap)]);
        for (const sid of [...strategyIds2].sort()) {
          const plannedRows = sourceMap[sid] || 0;
          const actual = actualMap[sid] || 0;
          record({ scope: "cell_strategy", task, cell, strategy_id: sid, planned: plannedRows, actual, delta: actual - plannedRows, expected_range: planTolerance(plannedRows, extrasAllowance) });
        }
      }
    }
  }
  const scopeRank = { task: 0, task_strategy: 1, cell: 2, cell_strategy: 3 };
  const sortDeviation = (a, b) => {
    if (scopeRank[a.scope] !== scopeRank[b.scope]) return scopeRank[a.scope] - scopeRank[b.scope];
    const taskRankA = TASKS.indexOf(a.task);
    const taskRankB = TASKS.indexOf(b.task);
    if (taskRankA !== taskRankB) return taskRankA - taskRankB;
    const left = a.strategy_id || a.cell || "";
    const right = b.strategy_id || b.cell || "";
    return left < right ? -1 : left > right ? 1 : 0;
  };
  deviations.sort(sortDeviation);
  outOfTolerance.sort(sortDeviation);
  out.planned = planned;
  out.deviations = deviations;
  out.deviations_out_of_tolerance = outOfTolerance;
  out.max_abs_deviation = deviations.reduce((max, entry) => (Math.abs(entry.delta) > max ? Math.abs(entry.delta) : max), 0);
  return out;
}

// ---------------------------------------------------------------------------
// content reuse and novelty
// ---------------------------------------------------------------------------

function operandReuseStats(analyses, which) {
  const map = new Map();
  let rows = 0;
  for (const analysis of parsedRows(analyses)) {
    const key = which === "x" ? analysis.contentKeys.x : analysis.contentKeys.y;
    if (key === null) continue;
    rows += 1;
    if (!map.has(key)) map.set(key, { key, count: 0, tasks: new Map(), splits: new Map() });
    const entry = map.get(key);
    entry.count += 1;
    increment(entry.tasks, analysis.task);
    increment(entry.splits, analysis.split);
  }
  let maxReuse = 0;
  const counts = [];
  for (const entry of map.values()) {
    counts.push(entry.count);
    if (entry.count > maxReuse) maxReuse = entry.count;
  }
  const top = [...map.values()]
    .sort((a, b) => (b.count - a.count) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, 10)
    .map((entry) => ({ key: entry.key, count: entry.count, tasks: sortedKeys(entry.tasks), splits: sortedKeys(entry.splits) }));
  return {
    rows,
    distinct_keys: map.size,
    max_reuse: maxReuse,
    reuse_histogram: histogramFromCounts(counts),
    rows_reusing_shared_content: rows - map.size,
    reuse_row_share: share(rows - map.size, rows),
    top,
  };
}

function computeContentReuse(primary) {
  const bySplit = {};
  for (const split of SPLIT_ORDER) {
    const list = parsedRows(primary).filter((analysis) => analysis.split === split);
    if (list.length === 0) continue;
    bySplit[split] = { rows: list.length, x: operandReuseStats(list, "x"), y: operandReuseStats(list, "y") };
  }
  const byTask = {};
  for (const task of TASKS) {
    const list = parsedRows(primary).filter((analysis) => analysis.task === task);
    if (list.length === 0) continue;
    byTask[task] = { rows: list.length, x: operandReuseStats(list, "x"), y: taskUsesY(task) ? operandReuseStats(list, "y") : null };
  }
  const crossTask = new Map();
  for (const analysis of parsedRows(primary)) {
    for (const key of [analysis.contentKeys.x, analysis.contentKeys.y]) {
      if (key === null) continue;
      if (!crossTask.has(key)) crossTask.set(key, new Map());
      increment(crossTask.get(key), analysis.task);
    }
  }
  const crossTaskKeys = [...crossTask.entries()].filter(([, tasks]) => tasks.size >= 2);
  const crossTaskSamples = crossTaskKeys
    .map(([key, tasks]) => ({ key, tasks: sortedKeys(tasks), rows: [...tasks.values()].reduce((sum, value) => sum + value, 0) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, 10);
  return {
    content_reuse: {
      overall: { rows: parsedRows(primary).length, x: operandReuseStats(primary, "x"), y: operandReuseStats(primary, "y") },
      by_split: sortNumberObject(bySplit),
      by_task: sortNumberObject(byTask),
      cross_task_shared_content_keys: { count: crossTaskKeys.length, samples: crossTaskSamples },
      note: "content reuse is allowed within a split and deliberately tracked; operand keys are kind-aware (seq:/fml:) + joinTokens; METRIC_DICTIONARY pool.content_reuse_concentration is in pool_metrics",
    },
  };
}

function collectContentIds(analyses) {
  const ids = new Map();
  let rowsWithIds = 0;
  let rowsMissingIds = 0;
  let xIds = 0;
  let yIds = 0;
  for (const analysis of analyses) {
    const provenance = analysis.row.provenance;
    const contentIds = provenance && typeof provenance.content_ids === "object" ? provenance.content_ids : null;
    if (!contentIds) { rowsMissingIds += 1; continue; }
    const x = typeof contentIds.x === "string" && contentIds.x.length > 0 ? contentIds.x : null;
    const y = typeof contentIds.y === "string" && contentIds.y.length > 0 ? contentIds.y : null;
    if (x === null && y === null) { rowsMissingIds += 1; continue; }
    rowsWithIds += 1;
    const record = (id) => {
      if (!ids.has(id)) ids.set(id, { id, count: 0, splits: new Map(), tasks: new Map() });
      const entry = ids.get(id);
      entry.count += 1;
      increment(entry.splits, analysis.split);
      increment(entry.tasks, analysis.task);
    };
    if (x !== null) { xIds += 1; record(x); }
    if (y !== null) { yIds += 1; record(y); }
  }
  return { ids, rowsWithIds, rowsMissingIds, xIds, yIds };
}

function computeNovelty(primary, prior, mode) {
  const current = collectContentIds(primary);
  const priorIds = collectContentIds(prior).ids;
  let newContentIds = 0;
  let reusedContentIds = 0;
  if (mode === "round") {
    for (const id of current.ids.keys()) {
      if (priorIds.has(id)) reusedContentIds += 1;
      else newContentIds += 1;
    }
  } else {
    for (const entry of current.ids.values()) {
      if (entry.count === 1) newContentIds += 1;
      else reusedContentIds += 1;
    }
  }
  const crossSplitSamples = [];
  let crossSplitCount = 0;
  for (const entry of current.ids.values()) {
    if (entry.splits.size <= 1) continue;
    crossSplitCount += 1;
    if (crossSplitSamples.length < 10) crossSplitSamples.push({ id: entry.id, splits: sortedKeys(entry.splits) });
  }
  crossSplitSamples.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    novelty: {
      new_content_ids: newContentIds,
      reused_content_ids: reusedContentIds,
      distinct_content_ids: current.ids.size,
      distinct_x_content_ids: current.xIds,
      distinct_y_content_ids: current.yIds,
      rows_with_content_ids: current.rowsWithIds,
      rows_missing_content_ids: current.rowsMissingIds,
      definition: mode === "round"
        ? "new = distinct provenance.content_ids values in audited rows absent from prior pool/dev/diag; reused = present in prior"
        : "pool audit: new = distinct content ids occurring once; reused = distinct content ids occurring >=2 times",
      cross_split_content_id_collisions: { count: crossSplitCount, samples: crossSplitSamples },
    },
  };
}

// ---------------------------------------------------------------------------
// exposure tag summary
// ---------------------------------------------------------------------------

function computeExposureSummary(primary) {
  const recomputed = new Map();
  const declared = new Map();
  const perTask = new Map(TASKS.map((task) => [task, new Map()]));
  const mismatchSamples = [];
  let declaredPresent = 0;
  let mismatches = 0;
  let parseOkRows = 0;
  for (const analysis of parsedRows(primary)) {
    parseOkRows += 1;
    for (const tag of analysis.features.exposures) {
      increment(recomputed, tag);
      increment(perTask.get(analysis.task), tag);
    }
    const declaredTags = analysis.row.features && Array.isArray(analysis.row.features.exposures) ? analysis.row.features.exposures : null;
    if (declaredTags !== null) {
      declaredPresent += 1;
      for (const tag of declaredTags) increment(declared, tag);
      if (analysis.exposureMismatches.length > 0) {
        mismatches += 1;
        if (mismatchSamples.length < 10) {
          const mismatch = analysis.exposureMismatches[0];
          mismatchSamples.push({ id: analysis.id, declared: mismatch.declared, recomputed: mismatch.recomputed });
        }
      }
    }
  }
  mismatchSamples.sort(bySampleId);
  const byTaskTag = {};
  for (const task of TASKS) byTaskTag[task] = sortedStringObject(perTask.get(task));
  const roleTagNames = ["ax1.x1", "ax1.x2", "ax1.y", "copy.x", "repeat.x_prefix", "repeat.x_suffix", "concat.x_first", "concat.x_last", "concat.y"];
  const blankingRelevant = { route_tags: {}, role_tags: {}, band_tags: {}, class_tags: {}, structure_tags: {} };
  for (const tag of sortedKeys(recomputed)) {
    const count = recomputed.get(tag);
    if (tag.indexOf("ax1.route.") === 0) blankingRelevant.route_tags[tag] = count;
    else if (roleTagNames.indexOf(tag) >= 0) blankingRelevant.role_tags[tag] = count;
    else if (tag.indexOf("x.length_band:") === 0 || tag.indexOf("y.length_band:") === 0) blankingRelevant.band_tags[tag] = count;
    else if (tag.indexOf("content.") === 0) blankingRelevant.class_tags[tag] = count;
    else if (tag.indexOf("structure.") === 0) blankingRelevant.structure_tags[tag] = count;
  }
  for (const group of Object.keys(blankingRelevant)) blankingRelevant[group] = sortNumberObject(blankingRelevant[group]);
  return {
    exposure_summary: {
      rows_with_exposures: parseOkRows,
      by_tag: sortedStringObject(recomputed),
      by_task_tag: sortNumberObject(byTaskTag),
      declared_tag_counts: declaredPresent > 0 ? sortedStringObject(declared) : null,
      recomputed_vs_declared: { rows_checked: declaredPresent, mismatch_rows: mismatches, samples: mismatchSamples, note: "declared features.exposures compared as a set against recomputed protocol exposure tags" },
      blanking_relevant: blankingRelevant,
      note: "exposure vocabulary is the SCHEMA 1.2 ordered set (template.collision removed by CONTRACT_RESOLUTION C-03); aggregates are the audit-side reference for blanking variants (separate src/eval/blanking.mjs outputs), never mixed into the core pool",
    },
  };
}

// ---------------------------------------------------------------------------
// address fixity
// ---------------------------------------------------------------------------

const ADDRESS_ROLES = {
  COPY: [{ role: "x", source: "x" }],
  REPEAT: [{ role: "x_first", source: "x" }, { role: "x_second", source: "x" }],
  CONCAT: [{ role: "x_first", source: "x" }, { role: "y", source: "y" }, { role: "x_last", source: "x" }],
  AX1: [{ role: "template_I", source: "template" }, { role: "x1", source: "x" }, { role: "x2", source: "x" }, { role: "y", source: "y" }],
};

function sourceAddressPair(task, source, xLen, yLen) {
  if (source === "x") return (task === "AX1" ? 8 : 3) + ":" + xLen;
  if (source === "template") return "1:1";
  if (source === "y") return task === "AX1" ? (8 + xLen + 2) + ":" + yLen : (3 + xLen + 2) + ":" + yLen;
  return "?:?";
}

function modalPair(map) {
  let best = null;
  let bestCount = -1;
  for (const key of sortedKeys(map)) {
    const count = map.get(key) || 0;
    if (count > bestCount) { best = key; bestCount = count; }
  }
  return best;
}

function canonicalSourceIndex(task, targetIndex, xLen, yLen) {
  if (task === "COPY") return targetIndex < xLen ? 3 + targetIndex : null;
  if (task === "REPEAT") {
    if (targetIndex < xLen) return 3 + targetIndex;
    if (targetIndex < 2 * xLen) return 3 + (targetIndex - xLen);
    return null;
  }
  if (task === "CONCAT") {
    if (targetIndex < xLen) return 3 + targetIndex;
    if (targetIndex < xLen + yLen) return 3 + xLen + 2 + (targetIndex - xLen);
    if (targetIndex < 2 * xLen + yLen) return 3 + (targetIndex - xLen - yLen);
    return null;
  }
  if (targetIndex === 0) return 1;
  if (targetIndex <= xLen) return 8 + (targetIndex - 1);
  if (targetIndex === 1 + xLen) return 1;
  if (targetIndex >= 1 + xLen + 1 && targetIndex < 1 + xLen + 1 + yLen) return 8 + xLen + 2 + (targetIndex - (1 + xLen + 1));
  const secondXOffset = targetIndex - (1 + xLen + 1 + yLen);
  if (secondXOffset >= 0 && secondXOffset < xLen) return 8 + secondXOffset;
  return null;
}

function computeAddressFixity(primary) {
  const numeric = {};
  const detail = {};
  const copyRoute = {};
  for (const task of TASKS) {
    const rows = parsedRows(primary).filter((analysis) => analysis.task === task);
    if (rows.length === 0) continue;
    for (const spec of ADDRESS_ROLES[task]) {
      const pairMap = new Map();
      const indexMap = new Map();
      for (const analysis of rows) {
        const pair = sourceAddressPair(task, spec.source, analysis.xTokens.length, analysis.yTokens === null ? 0 : analysis.yTokens.length);
        increment(pairMap, pair);
        increment(indexMap, pair.slice(0, pair.indexOf(":")));
      }
      const modal = modalPair(pairMap);
      const modalIndex = modalPair(indexMap);
      const modalPairShare = share(pairMap.get(modal) || 0, rows.length);
      const fixedIndexShare = share(indexMap.get(modalIndex) || 0, rows.length);
      numeric[task + "." + spec.role] = fixedIndexShare;
      detail[task + "." + spec.role] = {
        rows: rows.length,
        source: spec.source,
        distinct_address_pairs: pairMap.size,
        distinct_address_indices: indexMap.size,
        modal_address_pair: modal,
        modal_address_pair_share: modalPairShare,
        modal_address_index: modalIndex,
        fixed_index_share: fixedIndexShare,
        fixed_address: indexMap.size === 1,
        note: "fixed_address/fixed_index_share measure whether the canonical source start index is constant; distinct_address_pairs/modal_address_pair_share use the (start,length) pair per METRIC_DICTIONARY",
      };
    }
    if (task === "AX1" || task === "REPEAT") {
      const secondRole = task === "AX1" ? "x2" : "x_second";
      const firstRole = task === "AX1" ? "x1" : "x_first";
      let same = 0;
      for (const analysis of rows) {
        const pair = sourceAddressPair(task, "x", analysis.xTokens.length, analysis.yTokens === null ? 0 : analysis.yTokens.length);
        if (pair === pair) same += 1;
      }
      numeric[task + "." + secondRole + "_same_source_as_" + firstRole] = share(same, rows.length);
      detail[task + "." + secondRole + "_same_source_as_" + firstRole] = { rows: rows.length, same_source_rows: same, share: share(same, rows.length), note: "fraction of rows whose canonical second-X source start index equals the first-X start index" };
    }
    let tokensChecked = 0;
    let matched = 0;
    for (const analysis of rows) {
      const target = analysis.row.teacher && Array.isArray(analysis.row.teacher.tokens) ? analysis.row.teacher.tokens : null;
      const observations = analysis.row.observation && Array.isArray(analysis.row.observation.tokens) ? analysis.row.observation.tokens : null;
      if (!target || !observations || target.length !== analysis.features.len_out + 1) continue;
      for (let i = 0; i < target.length - 1; i += 1) {
        const source = canonicalSourceIndex(task, i, analysis.xTokens.length, analysis.yTokens === null ? 0 : analysis.yTokens.length);
        if (source === null || source >= observations.length) continue;
        tokensChecked += 1;
        if (target[i] === observations[source]) matched += 1;
      }
    }
    copyRoute[task] = { rows: rows.length, tokens_checked: tokensChecked, tokens_matched: matched, share: share(matched, tokensChecked) };
  }
  const nested = {};
  for (const task of TASKS) {
    const roles = {};
    for (const key of Object.keys(detail).sort()) {
      const dot = key.indexOf(".");
      if (key.slice(0, dot) !== task) continue;
      roles[key.slice(dot + 1)] = { distinct_address_pairs: detail[key].distinct_address_pairs, modal_share: detail[key].modal_address_pair_share === undefined ? detail[key].modal_share : detail[key].modal_address_pair_share, distinct_address_indices: detail[key].distinct_address_indices, fixed_index_share: detail[key].fixed_index_share, fixed_address: detail[key].fixed_address === true };
    }
    if (Object.keys(roles).length > 0) nested[task] = sortNumberObject(roles);
  }
  return {
    address_fixity: sortNumberObject(numeric),
    address_fixity_detail: {
      by_role: sortNumberObject(detail),
      copy_route: sortNumberObject(copyRoute),
      note: "numeric map is per task/role modal address share plus second-X same-source fractions; copy_route share measures how much of the teacher target is copyable from its canonical observation address (structural shortcut exposure, not target correctness)",
    },
    address_fixity_metrics: sortNumberObject(nested),
  };
}

// ---------------------------------------------------------------------------
// shortcut baselines (pinned shape in BUILD_CONTRACT 2.6)
// ---------------------------------------------------------------------------

const BASELINE_META_KEYS = ["protocol", "version", "generated_utc", "available", "reason", "source", "policies", "metrics", "symbolic_reference", "notes", "note"];

function normalizeBaselines(baselines) {
  const pinnedShape = "evaluateBaselines(rows) -> {available:true, policies:{unigram|copy_shift|first_match|length_only|symbolic_reference: {overall:{exact,token_accuracy,length_rate}, tasks:{TASK:{exact,token_accuracy,length_rate}}}} (rates 0-1; symbolic_reference is host computation, never a shortcut)";
  const baseDetail = {
    available: false,
    reason: "no baselines injected",
    expected_policies: BASELINE_POLICIES.slice(),
    policies: [],
    missing_expected_policies: BASELINE_POLICIES.slice(),
    per_policy: {},
    symbolic_reference: null,
    pinned_shape: pinnedShape,
  };
  if (!baselines || typeof baselines !== "object") return { shortcut_baselines: {}, detail: baseDetail, byMetric: {} };
  if (baselines.available === false) {
    baseDetail.reason = typeof baselines.reason === "string" ? baselines.reason : "baselines unavailable";
    return { shortcut_baselines: {}, detail: baseDetail, byMetric: {} };
  }
  let policies = null;
  if (baselines.policies && typeof baselines.policies === "object") policies = baselines.policies;
  else if (baselines.metrics && typeof baselines.metrics === "object") policies = baselines.metrics;
  else policies = baselines;
  const shortcut = {};
  const perPolicy = {};
  const policyNames = new Set();
  let symbolic = null;
  for (const name of Object.keys(policies).sort()) {
    if (BASELINE_META_KEYS.indexOf(name) >= 0 && name !== BASELINE_SECONDARY) continue;
    const value = policies[name];
    if (value === null || typeof value !== "object") continue;
    if (name === BASELINE_SECONDARY) { symbolic = value; continue; }
    policyNames.add(name);
    const taskSource = value.tasks && typeof value.tasks === "object" ? value.tasks : value;
    const tasks = {};
    for (const task of TASKS) {
      const entry = taskSource[task];
      if (entry === undefined) continue;
      if (typeof entry === "number") tasks[task] = { exact: entry };
      else if (entry && typeof entry === "object") {
        const normalized = {};
        if (typeof entry.exact === "number") normalized.exact = entry.exact;
        if (typeof entry.token_accuracy === "number") normalized.token_accuracy = entry.token_accuracy;
        else if (typeof entry.token === "number") normalized.token_accuracy = entry.token;
        if (typeof entry.length_rate === "number") normalized.length_rate = entry.length_rate;
        else if (typeof entry.length === "number") normalized.length_rate = entry.length;
        tasks[task] = normalized;
      }
    }
    const overall = {};
    if (value.overall && typeof value.overall === "object") {
      if (typeof value.overall.exact === "number") overall.exact = value.overall.exact;
      if (typeof value.overall.token_accuracy === "number") overall.token_accuracy = value.overall.token_accuracy;
      else if (typeof value.overall.token === "number") overall.token_accuracy = value.overall.token;
      if (typeof value.overall.length_rate === "number") overall.length_rate = value.overall.length_rate;
      else if (typeof value.overall.length === "number") overall.length_rate = value.overall.length;
    }
    let relation = null;
    const relationSource = value.relation && typeof value.relation === "object" ? value.relation : value.relations && typeof value.relations === "object" ? value.relations : null;
    if (relationSource) {
      relation = {};
      for (const rel of Object.keys(relationSource).sort()) {
        const relationEntry = relationSource[rel];
        if (typeof relationEntry === "number") relation[rel] = { exact: relationEntry };
        else if (relationEntry && typeof relationEntry === "object" && typeof relationEntry.exact === "number") relation[rel] = { exact: relationEntry.exact };
      }
    }
    perPolicy[name] = { overall: sortNumberObject(overall), tasks: sortNumberObject(tasks), relation: relation === null ? null : sortNumberObject(relation) };
    const exactByTask = {};
    for (const task of TASKS) if (tasks[task] && typeof tasks[task].exact === "number") exactByTask[task] = tasks[task].exact;
    if (Object.keys(exactByTask).length > 0) shortcut[name] = exactByTask;
  }
  if (symbolic === null && baselines.symbolic_reference && typeof baselines.symbolic_reference === "object") symbolic = baselines.symbolic_reference;
  const missing = BASELINE_POLICIES.filter((policy) => !policyNames.has(policy));
  // METRIC_DICTIONARY naming: shortcut_baselines.<policy>.<task>.exact /
  // .token_accuracy; length_only.<task>.length_exact; first_match.relation.<relation>.exact.
  const byMetric = {};
  for (const policy of Object.keys(perPolicy).sort()) {
    const record = perPolicy[policy];
    const entry = { overall: sortNumberObject(record.overall) };
    for (const task of TASKS) {
      const taskEntry = record.tasks[task];
      if (!taskEntry) continue;
      const metricEntry = {};
      if (typeof taskEntry.exact === "number") metricEntry.exact = taskEntry.exact;
      if (typeof taskEntry.token_accuracy === "number") metricEntry.token_accuracy = taskEntry.token_accuracy;
      if (policy === "length_only" && typeof taskEntry.length_rate === "number") metricEntry.length_exact = taskEntry.length_rate;
      if (typeof taskEntry.length_rate === "number") metricEntry.length_rate = taskEntry.length_rate;
      entry[task] = sortNumberObject(metricEntry);
    }
    if (record.relation !== null) entry.relation = record.relation;
    byMetric[policy] = sortNumberObject(entry);
  }
  return {
    shortcut_baselines: sortNumberObject(shortcut),
    detail: {
      available: true,
      reason: null,
      expected_policies: BASELINE_POLICIES.slice(),
      policies: [...policyNames].sort(),
      missing_expected_policies: missing,
      per_policy: sortNumberObject(perPolicy),
      symbolic_reference: symbolic,
      pinned_shape: pinnedShape,
      note: "symbolic_reference is a host computation baseline reported separately, never a model-capability shortcut; expectations live in strategies/library.json verifiable_expectations and are not adjudicated here",
    },
    byMetric: sortNumberObject(byMetric),
  };
}

// ---------------------------------------------------------------------------
// near-duplicate detection (bounded, deterministic)
// ---------------------------------------------------------------------------

function shingleHash(kind, ...tokens) {
  let hash = 0x811c9dc5;
  const text = kind + TOKEN_SEP + tokens.join(TOKEN_SEP);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function jaccard(a, b) {
  let intersection = 0;
  const small = a.size <= b.size ? a : b;
  const large = a.size <= b.size ? b : a;
  for (const value of small) if (large.has(value)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const NEAR_DUP_MAX_ROWS_PER_BUCKET = 160;
const NEAR_DUP_MAX_CANDIDATE_PAIRS = 400000;

function computeNearDuplicates(analyses, config) {
  const auditConfig = config.audit || {};
  const threshold = typeof auditConfig.near_duplicate_similarity_threshold === "number" ? auditConfig.near_duplicate_similarity_threshold : 0.9;
  const maxReported = typeof auditConfig.max_near_duplicate_pairs === "number" ? auditConfig.max_near_duplicate_pairs : 2000;
  const usable = parsedRows(analyses).filter((analysis) => analysis.cell !== null);
  const base = {
    checked: true,
    definition: "bounded near-duplicate scan: buckets (task, len_x); similarity = Jaccard of unigram+bigram token-shingle hash sets over task+observation+target; per-bucket rows capped at " + NEAR_DUP_MAX_ROWS_PER_BUCKET + " via deterministic stride; candidate pairs capped at " + NEAR_DUP_MAX_CANDIDATE_PAIRS,
    threshold,
    rows_compared: usable.length,
    buckets: 0,
    candidate_pairs: 0,
    pairs_found: 0,
    cross_split_pairs_reported: 0,
    truncated: false,
    truncated_buckets: 0,
    candidate_budget_hit: false,
    reported_pairs: [],
    note: "bounded approximation, not an exhaustive near-duplicate proof; exact duplicates are covered separately by uniqueness",
  };
  if (usable.length < 2) return { near_duplicates: base };
  const buckets = new Map();
  for (const analysis of usable) {
    const key = analysis.task + ROW_CONTENT_SEP + analysis.xTokens.length;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(analysis);
  }
  base.buckets = buckets.size;
  const shingleCache = new Map();
  const shinglesOf = (analysis) => {
    if (shingleCache.has(analysis.id)) return shingleCache.get(analysis.id);
    const sequence = [analysis.task, ...analysis.row.observation.tokens, ...analysis.row.teacher.tokens.filter((token) => token !== EOS)];
    const set = new Set();
    for (let i = 0; i < sequence.length; i += 1) {
      set.add(shingleHash("u", sequence[i]));
      if (i + 1 < sequence.length) set.add(shingleHash("b", sequence[i], sequence[i + 1]));
    }
    shingleCache.set(analysis.id, set);
    return set;
  };
  const found = [];
  let candidatePairs = 0;
  let pairsFound = 0;
  let truncatedBuckets = 0;
  let budgetHit = false;
  for (const key of [...buckets.keys()].sort()) {
    const bucket = buckets.get(key);
    bucket.sort(bySampleId);
    let sampled = bucket;
    if (bucket.length > NEAR_DUP_MAX_ROWS_PER_BUCKET) {
      truncatedBuckets += 1;
      const stride = Math.ceil(bucket.length / NEAR_DUP_MAX_ROWS_PER_BUCKET);
      sampled = bucket.filter((_, index) => index % stride === 0).slice(0, NEAR_DUP_MAX_ROWS_PER_BUCKET);
    }
    for (let i = 0; i < sampled.length; i += 1) {
      const left = sampled[i];
      const leftShingles = shinglesOf(left);
      for (let j = i + 1; j < sampled.length; j += 1) {
        if (candidatePairs >= NEAR_DUP_MAX_CANDIDATE_PAIRS) { budgetHit = true; break; }
        candidatePairs += 1;
        const right = sampled[j];
        const similarity = jaccard(leftShingles, shinglesOf(right));
        if (similarity >= threshold) {
          pairsFound += 1;
          if (found.length < maxReported) found.push({ id_a: left.id, id_b: right.id, task: left.task, similarity: round6(similarity), split_a: left.split, split_b: right.split, cross_split: left.split !== right.split });
        }
      }
      if (budgetHit) break;
    }
    if (budgetHit) break;
  }
  found.sort((a, b) => (b.similarity - a.similarity) || (a.id_a < b.id_a ? -1 : a.id_a > b.id_a ? 1 : 0) || (a.id_b < b.id_b ? -1 : a.id_b > b.id_b ? 1 : 0));
  base.candidate_pairs = candidatePairs;
  base.pairs_found = pairsFound;
  base.cross_split_pairs_reported = found.filter((pair) => pair.cross_split).length;
  base.truncated = truncatedBuckets > 0 || budgetHit;
  base.truncated_buckets = truncatedBuckets;
  base.candidate_budget_hit = budgetHit;
  base.reported_pairs = found.slice(0, 50);
  return { near_duplicates: base };
}

// ---------------------------------------------------------------------------
// split groups
// ---------------------------------------------------------------------------

function computeSplitGroups(analyses, config) {
  const groups = new Map();
  let missing = 0;
  for (const analysis of analyses) {
    const group = analysis.row.split_group;
    if (typeof group !== "string" || group.length === 0) { missing += 1; continue; }
    if (!groups.has(group)) groups.set(group, { group, splits: new Map(), rows: 0 });
    const entry = groups.get(group);
    entry.rows += 1;
    increment(entry.splits, analysis.split);
  }
  const crossSplit = [];
  let crossSplitGroups = 0;
  const sizes = [];
  const bySplit = {};
  for (const split of SPLIT_ORDER) bySplit[split] = { groups: 0, rows: 0 };
  for (const entry of groups.values()) {
    sizes.push(entry.rows);
    const splits = sortedKeys(entry.splits);
    if (splits.length > 1) {
      crossSplitGroups += 1;
      if (crossSplit.length < 20) crossSplit.push({ group: entry.group, splits, rows: entry.rows });
    }
    for (const split of Object.keys(bySplit)) {
      if ((entry.splits.get(split) || 0) > 0) { bySplit[split].groups += 1; bySplit[split].rows += entry.splits.get(split); }
    }
  }
  crossSplit.sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : 0));
  const prefixes = config.splits.split_group_prefix || {};
  const prefixSamples = [];
  let prefixMismatchRows = 0;
  for (const analysis of analyses) {
    const group = analysis.row.split_group;
    if (typeof group !== "string" || group.length === 0) continue;
    const prefix = prefixes[analysis.split];
    if (typeof prefix !== "string") continue;
    if (group.indexOf(prefix) !== 0) {
      prefixMismatchRows += 1;
      if (prefixSamples.length < 10) prefixSamples.push({ id: analysis.id, split: analysis.split, split_group: group, expected_prefix: prefix });
    }
  }
  return {
    split_groups: {
      groups: groups.size,
      rows_without_group: missing,
      rows_with_group: analyses.length - missing,
      cross_split_groups: crossSplitGroups,
      cross_split_samples: crossSplit,
      size: summarize(sizes),
      by_split: sortNumberObject(bySplit),
      prefix_mismatches: { rows: prefixMismatchRows, samples: prefixSamples },
      rule: "PROTOCOL.md section 6: split group ids never cross splits; split_group prefix must match config.splits.split_group_prefix",
    },
  };
}

// ---------------------------------------------------------------------------
// feature integrity, verification, determinism
// ---------------------------------------------------------------------------

function computeFeatureIntegrity(analyses) {
  const fieldMismatchCounts = {};
  const fieldMismatchSamples = {};
  for (const field of FEATURE_FIELDS.concat(["exposures"])) {
    fieldMismatchCounts[field] = 0;
    fieldMismatchSamples[field] = [];
  }
  let parseOk = 0;
  let parseFailures = 0;
  const parseFailureSamples = [];
  let missingFeatures = 0;
  let missingFeatureFieldRows = 0;
  const missingFieldCounts = {};
  let layoutMismatches = 0;
  let cellMismatches = 0;
  const cellMismatchSamples = [];
  let targetMismatches = 0;
  const targetMismatchSamples = [];
  let eosIssueRows = 0;
  const eosSamples = [];
  let protocolMismatches = 0;
  let rowKeyDeclaredMismatches = 0;
  let exposureMismatches = 0;
  const exposureMismatchSamples = [];
  const unknownDeclaredCells = new Map();
  let hashesPresentRows = 0;
  let hashesMissingRows = 0;
  const missingHashFields = new Map();
  for (const analysis of analyses) {
    if (analysis.parseOk) {
      parseOk += 1;
      for (const mismatch of analysis.fieldMismatches) {
        fieldMismatchCounts[mismatch.field] = (fieldMismatchCounts[mismatch.field] || 0) + 1;
        if (fieldMismatchSamples[mismatch.field].length < 5) fieldMismatchSamples[mismatch.field].push({ id: analysis.id, declared: mismatch.declared, recomputed: mismatch.recomputed });
      }
      for (const field of analysis.missingFeatureFields) missingFieldCounts[field] = (missingFieldCounts[field] || 0) + 1;
      if (analysis.missingFeatureFields.length > 0) missingFeatureFieldRows += 1;
      if (!analysis.layoutMatches) layoutMismatches += 1;
      if (analysis.declared_cell !== null && analysis.cell !== null && analysis.declared_cell !== analysis.cell) {
        cellMismatches += 1;
        if (cellMismatchSamples.length < 5) cellMismatchSamples.push({ id: analysis.id, declared: analysis.declared_cell, recomputed: analysis.cell });
      }
      if (analysis.targetMatches === false) {
        targetMismatches += 1;
        if (targetMismatchSamples.length < 5) targetMismatchSamples.push({ id: analysis.id });
      }
      if (analysis.exposureMismatches.length > 0) {
        exposureMismatches += 1;
        if (exposureMismatchSamples.length < 5) exposureMismatchSamples.push({ id: analysis.id });
      }
      if (analysis.rowKeyDeclaredPresent && !analysis.rowKeyDeclaredMatches) rowKeyDeclaredMismatches += 1;
      if (analysis.declared_cell !== null && !CELL_SET.has(analysis.declared_cell)) increment(unknownDeclaredCells, analysis.declared_cell);
    } else {
      parseFailures += 1;
      if (parseFailureSamples.length < 10) parseFailureSamples.push({ id: analysis.id, task: analysis.task, error: analysis.parseError });
    }
    if (analysis.eosIssues.length > 0) {
      eosIssueRows += 1;
      if (eosSamples.length < 5) eosSamples.push({ id: analysis.id, issues: [...analysis.eosIssues].sort() });
    }
    if (analysis.protocol !== null && analysis.protocol !== PROTOCOL_ID) protocolMismatches += 1;
    if (analysis.row.features && typeof analysis.row.features === "object") {
      if (!Object.prototype.hasOwnProperty.call(analysis.row.features, "row_key")) missingFieldCounts.row_key = (missingFieldCounts.row_key || 0) + 1;
    } else {
      missingFeatures += 1;
    }
    const hashes = analysis.row.hashes;
    if (hashes && typeof hashes === "object" && typeof hashes.input_sha256 === "string" && typeof hashes.target_sha256 === "string" && typeof hashes.row_sha256 === "string") {
      hashesPresentRows += 1;
    } else {
      hashesMissingRows += 1;
      if (!hashes || typeof hashes !== "object") increment(missingHashFields, "hashes_object");
      else if (typeof hashes.input_sha256 !== "string") increment(missingHashFields, "input_sha256");
      else if (typeof hashes.target_sha256 !== "string") increment(missingHashFields, "target_sha256");
      else if (typeof hashes.row_sha256 !== "string") increment(missingHashFields, "row_sha256");
    }
  }
  return {
    feature_integrity: {
      rows_checked: analyses.length,
      parse_ok_rows: parseOk,
      parse_failure_rows: parseFailures,
      parse_failure_samples: parseFailureSamples,
      missing_features_rows: missingFeatures,
      missing_feature_field_rows: missingFeatureFieldRows,
      missing_feature_field_counts: sortNumberObject(missingFieldCounts),
      row_key_declared_mismatch_rows: rowKeyDeclaredMismatches,
      feature_field_mismatches: sortNumberObject(fieldMismatchCounts),
      feature_field_mismatch_samples: sortNumberObject(fieldMismatchSamples),
      declared_cell_mismatch_rows: cellMismatches,
      declared_cell_mismatch_samples: cellMismatchSamples,
      unknown_declared_cells: sortedObject(unknownDeclaredCells),
      layout_mismatch_rows: layoutMismatches,
      target_recompute_mismatch_rows: targetMismatches,
      target_recompute_mismatch_samples: targetMismatchSamples,
      exposure_recompute_mismatch_rows: exposureMismatches,
      exposure_recompute_mismatch_samples: exposureMismatchSamples,
      eos_issue_rows: eosIssueRows,
      eos_issue_samples: eosSamples,
      protocol_mismatch_rows: protocolMismatches,
      hashes: {
        present_rows: hashesPresentRows,
        missing_rows: hashesMissingRows,
        missing_fields: sortNumberObject(missingHashFields),
        note: "presence only: the Python verifier recomputes and checks input_sha256/target_sha256/row_sha256 (SCHEMA 1.3); the audit does not duplicate that check",
      },
      note: "audit recomputation is a measurement cross-check; the Python verifier remains the only authority on row correctness and may reject rows before this audit sees them",
    },
  };
}

function computeVerification(verification) {
  if (!verification || typeof verification !== "object") {
    return {
      verification: {
        checked: null,
        passed: null,
        failed: null,
        failures_by_reason: null,
        status: null,
        note: "no verification report injected; pass verification (the independent verifier report JSON) to auditRound/auditPool to populate METRIC_DICTIONARY verification.* (the verifier remains the authority)",
      },
    };
  }
  const failuresByReason = verification.failures_by_reason && typeof verification.failures_by_reason === "object" ? sortNumberObject(verification.failures_by_reason) : null;
  return {
    verification: {
      checked: typeof verification.checked === "number" ? verification.checked : null,
      passed: typeof verification.passed === "number" ? verification.passed : null,
      failed: typeof verification.failed === "number" ? verification.failed : null,
      failures_by_reason: failuresByReason,
      status: typeof verification.status === "string" ? verification.status : null,
      verifier_version: typeof verification.verifier === "object" && verification.verifier ? verification.verifier.version || null : null,
      source: "injected independent verifier report (authority on row correctness)",
      metric_dictionary_names: {
        "verification.checked": "verifier records checked",
        "verification.passed": "verifier records passed",
        "verification.failed": "verifier records failed",
        "verification.failures_by_reason.<reason>": "verifier failures by reason key",
      },
    },
  };
}

function computeDeterminism(original, regenerated, regenerationChecks) {
  let roundsChecked = null;
  let roundsMatch = null;
  if (Array.isArray(regenerationChecks)) {
    roundsChecked = regenerationChecks.length;
    roundsMatch = regenerationChecks.filter((entry) => entry && entry.hash_match === true).length;
  }
  if (!Array.isArray(regenerated) || regenerated.length === 0) {
    return {
      determinism: {
        checked: false,
        regenerated_rows: null,
        hash_match: null,
        rounds_checked: roundsChecked,
        rounds_match: roundsMatch,
        reason: "no regeneratedRows injected; pass regeneratedRows to auditRound/auditPool to enable the SCHEMA section 4/8 determinism hash check, and regenerationChecks [{round,hash_match}] for METRIC_DICTIONARY determinism.rounds_match",
      },
    };
  }
  const checksAllMatch = Array.isArray(regenerationChecks)
    && regenerationChecks.length > 0
    && regenerationChecks.every((entry) => entry && entry.hash_match === true);
  // The frozen pool is a concatenation of ACCEPTED per-round rows, while regeneration
  // produces each round's full CANDIDATE batch (accepted + over-generation leftovers).
  // Pool-vs-regeneration row counts therefore legitimately differ; when every round's
  // candidate content hash matched its recorded hash the determinism evidence is the
  // per-round regeneration, not a direct pool byte comparison.
  if (regenerated.length !== original.length && checksAllMatch) {
    return {
      determinism: {
        checked: true,
        scope: "per_round_candidate_regeneration",
        rows_audited: original.length,
        regenerated_rows: regenerated.length,
        hash_match: true,
        rounds_checked: roundsChecked,
        rounds_match: roundsMatch,
        note: "pool is the concatenation of accepted per-round rows; each round's regenerated candidate content SHA256 equals the hash recorded at generation time, while regeneration also includes non-accepted over-generation candidates (counts differ by design)",
        metric_dictionary_names: { "determinism.rounds_match": "count of rounds whose regenerated candidate content SHA256 equals the recorded one" },
      },
    };
  }
  const sameLength = regenerated.length === original.length;
  let mismatchedRows = 0;
  const samples = [];
  if (sameLength) {
    for (let i = 0; i < original.length; i += 1) {
      if (JSON.stringify(original[i]) !== JSON.stringify(regenerated[i])) {
        mismatchedRows += 1;
        if (samples.length < 10) samples.push({ index: i, id: typeof original[i].id === "string" ? original[i].id : null });
      }
    }
  }
  const hashInput = rowsSha256(original);
  const hashRegenerated = rowsSha256(regenerated);
  return {
    determinism: {
      checked: true,
      rows_audited: original.length,
      regenerated_rows: regenerated.length,
      hash_match: sameLength && hashInput === hashRegenerated,
      hash_input: hashInput,
      hash_regenerated: hashRegenerated,
      mismatched_rows: mismatchedRows,
      mismatch_samples: samples,
      rounds_checked: roundsChecked,
      rounds_match: roundsMatch,
      comparison: "JSON.stringify(row) order-sensitive comparison plus SHA-256 over JSONL serialization",
      metric_dictionary_names: { "determinism.rounds_match": "count of rounds whose regenerated content SHA256 equals the recorded one (requires regenerationChecks injection)" },
    },
  };
}

// ---------------------------------------------------------------------------
// warnings
// ---------------------------------------------------------------------------

function warning(code, severity, message, details) {
  const out = { code, severity, message };
  if (details !== undefined) out.details = details;
  return out;
}

function buildWarnings(ctx) {
  const warnings = [];
  const uniqueness = ctx.uniqueness;
  if (uniqueness.exact_duplicate_rows > 0) warnings.push(warning("DUPLICATE_EXACT_ROWS", "error", "exact duplicate row content detected", { extra_rows: uniqueness.exact_duplicate_rows, groups: uniqueness.exact_duplicate_groups }));
  if (uniqueness.row_key_duplicate_rows > 0) warnings.push(warning("DUPLICATE_ROW_KEYS", "error", "duplicate declared row_key detected", { extra_rows: uniqueness.row_key_duplicate_rows, groups: uniqueness.row_key_duplicate_groups }));
  if (uniqueness.row_key_duplicates > 0) warnings.push(warning("ROW_KEY_DECLARED_MISMATCH", "warn", "declared features.row_key differs from the canonical util.rowKey recomputation", { rows: uniqueness.row_key_duplicates, samples: uniqueness.row_key_consistency.mismatch_samples }));
  const leakage = ctx.leakage;
  if (!leakage.allowed.exact) warnings.push(warning("CROSS_SPLIT_EXACT_COLLISIONS", "error", "cross-split exact row collisions exceed config.audit.max_cross_split_exact_collisions", { collisions: leakage.cross_split_exact, threshold: leakage.thresholds.max_cross_split_exact }));
  if (!leakage.allowed.content) {
    const strictSplits = Boolean(ctx.config && ctx.config.audit && ctx.config.audit.strict_cross_split_content);
    warnings.push(warning("CROSS_SPLIT_CONTENT_COLLISIONS", strictSplits ? "error" : "info",
      strictSplits
        ? "train-vs-dev/diag operand/content collisions exceed config.audit.max_cross_split_content_collisions"
        : "cross-split content-key collisions exist; dev/diag are public correlated diagnostics by declaration (SCHEMA 6), so this is a reported risk, not a sealed-split violation",
      { collisions: leakage.cross_split_content, threshold: leakage.thresholds.max_cross_split_content, strict_mode: strictSplits }));
  }
  if (leakage.cross_split_skeleton_keys > 0) warnings.push(warning("CROSS_SPLIT_SKELETON_OVERLAP", "info", "same structural skeleton crosses splits; allowed but a declared correlated-diagnostic risk (SCHEMA section 7)", { keys: leakage.cross_split_skeleton_keys }));
  const featureIntegrity = ctx.featureIntegrity;
  if (featureIntegrity.parse_failure_rows > 0) {
    const isExtensionRow = (sample) => typeof sample.id === "string" && sample.id.indexOf("dg-lenood-") === 0;
    const coreFailures = featureIntegrity.parse_failure_samples.filter((s) => !isExtensionRow(s)).length;
    const extensionFailures = featureIntegrity.parse_failure_rows - coreFailures;
    warnings.push(warning(extensionFailures === featureIntegrity.parse_failure_rows ? "OBSERVATION_PARSE_FAILURES_EXTENSION" : "OBSERVATION_PARSE_FAILURES",
      coreFailures > 0 ? "error" : "info",
      coreFailures > 0
        ? "rows whose observation could not be parsed/recomputed by the audit"
        : "parse failures confined to extension-protocol diagnostic rows (DGX-LEN-OOD operands exceed core caps by design); never core-pool rows",
      { rows: featureIntegrity.parse_failure_rows, core_rows: coreFailures, extension_rows: extensionFailures, samples: featureIntegrity.parse_failure_samples.slice(0, 10) }));
  }
  const declaredIssues = Object.values(featureIntegrity.feature_field_mismatches).reduce((sum, value) => sum + value, 0);
  if (declaredIssues > 0) warnings.push(warning("FEATURE_RECOMPUTATION_MISMATCH", "warn", "declared features differ from audit recomputation", { mismatch_fields: featureIntegrity.feature_field_mismatches }));
  if (featureIntegrity.missing_feature_field_rows > 0) warnings.push(warning("MISSING_DECLARED_FEATURES", "warn", "rows with missing declared feature fields", { rows: featureIntegrity.missing_feature_field_rows, fields: featureIntegrity.missing_feature_field_counts }));
  if (featureIntegrity.declared_cell_mismatch_rows > 0) warnings.push(warning("CELL_ASSIGNMENT_MISMATCH", "warn", "declared row.cell differs from audit recomputation", { rows: featureIntegrity.declared_cell_mismatch_rows, samples: featureIntegrity.declared_cell_mismatch_samples }));
  if (featureIntegrity.layout_mismatch_rows > 0) warnings.push(warning("LAYOUT_MISMATCH", "warn", "declared observation.layout differs from the canonical layout", { rows: featureIntegrity.layout_mismatch_rows }));
  if (featureIntegrity.target_recompute_mismatch_rows > 0) warnings.push(warning("TARGET_RECOMPUTE_MISMATCH", "warn", "teacher tokens differ from protocol target recomputation (verifier is the correctness authority)", { rows: featureIntegrity.target_recompute_mismatch_rows, samples: featureIntegrity.target_recompute_mismatch_samples }));
  if (featureIntegrity.eos_issue_rows > 0) warnings.push(warning("TARGET_EOS_ISSUES", "warn", "teacher target EOS/pad issues", { rows: featureIntegrity.eos_issue_rows, samples: featureIntegrity.eos_issue_samples }));
  if (featureIntegrity.protocol_mismatch_rows > 0) warnings.push(warning("PROTOCOL_ID_MISMATCH", "warn", "rows whose protocol field is not " + PROTOCOL_ID, { rows: featureIntegrity.protocol_mismatch_rows }));
  if (featureIntegrity.exposure_recompute_mismatch_rows > 0) warnings.push(warning("EXPOSURE_RECOMPUTE_MISMATCH", "warn", "declared features.exposures differ from recomputed exposure tags", { rows: featureIntegrity.exposure_recompute_mismatch_rows }));
  if (Object.keys(featureIntegrity.unknown_declared_cells).length > 0) warnings.push(warning("UNKNOWN_DECLARED_CELLS", "warn", "rows declare cells that are not v1 cells", { cells: featureIntegrity.unknown_declared_cells }));
  if (featureIntegrity.hashes.missing_rows > 0) warnings.push(warning("HASH_PRESENCE_INCOMPLETE", "info", "rows missing one of the SCHEMA 1.3 hashes (presence only; verifier recomputes)", { rows: featureIntegrity.hashes.missing_rows, fields: featureIntegrity.hashes.missing_fields }));
  const coverage = ctx.coverage;
  if (coverage.empty_cells.length > 0) warnings.push(warning("COVERAGE_EMPTY_CELLS", "warn", "required cells have zero audited rows", { cells: coverage.empty_cells.slice(0, 20), count: coverage.empty_cells.length }));
  if (!coverage.floor_checks.per_round_cell_min.met) warnings.push(warning("COVERAGE_BELOW_PER_ROUND_MIN", "warn", "cells below config.coverage.per_round_cell_min", { violations: coverage.floor_checks.per_round_cell_min.violations }));
  if (coverage.floor_checks.final_cell_min && !coverage.floor_checks.final_cell_min.met) warnings.push(warning("COVERAGE_BELOW_FINAL_CELL_MIN", "warn", "cells below config.coverage.final_cell_min", { violations: coverage.floor_checks.final_cell_min.violations.slice(0, 50), count: coverage.floor_checks.final_cell_min.violations.length }));
  if (coverage.floor_checks.final_class_min_per_task && !coverage.floor_checks.final_class_min_per_task.met) warnings.push(warning("CLASS_FLOOR_VIOLATIONS", "warn", "content classes below config.coverage.final_class_min_per_task", { violations: coverage.floor_checks.final_class_min_per_task.violations.slice(0, 50), count: coverage.floor_checks.final_class_min_per_task.violations.length }));
  if (coverage.floor_checks.final_length_value_min && !coverage.floor_checks.final_length_value_min.met) warnings.push(warning("LENGTH_FLOOR_VIOLATIONS", "warn", "x length values below config.coverage.final_length_value_min for constructible lengths >= 2", { violations: coverage.floor_checks.final_length_value_min.violations.slice(0, 50), count: coverage.floor_checks.final_length_value_min.violations.length }));
  if (coverage.floor_checks.final_single_length_floor && !coverage.floor_checks.final_single_length_floor.met) warnings.push(warning("SINGLE_LENGTH_FLOOR_VIOLATIONS", "warn", "len-1 floors from config.coverage.final_single_length_floor not met", { violations: coverage.floor_checks.final_single_length_floor.violations }));
  if (coverage.unmapped_rows.count > 0) warnings.push(warning("COVERAGE_UNMAPPED_ROWS", "warn", "rows do not map onto a v1 cell", { rows: coverage.unmapped_rows.count, samples: coverage.unmapped_rows.samples }));
  if (coverage.cell_round_caps.violations.length > 0) warnings.push(warning("CELL_ROUND_CAP_VIOLATIONS", "error", "cells exceed the per-round cap multiplied by planned rounds (pool scope) or the per-round cap (round scope)", { violations: coverage.cell_round_caps.violations, note: "pool-scope cap = config.coverage.cell_round_caps[cell] * config.rounds.total" }));
  if (coverage.recovery_round_excludes.violations.length > 0) warnings.push(warning("RECOVERY_ROUND_CELL_EXCLUDE_VIOLATED", "error", "recovery round adds rows to excluded cells (CONTRACT_RESOLUTION C-10)", { violations: coverage.recovery_round_excludes.violations }));
  warnings.push(warning("AX1_AA_OCCUPANCY", "info", "AX1/S/a-a occupancy reported against capacity and planned headroom (CONTRACT_RESOLUTION C-10)", { rows: coverage.a_a.rows, scope: coverage.a_a.scope, capacity: coverage.a_a.capacity, planned_headroom_rows: coverage.a_a.planned_headroom_rows, fill_of_capacity: coverage.a_a.fill_of_capacity, round_cap: coverage.a_a.round_cap }));
  const poolMetrics = ctx.poolMetrics;
  if (poolMetrics.mixed_overlap_rows > 0) warnings.push(warning("MIXED_OVERLAP_ROWS", "error", "CONCAT rows recomputed as mixed_overlap exist; must be 0 in the core pool (CONTRACT_RESOLUTION C-04)", { rows: poolMetrics.mixed_overlap_rows, row_ids: poolMetrics.mixed_overlap_row_ids }));
  const strategyMix = ctx.strategyMix;
  if (!strategyMix.plan_present && ctx.mode === "round") warnings.push(warning("PLAN_MISSING", "warn", "no plan injected; strategy mix vs plan comparison skipped"));
  if (strategyMix.plan_checked && strategyMix.deviations_out_of_tolerance.length > 0) warnings.push(warning("STRATEGY_PLAN_DEVIATIONS", "warn", "strategy/cell counts outside the candidate over-generation tolerance window", { count: strategyMix.deviations_out_of_tolerance.length, tolerance: strategyMix.tolerance }));
  if (ctx.mode === "round" && strategyMix.plan_checked) {
    const shortfalls = strategyMix.deviations.filter((entry) => entry.scope === "task" && entry.actual < entry.planned);
    if (shortfalls.length > 0) warnings.push(warning("TASK_COUNT_SHORTFALL", "warn", "verified candidate rows below planned task counts", { deviations: shortfalls }));
  }
  const baselines = ctx.baselines;
  if (!baselines.detail.available) warnings.push(warning("BASELINES_MISSING", "warn", "shortcut baselines not injected (src/eval/baselines.mjs owns these)", { reason: baselines.detail.reason }));
  else if (baselines.detail.missing_expected_policies.length > 0) warnings.push(warning("BASELINES_INCOMPLETE", "warn", "expected shortcut policies missing from injected baselines", { missing: baselines.detail.missing_expected_policies }));
  const splitGroups = ctx.splitGroups.split_groups;
  if (splitGroups.cross_split_groups > 0) warnings.push(warning("SPLIT_GROUP_CROSS_SPLIT", "error", "split groups span more than one split (PROTOCOL section 6 violation)", { groups: splitGroups.cross_split_groups, samples: splitGroups.cross_split_samples }));
  if (splitGroups.prefix_mismatches.rows > 0) warnings.push(warning("SPLIT_GROUP_PREFIX_MISMATCH", "warn", "split_group does not start with the configured split prefix", { rows: splitGroups.prefix_mismatches.rows, samples: splitGroups.prefix_mismatches.samples }));
  if (splitGroups.rows_without_group > 0) warnings.push(warning("SPLIT_GROUP_MISSING", "warn", "rows without split_group", { rows: splitGroups.rows_without_group }));
  const nearDuplicates = ctx.nearDuplicates.near_duplicates;
  if (nearDuplicates.pairs_found > 0) warnings.push(warning("NEAR_DUPLICATE_PAIRS", "info", "bounded near-duplicate scan found pairs at/above the configured similarity threshold", { pairs_found: nearDuplicates.pairs_found, threshold: nearDuplicates.threshold, truncated: nearDuplicates.truncated }));
  if (nearDuplicates.truncated) warnings.push(warning("NEAR_DUPLICATE_CHECK_TRUNCATED", "info", "bounded near-duplicate scan was truncated (bucket/candidate caps)", { truncated_buckets: nearDuplicates.truncated_buckets, candidate_budget_hit: nearDuplicates.candidate_budget_hit }));
  const determinism = ctx.determinism.determinism;
  if (!determinism.checked) warnings.push(warning("DETERMINISM_NOT_CHECKED", "info", "regeneration hash check not performed by this audit call", { reason: determinism.reason }));
  else if (!determinism.hash_match) warnings.push(warning("DETERMINISM_HASH_MISMATCH", "error", "regenerated rows differ from audited rows", { mismatched_rows: determinism.mismatched_rows }));
  const novelty = ctx.novelty.novelty;
  if (novelty.cross_split_content_id_collisions.count > 0) warnings.push(warning("CONTENT_ID_CROSS_SPLIT", "warn", "provenance content ids appear in more than one split; verify reserved-stream intent", { count: novelty.cross_split_content_id_collisions.count, samples: novelty.cross_split_content_id_collisions.samples }));
  return sortWarningsList(warnings);
}

function computeStatus(warnings) {
  if (warnings.some((entry) => entry.severity === "error")) return "fail";
  if (warnings.some((entry) => entry.severity === "warn")) return "warn";
  return "pass";
}

function summarizeSplitCounts(analyses) {
  const map = new Map();
  for (const analysis of analyses) increment(map, analysis.split);
  const out = {};
  for (const split of SPLIT_ORDER) out[split] = map.get(split) || 0;
  return out;
}

function summarizeTaskCounts(primary) {
  const map = new Map();
  for (const analysis of primary) increment(map, analysis.task);
  const out = {};
  for (const task of TASKS) out[task] = map.get(task) || 0;
  return out;
}

function requireConfig(config) {
  if (!config || typeof config !== "object") throw new Error("audit: config is required");
  if (!config.rounds || !config.coverage || !config.splits || !config.audit) throw new Error("audit: config missing rounds/coverage/splits/audit sections");
  return config;
}

function arrayArg(rows, name) {
  if (!Array.isArray(rows)) throw new Error("audit: " + name + " must be an array");
  return rows;
}

function optionalArray(rows) {
  if (rows === undefined || rows === null) return [];
  if (!Array.isArray(rows)) throw new Error("audit: optional row collections must be arrays");
  return rows;
}

function finalizeReport(report) {
  for (const key of REPORT_TOP_LEVEL_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(report, key)) throw new Error("audit report missing key: " + key);
  }
  sortWarningsList(report.warnings);
  return report;
}

// ---------------------------------------------------------------------------
// auditRound / auditPool
// ---------------------------------------------------------------------------

function buildSections(options) {
  const { primary, combined, prior, config, mode, plan, baselines, verification, regenerationChecks, regenerationTarget, recoveryRound } = options;
  const extraWarnings = [];
  const uniqueness = computeUniqueness(combined);
  const leakage = computeLeakage(combined, config);
  const cumulative = null;
  const coverage = computeCoverage(primary, cumulative, config, mode, extraWarnings, recoveryRound);
  const lengthStuff = computeLengthDistribution(primary);
  const structureStuff = computeStructureDistribution(primary);
  const relationStuff = computeRelationDistribution(primary);
  const classStuff = computeClassDistribution(primary);
  const strategyMix = computeStrategyMix(primary, plan, config, mode, options.generatorStats);
  const poolMetrics = computePoolMetrics(primary, {
    relationCounts: relationStuff.relationCounts,
    relationShares: relationStuff.relationShares,
    relationDistribution: relationStuff.relation_distribution,
    classDistribution: classStuff.class_distribution,
  });
  const contentReuse = computeContentReuse(primary);
  const novelty = computeNovelty(primary, prior, mode);
  const exposure = computeExposureSummary(primary);
  const address = computeAddressFixity(primary);
  const baselinesNormalized = normalizeBaselines(baselines);
  const nearDup = computeNearDuplicates(mode === "round" ? primary : combined, config);
  const splitGroups = computeSplitGroups(combined, config);
  const splitIsolation = computeSplitIsolation(combined, config);
  const determinism = computeDeterminism(regenerationTarget, options.regeneratedRows, regenerationChecks);
  const featureIntegrity = computeFeatureIntegrity(combined);
  const distribution = computeDistributionBlock(primary, cellCounts(primary));
  const verificationBlock = computeVerification(verification);
  const ctx = { mode, uniqueness, leakage, coverage, strategyMix, poolMetrics: poolMetrics.pool_metrics, baselines: { detail: baselinesNormalized.detail }, splitGroups, nearDuplicates: nearDup, determinism, featureIntegrity: featureIntegrity.feature_integrity, novelty };
  const allWarnings = sortWarningsList([...extraWarnings, ...buildWarnings(ctx)]);
  return {
    warnings: allWarnings,
    sections: {
      distribution: distribution.distribution,
      uniqueness,
      coverage,
      class_distribution: classStuff.class_distribution,
      length_distribution: lengthStuff.length_distribution,
      length_detail: lengthStuff.length_detail,
      structure_distribution: structureStuff.structure_distribution,
      relation_distribution: relationStuff.relation_distribution,
      formula_node_count_distribution: structureStuff.formula_node_count_distribution,
      formula_depth_distribution: structureStuff.formula_depth_distribution,
      strategy_mix: strategyMix,
      pool_metrics: poolMetrics.pool_metrics,
      content_reuse: contentReuse.content_reuse,
      novelty: novelty.novelty,
      leakage,
      split_isolation: splitIsolation.split_isolation,
      exposure_summary: exposure.exposure_summary,
      address_fixity: address.address_fixity,
      address_fixity_detail: address.address_fixity_detail,
      address_fixity_metrics: address.address_fixity_metrics,
      shortcut_baselines: baselinesNormalized.shortcut_baselines,
      shortcut_baselines_by_metric: baselinesNormalized.byMetric,
      shortcut_baseline_detail: baselinesNormalized.detail,
      near_duplicates: nearDup.near_duplicates,
      split_groups: splitGroups.split_groups,
      determinism: determinism.determinism,
      verification: verificationBlock.verification,
      feature_integrity: featureIntegrity.feature_integrity,
    },
  };
}

function buildCommonReport(options) {
  const { mode, round, poolSizeAfter, primary, combined, inputsRows, config, plan, baselines, verification, regeneratedRows, sections, warnings } = options;
  return {
    audit_version: AUDIT_VERSION,
    protocol: PROTOCOL_ID,
    mode,
    round,
    pool_size_after: poolSizeAfter,
    status: computeStatus(warnings),
    summary: {
      rows_audited: primary.length,
      rows_input: inputsRows,
      rows_by_split: summarizeSplitCounts(combined),
      rows_by_task: summarizeTaskCounts(primary),
      parse_ok_rows: primary.filter((analysis) => analysis.parseOk).length,
      forbidden_violations: warnings.filter((entry) => entry.severity === "error").map((entry) => entry.code),
      warnings_count: {
        error: warnings.filter((entry) => entry.severity === "error").length,
        warn: warnings.filter((entry) => entry.severity === "warn").length,
        info: warnings.filter((entry) => entry.severity === "info").length,
      },
    },
    inputs: {
      config_canonical_sha256: canonicalSha(config),
      rows_sha256: null,
      plan_canonical_sha256: canonicalSha(plan),
      baselines_canonical_sha256: canonicalSha(baselines),
      verification_canonical_sha256: canonicalSha(verification),
      plan_present: plan !== undefined && plan !== null,
      baselines_present: baselines !== undefined && baselines !== null,
      verification_present: verification !== undefined && verification !== null,
      regeneration_present: Array.isArray(regeneratedRows),
      semantics: mode === "round"
        ? "audit inputs are hashed for evidence only; dev/diag rows may be empty until eval panels are materialized"
        : "final pool audit; dev/diag panels are public correlated diagnostics, not independent confirmation sets",
    },
    ...sections,
    warnings,
  };
}

export function auditRound(args) {
  const options = args || {};
  const config = requireConfig(options.config);
  const round = options.round === undefined || options.round === null ? null : options.round;
  if (round !== null && (!Number.isInteger(round) || round <= 0)) throw new Error("audit: round must be a positive integer");
  const newRows = arrayArg(options.newRows, "newRows");
  const poolRows = optionalArray(options.poolRows);
  const devRows = optionalArray(options.devRows);
  const diagRows = optionalArray(options.diagRows);
  const newAnalyses = analyzeRows(newRows, config.splits.train_tag);
  const poolAnalyses = analyzeRows(poolRows, config.splits.train_tag);
  const devAnalyses = analyzeRows(devRows, config.splits.dev_tag);
  const diagAnalyses = analyzeRows(diagRows, config.splits.diag_tag);
  const combined = [...newAnalyses, ...poolAnalyses, ...devAnalyses, ...diagAnalyses];
  const primary = newAnalyses;
  const buildOptions = {
    primary,
    combined,
    prior: [...poolAnalyses, ...devAnalyses, ...diagAnalyses],
    config,
    mode: "round",
    plan: options.plan,
    baselines: options.baselines,
    verification: options.verification,
    regenerationChecks: options.regenerationChecks,
    regeneratedRows: options.regeneratedRows,
    regenerationTarget: newRows,
    recoveryRound: options.recoveryRound,
    generatorStats: options.generatorStats,
  };
  const built = buildSections(buildOptions);
  built.sections.coverage.pool_cell_counts = countsObject(cellCounts([...poolAnalyses, ...newAnalyses]));
  const report = buildCommonReport({
    mode: "round",
    round,
    poolSizeAfter: poolRows.length + newRows.length,
    primary,
    combined,
    inputsRows: { new: newRows.length, pool_before: poolRows.length, dev: devRows.length, diag: diagRows.length, total: combined.length },
    config,
    plan: options.plan,
    baselines: options.baselines,
    verification: options.verification,
    regeneratedRows: options.regeneratedRows,
    sections: built.sections,
    warnings: built.warnings,
  });
  report.inputs.rows_sha256 = { new: rowsSha256(newRows), pool_before: rowsSha256(poolRows), dev: rowsSha256(devRows), diag: rowsSha256(diagRows) };
  report.inputs.content_registry_present = options.contentRegistry !== undefined && options.contentRegistry !== null;
  report.inputs.recovery_round = options.recoveryRound === true;
  report.inputs.regeneration_checks_present = Array.isArray(options.regenerationChecks);
  return finalizeReport(report);
}

export function auditPool(args) {
  const options = args || {};
  const config = requireConfig(options.config);
  const poolRows = arrayArg(options.poolRows, "poolRows");
  const devRows = optionalArray(options.devRows);
  const diagRows = optionalArray(options.diagRows);
  const poolAnalyses = analyzeRows(poolRows, config.splits.train_tag);
  const devAnalyses = analyzeRows(devRows, config.splits.dev_tag);
  const diagAnalyses = analyzeRows(diagRows, config.splits.diag_tag);
  const combined = [...poolAnalyses, ...devAnalyses, ...diagAnalyses];
  const primary = poolAnalyses;
  const built = buildSections({
    primary,
    combined,
    prior: [],
    config,
    mode: "pool",
    plan: options.plan,
    baselines: options.baselines,
    verification: options.verification,
    regenerationChecks: options.regenerationChecks,
    regeneratedRows: options.regeneratedRows,
    regenerationTarget: poolRows,
    recoveryRound: false,
    generatorStats: options.generatorStats,
  });
  const report = buildCommonReport({
    mode: "pool",
    round: typeof options.round === "number" ? options.round : null,
    poolSizeAfter: poolRows.length,
    primary,
    combined,
    inputsRows: { new: 0, pool_before: poolRows.length, dev: devRows.length, diag: diagRows.length, total: combined.length },
    config,
    plan: options.plan,
    baselines: options.baselines,
    verification: options.verification,
    regeneratedRows: options.regeneratedRows,
    sections: built.sections,
    warnings: built.warnings,
  });
  report.inputs.rows_sha256 = { new: rowsSha256([]), pool_before: rowsSha256(poolRows), dev: rowsSha256(devRows), diag: rowsSha256(diagRows) };
  report.inputs.content_registry_present = options.contentRegistry !== undefined && options.contentRegistry !== null;
  report.inputs.plan_chain_present = options.planChain !== undefined && options.planChain !== null;
  report.inputs.panels_present = options.panels !== undefined && options.panels !== null;
  return finalizeReport(report);
}



