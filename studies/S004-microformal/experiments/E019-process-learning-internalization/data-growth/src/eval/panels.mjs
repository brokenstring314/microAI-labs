// src/eval/panels.mjs -- dev panel (512 rows) + public diagnostic panels
// (length-OOD / structure-OOD / matched shape-control / template-collision).
// Eval-engineer module (src/eval only).
//
// Two layers:
//  1. Pure deterministic PLAN DESCRIPTORS:
//       buildDevPanelSpec({count})
//       buildDiagPanelSpecs()
//       buildAllPanelSpecs()
//     These are data only (no rows), materializable through a future
//     src/gen public materialize function.
//  2. MATERIALIZATION + WRITING (pipeline entry point):
//       buildAllPanels({config, generateCandidates, derivePlan, makeContentRegistry,
//                       poolRows, paths})
//     finalize.mjs dynamically imports exactly buildAllPanels and calls it
//     synchronously. It materializes the panels, enforces cross-split
//     collision-freedom against the provided poolRows, and writes:
//       <paths.dev>/dev-512.jsonl.gz          (~512 rows, task-balanced)
//       <paths.diagnostics>/length-ood.jsonl.gz       (DGX-LEN-OOD extension)
//       <paths.diagnostics>/structure-ood.jsonl.gz
//       <paths.diagnostics>/shape-control.jsonl.gz
//       <paths.diagnostics>/template-collision.jsonl.gz   (~1500 diag rows total)
//     and returns
//       {status:"materialized", dev:{path,rows,sha256},
//        diagnostics:[{name,path,rows,sha256,protocol_note}], warnings, materializer}
//
// Row construction uses src/eval/synth.mjs (protocol helpers + canonical hash
// recipes). When a generator panel-materialize callback is available it can be
// injected as generateRowsForSpec({panel, request, count, config}) -> Row[]; rows
// are then adopted, relabelled and collision-checked. src/gen was not available
// when this module was written, so the deterministic local materializer is the
// default and is documented as such in MODULE.md.
//
// Determinism: rng streams are derived with deriveRng(config.rng_base_seed,
// 'panel', <panel id>, <request id>, 'slot', i, 'attempt', k); no wall clock or
// Math.random; gzip written with mtime 0 (util.writeJsonlGzip), so file bytes are
// reproducible.

import fs from "node:fs";
import path from "node:path";
import {
  TASKS, TASK, ALPHABET, CONCAT_RELATIONS, LENGTH_BANDS, PROTOCOL_ID, bandOfLength,
} from "../protocol.mjs";
import { deriveRng, splitCounts, hash32 } from "../rng.mjs";
import { ensureDir, writeJsonlGzip, sha256File, rowKey, inputSha256, targetSha256 } from "../util.mjs";
import { EVAL_VERSION, loadGrowthConfig, parseRowObservation, canonicalRowKeyOf } from "./common.mjs";
import {
  makeRow, sealRow, genSequence, genFormula, genConcatPair, contentKey, pickWeighted,
  FORMULA_NODE_COUNTS_BY_BAND, feasibleFormulaClasses, feasibleSequenceClasses,
} from "./synth.mjs";

export const PANEL_SPEC_VERSION = "eval-panel-spec-1";
export const PANEL_MATERIALIZER_VERSION = "eval-panel-materializer-1.0.0";
export const DIAG_PANEL_FILES = Object.freeze({
  "length-ood": "length-ood.jsonl.gz",
  "structure-ood": "structure-ood.jsonl.gz",
  "shape-control": "shape-control.jsonl.gz",
  "template-collision": "template-collision.jsonl.gz",
});
export const DEV_PANEL_FILE = "dev-512.jsonl.gz";

// ---------------------------------------------------------------------------
// shared spec vocabulary
// ---------------------------------------------------------------------------
const SEQUENCE_CLASS_MIX_DEV = Object.freeze({ primitive: 0.5, repeated: 0.28, periodic: 0.15, uniform: 0.07 });
const FORMULA_STRUCTURE_MIX_DEV = Object.freeze({ chain_right: 0.35, chain_left: 0.25, mixed: 0.25, balanced: 0.15 });
const Y_BAND_MIX = Object.freeze({ S: 0.25, M: 0.25, L: 0.25, XL: 0.25 });
const Y_FORMULA_CLASS_MIX = Object.freeze({ chain_right: 0.35, chain_left: 0.25, mixed: 0.25, balanced: 0.15 });
const COMPOUND_NODE_VALUES = Object.freeze([3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23]);

function bandLengthValues(band) {
  const def = LENGTH_BANDS.find((b) => b.name === band);
  const out = [];
  for (let len = def.min; len <= def.max; len++) out.push(len);
  return out;
}

function greaterBand(band) {
  const idx = LENGTH_BANDS.findIndex((b) => b.name === band);
  return LENGTH_BANDS[idx].name;
}

function lowerBandOf(band) {
  const idx = LENGTH_BANDS.findIndex((b) => b.name === band);
  return idx > 0 ? LENGTH_BANDS[idx - 1].name : LENGTH_BANDS[0].name;
}

function seqWithWeights(count, labels, weights) {
  const counts = splitCounts(count, weights);
  return labels.map((label, i) => ({ label, count: counts[i] })).filter((x) => x.count > 0);
}

function compoundNodesForBand(band) {
  // formula token length == node count = 2*atoms-1; core caps: <=23 tokens / <=12 atoms
  if (band === "S") return [3, 5];
  if (band === "M") return [7, 9];
  if (band === "L") return [11, 13, 15];
  return [17, 19, 21, 23];
}

function sequenceRequest({ task, cell, band, count, relation = null, lengthValues = null, extra = null }) {
  const req = {
    request_id: "",
    task,
    cell,
    band_x: band,
    band_y: null,
    relation_class: relation,
    shape: null,
    count,
    length_values_x: lengthValues || bandLengthValues(band),
    length_values_y: null,
    node_count_values_x: null,
    node_count_values_y: null,
    class_mix_x: SEQUENCE_CLASS_MIX_DEV,
    class_mix_y: null,
    y_band_mix: null,
    extension: null,
    constraints: { max_operand_tokens: 24, max_target_tokens: 80 },
    pair: null,
    ...(extra || {}),
  };
  return req;
}

