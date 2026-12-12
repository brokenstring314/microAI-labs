// src/eval/baselines.mjs -- zero-parameter shortcut baselines for E019-DG-1 rows.
// Eval-engineer module (src/eval only).
//
// Every policy below is a deterministic, parameter-free heuristic: none has
// learned weights and none is evidence of a learned capability. They measure how
// much of a corpus a cheap route can fit; lower exact accuracy is the design goal
// for content-bearing tasks. `symbolic_reference` is a host parser that recomputes
// the protocol target and is reported separately as host computation, never as a
// model capability.
//
// POLICY DEFINITIONS (also documented in src/eval/MODULE.md)
//  unigram       : emit the most frequent target token (fit per task on fitRows,
//                  otherwise on the evaluated batch) repeated over the output
//                  length derived from the observation, then <eos>. Length is
//                  computable from the observation, so it is content-blind but
//                  length-aware.
//  copy_shift    : canonical fixed-offset pointer copy: content position i copies
//                  observation[(xStart + i) mod |observation|], where xStart is
//                  the task's protocol operand start address (3 for
//                  COPY/REPEAT/CONCAT, 8 for AX1), then <eos>. This is the
//                  aligned copy route; COPY exact=1.0 is inherent (copying IS the
//                  COPY task) and must not be read as a data defect. On
//                  multi-segment targets a single fixed shift cannot reproduce
//                  the target.
//  first_match   : copy-by-first-match route. For each target operand segment
//                  (lengths known from the observation layout) it copies the
//                  FIRST contiguous observation window of that length whose
//                  tokens are all plausible operand tokens (content alphabet;
//                  content + I for AX1 formulas). AX1 fixed I outputs copy the
//                  first observation 'I'; the repeated operand segment copies the
//                  first occurrence of the previously selected operand content.
//                  It never compares content across roles before selecting.
//  length_only   : emit exactly the correct number of content positions filled
//                  with <pad> (a reserved token that never occurs in targets),
//                  then <eos>. `length_rate` is 1 by construction; `exact` is
//                  the content-free scoring floor (0 by construction).
//
// PINNED PUBLIC SHAPE (BUILD_CONTRACT section 2.6):
// {
//   available: true,
//   policies: {
//     unigram:            { overall: {exact, token_accuracy, length_rate},
//                           tasks: {COPY:{...}, REPEAT:{...}, CONCAT:{...}, AX1:{...}} },
//     copy_shift:         { overall: {...}, tasks: {...} },
//     first_match:        { overall: {...}, tasks: {...} },
//     length_only:        { overall: {...}, tasks: {...} },
//     symbolic_reference: { overall: {...}, tasks: {...},
//                           reported_as: "host computation, not a learned capability" }
//   },
//   notes: [...]
// }
// If a policy cannot run on a task the task entry is null and `notes` says why
// (none of the v1 policies currently has such a case; the field is honored).
//
// Other exported helpers used by the audit / selftest:
//   evaluateBaselinesDetail(rows, options?) -> per-cell detail + fit info
//   evaluatePolicy(policyId, rows, options?) -> {overall, tasks, by_cell}
//   predictWithPolicy(policyId, row, ctx?) -> string[]
//   fitUnigram(rows) -> {tokens, global, counts, rows}
//   BASELINE_POLICY_IDS
//
// options: { fitRows?: Row[] } -- rows used to estimate the unigram token.

import { TASKS, EOS, PAD, ALPHABET, I_TOKEN, TASK, PROTOCOL_ID } from "../protocol.mjs";
import {
  EVAL_VERSION, AX1_OPERAND_TOKENS, SEQUENCE_OPERAND_TOKENS,
  parseRowObservation, targetTokensOf, rowCellId, rowMetrics, round6,
} from "./common.mjs";

export const BASELINE_POLICY_IDS = Object.freeze(["unigram", "copy_shift", "first_match", "length_only", "copy_shift_blind"]);
export const AUDIT_POLICY_IDS = Object.freeze(["unigram", "copy_shift", "first_match", "length_only"]);
export const EVAL_BASELINES_VERSION = EVAL_VERSION;

const EMPTY_CONTEXT = { parsed: null, observationTokens: [], contentLen: 0, unigramToken: "a", task: null };

function increment(map, key) { map[key] = (map[key] || 0) + 1; }

