// src/audit/selftest.mjs -- self-test for the deterministic E019-DG-1 audit suite.
//
// Usage: node src/audit/selftest.mjs
//
// The selftest builds protocol-valid synthetic rows (no generator dependency),
// injects synthetic duplicates, cross-split leaks, boundary-length rows,
// bad-feature declarations and malformed observations, then asserts that
// auditRound/auditPool detect each case, that the report contains the
// SCHEMA.md section 4 keys, and that two audit calls on identical inputs are
// byte-identical (canonical JSON + SHA-256 report hashes printed at the end so
// two external runs can be compared). Exit code 0 means all checks passed.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PROTOCOL_ID, TASKS, LENGTH_BANDS, ALPHABET,
  bandOfLength, taskUsesY, buildObservation, buildTarget,
  relationClass, formulaMetrics, computeFeatures, CONCAT_RELATIONS,
} from "../protocol.mjs";
import { rowKey, inputSha256, targetSha256, rowSha256, sha256Hex, canonicalJson, joinTokens } from "../util.mjs";
import { auditRound, auditPool, REPORT_TOP_LEVEL_KEYS, AUDIT_VERSION, isBoundaryXLength } from "./index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

const config = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "growth.config.json"), "utf8"));

// ---------------------------------------------------------------------------
// assertions
// ---------------------------------------------------------------------------

let checksPassed = 0;
const failures = [];

function ok(condition, name, detail) {
  if (condition) { checksPassed += 1; return; }
  failures.push({ name, detail: detail === undefined ? "" : JSON.stringify(detail) });
}

function eq(actual, expected, name) {
  ok(actual === expected, name, { actual, expected });
}

function deepEq(actual, expected, name) {
  ok(canonicalJson(actual) === canonicalJson(expected), name, { actual, expected });
}

function throws(fn, name) {
  try { fn(); ok(false, name, "expected throw"); } catch (err) { ok(true, name); }
}

// ---------------------------------------------------------------------------
// fixture helpers (protocol-valid synthetic rows, deterministic)
// ---------------------------------------------------------------------------

function bandLengths(band) {
  const entry = LENGTH_BANDS.find((b) => b.name === band);
  const out = [];
  for (let len = entry.min; len <= entry.max; len += 1) out.push(len);
  return out;
}

function oddLengthsInBand(band) {
  return bandLengths(band).filter((len) => len % 2 === 1);
}

function seqTokensFrom(len, seed, symbols) {
  const out = [];
  let value = seed;
  for (let i = 0; i < len; i += 1) {
    out.push(symbols[value % symbols.length]);
    value = Math.floor(value / symbols.length);
  }
  return out;
}

function seqTokens(len, seed) {
  return seqTokensFrom(len, seed, ALPHABET);
}

function atomToken(seed) {
  return [ALPHABET[seed % ALPHABET.length]];
}

function formulaOfLength(len, seed) {
  if (len % 2 === 0 || len < 1) throw new Error("formula length must be odd, got " + len);
  if (len === 1) return atomToken(seed);
  const candidates = [];
  for (let left = 1; left <= len - 2; left += 2) candidates.push(left);
  const splitMode = seed % 4;
  let leftLen;
  if (splitMode === 0) {
    const half = Math.floor((len - 1) / 2);
    leftLen = candidates.reduce((best, candidate) => (Math.abs(candidate - half) <= Math.abs(best - half) ? candidate : best), candidates[0]);
  } else if (splitMode === 1) leftLen = 1;
  else if (splitMode === 2) leftLen = len - 2;
  else leftLen = candidates[Math.floor(seed / 4) % candidates.length];
  const rightLen = len - 1 - leftLen;
  return ["I", ...formulaOfLength(leftLen, seed * 2 + 1), ...formulaOfLength(rightLen, seed * 2 + 2)];
}

function relationLengths(relation, band) {
  const lens = bandLengths(band);
  if (relation === "contained_xy") return lens.filter((len) => len >= 2);
  if (relation === "contained_yx") return lens.filter((len) => len <= 23);
  if (relation === "overlap_prefix" || relation === "overlap_suffix") return lens.filter((len) => len >= 2);
  return lens;
}

// Build an X/Y pair whose recomputed relation class is the requested one. Retries
// deterministically with a bumped seed until relationClass agrees (fixture safety).
function relationPair(relation, band, seed) {
  const lens = relationLengths(relation, band);
  const xLen = lens[seed % lens.length];
  const pair = () => {
    if (relation === "equal") {
      const x = seqTokens(xLen, seed);
      return { x, y: x.slice() };
    }
    if (relation === "contained_xy") {
      const yLen = 1 + (seed % (xLen - 1));
      const y = seqTokens(yLen, seed * 3 + 1);
      const preLen = 1;
      const sufLen = xLen - yLen - preLen;
      const x = [...seqTokens(preLen, seed * 5 + 2), ...y, ...seqTokens(sufLen, seed * 7 + 3)];
      return { x, y };
    }
    if (relation === "contained_yx") {
      const yLen = xLen + 1 + (seed % (24 - xLen));
      const x = seqTokens(xLen, seed);
      const preLen = 1;
      const sufLen = yLen - xLen - preLen;
      const y = [...seqTokens(preLen, seed * 5 + 2), ...x, ...seqTokens(sufLen, seed * 7 + 3)];
      return { x, y };
    }
    if (relation === "overlap_prefix") {
      const preLen = 1 + (seed % (xLen - 1));
      const tailLen = xLen - preLen;
      const common = seqTokens(preLen, seed * 5 + 2);
      const xTail = seqTokensFrom(tailLen, seed * 7 + 3, ALPHABET);
      const yTail = seqTokensFrom(tailLen, seed * 11 + 4, ALPHABET);
      return { x: [...common, ...xTail], y: [...common, ...yTail] };
    }
    if (relation === "overlap_suffix") {
      const sufLen = 1 + (seed % (xLen - 1));
      const headLen = xLen - sufLen;
      const common = seqTokens(sufLen, seed * 5 + 2);
      const xHead = seqTokensFrom(headLen, seed * 7 + 3, ALPHABET);
      const yHead = seqTokensFrom(headLen, seed * 11 + 4, ALPHABET);
      return { x: [...xHead, ...common], y: [...yHead, ...common] };
    }
    // disjoint: disjoint token alphabets
    const yLen = 1 + (seed % 5);
    return {
      x: seqTokensFrom(xLen, seed, ["a", "b", "c", "d", "e"]),
      y: seqTokensFrom(yLen, seed * 3 + 1, ["f", "g", "h", "i", "j"]),
    };
  };
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = pair();
    const actual = relationClass(candidate.x, candidate.y);
    const actualBand = bandOfLength(candidate.x.length);
    if (actual === relation && actualBand === band) return candidate;
    seed = seed + 1;
  }
  throw new Error("could not build relation " + relation + " in band " + band);
}