function finalizeSpec({ panel_id, kind, split, split_group_prefix, target_rows, extension, description, requests, reservationExtra, ood_axes }) {
  const byTask = {};
  let pairRows = 0;
  for (const task of TASKS) byTask[task] = 0;
  for (const req of requests) {
    const rows = req.pair ? req.count * 2 : req.count;
    if (req.pair) pairRows += rows;
    byTask[req.task] = (byTask[req.task] || 0) + rows;
  }
  const countedRows = Object.values(byTask).reduce((a, b) => a + b, 0);
  const spec = {
    spec_version: PANEL_SPEC_VERSION,
    protocol: PROTOCOL_ID,
    panel_id,
    kind,
    extension: extension || null,
    split,
    split_group_prefix,
    target_rows,
    description,
    ood_axes: ood_axes || [],
    content_lane: {
      lane: "panel:" + panel_id,
      seed_salt: "content-v1",
      rng_labels: ["panel", panel_id],
      note: "reserved eval lane; rows are generated from deriveRng(config.rng_base_seed, 'panel', <panel>, ...) streams and never from the training round streams",
    },
    reservation: {
      split,
      split_group_prefix,
      lane: "panel:" + panel_id,
      distinct_from_train: true,
      materialized_only_into: split === "dev" ? "data/dev" : "data/diagnostics",
      usage: "public evaluation/diagnostic material; never training rows, never mixed into data/pool",
      ...(reservationExtra || {}),
    },
    requests,
    coverage_summary: { rows_total: countedRows, rows_by_task: byTask, pair_rows: pairRows, cell_count: requests.length },
    materialize_contract: {
      interface: "plan descriptor only (data). A generator materializer may consume each request: {request_id, task, cell, band_x, relation_class, shape, node_count_values_x/y, length_values_x/y, class_mix_x/y, y_band_mix, pair, extension}. The pipeline entry point buildAllPanels() materializes and writes the panels.",
      required_behavior: [
        "honor task/band/cell/relation/shape and the declared pair structure where supported",
        "draw content only from the reserved eval lane (deriveRng(seed,'panel',<panel>,...)), never from training streams",
        "split: spec.split, split_group: unique per request; contrastive pair rows share one split_group",
        "dev/diag rows carry their own labels (split/provenance); they are not training targets for models",
        "extension='DGX-LEN-OOD' rows are diagnostic-only and outside core caps; never accepted into the core pool",
      ],
    },
  };
  return spec;
}

// ---------------------------------------------------------------------------
// DEV panel spec (512 rows, task-balanced)
// ---------------------------------------------------------------------------
export function buildDevPanelSpec({ count = 512, config = null } = {}) {
  if (!Number.isInteger(count) || count < TASKS.length) throw new Error("buildDevPanelSpec.count must be an integer >= 4");
  const cfg = config || loadGrowthConfig();
  const taskCounts = splitCounts(count, [1, 1, 1, 1]);
  const requests = [];
  TASKS.forEach((task, taskIdx) => {
    const taskCount = taskCounts[taskIdx];
    if (taskCount <= 0) return;
    if (task === TASK.COPY || task === TASK.REPEAT) {
      const bands = ["S", "M", "L", "XL"];
      const bandCounts = splitCounts(taskCount, [1, 1, 1, 1]);
      bands.forEach((band, i) => {
        if (bandCounts[i] === 0) return;
        requests.push(sequenceRequest({ task, cell: task + "/" + band, band, count: bandCounts[i] }));
      });
    } else if (task === TASK.CONCAT) {
      const cells = [];
      for (const band of ["S", "M", "L", "XL"]) for (const rel of CONCAT_RELATIONS) cells.push({ band, rel });
      const counts = splitCounts(taskCount, new Array(cells.length).fill(1));
      cells.forEach((c, i) => {
        if (counts[i] === 0) return;
        requests.push(sequenceRequest({ task, cell: task + "/" + c.band + "/" + c.rel, band: c.band, relation: c.rel, count: counts[i], lengthValues: bandLengthValues(c.band), extra: { y_band_mix: Y_BAND_MIX, length_values_y: null, class_mix_y: SEQUENCE_CLASS_MIX_DEV } }));
      });
    } else if (task === TASK.AX1) {
      const cells = [
        { cell: "AX1/S/a-a", band: "S", shape: "a-a", weight: 0.5 },
        { cell: "AX1/S/a-c", band: "S", shape: "a-c", weight: 3 },
        { cell: "AX1/S/c-a", band: "S", shape: "c-a", weight: 1.5 },
        { cell: "AX1/S/c-c", band: "S", shape: "c-c", weight: 1.5 },
        { cell: "AX1/M/c-a", band: "M", shape: "c-a", weight: 2 },
        { cell: "AX1/M/c-c", band: "M", shape: "c-c", weight: 2 },
        { cell: "AX1/L/c-a", band: "L", shape: "c-a", weight: 2 },
        { cell: "AX1/L/c-c", band: "L", shape: "c-c", weight: 2 },
        { cell: "AX1/XL/c-a", band: "XL", shape: "c-a", weight: 2 },
        { cell: "AX1/XL/c-c", band: "XL", shape: "c-c", weight: 2 },
      ];
      const counts = splitCounts(taskCount, cells.map((c) => c.weight));
      cells.forEach((c, i) => {
        if (counts[i] === 0) return;
        const xCompound = c.shape[0] === "c";
        const yCompound = c.shape[2] === "c";
        requests.push({
          request_id: "",
          task,
          cell: c.cell,
          band_x: c.band,
          band_y: null,
          relation_class: null,
          shape: c.shape,
          count: counts[i],
          length_values_x: null,
          length_values_y: null,
          node_count_values_x: xCompound ? compoundNodesForBand(c.band) : [1],
          node_count_values_y: yCompound ? COMPOUND_NODE_VALUES : [1],
          class_mix_x: xCompound ? FORMULA_STRUCTURE_MIX_DEV : null,
          class_mix_y: yCompound ? Y_FORMULA_CLASS_MIX : null,
          y_band_mix: yCompound ? Y_BAND_MIX : null,
          extension: null,
          constraints: { max_operand_tokens: 24, max_target_tokens: 80 },
          pair: null,
        });
      });
    }
  });
  requests.forEach((r, i) => { r.request_id = "dev-r" + String(i).padStart(3, "0"); });
  return finalizeSpec({
    panel_id: "dev",
    kind: "dev",
    split: "dev",
    split_group_prefix: cfg.splits.split_group_prefix.dev || "dv",
    target_rows: count,
    extension: null,
    description: "Public model-selection dev panel, task-balanced over COPY/REPEAT/CONCAT/AX1, generated from reserved eval content lanes.",
    requests,
    reservationExtra: { rng_base_seed: cfg.rng_base_seed, split_tag: cfg.splits.dev_tag },
    ood_axes: [],
  });
}