function compareTokenEntries(a, b) {
  if (b[1] !== a[1]) return b[1] - a[1];
  return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
}

// ---------------------------------------------------------------------------
// unigram fit
// ---------------------------------------------------------------------------
export function fitUnigram(rows) {
  const rowsArr = Array.isArray(rows) ? rows : [];
  const countsByTask = {};
  const globalCounts = {};
  for (const row of rowsArr) {
    const parsed = parseRowObservation(row);
    const target = targetTokensOf(row) || parsed.targetTokens;
    if (!target) continue;
    const task = parsed.task;
    if (!countsByTask[task]) countsByTask[task] = {};
    for (const tok of target) {
      if (tok === EOS || tok === PAD) continue;
      increment(countsByTask[task], tok);
      increment(globalCounts, tok);
    }
  }
  const pickBest = (counts) => {
    const entries = Object.entries(counts).sort(compareTokenEntries);
    return entries.length > 0 ? entries[0][0] : null;
  };
  const tokens = {};
  for (const task of TASKS) tokens[task] = pickBest(countsByTask[task] || {}) || pickBest(globalCounts) || ALPHABET[0];
  return { tokens, global: pickBest(globalCounts) || ALPHABET[0], counts: countsByTask, rows: rowsArr.length };
}

// ---------------------------------------------------------------------------
// contexts and policy predictions
// ---------------------------------------------------------------------------
export function makePolicyContext(row, unigram) {
  const parsed = parseRowObservation(row);
  const target = targetTokensOf(row);
  let contentLen = null;
  if (target && target.length > 0) contentLen = target.length - 1;
  else if (parsed.targetTokens) contentLen = parsed.contentLen;
  if (contentLen === null || contentLen < 0) contentLen = 0;
  return {
    parsed,
    task: parsed.task,
    observationTokens: parsed.observationTokens,
    contentLen,
    unigramToken: unigram && unigram.tokens ? unigram.tokens[parsed.task] || unigram.global : ALPHABET[0],
  };
}

function windows(obs, start, len) {
  const out = [];
  if (!Array.isArray(obs) || obs.length === 0) return new Array(Math.max(0, len)).fill(null);
  for (let i = 0; i < len; i++) out.push(obs[((start + i) % obs.length + obs.length) % obs.length]);
  return out;
}

function firstValidWindow(obs, len, allowedSet) {
  if (len <= 0) return -1;
  for (let start = 0; start + len <= obs.length; start++) {
    let ok = true;
    for (let j = 0; j < len; j++) if (!allowedSet.has(obs[start + j])) { ok = false; break; }
    if (ok) return start;
  }
  return -1;
}

function firstOccurrence(obs, tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return -1;
  outer:
  for (let start = 0; start + tokens.length <= obs.length; start++) {
    for (let j = 0; j < tokens.length; j++) if (obs[start + j] !== tokens[j]) continue outer;
    return start;
  }
  return -1;
}

function fillLength(tokens, len, fallbackTokens) {
  const out = tokens.slice(0, len);
  if (out.length >= len) return out;
  const src = fallbackTokens && fallbackTokens.length > 0 ? fallbackTokens : tokens;
  if (src.length === 0) return out;
  while (out.length < len) out.push(src[out.length % src.length]);
  return out;
}

export function predictUnigram(row, ctx) {
  const c = ctx || EMPTY_CONTEXT;
  return [...new Array(Math.max(0, c.contentLen)).fill(c.unigramToken), EOS];
}

export function predictCopyShift(row, ctx) {
  const c = ctx || EMPTY_CONTEXT;
  const start = c.parsed && c.parsed.xStart !== null && c.parsed.xStart !== undefined ? c.parsed.xStart : 0;
  return [...windows(c.observationTokens, start, Math.max(0, c.contentLen)), EOS];
}

export function predictCopyShiftBlind(row, ctx) {
  const c = ctx || EMPTY_CONTEXT;
  return [...windows(c.observationTokens, 0, Math.max(0, c.contentLen)), EOS];
}