function cellOf(task, xTokens, yTokens) {
  const band = bandOfLength(xTokens.length);
  if (task === "COPY" || task === "REPEAT") return task + "/" + band;
  if (task === "CONCAT") return "CONCAT/" + band + "/" + relationClass(xTokens, yTokens);
  const shape = (xTokens.length === 1 ? "a" : "c") + "-" + (yTokens.length === 1 ? "a" : "c");
  return "AX1/" + band + "/" + shape;
}

function layoutFor(task, xLen, yLen) {
  if (task === "AX1") return { x_start: 8, x_len: xLen, y_start: 8 + xLen + 2, y_len: yLen };
  if (task === "CONCAT") return { x_start: 3, x_len: xLen, y_start: 3 + xLen + 2, y_len: yLen };
  return { x_start: 3, x_len: xLen, y_start: null, y_len: null };
}

function contentIdFor(task, tokens) {
  return (task === "AX1" ? "fml-" : "seq-") + sha256Hex(joinTokens(tokens)).slice(0, 16);
}

let globalRowCounter = 0;

function makeRow({ task, xTokens, yTokens, split, round, strategyId, groupTag }) {
  globalRowCounter += 1;
  const id = "dg-" + split.slice(0, 2) + "-" + String(globalRowCounter).padStart(6, "0");
  const obs = buildObservation({ task, xTokens, yTokens: taskUsesY(task) ? yTokens : null });
  const tgt = buildTarget({ task, xTokens, yTokens: taskUsesY(task) ? yTokens : null });
  const features = computeFeatures({ task, xTokens, yTokens: taskUsesY(task) ? yTokens : null });
  features.row_key = rowKey(task, obs, tgt);
  const row = {
    id,
    protocol: PROTOCOL_ID,
    task,
    split,
    split_group: groupTag,
    round,
    strategy_id: strategyId,
    cell: cellOf(task, xTokens, yTokens),
    observation: { task_marker: task, tokens: obs, layout: layoutFor(task, xTokens.length, taskUsesY(task) ? yTokens.length : 0) },
    teacher: { tokens: tgt, eos: true },
    features,
    provenance: {
      generator_version: "dg-gen-1.0.0",
      content_ids: { x: contentIdFor(task, xTokens), y: taskUsesY(task) ? contentIdFor(task, yTokens) : null },
      rng_stream: "selftest:" + task + ":" + String(globalRowCounter),
      created_by: "audit-selftest-fixture",
    },
    hashes: {},
  };
  row.hashes.input_sha256 = inputSha256(obs);
  row.hashes.target_sha256 = targetSha256(tgt);
  row.hashes.row_sha256 = rowSha256(row);
  return row;
}

function cellContent(cell, index, attempt) {
  const parts = cell.split("/");
  const task = parts[0];
  const band = parts[1];
  const variant = parts.length >= 3 ? parts[2] : null;
  const seed = index * 131 + attempt * 977 + parts.length * 17;
  if (task === "COPY" || task === "REPEAT") {
    const lens = bandLengths(band);
    return { task, xTokens: seqTokens(lens[(index + attempt) % lens.length], seed), yTokens: null };
  }
  if (task === "CONCAT") {
    const pair = relationPair(variant, band, seed);
    return { task, xTokens: pair.x, yTokens: pair.y };
  }
  // AX1
  const xAtomic = variant[0] === "a";
  const yAtomic = variant[2] === "a";
  const odd = oddLengthsInBand(band);
  const xTokens = xAtomic ? atomToken(seed + attempt) : formulaOfLength(odd[(index + attempt) % odd.length], seed);
  const yTokens = yAtomic ? atomToken(seed * 3 + 7 + attempt) : formulaOfLength(odd[(index * 3 + attempt) % odd.length], seed * 5 + 11);
  return { task, xTokens, yTokens };
}

function buildCellRows(cells, perCell, { split, round, strategyForCell, groupPrefix, seen, avoidContentKeys }) {
  const rows = [];
  for (let cellIndex = 0; cellIndex < cells.length; cellIndex += 1) {
    const cell = cells[cellIndex];
    for (let index = 0; index < perCell; index += 1) {
      let built = null;
      for (let attempt = 0; attempt < 60 && built === null; attempt += 1) {
        const content = cellContent(cell, index, attempt);
        const computed = cellOf(content.task, content.xTokens, content.yTokens);
        if (computed !== cell) continue;
        const strategyId = strategyForCell(cell);
        const groupTag = groupPrefix + "-g" + String(cellIndex * 1000 + index).padStart(6, "0");
        const candidate = makeRow({ ...content, split, round, strategyId, groupTag });
        const key = candidate.features.row_key;
        if (seen.has(key)) continue;
        if (avoidContentKeys) {
          const candidateKeys = contentKeyOf(candidate);
          if (candidateKeys.some((key) => avoidContentKeys.has(key))) continue;
        }
        seen.add(key);
        built = candidate;
      }
      if (built === null) throw new Error("fixture could not build unique row for cell " + cell + " index " + index);
      rows.push(built);
    }
  }
  return rows;
}

function contentKeyOf(row) {
  const layout = row.observation.layout;
  const tokens = row.observation.tokens;
  const kind = row.task === "AX1" ? "fml:" : "seq:";
  const keys = [kind + joinTokens(tokens.slice(layout.x_start, layout.x_start + layout.x_len))];
  if (row.features.len_y > 0) keys.push(kind + joinTokens(tokens.slice(layout.y_start, layout.y_start + layout.y_len)));
  return keys;
}

function allContentKeys(rows) {
  const set = new Set();
  for (const row of rows) for (const key of contentKeyOf(row)) set.add(key);
  return set;
}

const CELLS = REPORT_CELLS();
function REPORT_CELLS() {
  const out = [];
  for (const band of LENGTH_BANDS.map((b) => b.name)) {
    out.push("COPY/" + band, "REPEAT/" + band);
    for (const rel of CONCAT_RELATIONS) out.push("CONCAT/" + band + "/" + rel);
    out.push("AX1/" + band + "/c-a", "AX1/" + band + "/c-c");
    if (band === "S") out.push("AX1/S/a-a", "AX1/S/a-c");
  }
  return out.sort();
}

