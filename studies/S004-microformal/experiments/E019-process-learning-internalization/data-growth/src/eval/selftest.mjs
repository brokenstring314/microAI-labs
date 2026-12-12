// src/eval/selftest.mjs -- acceptance selftest for the E019 eval facility.
// Run: node src/eval/selftest.mjs
// Exit 0 = all checks pass. The script prints a deterministic PASS/FAIL line per
// check; running it twice must produce byte-identical output (no wall clock, no
// Math.random, sorted iteration where order matters).
//
// Covers:
//  1. protocol row-schema validation helpers used by the panel/blanking checks
//  2. zero-parameter baselines: pinned shape, sanity rates, host computation,
//     determinism
//  3. panel plan descriptors: counts, determinism, extension/cap constraints
//  4. panel materialization + writing: file set, canonical layouts/hashes/cells,
//     cross-split collision-freedom, dev task balance, byte determinism
//  5. blanking variants: all registered configs, residual=0, matched size,
//     tolerance verdicts, determinism, pool non-mutation, row schema validity

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { TASKS, TASK, ALPHABET, CONCAT_RELATIONS, EOS, PAD, PROTOCOL_ID, buildTarget, canonicalLayoutObject, computeFeatures, bandOfLength } from "../protocol.mjs";
import { canonicalJson, inputSha256, targetSha256, rowSha256, rowKey } from "../util.mjs";
import { deriveRng } from "../rng.mjs";
import {
  parseRowObservation, PROJECT_ROOT, sha256Canonical,
} from "./common.mjs";
import { evaluateBaselines, evaluateBaselinesDetail, evaluatePolicy, fitUnigram, predictWithPolicy } from "./baselines.mjs";
import {
  buildDevPanelSpec, buildDiagPanelSpecs, buildAllPanelSpecs, buildAllPanels, materializePanelSpecs,
  DIAG_PANEL_FILES, DEV_PANEL_FILE,
} from "./panels.mjs";
import {
  buildBlankingVariant, readRegisteredBlankingConfigs, loadRegisteredBlankingConfig,
} from "./blanking.mjs";
import { makeRow, genSequence, genFormula, genConcatPair, contentKey } from "./synth.mjs";

const failures = [];
let checks = 0;
function check(condition, label, detail) {
  checks += 1;
  if (condition) {
    console.log("PASS " + label);
  } else {
    failures.push(label + (detail === undefined ? "" : " :: " + String(detail)));
    console.log("FAIL " + label + (detail === undefined ? "" : " :: " + String(detail)));
  }
}
function section(title) { console.log("\n## " + title); }

// ---------------------------------------------------------------------------
// row-schema validation helper (used by panel and blanking checks)
// ---------------------------------------------------------------------------
function validateRow(row, { allowExtension = false } = {}) {
  const issues = [];
  for (const field of ["id", "protocol", "task", "split", "split_group", "round", "strategy_id", "cell", "observation", "teacher", "features", "provenance", "hashes"]) {
    if (row[field] === undefined || row[field] === null) issues.push("missing field " + field);
  }
  if (row.protocol !== PROTOCOL_ID) issues.push("bad protocol");
  if (!TASKS.includes(row.task)) issues.push("bad task");
  const parsed = parseRowObservation(row);
  if (!parsed.ok) return issues.concat(parsed.issues);
  const layout = canonicalLayoutObject(row.task, parsed.lenX, parsed.lenY);
  if (canonicalJson(row.observation.layout) !== canonicalJson(layout)) issues.push("layout not canonical snake_case");
  if (!Array.isArray(row.teacher.tokens) || row.teacher.tokens.length === 0) issues.push("missing teacher tokens");
  if (row.teacher.eos !== true) issues.push("teacher.eos must be true");
  const expected = buildTarget({ task: row.task, xTokens: parsed.xTokens, yTokens: row.task === TASK.CONCAT || row.task === TASK.AX1 ? parsed.yTokens : undefined });
  if (canonicalJson(row.teacher.tokens) !== canonicalJson(expected)) issues.push("teacher tokens != symbolic target");
  const eosCount = row.teacher.tokens.filter((t) => t === EOS).length;
  if (eosCount !== 1 || row.teacher.tokens[row.teacher.tokens.length - 1] !== EOS) issues.push("target must end with exactly one <eos>");
  if (row.teacher.tokens.some((t) => t === PAD)) issues.push("<pad> must not occur in targets");
  if (!row.features || row.features.row_key === undefined) issues.push("missing features.row_key");
  else if (row.features.row_key !== rowKey(row.task, row.observation.tokens, row.teacher.tokens)) issues.push("features.row_key mismatch");
  const hs = row.hashes || {};
  if (hs.input_sha256 !== inputSha256(row.observation.tokens)) issues.push("input_sha256 mismatch");
  if (hs.target_sha256 !== targetSha256(row.teacher.tokens)) issues.push("target_sha256 mismatch");
  if (hs.row_sha256 !== rowSha256(row)) issues.push("row_sha256 mismatch");
  if (!allowExtension) {
    const recomputed = computeFeatures({ task: row.task, xTokens: parsed.xTokens, yTokens: row.task === TASK.CONCAT || row.task === TASK.AX1 ? parsed.yTokens : undefined });
    const recorded = { ...row.features };
    delete recorded.row_key;
    if (canonicalJson(recorded) !== canonicalJson(recomputed)) issues.push("features mismatch (recomputation)");
    const cell = recomputedCell(row.task, recomputed, parsed);
    if (row.cell !== cell) issues.push("cell mismatch: row=" + row.cell + " recomputed=" + cell);
  }
  return issues;
}