// ---------------------------------------------------------------------------
// DIAGNOSTIC panel specs (~1500 rows total)
// ---------------------------------------------------------------------------
function lengthOodPanel(cfg) {
  const requests = [];
  for (const task of [TASK.COPY, TASK.REPEAT]) {
    const lengths = [25, 26, 27, 28, 29, 30, 31, 32];
    const counts = splitCounts(60, new Array(lengths.length).fill(1));
    lengths.forEach((len, i) => {
      if (counts[i] === 0) return;
      requests.push(sequenceRequest({
        task,
        cell: task + "/OOD",
        band: "OOD",
        count: counts[i],
        lengthValues: [len],
        extra: {
          extension: "DGX-LEN-OOD",
          constraints: { beyond_core_operand_cap: true, max_target_tokens: 80, ood_axis: "length" },
          ood_length: len,
        },
      }));
    });
  }
  const concatCases = [
    { xLen: 25, yLens: [10, 12, 14, 16, 18, 20, 22, 24] },
    { xLen: 26, yLens: [8, 10, 12, 14, 16, 18, 20, 22] },
  ];
  for (const c of concatCases) {
    const counts = splitCounts(30, new Array(c.yLens.length).fill(1));
    c.yLens.forEach((yLen, i) => {
      if (counts[i] === 0) return;
      if (2 * c.xLen + yLen > 79) throw new Error("CONCAT DGX-LEN-OOD output cap violated");
      requests.push(sequenceRequest({
        task: TASK.CONCAT,
        cell: "CONCAT/OOD/len-ood",
        band: "OOD",
        count: counts[i],
        relation: null,
        lengthValues: [c.xLen],
        extra: {
          length_values_y: [yLen],
          y_band_mix: null,
          class_mix_y: SEQUENCE_CLASS_MIX_DEV,
          extension: "DGX-LEN-OOD",
          constraints: { beyond_core_operand_cap: true, max_output_content_tokens: 79, ood_axis: "length", ood_length_x: c.xLen, ood_length_y: yLen },
          ood_axis: "length",
        },
      }));
    });
  }
  // CONCAT requests built via sequenceRequest keep length_values_x=[xLen]; y length is pinned by length_values_y.
  return finalizeSpec({
    panel_id: "length-ood",
    kind: "diag",
    split: "diag",
    split_group_prefix: cfg.splits.split_group_prefix.diag || "dg",
    target_rows: 180,
    extension: "DGX-LEN-OOD",
    description: "Length-OOD diagnostic: COPY/REPEAT operands 25-32 tokens (above the core 24-token cap); CONCAT X 25-26 with output <=79 content tokens.",
    requests,
    reservationExtra: { rng_base_seed: cfg.rng_base_seed, split_tag: cfg.splits.diag_tag },
    ood_axes: ["length_beyond_core_cap"],
  });
}

function structureOodPanel(cfg) {
  const requests = [];
  // (a) depth beyond the training content-rule cap (depth_max=8) -- only chain
  // formulas realize depth == node count; formal class is verified at build time.
  const deepRoles = [
    { role: "x", xNodes: [17, 19, 21, 23], yNodes: [3, 5, 7, 9, 11] },
    { role: "y", xNodes: [5, 7, 9], yNodes: [17, 19, 21, 23] },
    { role: "both", xNodes: [17, 19, 21, 23], yNodes: [17, 19, 21, 23] },
    { role: "x", xNodes: [13, 15], yNodes: [3, 5, 7] },
    { role: "y", xNodes: [3, 5, 7], yNodes: [13, 15] },
    { role: "both", xNodes: [11, 13, 15], yNodes: [11, 13, 15] },
  ];
  const deepCounts = splitCounts(120, new Array(deepRoles.length).fill(1));
  deepRoles.forEach((d, i) => {
    if (deepCounts[i] === 0) return;
    requests.push({
      request_id: "",
      task: TASK.AX1,
      cell: null,
      band_x: null,
      band_y: null,
      relation_class: null,
      shape: null,
      count: deepCounts[i],
      length_values_x: null,
      length_values_y: null,
      node_count_values_x: d.xNodes,
      node_count_values_y: d.yNodes,
      class_mix_x: { chain_right: 1 },
      class_mix_y: d.role === "both" ? { chain_right: 1 } : { chain_right: 0.5, chain_left: 0.25, mixed: 0.25 },
      y_band_mix: null,
      extension: null,
      constraints: { max_operand_tokens: 24, max_target_tokens: 80, structure_depth_extreme: true },
      pair: null,
      ood_axis: "structure_depth_extreme",
      ood_depth_target: d.role === "both" ? [9, 11] : d.role === "x" ? d.xNodes : d.yNodes,
      deep_role: d.role,
    });
  });
  // (b) structure class 'mixed' with large subtree imbalance (unseen X/Y class pairs).
  const mixedCombos = [
    { xNodes: [5], xClass: "mixed", yNodes: [3], yClass: "mixed" },
    { xNodes: [11], xClass: "mixed", yNodes: [3], yClass: "chain_right" },
    { xNodes: [15], xClass: "mixed", yNodes: [3, 5], yClass: "mixed" },
    { xNodes: [17, 21], xClass: "mixed", yNodes: [3, 5], yClass: "chain_right" },
    { xNodes: [19, 23], xClass: "mixed", yNodes: [5, 7], yClass: "chain_left" },
    { xNodes: [13], xClass: "mixed", yNodes: [11], yClass: "mixed" },
  ];
  const mixedCounts = splitCounts(120, new Array(mixedCombos.length).fill(1));
  mixedCombos.forEach((c, i) => {
    if (mixedCounts[i] === 0) return;
    requests.push({
      request_id: "",
      task: TASK.AX1,
      cell: null,
      band_x: null,
      band_y: null,
      relation_class: null,
      shape: null,
      count: mixedCounts[i],
      length_values_x: null,
      length_values_y: null,
      node_count_values_x: c.xNodes,
      node_count_values_y: c.yNodes,
      class_mix_x: { mixed: 1 },
      class_mix_y: { [c.yClass]: 1 },
      y_band_mix: null,
      extension: null,
      constraints: { max_operand_tokens: 24, max_target_tokens: 80, structure_class: "mixed" },
      pair: null,
      ood_axis: "structure_mixed_unbalanced",
    });
  });
  // (c) seen structure classes in combinations outside the round-1 cell plan.
  const comboPairs = [
    ["chain_right", "chain_right"],
    ["chain_left", "chain_left"],
    ["mixed", "chain_right"],
    ["chain_right", "mixed"],
  ];
  const bands = ["S", "M", "L", "XL"];
  const combos = [];
  for (const [cx, cy] of comboPairs) for (const band of bands) combos.push({ cx, cy, band });
  const comboCounts = splitCounts(120, new Array(combos.length).fill(1));
  combos.forEach((c, i) => {
    if (comboCounts[i] === 0) return;
    requests.push({
      request_id: "",
      task: TASK.AX1,
      cell: null,
      band_x: c.band,
      band_y: null,
      relation_class: null,
      shape: null,
      count: comboCounts[i],
      length_values_x: null,
      length_values_y: null,
      node_count_values_x: compoundNodesForBand(c.band),
      node_count_values_y: compoundNodesForBand(c.band),
      class_mix_x: { [c.cx]: 1 },
      class_mix_y: { [c.cy]: 1 },
      y_band_mix: null,
      extension: null,
      constraints: { max_operand_tokens: 24, max_target_tokens: 80 },
      pair: null,
      ood_axis: "structure_class_combination",
    });
  });
  requests.forEach((r, i) => { r.request_id = "diag-struct-r" + String(i).padStart(3, "0"); });
  return finalizeSpec({
    panel_id: "structure-ood",
    kind: "diag",
    split: "diag",
    split_group_prefix: cfg.splits.split_group_prefix.diag || "dg",
    target_rows: 360,
    extension: null,
    description: "Structure-OOD diagnostic AX1 rows (core protocol): structure depth extremes (9-12 nesting levels / 17-23-token formulas), mixed/imbalanced structures, and seen structure classes in combinations outside the round-1 cell plan. Declared OOD relative to the training content rules, not a sealed set.",
    requests,
    reservationExtra: { rng_base_seed: cfg.rng_base_seed, split_tag: cfg.splits.diag_tag },
    ood_axes: ["structure_depth_extreme", "structure_mixed_unbalanced", "structure_class_combination"],
  });
}