function strategyFor(cell) {
  const task = cell.split("/")[0];
  if (task === "COPY" || task === "REPEAT") return "DG-S01";
  if (task === "CONCAT") return "DG-S02";
  return "DG-S03";
}

function buildRoundFixture() {
  const seen = new Set();
  globalRowCounter = 0;
  const cells = CELLS.map((cell) => cell);
  const rows = buildCellRows(cells, 1, { split: config.splits.train_tag, round: 1, strategyForCell: strategyFor, groupPrefix: config.splits.split_group_prefix.train, seen });
  // boundary-length rows (band transitions) in every task
  const boundaryLengths = [5, 6, 10, 11, 16, 17, 24];
  for (const len of boundaryLengths) {
    const copy = makeRow({ task: "COPY", xTokens: seqTokens(len, 7000 + len), yTokens: null, split: config.splits.train_tag, round: 1, strategyId: "DG-S04", groupTag: "tr-gb" + String(len) });
    if (!seen.has(copy.features.row_key)) { seen.add(copy.features.row_key); rows.push(copy); }
    const repeat = makeRow({ task: "REPEAT", xTokens: seqTokens(len, 8000 + len), yTokens: null, split: config.splits.train_tag, round: 1, strategyId: "DG-S04", groupTag: "tr-gr" + String(len) });
    if (!seen.has(repeat.features.row_key)) { seen.add(repeat.features.row_key); rows.push(repeat); }
    const concat = relationPair("overlap_prefix", bandOfLength(len), 9000 + len);
    const concatRow = makeRow({ task: "CONCAT", xTokens: concat.x, yTokens: concat.y, split: config.splits.train_tag, round: 1, strategyId: "DG-S04", groupTag: "tr-gc" + String(len) });
    if (!seen.has(concatRow.features.row_key)) { seen.add(concatRow.features.row_key); rows.push(concatRow); }
  }
  for (const len of oddLengthsInBand("S").concat(oddLengthsInBand("M"), oddLengthsInBand("L"), oddLengthsInBand("XL"))) {
    const ax = makeRow({ task: "AX1", xTokens: formulaOfLength(len, 6000 + len), yTokens: atomToken(33 + len), split: config.splits.train_tag, round: 1, strategyId: "DG-S04", groupTag: "tr-ga" + String(len) });
    if (!seen.has(ax.features.row_key)) { seen.add(ax.features.row_key); rows.push(ax); }
  }
  return rows;
}

function copyRow(row, overrides) {
  const clone = JSON.parse(JSON.stringify(row));
  Object.assign(clone, overrides || {});
  if (overrides && overrides.id) clone.id = overrides.id;
  delete clone.hashes;
  globalRowCounter += 1;
  clone.hashes = {
    input_sha256: inputSha256(clone.observation.tokens),
    target_sha256: targetSha256(clone.teacher.tokens),
    row_sha256: "",
  };
  clone.hashes.row_sha256 = rowSha256(clone);
  return clone;
}

function makeBaselines() {
  const tasksOf = (exact) => {
    const out = {};
    for (const task of TASKS) out[task] = { exact, token_accuracy: 0.5 + exact, length_rate: 0.4 };
    return out;
  };
  return {
    available: true,
    policies: {
      unigram: { overall: { exact: 0.01, token_accuracy: 0.6, length_rate: 0.5 }, tasks: tasksOf(0.01) },
      copy_shift: { overall: { exact: 0.02, token_accuracy: 0.7, length_rate: 0.6 }, tasks: tasksOf(0.02) },
      first_match: { overall: { exact: 0.03, token_accuracy: 0.8, length_rate: 0.7 }, tasks: tasksOf(0.03) },
      length_only: { overall: { exact: 0.04, token_accuracy: 0.9, length_rate: 0.8 }, tasks: tasksOf(0.04) },
      symbolic_reference: { reported_as: "host computation, not a learned capability", overall: { exact: 1.0, token_accuracy: 1.0, length_rate: 1.0 }, tasks: tasksOf(1.0) },
    },
  };
}

function reportHash(report) {
  return sha256Hex(canonicalJson(report));
}

function assertTopLevelShape(report, name) {
  eq(Object.keys(report).join("|"), REPORT_TOP_LEVEL_KEYS.join("|"), name + ": top-level keys equal REPORT_TOP_LEVEL_KEYS");
  ok(report.audit_version === AUDIT_VERSION, name + ": audit_version");
  // SCHEMA.md section 4 keys that must exist
  for (const key of ["round", "pool_size_after", "uniqueness", "coverage", "length_distribution", "leakage", "shortcut_baselines", "address_fixity", "novelty", "determinism", "warnings"]) {
    ok(Object.prototype.hasOwnProperty.call(report, key), name + ": SCHEMA-4 key present " + key);
  }
  ok(Array.isArray(report.warnings), name + ": warnings array");
  ok(report.uniqueness.exact_duplicate_rows >= 0 && report.uniqueness.row_key_duplicate_rows >= 0, name + ": uniqueness counters numeric");
  eq(Object.keys(report.coverage.cell_counts).length, CELLS.length, name + ": cell_counts covers all required cells");
  for (const task of TASKS) ok(Object.prototype.hasOwnProperty.call(report.length_distribution, task), name + ": length_distribution task " + task);
  for (const warning of report.warnings) {
    ok(Object.keys(warning).join("|") === "code|severity|message" || Object.keys(warning).join("|") === "code|severity|message|details", name + ": warning entry shape " + warning.code);
  }
}

// ---------------------------------------------------------------------------
// scenarios
// ---------------------------------------------------------------------------

const fixtureState = { round: null, pool: null, roundReport: null, poolReport: null, roundHash: null, poolHash: null };