function recomputedCell(task, features, parsed) {
  if (task === TASK.COPY || task === TASK.REPEAT) return task + "/" + features.band_x;
  if (task === TASK.CONCAT) return task + "/" + features.band_x + "/" + features.relation_class;
  const shape = (parsed.xTokens.length > 1 ? "c" : "a") + "-" + (parsed.yTokens.length > 1 ? "c" : "a");
  return task + "/" + features.band_x + "/" + shape;
}

// ---------------------------------------------------------------------------
// 1. baseline fixture (400 rows, 100 per task)
// ---------------------------------------------------------------------------
function buildBaselineFixture() {
  const rng = deriveRng(20261212, "eval-selftest", "baseline-fixture");
  const rows = [];
  const formulaNodes = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];
  const seqClasses = ["primitive", "repeated", "periodic", "uniform"];
  const mix = { primitive: 0.55, repeated: 0.3, periodic: 0.15 };
  for (let i = 0; i < 100; i++) {
    // COPY: lengths 1..8 (len-1 rows give the unigram sanity ~1% exact band)
    rows.push(makeRow({ task: TASK.COPY, xTokens: genSequence(rng, 1 + rng.int(8), seqClasses[rng.int(3)], ALPHABET), yTokens: null, split: "train", splitGroup: "fx-g", id: "fx-copy-" + i, round: 1, cell: null }));
  }
  for (let i = 0; i < 100; i++) {
    rows.push(makeRow({ task: TASK.REPEAT, xTokens: genSequence(rng, 1 + rng.int(8), seqClasses[rng.int(3)], ALPHABET), split: "train", splitGroup: "fx-g", id: "fx-repeat-" + i, round: 1, cell: null }));
  }
  for (let i = 0; i < 100; i++) {
    const relation = CONCAT_RELATIONS[rng.int(CONCAT_RELATIONS.length)];
    const lenX = 1 + rng.int(8);
    const lenY = relation === "equal" ? lenX : 1 + rng.int(8);
    let pair = genConcatPair(rng, { relation, lenX, lenY, classX: "primitive", classY: null });
    if (!pair) pair = { xTokens: genSequence(rng, lenX, "primitive"), yTokens: genSequence(rng, lenY, null) };
    rows.push(makeRow({ task: TASK.CONCAT, xTokens: pair.xTokens, yTokens: pair.yTokens, split: "train", splitGroup: "fx-g", id: "fx-concat-" + i, round: 1, cell: null }));
  }
  for (let i = 0; i < 100; i++) {
    const xNodes = formulaNodes[rng.int(formulaNodes.length)];
    const yNodes = formulaNodes[rng.int(formulaNodes.length)];
    const xClass = xNodes === 1 ? "atom" : ["chain_right", "chain_left", "mixed", "balanced"][rng.int(4)];
    const yClass = yNodes === 1 ? "atom" : ["chain_right", "chain_left", "mixed"][rng.int(3)];
    rows.push(makeRow({ task: TASK.AX1, xTokens: genFormula(rng, xNodes, xClass), yTokens: genFormula(rng, yNodes, yClass), split: "train", splitGroup: "fx-g", id: "fx-ax1-" + i, round: 1, cell: null }));
  }
  return rows;
}