function deepBandForNodes(nodes) {
  const sample = nodes[nodes.length - 1];
  return bandOfLength(2 * sample - 1);
}

function shapeControlPanel(cfg) {
  const requests = [];
  const pairTotal = 300;
  const axisPairs = splitCounts(pairTotal, [1, 1]);
  const CONTROL_BANDS = ["S", "M", "L", "XL"]; // XL needs 9-12 atoms (= 17-23 formula tokens), allowed under the corrected atom/node caps
  let pairOrdinal = 0;
  for (const [axisIdx, axis] of ["x_changed", "y_changed"].entries()) {
    const bandPairs = splitCounts(axisPairs[axisIdx], new Array(CONTROL_BANDS.length).fill(1));
    CONTROL_BANDS.forEach((band, bi) => {
      if (bandPairs[bi] === 0) return;
      const nodes = compoundNodesForBand(band);
      requests.push({
        request_id: "",
        task: TASK.AX1,
        cell: null,
        band_x: band,
        band_y: null,
        relation_class: null,
        shape: null,
        count: bandPairs[bi],
        length_values_x: null,
        length_values_y: null,
        node_count_values_x: nodes,
        node_count_values_y: COMPOUND_NODE_VALUES,
        class_mix_x: FORMULA_STRUCTURE_MIX_DEV,
        class_mix_y: Y_FORMULA_CLASS_MIX,
        y_band_mix: null,
        extension: null,
        constraints: { max_operand_tokens: 24, max_target_tokens: 80, matched_operand_length: true },
        pair: {
          mode: axis,
          pair_index_base: pairOrdinal,
          rows_per_pair: 2,
          pair_id_prefix: "sc-p",
          held_constant: axis === "x_changed" ? ["y_content", "len_y", "structure_class_y"] : ["x_content", "len_x", "structure_class_x"],
          changed: axis === "x_changed" ? ["x_content"] : ["y_content"],
        },
        ood_axis: "matched_shape_control",
      });
      pairOrdinal += bandPairs[bi];
    });
  }
  requests.forEach((r, i) => { r.request_id = "diag-shape-r" + String(i).padStart(3, "0"); });
  return finalizeSpec({
    panel_id: "shape-control",
    kind: "diag",
    split: "diag",
    split_group_prefix: cfg.splits.split_group_prefix.diag || "dg",
    target_rows: 600,
    extension: null,
    description: "Matched shape-control pairs (AX1): X-changed and Y-changed variants with the other operand and operand lengths held constant; each pair shares one split_group. Role-specific new-shape controls (historical F3).",
    requests,
    reservationExtra: { rng_base_seed: cfg.rng_base_seed, split_tag: cfg.splits.diag_tag },
    ood_axes: ["matched_shape_control"],
  });
}

function templateCollisionPanel(cfg) {
  const requests = [];
  // atomic X vs compound X with matched total target length; compound X's first
  // token is the template operator I, atomic X's first token is a content atom.
  // matched total target length: atomic target len = 2 + 2*1 + A;
  // compound target len = 2 + 2*3 + (A-4) -> equal for every A (A = 5..23 odd).
  const families = [
    { atomicYNodes: 5, compoundXNodes: 3, compoundYNodes: 1 },
    { atomicYNodes: 7, compoundXNodes: 3, compoundYNodes: 3 },
    { atomicYNodes: 9, compoundXNodes: 3, compoundYNodes: 5 },
    { atomicYNodes: 11, compoundXNodes: 3, compoundYNodes: 7 },
    { atomicYNodes: 13, compoundXNodes: 3, compoundYNodes: 9 },
    { atomicYNodes: 17, compoundXNodes: 3, compoundYNodes: 13 },
    { atomicYNodes: 21, compoundXNodes: 3, compoundYNodes: 17 },
    { atomicYNodes: 23, compoundXNodes: 3, compoundYNodes: 19 },
  ];
  const counts = splitCounts(180, new Array(families.length).fill(1)); // 45 pairs each
  let pairOrdinal = 0;
  families.forEach((f, i) => {
    if (counts[i] === 0) return;
    const atomicTargetLen = 2 + 2 * 1 + f.atomicYNodes;
    const compoundTargetLen = 2 + 2 * f.compoundXNodes + f.compoundYNodes;
    if (atomicTargetLen !== compoundTargetLen) throw new Error("template-collision matched length broken");
    requests.push({
      request_id: "",
      task: TASK.AX1,
      cell: null,
      band_x: null,
      band_y: null,
      relation_class: null,
      shape: null,
      count: counts[i],
      length_values_x: null,
      length_values_y: null,
      node_count_values_x: null,
      node_count_values_y: null,
      class_mix_x: FORMULA_STRUCTURE_MIX_DEV,
      class_mix_y: Y_FORMULA_CLASS_MIX,
      y_band_mix: null,
      extension: null,
      constraints: { max_operand_tokens: 24, matched_target_tokens: atomicTargetLen, template_collision_probe: true },
      pair: {
        mode: "template_collision",
        pair_index_base: pairOrdinal,
        rows_per_pair: 2,
        atomic_y_nodes: f.atomicYNodes,
        compound_x_nodes: f.compoundXNodes,
        compound_y_nodes: f.compoundYNodes,
        matched_target_tokens: atomicTargetLen,
      },
      ood_axis: "template_collision",
    });
    pairOrdinal += counts[i];
  });
  requests.forEach((r, i) => { r.request_id = "diag-tmpl-r" + String(i).padStart(3, "0"); });
  return finalizeSpec({
    panel_id: "template-collision",
    kind: "diag",
    split: "diag",
    split_group_prefix: cfg.splits.split_group_prefix.diag || "dg",
    target_rows: 360,
    extension: null,
    description: "Template-collision probes (AX1): atomic-X vs compound-X pairs with matched total target length; compound X begins with the template operator I so the first target I collides with operand content, atomic X requires generating I.",
    requests,
    reservationExtra: { rng_base_seed: cfg.rng_base_seed, split_tag: cfg.splits.diag_tag },
    ood_axes: ["template_collision"],
  });
}