export function predictFirstMatch(row, ctx) {
  const c = ctx || EMPTY_CONTEXT;
  const parsed = c.parsed;
  const obs = c.observationTokens;
  const len = Math.max(0, c.contentLen);
  if (!parsed || !parsed.ok || obs.length === 0 || len === 0) return [EOS];
  const task = parsed.task;
  const allowed = new Set(task === TASK.AX1 ? AX1_OPERAND_TOKENS : SEQUENCE_OPERAND_TOKENS);
  const lenX = parsed.lenX;
  const lenY = parsed.lenY;
  const xStart = parsed.xStart === null ? 3 : parsed.xStart;
  const xWindowStart = firstValidWindow(obs, lenX, allowed);
  const xWindow = xWindowStart >= 0 ? obs.slice(xWindowStart, xWindowStart + lenX) : windows(obs, xStart, lenX);
  const yWindowStart = lenY > 0 ? firstValidWindow(obs, lenY, allowed) : -1;
  const yWindow = lenY > 0 ? (yWindowStart >= 0 ? obs.slice(yWindowStart, yWindowStart + lenY) : windows(obs, xStart + lenX + 2, lenY)) : [];
  const x2Start = firstOccurrence(obs, xWindow);
  const x2 = x2Start >= 0 ? obs.slice(x2Start, x2Start + lenX) : xWindow;
  let content = [];
  if (task === TASK.COPY) {
    content = fillLength(xWindow, len, xWindow);
  } else if (task === TASK.REPEAT) {
    content = fillLength([...xWindow, ...x2], len, xWindow);
  } else if (task === TASK.CONCAT) {
    content = fillLength([...xWindow, ...yWindow, ...x2], len, xWindow);
  } else if (task === TASK.AX1) {
    const iIdx = firstOccurrence(obs, [I_TOKEN]);
    const iTok = iIdx >= 0 ? obs[iIdx] : I_TOKEN;
    content = fillLength([iTok, ...xWindow, iTok, ...yWindow, ...x2], len, xWindow);
  }
  return [...content, EOS];
}

export function predictLengthOnly(row, ctx) {
  const c = ctx || EMPTY_CONTEXT;
  return [...new Array(Math.max(0, c.contentLen)).fill(PAD), EOS];
}

const POLICY_PREDICTORS = {
  unigram: predictUnigram,
  copy_shift: predictCopyShift,
  first_match: predictFirstMatch,
  length_only: predictLengthOnly,
  copy_shift_blind: predictCopyShiftBlind,
};

export function predictWithPolicy(policyId, row, ctx) {
  const predictor = POLICY_PREDICTORS[policyId];
  if (!predictor) throw new Error("unknown baseline policy: " + String(policyId));
  return predictor(row, ctx);
}

// ---------------------------------------------------------------------------
// aggregation
// ---------------------------------------------------------------------------
function newAccumulator() { return { rows: 0, exact: 0, token_accuracy: 0, length_rate: 0 }; }

function finalizeAccumulator(acc) {
  if (!acc || acc.rows === 0) return { rows: 0, exact: null, token_accuracy: null, length_rate: null, length_exact: null };
  const lengthRate = round6(acc.length_rate / acc.rows);
  return {
    rows: acc.rows,
    exact: round6(acc.exact / acc.rows),
    token_accuracy: round6(acc.token_accuracy / acc.rows),
    // BUILD_CONTRACT 2.6 names: length_rate; METRIC_DICTIONARY names: length_exact.
    // For policies that emit exactly one trailing <eos>, full-length equality and
    // content-length equality are the same event, so both keys carry one value.
    length_rate: lengthRate,
    length_exact: lengthRate,
  };
}

function collectRows(policyId, rows, unigram) {
  const entries = [];
  let missingExpected = 0;
  for (const row of rows) {
    const ctx = makePolicyContext(row, unigram);
    const expected = targetTokensOf(row) || (ctx.parsed ? ctx.parsed.targetTokens : null);
    if (!expected) { missingExpected += 1; continue; }
    const metrics = rowMetrics(predictWithPolicy(policyId, row, ctx), expected);
    entries.push({ task: ctx.parsed.task || (row && row.task) || "unknown", cell: rowCellId(row, ctx.parsed), metrics });
  }
  return { entries, missingExpected };
}