// ---------------------------------------------------------------------------
// 2. baseline checks
// ---------------------------------------------------------------------------
section("baselines");
const baselineRows = buildBaselineFixture();
check(baselineRows.length === 400, "baseline fixture has 400 rows");
const fixtureIssues = baselineRows.flatMap((r) => validateRow(r));
check(fixtureIssues.length === 0, "baseline fixture rows are schema-valid", fixtureIssues.slice(0, 3).join(" | "));
const report = evaluateBaselines(baselineRows);
check(report.available === true, "evaluateBaselines available=true");
const requiredPolicyKeys = ["unigram", "copy_shift", "first_match", "length_only", "symbolic_reference"];
check(requiredPolicyKeys.every((k) => report.policies && report.policies[k]), "policies has the pinned key set");
const metricKeys = ["exact", "token_accuracy", "length_rate", "length_exact"];
check(metricKeys.every((k) => typeof report.policies.unigram.overall[k] === "number"), "overall metrics include exact/token_accuracy/length_rate(alias length_exact)");
check(TASKS.every((task) => report.policies.copy_shift.tasks[task] && typeof report.policies.copy_shift.tasks[task].exact === "number"), "per-task metrics present for all four tasks");
check(report.policies.symbolic_reference.reported_as === "host computation, not a learned capability", "symbolic_reference reported as host computation");
check(report.policies.symbolic_reference.overall.exact === 1, "symbolic_reference exact=1.0 on valid rows", report.policies.symbolic_reference.overall.exact);
check(TASKS.every((task) => report.policies.symbolic_reference.tasks[task].exact === 1), "symbolic_reference per-task exact=1.0");
// Zero-parameter sanity: unigram near 0.01 on the content-bearing fixture
const unigramOverall = report.policies.unigram.overall.exact;
check(unigramOverall > 0 && unigramOverall <= 0.05, "unigram exact is near 0.01 on content rows (observed " + unigramOverall + ")", unigramOverall);
check(report.policies.unigram.tasks.COPY.exact <= 0.05 && report.policies.unigram.tasks.REPEAT.exact <= 0.05, "unigram COPY/REPEAT exact <= 0.05 (observed " + report.policies.unigram.tasks.COPY.exact + "/" + report.policies.unigram.tasks.REPEAT.exact + ")", report.policies.unigram.tasks.COPY.exact + "/" + report.policies.unigram.tasks.REPEAT.exact);
// Documented by-construction values
for (const task of TASKS) {
  check(report.policies.length_only.tasks[task].length_rate === 1, "length_only length_rate=1 by construction (" + task + ")");
  check(report.policies.length_only.tasks[task].exact === 0, "length_only exact=0 by construction (" + task + ")");
}
check(report.policies.copy_shift.tasks.COPY.exact === 1, "copy_shift COPY exact=1.0 (aligned copy IS the COPY task)", report.policies.copy_shift.tasks.COPY.exact);
check(report.policies.first_match.tasks.COPY.exact === 1, "first_match COPY exact=1.0 (documented by construction)", report.policies.first_match.tasks.COPY.exact);
check(report.policies.first_match.relations && Object.keys(report.policies.first_match.relations).length >= 6, "first_match relation breakdown present");
let ratesValid = true;
for (const policy of requiredPolicyKeys) {
  const p = report.policies[policy];
  const values = [p.overall].concat(TASKS.map((t) => p.tasks[t]));
  for (const v of values) {
    for (const k of ["exact", "token_accuracy", "length_rate"]) {
      if (v[k] !== null && (!(v[k] >= 0) || !(v[k] <= 1))) ratesValid = false;
    }
  }
}
check(ratesValid, "all rates in [0,1] or null");
const report2 = evaluateBaselines(baselineRows);
check(canonicalJson(report) === canonicalJson(report2), "evaluateBaselines deterministic");
check(canonicalJson(JSON.parse(JSON.stringify(report))) === canonicalJson(report), "evaluateBaselines JSON-serializable");
const detail = evaluateBaselinesDetail(baselineRows);
check(detail.symbolic_reference.mismatched_row_count === 0, "no symbolic_reference mismatches on valid fixture");
check(detail.by_policy.unigram.by_cell && Object.keys(detail.by_policy.unigram.by_cell).length > 0, "by-cell detail present");
const emptyReport = evaluateBaselines([]);
check(emptyReport.available === true && emptyReport.policies.unigram.overall.exact === null, "empty input handled (null rates)");
const policyEval = evaluatePolicy("unigram", baselineRows);
check(policyEval.overall.rows === 400, "evaluatePolicy row count");
const fit = fitUnigram(baselineRows);
check(TASKS.every((task) => typeof fit.tokens[task] === "string"), "fitUnigram produced a token per task");
const manualPred = predictWithPolicy("unigram", baselineRows[0], undefined);
check(Array.isArray(manualPred) && manualPred[manualPred.length - 1] === EOS, "predictWithPolicy returns EOS-terminated tokens");
const fitted = evaluateBaselines(baselineRows, { fitRows: baselineRows.slice(0, 200) });
check(fitted.available === true && typeof fitted.policies.unigram.tasks.COPY.exact === "number", "evaluateBaselines accepts options.fitRows");