export function buildDiagPanelSpecs({ config = null } = {}) {
  const cfg = config || loadGrowthConfig();
  const panels = [lengthOodPanel(cfg), structureOodPanel(cfg), shapeControlPanel(cfg), templateCollisionPanel(cfg)];
  const total = panels.reduce((a, p) => a + p.target_rows, 0);
  const warnings = [];
  const configuredTarget = cfg.splits && cfg.splits.diag_rows_target;
  const actualTarget = total;
  if (configuredTarget !== undefined && configuredTarget !== null && configuredTarget !== actualTarget) {
    warnings.push("diag panel target rows " + actualTarget + " differs from config.splits.diag_rows_target " + configuredTarget);
  }
  if (actualTarget !== 1500) warnings.push("diag panel rows total " + actualTarget + " != planned ~1500");
  const seenLanes = new Set();
  for (const p of panels) {
    if (seenLanes.has(p.content_lane.lane)) throw new Error("duplicate panel content lane: " + p.content_lane.lane);
    seenLanes.add(p.content_lane.lane);
  }
  return {
    spec_version: PANEL_SPEC_VERSION,
    protocol: PROTOCOL_ID,
    kind: "diag",
    target_rows_total: total,
    configured_target: configuredTarget === undefined ? null : configuredTarget,
    warnings,
    panels,
    reservation: {
      rng_base_seed: cfg.rng_base_seed,
      split_tag: cfg.splits.diag_tag,
      split_group_prefix: cfg.splits.split_group_prefix.diag || "dg",
      lane_derivation: "deriveRng(config.rng_base_seed, 'panel', <panel_id>, <request_id>, 'slot', i, 'attempt', k)",
      distinct_from_train: true,
      usage: "public diagnostic material; never training rows; never mixed into data/pool",
      sealed_test: "none exists (out of scope for this round)",
    },
  };
}

export function buildAllPanelSpecs({ config = null } = {}) {
  const cfg = config || loadGrowthConfig();
  const devRows = cfg.splits && cfg.splits.dev_rows ? cfg.splits.dev_rows : 512;
  const dev = buildDevPanelSpec({ count: devRows, config: cfg });
  const diag = buildDiagPanelSpecs({ config: cfg });
  return { dev, diag, reservation_summary: panelsReservationSummary(dev, diag) };
}

export function panelsReservationSummary(dev, diag) {
  return {
    dev: { panel_id: dev.panel_id, split: dev.split, target_rows: dev.target_rows, content_lane: dev.content_lane.lane, split_group_prefix: dev.split_group_prefix },
    diagnostics: diag.panels.map((p) => ({
      panel_id: p.panel_id, split: p.split, target_rows: p.target_rows, content_lane: p.content_lane.lane, split_group_prefix: p.split_group_prefix, extension: p.extension,
    })),
    total_diag_rows: diag.target_rows_total,
  };
}

// ===========================================================================
// MATERIALIZER (pipeline entry point)
// ===========================================================================
const PANEL_SHORT = Object.freeze({
  dev: "dv",
  "length-ood": "dg-lenood",
  "structure-ood": "dg-struct",
  "shape-control": "dg-shape",
  "template-collision": "dg-tmpl",
});

const PANEL_STRATEGY = Object.freeze({
  dev: "EVAL-PANEL-DEV",
  "length-ood": "EVAL-PANEL-DIAG-LENOOD",
  "structure-ood": "EVAL-PANEL-DIAG-STRUCT",
  "shape-control": "EVAL-PANEL-DIAG-SHAPE",
  "template-collision": "EVAL-PANEL-DIAG-TMPL",
});

const PANEL_USAGE = "public evaluation/diagnostic panel; never training rows; never mixed into data/pool";

function defaultSequenceMix() { return { primitive: 0.5, repeated: 0.3, periodic: 0.15, uniform: 0.05 }; }

function pickNodeCount(values, rng) {
  if (!Array.isArray(values) || values.length === 0) throw new Error("missing node_count values");
  return values[rng.int(values.length)];
}

function pickLength(values, band, rng, salt) {
  if (Array.isArray(values) && values.length > 0) return values[(salt + rng.int(values.length)) % values.length];
  const def = LENGTH_BANDS.find((b) => b.name === band);
  if (!def) throw new Error("no length values and no band for slot");
  return def.min + rng.int(def.max - def.min + 1);
}

function createMaterializeContext({ config, poolRows, generateRowsForSpec }) {
  const trainRowKeys = new Set();
  const trainContentKeys = new Set();
  for (const row of poolRows || []) {
    trainRowKeys.add(canonicalRowKeyOf(row));
    const parsed = parseRowObservation(row);
    if (parsed.ok) trainContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
  }
  return {
    config,
    generateRowsForSpec: typeof generateRowsForSpec === "function" ? generateRowsForSpec : null,
    trainRowKeys,
    trainContentKeys,
    usedRowKeys: new Set(),
    usedContentKeys: new Set(),
    counters: {},
    pairCounters: {},
    warnings: [],
  };
}

function nextId(ctx, panelId) {
  const n = (ctx.counters[panelId] || 0) + 1;
  ctx.counters[panelId] = n;
  return PANEL_SHORT[panelId] + "-" + String(n).padStart(6, "0");
}

function nextPairIndex(ctx, panelId) {
  const n = (ctx.pairCounters[panelId] || 0) + 1;
  ctx.pairCounters[panelId] = n;
  return n;
}

function contentIsFresh(ctx, key) {
  return !ctx.trainContentKeys.has(key) && !ctx.usedContentKeys.has(key);
}