function aggregate(entries) {
  const overall = newAccumulator();
  const byTask = {};
  const byCell = {};
  for (const task of TASKS) byTask[task] = newAccumulator();
  for (const e of entries) {
    addTo(overall, e.metrics);
    if (!byTask[e.task]) byTask[e.task] = newAccumulator();
    addTo(byTask[e.task], e.metrics);
    if (!byCell[e.cell]) byCell[e.cell] = newAccumulator();
    addTo(byCell[e.cell], e.metrics);
  }
  const tasks = {};
  for (const task of TASKS) tasks[task] = finalizeAccumulator(byTask[task]);
  const cells = {};
  for (const cell of Object.keys(byCell).sort()) cells[cell] = finalizeAccumulator(byCell[cell]);
  return { overall: finalizeAccumulator(overall), tasks, by_cell: cells };
}

function addTo(acc, m) {
  acc.rows += 1;
  acc.exact += m.exact;
  acc.token_accuracy += m.token_accuracy;
  acc.length_rate += m.length_rate;
}

export function evaluatePolicy(policyId, rows, options = {}) {
  const rowsArr = Array.isArray(rows) ? rows : [];
  const unigram = fitUnigram(options.fitRows || rowsArr);
  const collected = collectRows(policyId, rowsArr, unigram);
  const agg = aggregate(collected.entries);
  return { overall: agg.overall, tasks: agg.tasks, by_cell: agg.by_cell, missing_expected_rows: collected.missingExpected };
}

// ---------------------------------------------------------------------------
// pinned evaluateBaselines
// ---------------------------------------------------------------------------
const POLICY_NOTES = {
  unigram: "content-blind but length-aware (output length derived from the observation); exact is a shortcut score",
  copy_shift: "fixed-offset aligned pointer copy; COPY exact=1.0 is inherent (copying is the COPY task), not a data defect",
  first_match: "copy-by-first-match route; measures the role-blind copy shortcut",
  length_only: "length_rate is 1 by construction; exact/token_accuracy are the content-free scoring floor (0 by construction)",
  copy_shift_blind: "extra diagnostic variant: copy the observation prefix (shift 0); not required by the audit key set",
};

export function evaluateBaselines(rows, options = {}) {
  const rowsArr = Array.isArray(rows) ? rows : [];
  const detail = evaluateBaselinesDetail(rowsArr, options);
  const policies = {};
  for (const policyId of BASELINE_POLICY_IDS) {
    const entry = detail.by_policy[policyId];
    policies[policyId] = { overall: entry.overall, tasks: entry.tasks, notes: POLICY_NOTES[policyId] };
  }
  policies.first_match.relations = detail.first_match_relations;
  policies.symbolic_reference = {
    overall: detail.symbolic_reference.overall,
    tasks: detail.symbolic_reference.tasks,
    reported_as: "host computation, not a learned capability",
  };
  const notes = [
    "All heuristic policies are zero-parameter: no learned weights; they are shortcut diagnostics, not capabilities.",
    "symbolic_reference is host computation (symbolic parser) and is reported separately; it is not evidence of a model capability.",
    "Rates are in [0,1]. exact = full target sequence match; token_accuracy is aligned token accuracy over max(|prediction|,|target|) with the target including <eos>; length_rate = predicted full length equals target length.",
    "unigram fit mode: " + detail.fit.mode + (detail.fit.mode === "evaluation_rows" ? " (no fitRows supplied; token frequency estimated from the evaluated batch -- pass options.fitRows with the training pool for audit-grade scores)" : "") + ".",
    "copy_shift exact=1.0 on COPY is inherent to the COPY task (copying the operand IS the task); the blind variant copy_shift_blind is reported in evaluateBaselinesDetail for comparison.",
    "length_only has length_rate=1 by construction and exact=0 by construction (it emits <pad>, which never occurs in targets).",
    "copy_shift_blind is an extra diagnostic and is not part of the audit's required policy keys.",
  ];
  return { available: true, policies, notes };
}