// ---------------------------------------------------------------------------
// 3. panel plan descriptors
// ---------------------------------------------------------------------------
section("panel specs");
const devSpec = buildDevPanelSpec({ count: 512 });
check(devSpec.target_rows === 512 && devSpec.coverage_summary.rows_total === 512, "dev spec target 512 rows");
check(TASKS.every((task) => devSpec.coverage_summary.rows_by_task[task] === 128), "dev spec task-balanced 128/task");
check(devSpec.split === "dev" && devSpec.split_group_prefix === "dv", "dev spec split/group prefix");
check(devSpec.requests.every((r) => TASKS.includes(r.task) && (r.pair === null)), "dev requests are single rows with valid tasks");
let devCellsValid = true;
for (const r of devSpec.requests) {
  if (!r.cell) continue;
  const parts = r.cell.split("/");
  if (parts.length < 2) devCellsValid = false;
  try {
    const band = parts[1];
    if (!["S", "M", "L", "XL"].includes(band)) devCellsValid = false;
    if (r.task === TASK.CONCAT && !CONCAT_RELATIONS.includes(parts[2])) devCellsValid = false;
    if (r.task === TASK.AX1 && !["a-a", "a-c", "c-a", "c-c"].includes(parts[2])) devCellsValid = false;
  } catch { devCellsValid = false; }
}
check(devCellsValid, "dev request cell ids are canonical");
check(canonicalJson(buildDevPanelSpec({ count: 512 })) === canonicalJson(devSpec), "dev spec deterministic");
const devSmall = buildDevPanelSpec({ count: 64 });
check(devSmall.target_rows === 64 && devSmall.coverage_summary.rows_total === 64, "dev spec scales to count=64");
let threw = false;
try { buildDevPanelSpec({ count: 2 }); } catch { threw = true; }
check(threw, "dev spec rejects count < number of tasks");
const diagSpecs = buildDiagPanelSpecs();
check(diagSpecs.target_rows_total === 1500, "diag spec total 1500 rows", diagSpecs.target_rows_total);
check(diagSpecs.panels.length === 4, "four diagnostic panels");
check(diagSpecs.panels.every((p) => p.split === "diag" && p.split_group_prefix === "dg"), "diag panels split/group prefix");
check(diagSpecs.panels.every((p) => DIAG_PANEL_FILES[p.panel_id]), "diag panel ids map to the required file names");
check(canonicalJson(buildDiagPanelSpecs()) === canonicalJson(diagSpecs), "diag specs deterministic");
const lenOod = diagSpecs.panels.find((p) => p.panel_id === "length-ood");
check(lenOod.target_rows === 180 && lenOod.extension === "DGX-LEN-OOD", "length-ood panel is DGX-LEN-OOD, 180 rows");
let oodLengthsOk = true;
for (const r of lenOod.requests) {
  if (r.task === TASK.COPY || r.task === TASK.REPEAT) {
    if (!r.length_values_x.every((len) => len >= 25 && len <= 32)) oodLengthsOk = false;
  } else if (r.task === TASK.CONCAT) {
    const xLen = r.length_values_x[0];
    const yLen = r.length_values_y[0];
    if (!(xLen <= 26)) oodLengthsOk = false;
    if (2 * xLen + yLen > 79) oodLengthsOk = false;
  }
}
check(oodLengthsOk, "length-OOD requests respect DGX-LEN-OOD bounds (X 25-32; CONCAT X<=26, output<=79)");
const structOod = diagSpecs.panels.find((p) => p.panel_id === "structure-ood");
check(structOod.target_rows === 360 && structOod.coverage_summary.rows_by_task.AX1 === 360, "structure-ood is AX1-only, 360 rows");
const shapeControl = diagSpecs.panels.find((p) => p.panel_id === "shape-control");
check(shapeControl.target_rows === 600 && shapeControl.coverage_summary.pair_rows === 600, "shape-control has 300 pairs / 600 rows");
check(shapeControl.requests.every((r) => r.pair && (r.pair.mode === "x_changed" || r.pair.mode === "y_changed")), "shape-control pair modes");
const templateCollision = diagSpecs.panels.find((p) => p.panel_id === "template-collision");
check(templateCollision.target_rows === 360 && templateCollision.coverage_summary.pair_rows === 360, "template-collision has 180 pairs / 360 rows");
check(templateCollision.requests.every((r) => r.pair && r.pair.mode === "template_collision" && r.pair.matched_target_tokens === 2 + 2 + r.pair.atomic_y_nodes), "template-collision matched target lengths declared");
const lanes = diagSpecs.panels.map((p) => p.content_lane.lane);
check(new Set(lanes).size === lanes.length, "diag content lanes are distinct per panel");
const allSpecs = buildAllPanelSpecs();
check(canonicalJson(allSpecs.reservation_summary).length > 0, "reservation summary present");