function rowIsFresh(ctx, row) {
  const key = row.features && row.features.row_key ? row.features.row_key : rowKey(row.task, row.observation.tokens, row.teacher.tokens);
  return !ctx.trainRowKeys.has(key) && !ctx.usedRowKeys.has(key);
}

function registerRow(ctx, row) {
  const key = row.features && row.features.row_key ? row.features.row_key : rowKey(row.task, row.observation.tokens, row.teacher.tokens);
  ctx.usedRowKeys.add(key);
  const parsed = parseRowObservation(row);
  if (parsed.ok) ctx.usedContentKeys.add(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
}

function provenanceFor(panelSpec, request, extra) {
  return {
    eval_panel: panelSpec.panel_id,
    panel_kind: panelSpec.kind,
    panel_usage: PANEL_USAGE,
    panel_extension: panelSpec.extension || null,
    panel_request_id: request.request_id,
    panel_ood_axis: request.ood_axis || null,
    ...(extra || {}),
  };
}

function tryBuildRow(panelSpec, request, id, splitGroup, xTokens, yTokens, contentType, extraProvenance, ctx) {
  const isExtension = Boolean(request.extension);
  const row = makeRow({
    task: request.task,
    xTokens,
    yTokens,
    split: panelSpec.split,
    splitGroup,
    id,
    round: 0,
    strategyId: PANEL_STRATEGY[panelSpec.panel_id] || "EVAL-PANEL",
    cell: isExtension ? (request.cell || request.task + "/OOD") : null,
    extension: request.extension || null,
    provenanceExtra: provenanceFor(panelSpec, request, { ...(extraProvenance || {}), content_type: contentType || null }),
    createdBy: "deterministic-eval-materializer",
    rngStream: contentType || null,
  });
  if (!rowIsFresh(ctx, row)) return null;
  registerRow(ctx, row);
  return row;
}

// --- slot content builders -------------------------------------------------
function buildSlotContent(request, rng, slotIndex, attempt) {
  const task = request.task;
  if (task === TASK.COPY || task === TASK.REPEAT) {
    const mix = request.class_mix_x || defaultSequenceMix();
    const cls = pickWeighted(rng, mix);
    const len = pickLength(request.length_values_x, request.band_x, rng, slotIndex + attempt);
    const xTokens = genSequence(rng, len, cls);
    return { xTokens, yTokens: null, contentType: "slot" };
  }
  if (task === TASK.CONCAT) {
    const relation = request.relation_class || CONCAT_RELATIONS[(slotIndex + attempt) % CONCAT_RELATIONS.length];
    const lenX = pickLength(request.length_values_x, request.band_x, rng, slotIndex + attempt);
    let lenY;
    if (Array.isArray(request.length_values_y) && request.length_values_y.length > 0) {
      lenY = request.length_values_y[(slotIndex + attempt) % request.length_values_y.length];
    } else {
      const yBandMix = request.y_band_mix || Y_BAND_MIX;
      const yBand = pickWeighted(rng, yBandMix);
      lenY = pickLength(null, yBand, rng, slotIndex + attempt);
    }
    const clsX = pickWeighted(rng, request.class_mix_x || defaultSequenceMix());
    const clsY = request.class_mix_y ? pickWeighted(rng, request.class_mix_y) : null;
    const pair = genConcatPair(rng, { relation, lenX, lenY, classX: clsX, classY: clsY });
    if (!pair) return null;
    return { xTokens: pair.xTokens, yTokens: pair.yTokens, contentType: "slot" };
  }
  if (task === TASK.AX1) {
    const xNodes = Array.isArray(request.node_count_values_x) && request.node_count_values_x.length > 0
      ? pickNodeCount(request.node_count_values_x, rng)
      : pickNodeCount(FORMULA_NODE_COUNTS_BY_BAND[request.band_x] || [3], rng);
    const yNodes = Array.isArray(request.node_count_values_y) && request.node_count_values_y.length > 0
      ? pickNodeCount(request.node_count_values_y, rng)
      : pickNodeCount(COMPOUND_NODE_VALUES, rng);
    const clsX = request.class_mix_x ? pickWeighted(rng, request.class_mix_x) : null;
    const clsY = request.class_mix_y ? pickWeighted(rng, request.class_mix_y) : null;
    const xTokens = genFormula(rng, xNodes, clsX);
    const yTokens = genFormula(rng, yNodes, clsY);
    return { xTokens, yTokens, contentType: "slot" };
  }
  throw new Error("unknown task in slot builder: " + String(task));
}

function generateSingle(request, slotIndex, panelSpec, ctx, extra) {
  const maxAttempts = 48;
  const shortId = PANEL_SHORT[panelSpec.panel_id];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = deriveRng(ctx.config.rng_base_seed, "panel", panelSpec.panel_id, request.request_id, "slot", slotIndex, "attempt", attempt);
    const content = buildSlotContent(request, rng, slotIndex, attempt);
    if (!content) continue;
    const key = contentKey(request.task, content.xTokens, content.yTokens || []);
    if (!contentIsFresh(ctx, key)) continue;
    if (request.band_x && !request.extension) {
      const parsedBand = bandSafeOf(content.xTokens.length);
      if (request.band_x !== "OOD" && parsedBand !== request.band_x) continue;
    }
    if (request.extension && request.task === TASK.CONCAT) {
      const contentLen = 2 * content.xTokens.length + content.yTokens.length;
      const maxOut = request.constraints && request.constraints.max_output_content_tokens;
      if (maxOut !== undefined && contentLen > maxOut) continue;
    }
    const id = nextId(ctx, panelSpec.panel_id);
    const group = shortId + "-g" + String(slotIndex + 1).padStart(6, "0");
    const row = tryBuildRow(panelSpec, request, id, group, content.xTokens, content.yTokens, content.contentType, extra, ctx);
    if (row) return row;
  }
  return null;
}

function bandSafeOf(len) {
  try { return bandOfLength(len); } catch { return "OOD"; }
}