function scenarioRoundShapeAndDeterminism() {
  const rows = buildRoundFixture();
  fixtureState.round = rows;
  const first = auditRound({ round: 1, newRows: rows, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  const second = auditRound({ round: 1, newRows: rows, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  fixtureState.roundReport = first;
  fixtureState.roundHash = reportHash(first);
  eq(reportHash(first), reportHash(second), "round report byte-identical across two audit calls");
  deepEq(first, second, "round report deep-equal across two audit calls");
  assertTopLevelShape(first, "round");
  eq(first.mode, "round", "round mode");
  eq(first.round, 1, "round number");
  eq(first.pool_size_after, rows.length, "pool_size_after equals new rows for empty prior pool");
  eq(first.summary.rows_audited, rows.length, "rows_audited");
  eq(first.feature_integrity.parse_failure_rows, 0, "no parse failures in valid fixture");
  eq(first.feature_integrity.parse_ok_rows, rows.length, "all fixture rows parsed");
  ok(first.feature_integrity.feature_field_mismatches.len_x === 0, "no declared len_x mismatches");
  eq(first.coverage.empty_cells.length, 0, "all 42 cells covered by round fixture");
  const cellSum = Object.values(first.coverage.cell_counts).reduce((a, b) => a + b, 0);
  eq(cellSum, rows.length, "cell_counts sum equals rows audited");
  ok(first.coverage.floor_checks.per_round_cell_min.violations.length > 0, "per-round cell floor below 8 detected (1 row/cell)");
  eq(first.uniqueness.exact_duplicate_rows, 0, "no exact duplicates in valid fixture");
  eq(first.uniqueness.row_key_duplicate_rows, 0, "no row_key duplicates in valid fixture");
  eq(first.leakage.cross_split_exact, 0, "no cross-split exact collisions without dev/diag rows");
  eq(first.leakage.cross_split_content, 0, "no cross-split content collisions without dev/diag rows");
  eq(first.status, "warn", "round fixture status warn (coverage floor/plan warnings only)");
  const codes = first.warnings.map((w) => w.code);
  ok(codes.indexOf("DUPLICATE_EXACT_ROWS") < 0, "no duplicate warning in valid fixture");
  ok(codes.indexOf("CROSS_SPLIT_EXACT_COLLISIONS") < 0, "no leakage warning in valid fixture");
  // boundary distribution (CONTRACT_RESOLUTION C-07 definition)
  const boundaryDetail = first.length_detail.boundary_lengths;
  const expectedBoundaryRows = rows.filter((row) => isBoundaryXLength(row.task, row.features.len_x)).length;
  eq(boundaryDetail.rows, expectedBoundaryRows, "boundary rows match the C-07 boundary definition");
  ok(boundaryDetail.share > 0 && boundaryDetail.share <= 1, "boundary share within [0,1]", boundaryDetail.share);
  ok(boundaryDetail.by_task.COPY > 0, "COPY boundary rows recorded");
  ok(first.pool_metrics.boundary_row_share > 0, "pool_metrics.boundary_row_share present");
  // AX1 lengths must be odd only
  const ax1Lengths = Object.keys(first.length_detail.by_task.AX1.x_value_counts).map(Number);
  ok(ax1Lengths.every((len) => len % 2 === 1), "AX1 x lengths odd only", ax1Lengths);
  eq(first.length_detail.by_task.AX1.constructible_x_lengths.length, 12, "AX1 constructible lengths are the 12 odd values");
  // address fixity
  eq(first.address_fixity["AX1.x1"], 1, "AX1.x1 address fixity is 1.0 (single X copy in observation)");
  eq(first.address_fixity["AX1.x2_same_source_as_x1"], 1, "AX1 X2 source address equals X1 source address for all rows");
  eq(first.address_fixity["COPY.x"], 1, "COPY.x source address fixed");
  const ax1Detail = first.address_fixity_detail.by_role["AX1.x1"];
  eq(ax1Detail.fixed_address, true, "AX1.x1 fixed address flag");
  const yFixity = first.address_fixity_detail.by_role["AX1.y"];
  ok(yFixity.distinct_address_pairs >= 1, "AX1.y address pair reported", yFixity.distinct_address_pairs);
  // exposure summary
  ok(first.exposure_summary.by_tag["ax1.x1"] > 0, "exposure by_tag ax1.x1");
  ok(first.exposure_summary.blanking_relevant.route_tags["ax1.route.generate_I_required"] > 0, "blanking route tag generate_I_required");
  ok(first.exposure_summary.blanking_relevant.role_tags["concat.x_first"] > 0, "blanking role tag concat.x_first");
  // content reuse / novelty
  ok(first.content_reuse.overall.x.distinct_keys > 0, "content reuse x distinct keys");
  eq(first.novelty.reused_content_ids, 0, "novelty reused ids zero with empty prior pool");
  ok(first.novelty.new_content_ids > 0, "novelty new ids positive");
  // baselines normalized to SCHEMA shape
  eq(first.shortcut_baselines.unigram.COPY, 0.01, "shortcut_baselines.unigram.COPY exact");
  eq(first.shortcut_baselines.copy_shift.AX1, 0.02, "shortcut_baselines.copy_shift.AX1 exact");
  ok(first.shortcut_baselines.symbolic_reference === undefined, "symbolic_reference excluded from shortcut_baselines");
  ok(first.shortcut_baseline_detail.symbolic_reference !== null, "symbolic_reference reported separately");
  eq(first.shortcut_baseline_detail.missing_expected_policies.length, 0, "all expected shortcut policies present");
  // METRIC_DICTIONARY sections
  ok(first.distribution.task_counts.COPY > 0 && first.distribution.cell_counts["COPY/S"] > 0, "distribution.task_counts/cell_counts populated");
  ok(Math.abs(Object.values(first.pool_metrics.length_band_share).reduce((a, b) => a + b, 0) - 1) < 1e-5, "pool.length_band_share sums to 1");
  ok(typeof first.pool_metrics.length_value_min === "number" && first.pool_metrics.length_value_min >= 0, "pool.length_value_min numeric");
  ok(first.pool_metrics.ax1.rows > 0 && first.pool_metrics.ax1.x_atomic_rows > 0, "pool.ax1 atomic rows reported");
  ok(typeof first.pool_metrics.scarcity_rows === "number", "pool.scarcity_rows numeric");
  ok(typeof first.pool_metrics.strategy_rows["DG-S01"] === "number", "pool.strategy_rows present");
  ok(first.pool_metrics.strategy_band_share["DG-S01"] !== undefined, "pool.strategy_band_share present");
  ok(first.pool_metrics.content_reuse_concentration.COPY !== undefined, "pool.content_reuse_concentration present");
  eq(first.pool_metrics.mixed_overlap_rows, 0, "pool.mixed_overlap_rows zero for valid fixture");
  ok(first.pool_metrics.relation_counts.equal >= 0 && first.pool_metrics.relation_share.disjoint >= 0, "pool.relation_counts/share present");
  ok(Object.keys(first.pool_metrics.structure_counts).length > 0, "pool.structure_counts present");
  ok(first.coverage.a_a.capacity === 100 && first.coverage.a_a.planned_headroom_rows === 80, "AX1 a-a capacity/headroom reported");
  eq(first.coverage.a_a.round_cap, 10, "a-a round cap from config");
  eq(first.coverage.cell_round_caps.violations.length, 0, "a-a round cap not exceeded in round fixture");
  // determinism not injected -> not checked
  eq(first.determinism.checked, false, "determinism not checked without regeneratedRows");
  // split groups
  ok(first.split_groups.groups > 0, "split groups counted");
  eq(first.split_groups.cross_split_groups, 0, "no cross-split groups in round fixture");
  // near duplicates executed
  eq(first.near_duplicates.checked, true, "near-duplicate scan executed");
  ok(first.near_duplicates.candidate_pairs > 0, "near-duplicate candidate pairs examined", first.near_duplicates.candidate_pairs);
}

function scenarioDuplicateDetection() {
  const base = fixtureState.round;
  const copy = copyRow(base[0], { id: "dg-tr-dup-000001" });
  const tampered = copyRow(base[4], { id: "dg-tr-dup-000002" });
  tampered.features.row_key = base[2].features.row_key;
  const newRows = [base[0], base[2], base[3], copy, tampered];
  const report = auditRound({ round: 2, newRows, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  eq(report.uniqueness.exact_duplicate_rows, 1, "injected exact duplicate detected");
  eq(report.uniqueness.exact_duplicate_groups, 1, "injected exact duplicate grouped");
  eq(report.uniqueness.row_key_duplicate_rows, 2, "injected row_key duplicates detected (content copy + tampered declared key)");
  eq(report.uniqueness.row_key_duplicate_groups, 2, "row_key duplicate groups counted");
  eq(report.uniqueness.row_key_consistency.declared_mismatches, 1, "tampered declared row_key counted as mismatch");
  eq(report.status, "fail", "duplicates make audit status fail");
  const codes = report.warnings.map((w) => w.code);
  ok(codes.indexOf("DUPLICATE_EXACT_ROWS") >= 0, "DUPLICATE_EXACT_ROWS warning emitted");
  ok(codes.indexOf("DUPLICATE_ROW_KEYS") >= 0, "DUPLICATE_ROW_KEYS warning emitted");
  ok(codes.indexOf("ROW_KEY_DECLARED_MISMATCH") >= 0, "ROW_KEY_DECLARED_MISMATCH warning emitted");
  ok(report.summary.forbidden_violations.length >= 2, "forbidden violations summarised");
  return report;
}

function scenarioCrossSplitLeak() {
  const base = fixtureState.round;
  const trainRows = base.slice(0, 6);
  const devCopy = copyRow(base[0], { id: "dg-dv-leak-000001", split: config.splits.dev_tag, split_group: "dv-g000001" });
  const trainContentKeys = allContentKeys(trainRows);
  // Build a diag AX1 row that shares the train X operand content but not the row content.
  const ax1Train = trainRows.find((row) => row.task === "AX1");
  let diagRow = null;
  if (ax1Train) {
    const tokens = ax1Train.observation.tokens;
    const layout = ax1Train.observation.layout;
    const sharedX = tokens.slice(layout.x_start, layout.x_start + layout.x_len);
    const otherY = formulaOfLength(oddLengthsInBand("S")[1], 424242);
    diagRow = makeRow({ task: "AX1", xTokens: sharedX, yTokens: otherY, split: config.splits.diag_tag, round: 1, strategyId: "DG-S03", groupTag: "dg-g000002" });
  }
  ok(diagRow !== null, "diag content-leak row constructed");
  if (diagRow === null) return;
  const report = auditRound({ round: 2, newRows: trainRows, poolRows: [], devRows: [devCopy], diagRows: [diagRow], config, baselines: makeBaselines() });
  ok(report.leakage.cross_split_exact >= 1, "cross-split exact dev leak detected", report.leakage.cross_split_exact);
  ok(report.leakage.cross_split_content_operand_keys >= 1, "cross-split operand content leak detected", report.leakage.cross_split_content_operand_keys);
  eq(report.leakage.allowed.exact, false, "cross-split exact not allowed");
  eq(report.leakage.allowed.content, false, "cross-split content not allowed");
  eq(report.status, "fail", "leakage makes audit status fail");
  const codes = report.warnings.map((w) => w.code);
  ok(codes.indexOf("CROSS_SPLIT_EXACT_COLLISIONS") >= 0, "CROSS_SPLIT_EXACT_COLLISIONS warning emitted");
  ok(codes.indexOf("CROSS_SPLIT_CONTENT_COLLISIONS") >= 0, "CROSS_SPLIT_CONTENT_COLLISIONS warning emitted");
  ok(report.leakage.cross_split_skeleton_keys >= 1, "skeleton overlap counted (allowed condition)", report.leakage.cross_split_skeleton_keys);
  ok(report.split_isolation.dev_collisions >= 1, "split_isolation.dev_collisions counts the exact dev leak", report.split_isolation.dev_collisions);
  eq(report.split_isolation.diag_collisions, 0, "diag operand-only content leak is not a row-level collision");
  ok(report.split_isolation.skeleton_overlap.combined.distinct_skeleton_keys >= 1, "split_isolation skeleton overlap computed");
  eq(report.summary.rows_by_split.dev, 1, "dev row counted in summary");
  eq(report.summary.rows_by_split.diag, 1, "diag row counted in summary");
}

function scenarioPlanAndBaselines() {
  // Build rows that exactly follow a small plan; audit must match them.
  const seen = new Set();
  globalRowCounter = 0;
  const planRows = [];
  const specs = [
    { cell: "COPY/S", perCell: 8 },
    { cell: "COPY/XL", perCell: 4 },
    { cell: "REPEAT/S", perCell: 8 },
  ];
  for (const spec of specs) planRows.push(...buildCellRows([spec.cell], spec.perCell, { split: config.splits.train_tag, round: 1, strategyForCell: () => "DG-S01", groupPrefix: config.splits.split_group_prefix.train, seen }));
  const plan = {
    algorithm: "selftest-plan-1.0.0",
    round: 1,
    tasks: {
      COPY: { count: 12, strategy_rows: { "DG-S01": 12 }, cell_rows: { "COPY/S": 8, "COPY/XL": 4 }, cell_sources: { "COPY/S": [{ strategy_id: "DG-S01", rows: 8 }], "COPY/XL": [{ strategy_id: "DG-S01", rows: 4 }] } },
      REPEAT: { count: 8, strategy_rows: { "DG-S01": 8 }, cell_rows: { "REPEAT/S": 8 }, cell_sources: { "REPEAT/S": [{ strategy_id: "DG-S01", rows: 8 }] } },
    },
    strategy_pool_rows: { "DG-S01": 20 },
  };
  const report = auditRound({ round: 1, newRows: planRows, poolRows: [], devRows: [], diagRows: [], config, plan, baselines: makeBaselines() });
  eq(report.strategy_mix.plan_checked, true, "plan checked when plan.tasks present");
  eq(report.strategy_mix.plan_present, true, "plan_present true");
  eq(report.strategy_mix.by_task.COPY, 12, "actual COPY rows");
  eq(report.strategy_mix.by_task.REPEAT, 8, "actual REPEAT rows");
  eq(report.strategy_mix.planned.task_counts.COPY, 12, "planned COPY count");
  eq(report.strategy_mix.deviations_out_of_tolerance.length, 0, "rows exactly matching plan are inside over-generation tolerance");
  eq(report.summary.forbidden_violations.length, 0, "plan fixture has no forbidden violations");
  // add over-generation overflow rows: planned 8 + max ceil(8*1.15)=10 -> 13 rows overflow
  const extras = [];
  for (let i = 0; i < 4; i += 1) extras.push(copyRow(planRows[i % planRows.length], { id: "dg-tr-extra-00000" + String(i + 1) }));
  const overflowReport = auditRound({ round: 1, newRows: [...planRows, ...extras], poolRows: [], devRows: [], diagRows: [], config, plan, baselines: makeBaselines() });
  ok(overflowReport.strategy_mix.deviations_out_of_tolerance.length > 0, "over-generation overflow detected against plan", overflowReport.strategy_mix.deviations_out_of_tolerance.length);
  ok(overflowReport.warnings.map((w) => w.code).indexOf("STRATEGY_PLAN_DEVIATIONS") >= 0, "STRATEGY_PLAN_DEVIATIONS warning emitted");
  // baselines pinned-shape extraction also checked here (all policies)
  eq(report.shortcut_baselines.first_match.CONCAT, 0.03, "first_match CONCAT exact extracted");
  eq(report.shortcut_baselines.length_only.REPEAT, 0.04, "length_only REPEAT exact extracted");
  eq(report.shortcut_baseline_detail.per_policy.copy_shift.tasks.COPY.token_accuracy, 0.52, "token_accuracy normalized");
  eq(report.shortcut_baselines_by_metric.unigram.COPY.exact, 0.01, "shortcut_baselines_by_metric.unigram.COPY.exact");
  eq(report.shortcut_baselines_by_metric.length_only.REPEAT.length_exact, 0.4, "shortcut_baselines_by_metric.length_only length_exact alias");
  eq(report.verification.checked, null, "verification block null without injected report");
  // missing baselines: no crash, warning, empty scores
  const noBaselines = auditRound({ round: 1, newRows: planRows, poolRows: [], devRows: [], diagRows: [], config, plan });
  deepEq(noBaselines.shortcut_baselines, {}, "missing baselines produce empty shortcut_baselines");
  ok(noBaselines.warnings.map((w) => w.code).indexOf("BASELINES_MISSING") >= 0, "BASELINES_MISSING warning emitted");
  // incomplete baselines: only one policy
  const partial = { available: true, policies: { unigram: { overall: { exact: 0 }, tasks: { COPY: { exact: 0 } } } } };
  const partialReport = auditRound({ round: 1, newRows: planRows, poolRows: [], devRows: [], diagRows: [], config, plan, baselines: partial });
  ok(partialReport.shortcut_baseline_detail.missing_expected_policies.length === 3, "incomplete baseline policy list detected", partialReport.shortcut_baseline_detail.missing_expected_policies);
  ok(partialReport.warnings.map((w) => w.code).indexOf("BASELINES_INCOMPLETE") >= 0, "BASELINES_INCOMPLETE warning emitted");
}

function scenarioFeatureIntegrity() {
  const base = fixtureState.round;
  const bad = copyRow(base[0], { id: "dg-tr-badfeat-000001" });
  bad.features.band_x = bad.features.band_x === "XL" ? "S" : "XL";
  bad.features.len_x = bad.features.len_x + 5;
  bad.features.exposures = ["copy.x"];
  bad.cell = bad.cell === "COPY/XL" ? "COPY/S" : "COPY/XL";
  const malformed = copyRow(base[1], { id: "dg-tr-malformed-000001" });
  malformed.observation.tokens = malformed.observation.tokens.slice(0, -1);
  const report = auditRound({ round: 3, newRows: [base[0], bad, malformed], poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  ok(report.feature_integrity.feature_field_mismatches.band_x > 0, "declared band_x mismatch detected", report.feature_integrity.feature_field_mismatches);
  ok(report.feature_integrity.feature_field_mismatches.len_x > 0, "declared len_x mismatch detected");
  ok(report.feature_integrity.declared_cell_mismatch_rows > 0, "declared cell mismatch detected");
  ok(report.feature_integrity.exposure_recompute_mismatch_rows > 0, "declared exposure mismatch detected");
  ok(report.feature_integrity.parse_failure_rows >= 1, "malformed observation parse failure detected", report.feature_integrity.parse_failure_rows);
  eq(report.status, "fail", "parse failure makes audit status fail (observation cannot be audited)");
  const codes = report.warnings.map((w) => w.code);
  ok(codes.indexOf("OBSERVATION_PARSE_FAILURES") >= 0, "OBSERVATION_PARSE_FAILURES warning emitted");
  ok(codes.indexOf("FEATURE_RECOMPUTATION_MISMATCH") >= 0, "FEATURE_RECOMPUTATION_MISMATCH warning emitted");
  ok(codes.indexOf("EXPOSURE_RECOMPUTE_MISMATCH") >= 0, "EXPOSURE_RECOMPUTE_MISMATCH warning emitted");
  ok(codes.indexOf("CELL_ASSIGNMENT_MISMATCH") >= 0, "CELL_ASSIGNMENT_MISMATCH warning emitted");
  // row_key declared mismatch detection independent of content duplication
  const keybad = copyRow(base[7], { id: "dg-tr-badkey-000001" });
  keybad.features.row_key = "bogus-key";
  const keyReport = auditRound({ round: 3, newRows: [keybad], poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  eq(keyReport.uniqueness.row_key_consistency.declared_mismatches, 1, "bad declared row_key mismatch counted");
  eq(keyReport.uniqueness.row_key_duplicates, 1, "uniqueness.row_key_duplicates (METRIC_DICTIONARY name) counted");
  ok(keyReport.warnings.map((w) => w.code).indexOf("ROW_KEY_DECLARED_MISMATCH") >= 0, "ROW_KEY_DECLARED_MISMATCH warning emitted");
}

function scenarioDeterminismInjection() {
  const base = fixtureState.round;
  const same = auditRound({ round: 1, newRows: base, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines(), regeneratedRows: JSON.parse(JSON.stringify(base)) });
  eq(same.determinism.checked, true, "determinism checked when regeneratedRows injected");
  eq(same.determinism.hash_match, true, "hash match for identical regeneration");
  eq(same.determinism.mismatched_rows, 0, "no mismatched rows for identical regeneration");
  const altered = JSON.parse(JSON.stringify(base));
  altered[0].id = altered[0].id + "-changed";
  const mismatch = auditRound({ round: 1, newRows: base, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines(), regeneratedRows: altered });
  eq(mismatch.determinism.hash_match, false, "hash mismatch detected for altered regeneration");
  ok(mismatch.determinism.mismatched_rows >= 1, "altered row counted in determinism mismatch");
  eq(mismatch.status, "fail", "determinism mismatch makes audit fail");
  ok(mismatch.warnings.map((w) => w.code).indexOf("DETERMINISM_HASH_MISMATCH") >= 0, "DETERMINISM_HASH_MISMATCH warning emitted");
  const roundsReport = auditRound({ round: 1, newRows: base, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines(), regenerationChecks: [{ round: 1, hash_match: true }, { round: 2, hash_match: false }] });
  eq(roundsReport.determinism.rounds_checked, 2, "determinism.rounds_checked from regenerationChecks");
  eq(roundsReport.determinism.rounds_match, 1, "determinism.rounds_match counts only matching rounds");
}

function buildPoolFixture() {
  const seen = new Set();
  globalRowCounter = 0;
  const poolRows = buildCellRows(CELLS, 8, { split: config.splits.train_tag, round: 1, strategyForCell: strategyFor, groupPrefix: config.splits.split_group_prefix.train, seen });
  const trainContent = allContentKeys(poolRows);
  const devRows = buildCellRows(["AX1/XL/c-c", "CONCAT/M/overlap_prefix"], 4, { split: config.splits.dev_tag, round: 1, strategyForCell: () => "DG-S03", groupPrefix: config.splits.split_group_prefix.dev, seen, avoidContentKeys: trainContent });
  const diagRows = buildCellRows(["AX1/L/c-c"], 6, { split: config.splits.diag_tag, round: 1, strategyForCell: () => "DG-S03", groupPrefix: config.splits.split_group_prefix.diag, seen, avoidContentKeys: trainContent });
  return { poolRows, devRows, diagRows };
}

function scenarioPoolAudit() {
  const fx = buildPoolFixture();
  fixtureState.pool = fx;
  const first = auditPool({ poolRows: fx.poolRows, devRows: fx.devRows, diagRows: fx.diagRows, config, baselines: makeBaselines(), planChain: [], panels: {} });
  const second = auditPool({ poolRows: fx.poolRows, devRows: fx.devRows, diagRows: fx.diagRows, config, baselines: makeBaselines(), planChain: [], panels: {} });
  fixtureState.poolReport = first;
  fixtureState.poolHash = reportHash(first);
  eq(reportHash(first), reportHash(second), "pool report byte-identical across two audit calls");
  deepEq(first, second, "pool report deep-equal across two audit calls");
  assertTopLevelShape(first, "pool");
  eq(first.mode, "pool", "pool mode");
  eq(first.round, null, "pool mode round null");
  eq(first.summary.rows_audited, fx.poolRows.length, "pool rows audited");
  eq(first.pool_size_after, fx.poolRows.length, "pool_size_after");
  eq(first.coverage.empty_cells.length, 0, "pool fixture covers all 42 cells");
  eq(first.uniqueness.exact_duplicate_rows, 0, "no exact duplicates in pool fixture");
  eq(first.uniqueness.row_key_duplicate_rows, 0, "no row_key duplicates in pool fixture");
  eq(first.leakage.cross_split_exact, 0, "no cross-split exact collisions in pool fixture");
  eq(first.leakage.cross_split_content, 0, "no cross-split content collisions in pool fixture");
  eq(first.coverage.floor_checks.per_round_cell_min.met, true, "8 rows/cell meets per-round floor");
  eq(first.coverage.floor_checks.final_cell_min.met, false, "8 rows/cell below final cell floor 48 (detected)");
  eq(first.coverage.floor_checks.final_cell_min.violations.length, CELLS.length, "every cell violates final floor in fixture");
  ok(first.coverage.floor_checks.final_class_min_per_task.violations.length > 0, "class floor violations reported", first.coverage.floor_checks.final_class_min_per_task.violations.length);
  ok(first.coverage.class_below_floor.length > 0, "coverage.class_below_floor list present");
  ok(first.coverage.length_below_floor.length > 0, "coverage.length_below_floor list present");
  eq(first.coverage.cells_below_floor.length, CELLS.length, "coverage.cells_below_floor covers all underfilled cells");
  eq(first.coverage.cell_min, 8, "coverage.cell_min is the per-cell minimum");
  eq(first.coverage.floor_checks.final_class_min_per_task.violations[0].floor, config.coverage.final_class_min_per_task, "class floor value from config");
  ok(first.coverage.floor_checks.final_length_value_min.violations.length > 0, "length floor violations reported", first.coverage.floor_checks.final_length_value_min.violations.length);
  deepEq(first.coverage.floor_checks.final_length_value_min.constructible_lengths.AX1, [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23], "AX1 constructible length list");
  const singles = first.coverage.floor_checks.final_single_length_floor.checks;
  ok(singles["COPY.len1"] !== undefined && singles["REPEAT.len1"] !== undefined && singles["CONCAT.x_len1"] !== undefined, "single length floor checks present");
  ok(first.summary.forbidden_violations.length === 0, "pool fixture has no forbidden violations");
  eq(first.strategy_mix.plan_checked, false, "pool audit does not compare per-round plan");
  eq(first.strategy_mix.plan_note !== null, true, "pool strategy mix note present");
  ok(first.near_duplicates.candidate_pairs > 0, "pool near-duplicate scan examined pairs");
  ok(first.split_groups.groups > 0, "pool split groups counted");
  eq(first.status, "warn", "pool fixture status warn (coverage/class/length warnings)");
  const codes = first.warnings.map((w) => w.code);
  ok(codes.indexOf("COVERAGE_BELOW_FINAL_CELL_MIN") >= 0, "pool final cell floor warning emitted");
  ok(codes.indexOf("CLASS_FLOOR_VIOLATIONS") >= 0, "pool class floor warning emitted");
  ok(codes.indexOf("LENGTH_FLOOR_VIOLATIONS") >= 0, "pool length floor warning emitted");
  // determinism injection for pool
  const det = auditPool({ poolRows: fx.poolRows, devRows: [], diagRows: [], config, baselines: makeBaselines(), regeneratedRows: JSON.parse(JSON.stringify(fx.poolRows)) });
  eq(det.determinism.checked, true, "pool determinism checked when regeneratedRows injected");
  eq(det.determinism.hash_match, true, "pool regeneration hash match");
}

function scenarioMixedOverlapAndCaps() {
  // CONTRACT_RESOLUTION C-04: mixed_overlap is never a v1 cell and must be 0.
  const mixed = makeRow({ task: "CONCAT", xTokens: ["a", "b", "c"], yTokens: ["c", "d", "e"], split: config.splits.train_tag, round: 1, strategyId: "DG-S02", groupTag: "tr-gmixed" });
  const mixedReport = auditRound({ round: 4, newRows: [mixed], poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  eq(mixedReport.pool_metrics.mixed_overlap_rows, 1, "mixed_overlap row counted");
  eq(mixedReport.pool_metrics.mixed_overlap_row_ids[0], mixed.id, "mixed_overlap row id reported");
  eq(mixedReport.coverage.unmapped_rows.count, 1, "mixed_overlap row reported as unmapped cell");
  eq(mixedReport.status, "fail", "mixed_overlap row makes audit fail");
  ok(mixedReport.warnings.map((w) => w.code).indexOf("MIXED_OVERLAP_ROWS") >= 0, "MIXED_OVERLAP_ROWS defect warning emitted");
  // CONTRACT_RESOLUTION C-10: a-a per-round cap and recovery exclusion.
  const seen = new Set();
  const capRows = buildCellRows(["AX1/S/a-a"], 11, { split: config.splits.train_tag, round: 1, strategyForCell: () => "DG-S03", groupPrefix: config.splits.split_group_prefix.train, seen });
  eq(capRows.length, 11, "built 11 a-a rows");
  const capReport = auditRound({ round: 5, newRows: capRows, poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  eq(capReport.coverage.a_a.round_cap_exceeded, true, "a-a round cap exceeded detected");
  eq(capReport.coverage.cell_round_caps.violations.length, 1, "cell round cap violation listed");
  eq(capReport.status, "fail", "round cap violation makes audit fail");
  ok(capReport.warnings.map((w) => w.code).indexOf("CELL_ROUND_CAP_VIOLATIONS") >= 0, "CELL_ROUND_CAP_VIOLATIONS warning emitted");
  const recoveryReport = auditRound({ round: 6, newRows: [capRows[0]], poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines(), recoveryRound: true });
  eq(recoveryReport.coverage.recovery_round_excludes.violations.length, 1, "recovery-round a-a exclusion violation detected");
  ok(recoveryReport.warnings.map((w) => w.code).indexOf("RECOVERY_ROUND_CELL_EXCLUDE_VIOLATED") >= 0, "RECOVERY_ROUND_CELL_EXCLUDE_VIOLATED warning emitted");
  // sub-minimum a-a count must NOT trigger the round cap
  const smallReport = auditRound({ round: 7, newRows: [capRows[0]], poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  eq(smallReport.coverage.a_a.round_cap_exceeded, false, "a-a under cap is not flagged");
}

function scenarioApiValidation() {
  throws(() => auditRound({ newRows: [] }), "auditRound throws without config");
  throws(() => auditRound({ config, newRows: "not-array" }), "auditRound throws on non-array newRows");
  throws(() => auditRound({ config, newRows: [], round: -1 }), "auditRound throws on invalid round");
  throws(() => auditPool({ config, poolRows: null }), "auditPool throws on non-array poolRows");
  const emptyPool = auditPool({ poolRows: [], devRows: [], diagRows: [], config, baselines: makeBaselines() });
  eq(emptyPool.status, "warn", "empty pool audit still returns a report");
  eq(emptyPool.summary.rows_audited, 0, "empty pool rows audited zero");
  eq(emptyPool.coverage.empty_cells.length, CELLS.length, "empty pool reports all cells empty");
}

// ---------------------------------------------------------------------------
// run
// ---------------------------------------------------------------------------

function main() {
  scenarioRoundShapeAndDeterminism();
  scenarioDuplicateDetection();
  scenarioCrossSplitLeak();
  scenarioPlanAndBaselines();
  scenarioFeatureIntegrity();
  scenarioDeterminismInjection();
  scenarioPoolAudit();
  scenarioApiValidation();
  scenarioMixedOverlapAndCaps();

  const summary = {
    audit_version: AUDIT_VERSION,
    checks_passed: checksPassed,
    checks_failed: failures.length,
    round_rows: fixtureState.round ? fixtureState.round.length : 0,
    pool_rows: fixtureState.pool ? fixtureState.pool.poolRows.length : 0,
    round_report_sha256: fixtureState.roundHash,
    pool_report_sha256: fixtureState.poolHash,
    status: failures.length === 0 ? "PASS" : "FAIL",
  };
  console.log("audit selftest (node src/audit/selftest.mjs)");
  console.log("checks passed:", checksPassed, " failed:", failures.length);
  for (const failure of failures) console.log("FAIL:", failure.name, failure.detail ? "| " + failure.detail : "");
  console.log("ROUND_REPORT_SHA256", fixtureState.roundHash);
  console.log("POOL_REPORT_SHA256", fixtureState.poolHash);
  console.log("SELFTEST_SUMMARY " + canonicalJson(summary));
  if (failures.length > 0) process.exitCode = 1;
}

main();