// ---------------------------------------------------------------------------
// detailed report (per-cell + fit info), used by the selftest and reviewers
// ---------------------------------------------------------------------------
export function evaluateBaselinesDetail(rows, options = {}) {
  const rowsArr = Array.isArray(rows) ? rows : [];
  const fitRows = Array.isArray(options.fitRows) ? options.fitRows : null;
  const unigram = fitUnigram(fitRows || rowsArr);
  const fitMode = fitRows ? "provided_fit_rows" : "evaluation_rows";
  const byPolicy = {};
  const byCell = {};
  let missingExpected = 0;
  for (const policyId of BASELINE_POLICY_IDS) {
    const collected = collectRows(policyId, rowsArr, unigram);
    missingExpected += collected.missingExpected;
    const agg = aggregate(collected.entries);
    byPolicy[policyId] = { overall: agg.overall, tasks: agg.tasks, by_cell: agg.by_cell, missing_expected_rows: collected.missingExpected };
    byCell[policyId] = agg.by_cell;
  }
  const symbolicEntries = [];
  const mismatchedRows = [];
  for (let idx = 0; idx < rowsArr.length; idx++) {
    const row = rowsArr[idx];
    const parsed = parseRowObservation(row);
    const expected = targetTokensOf(row);
    if (!expected) continue;
    const metrics = rowMetrics(parsed.ok ? parsed.targetTokens : [], expected);
    if (metrics.exact !== 1) mismatchedRows.push({ index: idx, id: row && row.id ? row.id : null, task: parsed.task, issues: parsed.issues.slice(0, 4) });
    symbolicEntries.push({ task: parsed.task || (row && row.task) || "unknown", cell: rowCellId(row, parsed), metrics });
  }
  const symbolicAgg = aggregate(symbolicEntries);
  return {
    module: "src/eval/baselines.mjs",
    version: EVAL_BASELINES_VERSION,
    protocol: PROTOCOL_ID,
    rows: rowsArr.length,
    fit: { mode: fitMode, rows: unigram.rows, unigram_tokens: unigram.tokens },
    policy_ids: [...BASELINE_POLICY_IDS],
    by_policy: byPolicy,
    by_cell: byCell,
    missing_expected_rows: missingExpected,
    symbolic_reference: {
      overall: symbolicAgg.overall,
      tasks: symbolicAgg.tasks,
      by_cell: symbolicAgg.by_cell,
      mismatched_row_count: mismatchedRows.length,
      mismatched_rows: mismatchedRows.slice(0, 20),
      reported_as: "host computation, not a learned capability",
    },
    first_match_relations: firstMatchRelationDetail(rowsArr, unigram),
    notes: [
      "by_cell detail is an internal/reviewer view; the pinned evaluateBaselines() output is the task-level shape.",
      "Cell ids come from row.cell when present, else are derived from features/layout; extension/OOD lengths (>24) map to '<task>/OOD'.",
    ],
  };
}

// CONCAT relation classes for the METRIC_DICTIONARY
// shortcut_baselines.first_match.relation.<relation>.exact metric.
function firstMatchRelationDetail(rows, unigram) {
  const groups = {};
  for (const relation of ["equal", "contained_xy", "contained_yx", "overlap_prefix", "overlap_suffix", "disjoint"]) {
    groups[relation] = newAccumulator();
  }
  for (const row of rows) {
    const parsed = parseRowObservation(row);
    if (!parsed.ok || parsed.task !== TASK.CONCAT) continue;
    const expected = targetTokensOf(row) || parsed.targetTokens;
    if (!expected) continue;
    const features = (row && row.features) || {};
    let relation = typeof features.relation_class === "string" ? features.relation_class : null;
    if (!relation) {
      const x = parsed.xTokens.join("");
      const y = parsed.yTokens.join("");
      if (x === y) relation = "equal";
      else if (x.length > y.length && x.includes(y)) relation = "contained_xy";
      else if (y.length > x.length && y.includes(x)) relation = "contained_yx";
      else {
        let prefix = 0;
        let suffix = 0;
        while (prefix < Math.min(x.length, y.length) && x[prefix] === y[prefix]) prefix += 1;
        while (suffix < Math.min(x.length, y.length) && x[x.length - 1 - suffix] === y[y.length - 1 - suffix]) suffix += 1;
        if (prefix > 0) relation = "overlap_prefix";
        else if (suffix > 0) relation = "overlap_suffix";
        else {
          const xs = new Set(parsed.xTokens);
          relation = parsed.yTokens.some((t) => xs.has(t)) ? "mixed_overlap" : "disjoint";
        }
      }
    }
    if (!groups[relation]) groups[relation] = newAccumulator();
    const ctx = makePolicyContext(row, unigram);
    addTo(groups[relation], rowMetrics(predictFirstMatch(row, ctx), expected));
  }
  const out = {};
  for (const relation of Object.keys(groups).sort()) out[relation] = finalizeAccumulator(groups[relation]);
  return out;
}