function generatePair(request, pairIndex, panelSpec, ctx) {
  const mode = request.pair && request.pair.mode;
  const maxAttempts = 48;
  const shortId = PANEL_SHORT[panelSpec.panel_id];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rngInfo = { panel: panelSpec.panel_id, request: request.request_id, pair: pairIndex, attempt };
    const rng = deriveRng(ctx.config.rng_base_seed, "panel", rngInfo.panel, rngInfo.request, "pair", pairIndex, "attempt", attempt);
    const pairId = "sc-p" + String(pairIndex + 1).padStart(6, "0");
    if (mode === "x_changed" || mode === "y_changed") {
      const xNodes = pickNodeCount(request.node_count_values_x, rng);
      const yNodes = pickNodeCount(request.node_count_values_y, rng);
      const clsX = pickWeighted(rng, request.class_mix_x || FORMULA_STRUCTURE_MIX_DEV);
      const clsY = pickWeighted(rng, request.class_mix_y || Y_FORMULA_CLASS_MIX);
      const baseX = genFormula(rng, xNodes, clsX);
      const baseY = genFormula(rng, yNodes, clsY);
      let changedX;
      let changedY;
      if (mode === "x_changed") {
        changedY = baseY.slice();
        changedX = genFormula(rng, xNodes, clsX);
        if (sameTokens(changedX, baseX)) continue;
      } else {
        changedX = baseX.slice();
        changedY = genFormula(rng, yNodes, clsY);
        if (sameTokens(changedY, baseY)) continue;
      }
      const baseKey = contentKey(TASK.AX1, baseX, baseY);
      const changedKey = contentKey(TASK.AX1, changedX, changedY);
      if (!contentIsFresh(ctx, baseKey) || !contentIsFresh(ctx, changedKey)) continue;
      if (request.band_x && bandSafeOf(baseX.length) !== request.band_x) continue;
      const group = shortId + "-p" + String(nextPairIndex(ctx, panelSpec.panel_id)).padStart(6, "0");
      const baseRow = tryBuildRow(panelSpec, request, nextId(ctx, panelSpec.panel_id), group, baseX, baseY, "pair:base", { pair_id: pairId, pair_role: "base", pair_axis: mode }, ctx);
      if (!baseRow) continue;
      const changedRow = tryBuildRow(panelSpec, request, nextId(ctx, panelSpec.panel_id), group, changedX, changedY, "pair:changed", { pair_id: pairId, pair_role: mode === "x_changed" ? "x_changed" : "y_changed", pair_axis: mode }, ctx);
      if (!changedRow) {
        // roll back the base row registration so the pair stays atomic
        unregisterRow(ctx, baseRow);
        continue;
      }
      return [baseRow, changedRow];
    }
    if (mode === "template_collision") {
      const atomicYNodes = request.pair.atomic_y_nodes;
      const compoundXNodes = request.pair.compound_x_nodes;
      const compoundYNodes = request.pair.compound_y_nodes;
      const clsX = pickWeighted(rng, request.class_mix_x || FORMULA_STRUCTURE_MIX_DEV);
      const clsY = pickWeighted(rng, request.class_mix_y || Y_FORMULA_CLASS_MIX);
      const atomTok = [ALPHABET[rng.int(ALPHABET.length)]];
      const atomicY = genFormula(rng, atomicYNodes, clsY);
      const compoundX = genFormula(rng, compoundXNodes, clsX);
      const compoundY = genFormula(rng, compoundYNodes, clsY);
      const atomicTargetLen = 2 + 2 * atomTok.length + atomicY.length;
      const compoundTargetLen = 2 + 2 * compoundX.length + compoundY.length;
      if (atomicTargetLen !== compoundTargetLen) continue;
      if (request.pair.matched_target_tokens !== undefined && request.pair.matched_target_tokens !== atomicTargetLen) continue;
      const atomicKey = contentKey(TASK.AX1, atomTok, atomicY);
      const compoundKey = contentKey(TASK.AX1, compoundX, compoundY);
      if (!contentIsFresh(ctx, atomicKey) || !contentIsFresh(ctx, compoundKey)) continue;
      const group = shortId + "-p" + String(nextPairIndex(ctx, panelSpec.panel_id)).padStart(6, "0");
      const atomicRow = tryBuildRow(panelSpec, request, nextId(ctx, panelSpec.panel_id), group, atomTok, atomicY, "pair:atomic", { pair_id: pairId, pair_role: "atomic_x", matched_target_tokens: atomicTargetLen }, ctx);
      if (!atomicRow) continue;
      const compoundRow = tryBuildRow(panelSpec, request, nextId(ctx, panelSpec.panel_id), group, compoundX, compoundY, "pair:compound", { pair_id: pairId, pair_role: "compound_x", matched_target_tokens: compoundTargetLen }, ctx);
      if (!compoundRow) {
        unregisterRow(ctx, atomicRow);
        continue;
      }
      return [atomicRow, compoundRow];
    }
    throw new Error("unknown pair mode: " + String(mode));
  }
  return null;
}

function sameTokens(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((t, i) => t === b[i]);
}

function unregisterRow(ctx, row) {
  const key = row.features && row.features.row_key ? row.features.row_key : rowKey(row.task, row.observation.tokens, row.teacher.tokens);
  ctx.usedRowKeys.delete(key);
  const parsed = parseRowObservation(row);
  if (parsed.ok) ctx.usedContentKeys.delete(contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []));
}

function materializePanelRows(panelSpec, ctx) {
  const rows = [];
  const requestProduced = new Map();
  for (const request of panelSpec.requests) {
    let produced = 0;
    if (request.pair) {
      for (let p = 0; p < request.count; p++) {
        const pair = generatePair(request, p + ((request.pair && request.pair.pair_index_base) || 0), panelSpec, ctx);
        if (!pair) continue;
        rows.push(...pair);
        produced += pair.length;
      }
    } else {
      for (let s = 0; s < request.count; s++) {
        const row = generateSingle(request, s, panelSpec, ctx);
        if (!row) continue;
        rows.push(row);
        produced += 1;
      }
    }
    requestProduced.set(request, produced);
  }
  // deficit repair within the declared per-task targets (keeps dev task balance
  // and the diagnostic row totals even when some cell/content capacity is
  // exhausted, e.g. AX1/S/a-a is capped at 100 rows corpus-wide).
  const targetByTask = panelSpec.coverage_summary.rows_by_task;
  const producedByTask = {};
  for (const task of TASKS) producedByTask[task] = 0;
  for (const row of rows) producedByTask[row.task] += 1;
  for (const task of TASKS) {
    let deficit = (targetByTask[task] || 0) - producedByTask[task];
    if (deficit <= 0) continue;
    const candidates = panelSpec.requests.filter((r) => r.task === task && !r.pair);
    if (candidates.length === 0) {
      ctx.warnings.push(panelSpec.panel_id + ": no fill request available for task " + task + " (" + deficit + " rows)");
      continue;
    }
    let fillCursor = 0;
    let attempts = 0;
    while (deficit > 0 && attempts < 600) {
      attempts += 1;
      const request = candidates[fillCursor % candidates.length];
      fillCursor += 1;
      const row = generateSingle(request, 100000 + attempts, panelSpec, ctx);
      if (row) { rows.push(row); producedByTask[task] += 1; deficit -= 1; }
    }
    if (deficit > 0) ctx.warnings.push(panelSpec.panel_id + ": short " + deficit + " rows for task " + task + " after content-capacity repair");
  }
  return rows;
}