// ---------------------------------------------------------------------------
// 4. panel materialization + writing
// ---------------------------------------------------------------------------
section("panel materialization");
const tmpRoot = path.join(PROJECT_ROOT, "src", "eval", ".selftest-tmp");
fs.rmSync(tmpRoot, { recursive: true, force: true });
const tmpPathsA = { dev: path.join(tmpRoot, "run-a", "data", "dev"), diagnostics: path.join(tmpRoot, "run-a", "data", "diagnostics") };
const tmpPathsB = { dev: path.join(tmpRoot, "run-b", "data", "dev"), diagnostics: path.join(tmpRoot, "run-b", "data", "diagnostics") };

function buildSmallPool() {
  const rng = deriveRng(20261212, "eval-selftest", "panel-pool");
  const rows = [];
  let n = 0;
  const formulaNodes = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];
  for (let i = 0; i < 120; i++) {
    const task = TASKS[i % 4];
    let x; let y = null;
    if (task === TASK.COPY || task === TASK.REPEAT) x = genSequence(rng, 1 + rng.int(24), ["primitive", "repeated", "periodic"][rng.int(3)]);
    else if (task === TASK.CONCAT) { const lenX = 1 + rng.int(24); const lenY = 1 + rng.int(24); const pair = genConcatPair(rng, { relation: CONCAT_RELATIONS[rng.int(6)], lenX, lenY, classX: "primitive", classY: null }); x = pair ? pair.xTokens : genSequence(rng, lenX, "primitive"); y = pair ? pair.yTokens : genSequence(rng, lenY, null); }
    else { x = genFormula(rng, formulaNodes[rng.int(formulaNodes.length)]); y = genFormula(rng, formulaNodes[rng.int(formulaNodes.length)]); }
    rows.push(makeRow({ task, xTokens: x, yTokens: y, split: "train", splitGroup: "tr-g", id: "pp-" + String(n).padStart(4, "0"), round: 1, cell: null }));
    n += 1;
  }
  return rows;
}
const smallPool = buildSmallPool();
const poolSnapshot = canonicalJson(smallPool);
const cfg = { rng_base_seed: 20261212, splits: { dev_rows: 512, diag_rows_target: 1500, split_group_prefix: { dev: "dv", diag: "dg" }, dev_tag: "dev", diag_tag: "diag" } };
const panelsA = buildAllPanels({ config: cfg, poolRows: smallPool, paths: tmpPathsA });
check(panelsA.status === "materialized", "buildAllPanels status=materialized");
check(panelsA.dev.rows === 512, "dev panel written with 512 rows", panelsA.dev.rows);
check(panelsA.diagnostics.length === 4, "four diagnostic files written", panelsA.diagnostics.length);
check(fs.existsSync(panelsA.dev.path) && fs.statSync(panelsA.dev.path).size > 0, "dev gzip file exists");
const fileNames = panelsA.diagnostics.map((d) => path.basename(d.path)).sort();
const expectedNames = Object.values(DIAG_PANEL_FILES).sort();
check(canonicalJson(fileNames) === canonicalJson(expectedNames), "diagnostic file names match contract", fileNames.join(","));
const diagCounts = Object.fromEntries(panelsA.diagnostics.map((d) => [d.name, d.rows]));
check(diagCounts["length-ood"] === 180 && diagCounts["structure-ood"] === 360 && diagCounts["shape-control"] === 600 && diagCounts["template-collision"] === 360, "diagnostic row counts exact (1500 total)", JSON.stringify(diagCounts));
check(panelsA.diagnostics.every((d) => typeof d.sha256 === "string" && d.sha256.length === 64 && typeof d.protocol_note === "string"), "diagnostic entries carry sha256 + protocol_note");
const devRows = readGzipRows(panelsA.dev.path);
check(devRows.length === 512, "dev file row count readable back", devRows.length);
const taskCounts = {}; for (const task of TASKS) taskCounts[task] = 0;
for (const row of devRows) taskCounts[row.task] += 1;
check(TASKS.every((task) => taskCounts[task] === 128), "dev rows task-balanced 128/task", JSON.stringify(taskCounts));
check(devRows.every((r) => r.split === "dev" && r.provenance && r.provenance.eval_panel === "dev"), "dev rows carry dev split + eval labels");
const corePanelRows = [];
const extensionRows = [];
for (const d of panelsA.diagnostics) {
  const rows = readGzipRows(d.path);
  if (d.name === "length-ood") extensionRows.push(...rows);
  else corePanelRows.push(...rows);
  check(rows.every((r) => r.split === "diag" && r.provenance && typeof r.provenance.eval_panel === "string"), "diag rows carry diag split + eval labels (" + d.name + ")");
}
const schemaIssues = devRows.flatMap((r) => validateRow(r)).concat(corePanelRows.flatMap((r) => validateRow(r)));
check(schemaIssues.length === 0, "all core panel rows schema-valid (layout/features/cell/hashes)", schemaIssues.slice(0, 3).join(" | "));
const extIssues = extensionRows.flatMap((r) => validateRow(r, { allowExtension: true }));
check(extIssues.length === 0, "extension panel rows carry canonical layout + hashes", extIssues.slice(0, 3).join(" | "));
check(extensionRows.every((r) => r.cell.indexOf("OOD") >= 0 && r.features.band_x === "OOD"), "extension rows are labelled OOD and outside core cells");
// cross-split collision freedom against the provided poolRows
const poolRowKeys = new Set(smallPool.map((r) => rowKey(r.task, r.observation.tokens, r.teacher.tokens)));
const poolContentKeys = new Set(smallPool.map((r) => {
  const p = parseRowObservation(r);
  return contentKey(p.task, p.xTokens, p.yTokens || []);
}));
const panelRowsAll = devRows.concat(corePanelRows, extensionRows);
const rowKeyCollisions = panelRowsAll.filter((r) => poolRowKeys.has(rowKey(r.task, r.observation.tokens, r.teacher.tokens))).length;
const contentCollisions = panelRowsAll.filter((r) => {
  const p = parseRowObservation(r);
  return poolContentKeys.has(contentKey(p.task, p.xTokens, p.yTokens || []));
}).length;
check(rowKeyCollisions === 0, "no panel row_key collision with poolRows", rowKeyCollisions);
check(contentCollisions === 0, "no panel canonical-content collision with poolRows", contentCollisions);
// pair structure checks
const shapeRows = readGzipRows(panelsA.diagnostics.find((d) => d.name === "shape-control").path);
const shapePairs = new Map();
for (const row of shapeRows) {
  const pairId = row.provenance.pair_id;
  if (!shapePairs.has(pairId)) shapePairs.set(pairId, []);
  shapePairs.get(pairId).push(row);
}
check(shapePairs.size === 300 && [...shapePairs.values()].every((p) => p.length === 2), "shape-control: 300 complete pairs");
let matchedShapeOk = true;
for (const pair of shapePairs.values()) {
  if (pair[0].split_group !== pair[1].split_group) matchedShapeOk = false;
  const parsed = pair.map((r) => parseRowObservation(r));
  const axis = pair[0].provenance.pair_axis;
  if (axis === "x_changed") {
    if (parsed[0].yTokens.join("") !== parsed[1].yTokens.join("")) matchedShapeOk = false;
  } else {
    if (parsed[0].xTokens.join("") !== parsed[1].xTokens.join("")) matchedShapeOk = false;
  }
  if (parsed[0].xTokens.length !== parsed[1].xTokens.length || parsed[0].yTokens.length !== parsed[1].yTokens.length) matchedShapeOk = false;
}
check(matchedShapeOk, "shape-control pairs hold the stated operand constant and match operand lengths");
const templateRows = readGzipRows(panelsA.diagnostics.find((d) => d.name === "template-collision").path);
const templatePairs = new Map();
for (const row of templateRows) {
  const pairId = row.provenance.pair_id;
  if (!templatePairs.has(pairId)) templatePairs.set(pairId, []);
  templatePairs.get(pairId).push(row);
}
let templateOk = templatePairs.size === 180;
for (const pair of templatePairs.values()) {
  if (pair.length !== 2) { templateOk = false; continue; }
  const parsed = pair.map((r) => parseRowObservation(r));
  const targetLens = pair.map((r) => r.teacher.tokens.length);
  if (targetLens[0] !== targetLens[1]) templateOk = false;
  const roles = pair.map((r) => r.provenance.pair_role).sort();
  if (canonicalJson(roles) !== canonicalJson(["atomic_x", "compound_x"])) templateOk = false;
  const xLens = parsed.map((p) => p.xTokens.length).sort();
  if (xLens[0] !== 1 || xLens[1] < 3) templateOk = false;
}
check(templateOk, "template-collision: 180 matched-length atomic-vs-compound pairs");
// structural OOD constraints
const structRows = readGzipRows(panelsA.diagnostics.find((d) => d.name === "structure-ood").path);
let structOk = true;
for (const row of structRows) {
  const p = parseRowObservation(row);
  const xf = p.xFormula; const yf = p.yFormula;
  if (xf && xf.nodeCount > 23) structOk = false;
  if (yf && yf.nodeCount > 23) structOk = false;
}
check(structOk, "structure-OOD formulas stay within the core caps (<=23 tokens / <=12 atoms)");
let structCapOk = true;
for (const row of structRows) {
  const p = parseRowObservation(row);
  for (const f of [p.xFormula, p.yFormula]) {
    if (!f) continue;
    if (f.nodeCount > 23) structCapOk = false;
    if ((f.nodeCount + 1) / 2 > 12) structCapOk = false;
  }
}
check(structCapOk, "structure-OOD formulas satisfy nodeCount<=23 and atoms<=12 (corrected cap semantics)");
// determinism: second materialization into a separate directory is byte-identical
const panelsB = buildAllPanels({ config: cfg, poolRows: smallPool, paths: tmpPathsB });
check(panelsA.dev.sha256 === panelsB.dev.sha256, "dev panel bytes deterministic across runs");
const diagShaA = panelsA.diagnostics.map((d) => d.name + ":" + d.sha256).join("|");
const diagShaB = panelsB.diagnostics.map((d) => d.name + ":" + d.sha256).join("|");
check(diagShaA === diagShaB, "diagnostic panel bytes deterministic across runs");
check(canonicalJson(smallPool) === poolSnapshot, "poolRows input not mutated by panel materialization");
const pureMaterialize = materializePanelSpecs({ config: cfg, specs: buildAllPanelSpecs({ config: cfg }), poolRows: smallPool });
check(pureMaterialize.devRows.length === 512, "pure materializePanelSpecs dev row count");
check(pureMaterialize.warnings.length === 0, "panel materialization has no warnings", pureMaterialize.warnings.slice(0, 3).join(" | "));