// --- injected generator adapter --------------------------------------------
function adoptInjectedRows(rows, panelSpec, request, ctx) {
  const adopted = [];
  for (const raw of rows) {
    if (!raw || !raw.observation || !raw.teacher) continue;
    if (raw.task !== request.task) continue;
    const parsed = parseRowObservation(raw);
    if (!parsed.ok) continue;
    const key = contentKey(parsed.task, parsed.xTokens, parsed.yTokens || []);
    if (!contentIsFresh(ctx, key)) continue;
    const row = JSON.parse(JSON.stringify(raw));
    row.split = panelSpec.split;
    row.split_group = PANEL_SHORT[panelSpec.panel_id] + "-g" + String(nextPairIndex(ctx, panelSpec.panel_id)).padStart(6, "0");
    row.round = 0;
    row.strategy_id = PANEL_STRATEGY[panelSpec.panel_id] || "EVAL-PANEL";
    row.provenance = { ...(row.provenance || {}), eval_panel: panelSpec.panel_id, panel_usage: PANEL_USAGE, panel_request_id: request.request_id, materialized_by: "injected-generator" };
    if (!row.features) row.features = {};
    row.features.row_key = rowKey(row.task, row.observation.tokens, row.teacher.tokens);
    sealRow(row);
    if (!rowIsFresh(ctx, row)) continue;
    registerRow(ctx, row);
    adopted.push(row);
  }
  return adopted;
}

function materializePanelsWithInjected(specs, ctx) {
  const out = { devRows: [], diag: {} };
  for (const panelSpec of [specs.dev, ...specs.diag.panels]) {
    const rows = [];
    for (const request of panelSpec.requests) {
      const expected = request.pair ? request.count * 2 : request.count;
      const produced = ctx.generateRowsForSpec({
        panel: panelSpec,
        request,
        count: expected,
        config: ctx.config,
        panel_id: panelSpec.panel_id,
      });
      if (!Array.isArray(produced)) continue;
      rows.push(...adoptInjectedRows(produced.slice(0, expected), panelSpec, request, ctx));
    }
    if (panelSpec.kind === "dev") out.devRows = rows;
    else out.diag[panelSpec.panel_id] = rows;
    if (rows.length !== panelSpec.target_rows) {
      ctx.warnings.push(panelSpec.panel_id + ": injected generator returned " + rows.length + " of " + panelSpec.target_rows + " requested rows");
    }
  }
  return out;
}

function materializePanelsLocal(specs, ctx) {
  const out = { devRows: [], diag: {} };
  for (const panelSpec of [specs.dev, ...specs.diag.panels]) {
    const rows = materializePanelRows(panelSpec, ctx);
    if (panelSpec.kind === "dev") out.devRows = rows;
    else out.diag[panelSpec.panel_id] = rows;
    if (rows.length !== panelSpec.target_rows) {
      ctx.warnings.push(panelSpec.panel_id + ": materialized " + rows.length + " of " + panelSpec.target_rows + " rows (content-capacity repair incomplete)");
    }
  }
  return out;
}

export function materializePanelSpecs({ config = null, specs = null, poolRows = [], generateRowsForSpec = null } = {}) {
  const cfg = config || loadGrowthConfig();
  const specSet = specs || buildAllPanelSpecs({ config: cfg });
  const ctx = createMaterializeContext({ config: cfg, poolRows, generateRowsForSpec });
  const out = ctx.generateRowsForSpec ? materializePanelsWithInjected(specSet, ctx) : materializePanelsLocal(specSet, ctx);
  const devPanel = specSet.dev;
  const diagPanels = specSet.diag.panels;
  const devRows = out.devRows;
  const diagnostics = diagPanels.map((p) => ({ panel_id: p.panel_id, rows: out.diag[p.panel_id] || [], spec: p }));
  if (devRows.length !== devPanel.target_rows) ctx.warnings.push("dev: materialized " + devRows.length + " of " + devPanel.target_rows + " rows");
  return { specSet, devRows, diagnostics, warnings: ctx.warnings };
}

function writePanelGzip(filePath, rows) {
  ensureDir(path.dirname(filePath));
  writeJsonlGzip(filePath, rows);
  return { path: filePath, rows: rows.length, sha256: sha256File(filePath) };
}

export function buildAllPanels({
  config = null,
  generateCandidates = null,
  derivePlan = null,
  makeContentRegistry = null,
  poolRows = [],
  paths = null,
  generateRowsForSpec = null,
} = {}) {
  const cfg = config || loadGrowthConfig();
  const specSet = buildAllPanelSpecs({ config: cfg });
  const materialized = generateRowsForSpec
    ? materializePanelSpecs({ config: cfg, specs: specSet, poolRows, generateRowsForSpec })
    : materializePanelSpecs({ config: cfg, specs: specSet, poolRows });
  const outPaths = paths || {
    dev: path.join(process.cwd(), "data", "dev"),
    diagnostics: path.join(process.cwd(), "data", "diagnostics"),
  };
  const devResult = writePanelGzip(path.join(outPaths.dev, DEV_PANEL_FILE), materialized.devRows);
  const diagnostics = [];
  for (const entry of materialized.diagnostics) {
    const filename = DIAG_PANEL_FILES[entry.panel_id];
    if (!filename) continue;
    const written = writePanelGzip(path.join(outPaths.diagnostics, filename), entry.rows);
    const protocolNote = entry.spec.extension
      ? "extension protocol " + entry.spec.extension + " (diagnostic-only, outside core caps; never training rows, never accepted into the core pool)"
      : "core protocol E019-DG-1 rows used as public diagnostic material (declared OOD relative to the training content rules; not a sealed set)";
    diagnostics.push({
      name: entry.panel_id,
      path: written.path,
      rows: written.rows,
      sha256: written.sha256,
      protocol_note: protocolNote,
      split: entry.spec.split,
      ood_axes: entry.spec.ood_axes,
    });
  }
  return {
    status: "materialized",
    materializer: PANEL_MATERIALIZER_VERSION,
    materialized_by: generateRowsForSpec ? "injected generateRowsForSpec (adopted rows)" : "src/eval/panels.mjs deterministic materializer (src/gen not available at implementation time)",
    dev: { path: devResult.path, rows: devResult.rows, sha256: devResult.sha256, split: "dev" },
    diagnostics,
    warnings: materialized.warnings,
    reservation: specSet.reservation_summary,
    generator_interface_used: Boolean(generateRowsForSpec),
    generator_args_accepted: { generateCandidates: Boolean(generateCandidates), derivePlan: Boolean(derivePlan), makeContentRegistry: Boolean(makeContentRegistry) },
  };
}