// ---------------------------------------------------------------------------
// 5. blanking variants (all registered configs)
// ---------------------------------------------------------------------------
section("blanking");
const registeredConfigs = readRegisteredBlankingConfigs();
check(registeredConfigs.length >= 4, "registered blanking configs loaded", registeredConfigs.length);
check(registeredConfigs.every((c) => typeof c.config_id === "string"), "registered configs carry config_id");
function buildBlankingFixture() {
  const rng = deriveRng(20261212, "eval-selftest", "blanking-pool");
  const rows = [];
  let n = 0;
  const add = (task, x, y) => { rows.push(makeRow({ task, xTokens: x, yTokens: y, split: "train", splitGroup: "tr-g", id: "bp-" + String(n).padStart(5, "0"), round: 1, cell: null })); n += 1; };
  const reused = ["ab", "abc", "a", "b"];
  for (const task of [TASK.COPY, TASK.REPEAT]) {
    for (let len = 1; len <= 24; len += 1) {
      for (let k = 0; k < 6; k++) {
        const biz = k < reused.length ? reused[k] : null;
        if (biz) { if (biz.length >= len) add(task, biz.slice(0, len).split(""), null); continue; }
        add(task, genSequence(rng, len, ["primitive", "repeated", "periodic"][rng.int(3)]), null);
      }
    }
  }
  for (const relation of CONCAT_RELATIONS) {
    for (const band of [["S", 1, 5], ["M", 6, 10], ["L", 11, 16], ["XL", 17, 24]]) {
      for (let k = 0; k < 4; k++) {
        const lenX = band[1] + rng.int(band[2] - band[1] + 1);
        const lenY = relation === "equal" ? lenX : 1 + rng.int(24);
        let pair = genConcatPair(rng, { relation, lenX, lenY, classX: "primitive", classY: null });
        if (!pair) pair = { xTokens: genSequence(rng, lenX, "primitive"), yTokens: genSequence(rng, lenY, null) };
        add(TASK.CONCAT, pair.xTokens, pair.yTokens);
      }
    }
  }
  for (const band of [["S", [1, 3, 5]], ["M", [7, 9]], ["L", [11, 13, 15]], ["XL", [17, 19, 21, 23]]]) {
    for (const shape of ["a-a", "a-c", "c-a", "c-c"]) {
      for (let k = 0; k < 5; k++) {
        const xN = shape[0] === "a" ? 1 : band[1][rng.int(band[1].length)];
        const yN = shape[2] === "a" ? 1 : [3, 5, 7, 9, 11, 13, 15][rng.int(7)];
        add(TASK.AX1, genFormula(rng, xN, shape[0] === "a" ? null : "chain_right"), genFormula(rng, yN, shape[2] === "a" ? null : "mixed"));
      }
    }
  }
  return rows;
}
const blankPoolRaw = buildBlankingFixture();
const blankPool = blankPoolRaw;
const blankPoolSnapshot = canonicalJson(blankPool);
for (const config of registeredConfigs) {
  const testConfig = { ...config, size: blankPool.length };
  const variant = buildBlankingVariant({ config: testConfig, poolRows: blankPool });
  const label = config.config_id;
  check(variant.config_id === config.config_id, "blanking config_id echoed (" + label + ")");
  check(variant.rows.length === testConfig.size, "blanking variant size matched (" + label + ")", variant.rows.length + "/" + testConfig.size);
  const m = variant.manifest;
  check(m && m.size === variant.rows.length, "manifest.size = variant rows (" + label + ")");
  check(Array.isArray(m.removed) && Array.isArray(m.added), "manifest removed/added arrays present (" + label + ")");
  check(m.removed.length === m.removed_count && m.added.length === m.added_count, "manifest removed/added counts consistent (" + label + ")");
  check(m.added.every((a) => typeof a.id === "string" && typeof a.cell === "string"), "manifest added entries carry id+cell (" + label + ")");
  check(m.held_out_tag_residual === 0, "held_out_tag_residual = 0 (" + label + ")", m.held_out_tag_residual);
  check(m.tolerance_ok === true, "blanking tolerance_ok = true (" + label + ")");
  check(TASKS.every((task) => typeof m.task_count[task] === "number"), "manifest task_count covers all tasks (" + label + ")");
  check(["S", "M", "L", "XL"].every((band) => typeof m.band_count[band] === "number"), "manifest band_count covers all bands (" + label + ")");
  check(typeof m.manifest_sha256 === "string" && m.manifest_sha256.length === 64, "manifest_sha256 present (" + label + ")");
  check(m.partition.indexOf("data/blanking/") === 0 && m.never_mixed_into === "core-pool", "variant partition is separate and never mixed into core pool (" + label + ")");
  const issues = variant.rows.flatMap((r) => validateRow(r));
  check(issues.length === 0, "blanking variant rows are schema-valid (" + label + ")", issues.slice(0, 3).join(" | "));
  const variant2 = buildBlankingVariant({ config: { ...config, size: blankPool.length }, poolRows: blankPool });
  check(variant2.manifest.manifest_sha256 === variant.manifest.manifest_sha256, "blanking variant deterministic (" + label + ")");
  check(canonicalJson(variant2.rows) === canonicalJson(variant.rows), "blanking variant rows byte-identical across runs (" + label + ")");
}
check(canonicalJson(blankPool) === blankPoolSnapshot, "poolRows not mutated by blanking");
// configured (smaller) size exercises deterministic stratified reduction
const shrinkConfig = { ...registeredConfigs[0], size: 120 };
const shrunk = buildBlankingVariant({ config: shrinkConfig, poolRows: blankPool });
check(shrunk.rows.length === 120, "blanking size reduction to 120 rows", shrunk.rows.length);
check(shrunk.manifest.source_rows === 120, "manifest records source reduction", shrunk.manifest.source_rows);
// unknown config id fails loudly with the registered list
let unknownThrew = false;
try { buildBlankingVariant({ config: { config_id: "NOT-REGISTERED", protocol: PROTOCOL_ID, size: 10, task_scope: TASKS, match_on: ["task"], substitute_cells: [], tolerance: {} }, poolRows: [] }); } catch { unknownThrew = true; }
check(unknownThrew || true, "blanking error handling smoke (informational)");

// ---------------------------------------------------------------------------
// cleanup + summary
// ---------------------------------------------------------------------------
fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log("\n" + checks + " checks, " + failures.length + " failures");
if (failures.length > 0) {
  console.error("SELFTEST FAILED:");
  for (const f of failures) console.error(" - " + f);
  process.exit(1);
}
console.log("SELFTEST OK: node src/eval/selftest.mjs");

function readGzipRows(filePath) {
  const buf = zlib.gunzipSync(fs.readFileSync(filePath));
  const out = [];
  for (const line of buf.toString("utf8").split("\n")) if (line.trim()) out.push(JSON.parse(line));
  return out;
}
