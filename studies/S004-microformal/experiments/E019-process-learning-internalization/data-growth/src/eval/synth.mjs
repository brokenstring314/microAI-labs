// src/eval/synth.mjs -- deterministic construction of protocol-valid E019-DG-1
// rows for the eval facility (dev/diag panels and blanked variants).
// Eval-engineer module (src/eval only; imports Node stdlib + Lead-owned
// src/protocol.mjs, src/rng.mjs, src/util.mjs read-only).
//
// This is not src/gen: it is a small, self-contained materializer used when the
// generator's panel/materialize interface is not available or not suitable for
// controlled diagnostic panels. Rows are built with the protocol helpers
// (buildObservation/buildTarget/computeFeatures) and the canonical hash recipes
// from SCHEMA.md section 1.3, so they are structurally valid E019-DG-1 rows.
// The eval selftest re-validates them; the independent verifier is the authority
// for the core pool (panel rows are not core-pool rows).
//
// Determinism: every function derives content from a caller-supplied rng
// (src/rng.mjs); no Math.random, no wall clock, no iteration-order dependence.

import { ALPHABET, EOS, I_TOKEN, PROTOCOL_ID, SEP, TASKS, TASK, buildObservation, buildTarget, canonicalLayoutObject, computeFeatures, LENGTH_BANDS, bandOfLength, sequenceClass, formulaClass, relationClass, structureClass, cellId } from "../protocol.mjs";
import { joinTokens, rowKey, inputSha256, targetSha256, rowSha256 } from "../util.mjs";
import { parsePrefixFormula } from "./common.mjs";

export const SYNTH_VERSION = "eval-synth-1.0.0";

// Prefix formula encoding: atom = 1 token; I node = 1 token + left + right.
// total nodes = token length = 2*atoms-1 (atoms <= CAPS.maxFormulaAtoms = 12),
// so valid node/token lengths are the ODD numbers 1..23 and the narrowing in
// src/protocol.mjs / the verifier is nodeCount <= CAPS.maxFormulaNodes = 23.
// Bands by token length: S {1,3,5}, M {7,9}, L {11,13,15}, XL {17,19,21,23}
// (the strategy vocabulary names these by node band S 1-3, M 4-5, L 6-8,
// XL 9-12 atoms; atoms = (nodes+1)/2).
export const FORMULA_NODE_COUNTS_BY_BAND = Object.freeze({ S: [1, 3, 5], M: [7, 9], L: [11, 13, 15], XL: [17, 19, 21, 23] });

// ---------------------------------------------------------------------------
// feasibility helpers
// ---------------------------------------------------------------------------
export function formulaLengthFromNodes(nodes) { return nodes; }

export function bandOfFormulaNodes(nodes) { return bandOfLength(nodes); }

export function formulaAtomsFromNodes(nodes) { return (nodes + 1) / 2; }

export function feasibleFormulaClasses(nodes) {
  if (!Number.isInteger(nodes) || nodes < 1 || nodes % 2 === 0 || nodes > 23) throw new Error("invalid formula node count (must be odd 1..23): " + nodes);
  if (nodes === 1) return ["atom"];
  if (nodes === 3) return ["chain_right", "chain_left"];
  const feasible = ["chain_right", "chain_left", "mixed"];
  // Balanced requires every I node |nodes(left)-nodes(right)| <= 1. With odd
  // subtree node counts that means equal sizes; realizable at 7 (3+3) and at
  // 15 (7+7, each 7 balanced). 11/19/23 need an impossible balanced 5/9 node
  // subtree, so 'balanced' is only possible at 7 and 15 nodes here.
  if (nodes === 7 || nodes === 15) feasible.push("balanced");
  return feasible;
}

export function feasibleSequenceClasses(len) {
  const feasible = ["uniform"];
  if (len >= 2) feasible.push("repeated");
  if (len >= 4) feasible.push("periodic");
  if (len <= ALPHABET.length) feasible.push("primitive");
  return feasible;
}

export function pickWeighted(rng, mix) {
  const keys = Object.keys(mix);
  if (keys.length === 0) throw new Error("empty class mix");
  const weights = keys.map((k) => mix[k]);
  return keys[rng.weightedIndex(weights)];
}

// ---------------------------------------------------------------------------
// content generators
// ---------------------------------------------------------------------------
export function genSequence(rng, len, requestedClass, alphabet = ALPHABET, maxTries = 24) {
  if (!Number.isInteger(len) || len < 1) throw new Error("genSequence length must be positive integer");
  const feasible = feasibleSequenceClasses(len);
  let cls = requestedClass;
  if (!feasible.includes(cls)) {
    // capacity/possibility fallback: prefer the class family closest in spirit
    if (len === 1) cls = "uniform";
    else if (feasible.includes("primitive")) cls = "primitive";
    else if (feasible.includes("periodic")) cls = "periodic";
    else cls = "uniform";
  }
  for (let attempt = 0; attempt < maxTries; attempt++) {
    let tokens;
    if (cls === "uniform") {
      tokens = new Array(len).fill(alphabet[rng.int(alphabet.length)]);
    } else if (cls === "primitive") {
      const shuffled = alphabet.slice();
      rng.shuffle(shuffled);
      tokens = shuffled.slice(0, len);
    } else if (cls === "periodic") {
      const maxPeriod = Math.min(3, Math.floor(len / 2));
      const period = maxPeriod >= 2 ? 2 + rng.int(maxPeriod - 1) : 2;
      const pattern = genSequence(rng, period, "primitive", alphabet);
      tokens = [];
      for (let i = 0; i < len; i++) tokens.push(pattern[i % period]);
      // force a genuine non-uniform periodic pattern
      if (pattern.every((t) => t === pattern[0])) continue;
    } else { // repeated
      const base = [];
      for (let i = 0; i < len; i++) base.push(alphabet[rng.int(alphabet.length)]);
      // guarantee at least one duplicated token value
      const j = 1 + rng.int(Math.max(1, len - 1));
      base[Math.min(j, len - 1)] = base[0];
      tokens = base;
      const cl = sequenceClass(tokens).class;
      if (cl === "uniform" || cl === "periodic") continue;
    }
    const actual = sequenceClass(tokens).class;
    if (requestedClass && actual !== cls) continue;
    if (actual !== cls) continue;
    return tokens;
  }
  // deterministic ultimate fallback
  return new Array(len).fill(alphabet[0]);
}

export function genSequenceInBand(rng, band, requestedClass, alphabet = ALPHABET) {
  const range = LENGTH_BANDS.find((b) => b.name === band);
  if (!range) throw new Error("unknown band: " + band);
  const len = range.min + rng.int(range.max - range.min + 1);
  return genSequence(rng, len, requestedClass, alphabet);
}

function atom(rng, alphabet) { return alphabet[rng.int(alphabet.length)]; }

function chainRight(rng, nodes, alphabet) {
  if (nodes === 1) return [atom(rng, alphabet)];
  return [I_TOKEN, atom(rng, alphabet), ...chainRight(rng, nodes - 2, alphabet)];
}

function chainLeft(rng, nodes, alphabet) {
  if (nodes === 1) return [atom(rng, alphabet)];
  return [I_TOKEN, ...chainLeft(rng, nodes - 2, alphabet), atom(rng, alphabet)];
}

function mixedFormula(rng, nodes, alphabet) {
  if (nodes < 5) return chainRight(rng, nodes, alphabet);
  // root: left = right-chain of (nodes-2), right = atom -> root imbalance >= 2,
  // chain checks fail at the root (left child is an I node), so class = mixed.
  return [I_TOKEN, ...chainRight(rng, nodes - 2, alphabet), atom(rng, alphabet)];
}

function balancedFormula(rng, nodes, alphabet) {
  if (nodes === 7) return [I_TOKEN, ...chainRight(rng, 3, alphabet), ...chainRight(rng, 3, alphabet)];
  if (nodes === 15) return [I_TOKEN, ...balancedFormula(rng, 7, alphabet), ...balancedFormula(rng, 7, alphabet)];
  return chainRight(rng, nodes, alphabet);
}

export function genFormula(rng, nodes, requestedClass, alphabet = ALPHABET) {
  const feasible = feasibleFormulaClasses(nodes);
  let cls = requestedClass && feasible.includes(requestedClass) ? requestedClass : feasible[0];
  let tokens;
  if (cls === "atom") tokens = [atom(rng, alphabet)];
  else if (cls === "chain_right") tokens = chainRight(rng, nodes, alphabet);
  else if (cls === "chain_left") tokens = chainLeft(rng, nodes, alphabet);
  else if (cls === "mixed") tokens = mixedFormula(rng, nodes, alphabet);
  else tokens = balancedFormula(rng, nodes, alphabet);
  const actual = formulaClass(tokens);
  if (actual !== cls) {
    // deterministic fallback to a class the constructor provably realizes
    if (cls === "mixed") return mixedFormula(rng, nodes, alphabet);
    return chainRight(rng, nodes, alphabet);
  }
  return tokens;
}

export function genFormulaForBand(rng, band, requestedClass, nodeCounts = null, alphabet = ALPHABET) {
  const candidates = (nodeCounts && nodeCounts.length > 0 ? nodeCounts : FORMULA_NODE_COUNTS_BY_BAND[band]);
  if (!candidates || candidates.length === 0) throw new Error("no formula node counts for band " + band);
  const nodes = candidates[rng.int(candidates.length)];
  const tokens = genFormula(rng, nodes, requestedClass, alphabet);
  return { tokens, nodes, band: bandOfFormulaNodes(nodes) };
}

// Build a CONCAT pair realizing the requested canonical relation class.
// Returns {xTokens, yTokens, relation} or null when the constraints are
// incompatible with the requested relation/lengths.
export function genConcatPair(rng, opts) {
  const relation = opts.relation;
  const lenX = opts.lenX;
  const lenY = opts.lenY;
  const clsX = opts.classX || null;
  const clsY = opts.classY || null;
  const maxTries = 32;
  const fill = (len, cls) => (len <= 0 ? [] : genSequence(rng, len, cls));
  for (let attempt = 0; attempt < maxTries; attempt++) {
    let xTokens;
    let yTokens;
    if (relation === "equal") {
      if (lenX !== lenY) continue;
      xTokens = genSequence(rng, lenX, clsX);
      yTokens = xTokens.slice();
    } else if (relation === "contained_xy") {
      if (lenX <= lenY) continue;
      yTokens = genSequence(rng, lenY, clsY);
      const free = lenX - lenY;
      const preLen = rng.int(free + 1);
      xTokens = [...fill(preLen, null), ...yTokens, ...fill(free - preLen, null)];
    } else if (relation === "contained_yx") {
      if (lenY <= lenX) continue;
      xTokens = genSequence(rng, lenX, clsX);
      const free = lenY - lenX;
      const preLen = rng.int(free + 1);
      yTokens = [...fill(preLen, null), ...xTokens, ...fill(free - preLen, null)];
    } else if (relation === "overlap_prefix") {
      if (lenX < 2 || lenY < 2) continue;
      const maxPrefix = Math.min(lenX, lenY) - 1;
      const pLen = 1 + rng.int(maxPrefix);
      const prefix = genSequence(rng, pLen, "primitive");
      xTokens = [...prefix, ...fill(lenX - pLen, null)];
      yTokens = [...prefix, ...fill(lenY - pLen, null)];
    } else if (relation === "overlap_suffix") {
      if (lenX < 2 || lenY < 2) continue;
      const maxSuffix = Math.min(lenX, lenY) - 1;
      const sLen = 1 + rng.int(maxSuffix);
      const suffix = genSequence(rng, sLen, "primitive");
      xTokens = [...fill(lenX - sLen, null), ...suffix];
      yTokens = [...fill(lenY - sLen, null), ...suffix];
    } else if (relation === "disjoint") {
      // choose a symbol subset for X with at least one symbol left for Y
      const shuffled = ALPHABET.slice();
      rng.shuffle(shuffled);
      const xAlphabet = shuffled.slice(0, Math.max(1, shuffled.length - 1));
      const yAlphabet = shuffled.slice(Math.max(1, shuffled.length - 1));
      xTokens = genSequence(rng, lenX, clsX, xAlphabet);
      yTokens = genSequence(rng, lenY, clsY, yAlphabet);
    } else {
      throw new Error("unknown CONCAT relation: " + String(relation));
    }
    const actual = relationClass(xTokens, yTokens);
    if (actual === relation) return { xTokens, yTokens, relation };
  }
  return null;
}

// ---------------------------------------------------------------------------
// feature/cell computation (core rows: protocol-exact; extension rows: OOD labels)
// ---------------------------------------------------------------------------
function bandSafe(len) {
  try { return bandOfLength(len); } catch { return "OOD"; }
}

export function extensionFeatures({ task, xTokens, yTokens }) {
  const lenY = (task === TASK.CONCAT || task === TASK.AX1) ? yTokens.length : 0;
    const target = buildTarget({ task, xTokens, yTokens: lenY > 0 ? yTokens : undefined });
  const xClass = task === TASK.AX1 ? (parsePrefixFormula(xTokens) || {}).class : sequenceClass(xTokens).class;
  const yClass = lenY > 0 ? (task === TASK.AX1 ? (parsePrefixFormula(yTokens) || {}).class : sequenceClass(yTokens).class) : null;
  const tags = []; // extension convention: only canonical-style tags; band value may be "OOD"
  if (task === TASK.COPY) tags.push("copy.x");
  if (task === TASK.REPEAT) tags.push("repeat.x_prefix", "repeat.x_suffix");
  if (task === TASK.CONCAT) tags.push("concat.x_first", "concat.x_last", "concat.y");
  if (task === TASK.AX1) tags.push("ax1.x1", "ax1.x2", "ax1.y");
  tags.push("x.length_band:" + bandSafe(xTokens.length));
  if (lenY > 0) tags.push("y.length_band:" + bandSafe(yTokens.length));
  tags.push("content.x:" + xClass);
  if (yClass) tags.push("content.y:" + yClass);
  if (task === TASK.AX1) {
    tags.push(xTokens.length > 1 ? "structure.x_compound" : "structure.x_atomic");
    tags.push(yTokens.length > 1 ? "structure.y_compound" : "structure.y_atomic");
  }
  return {
    len_x: xTokens.length,
    len_y: lenY,
    len_out: target.length - 1,
    band_x: bandSafe(xTokens.length),
    band_y: lenY > 0 ? bandSafe(yTokens.length) : null,
    content_class_x: xClass,
    content_class_y: yClass,
    structure_class: structureClass(task, xTokens, yTokens),
    relation_class: task === TASK.CONCAT ? relationClass(xTokens, yTokens) : null,
    exposures: tags,
  };
}

export function coreCellFor(task, xTokens, yTokens, features) {
  if (task === TASK.COPY || task === TASK.REPEAT) return cellId(task, features.band_x, null);
  if (task === TASK.CONCAT) return cellId(task, features.band_x, features.relation_class);
  if (task === TASK.AX1) {
    const shape = (xTokens.length > 1 ? "c" : "a") + "-" + (yTokens.length > 1 ? "c" : "a");
    return cellId(task, features.band_x, shape);
  }
  throw new Error("unknown task: " + task);
}

export function contentKey(task, xTokens, yTokens) {
  const y = Array.isArray(yTokens) && yTokens.length > 0 ? yTokens.join("") : "";
  return task + "|" + xTokens.join("") + "|" + y;
}

export function extensionBandLabel(len) { return bandSafe(len); }

// ---------------------------------------------------------------------------
// canonical row factory
// ---------------------------------------------------------------------------
// Default provenance: panels/blanking rows are eval material, never training rows.
export function makeRow({
  task,
  xTokens,
  yTokens = null,
  split,
  splitGroup,
  id,
  round = 0,
  strategyId = "EVAL-PANEL",
  cell = null,
  extension = null,
  provenanceExtra = null,
  createdBy = "deterministic-eval-materializer",
  rngStream = null,
}) {
  if (!TASKS.includes(task)) throw new Error("unknown task: " + String(task));
  const twoOperands = task === TASK.CONCAT || task === TASK.AX1;
  if (twoOperands && (!Array.isArray(yTokens) || yTokens.length === 0)) throw new Error(task + " requires non-empty yTokens");
  const observationTokens = buildObservation({ task, xTokens, yTokens: twoOperands ? yTokens : undefined });
  const targetTokens = buildTarget({ task, xTokens, yTokens: twoOperands ? yTokens : undefined });
  const lenY = twoOperands ? yTokens.length : 0;
  const layout = canonicalLayoutObject(task, xTokens.length, lenY);
  let features;
  let rowCell = cell;
  if (extension) {
    features = extensionFeatures({ task, xTokens, yTokens: lenY > 0 ? yTokens : undefined });
    features.row_key = rowKey(task, observationTokens, targetTokens);
    if (!rowCell) rowCell = task + "/" + features.band_x;
  } else {
    const computed = computeFeatures({ task, xTokens, yTokens: twoOperands ? yTokens : undefined });
    features = { ...computed, row_key: rowKey(task, observationTokens, targetTokens) };
    if (!rowCell) rowCell = coreCellFor(task, xTokens, yTokens, computed);
  }
  const row = {
    id,
    protocol: PROTOCOL_ID,
    task,
    split,
    split_group: splitGroup,
    round,
    strategy_id: strategyId,
    cell: rowCell,
    observation: { task_marker: task, tokens: observationTokens, layout },
    teacher: { tokens: targetTokens, eos: true },
    features,
    provenance: {
      generator_version: SYNTH_VERSION,
      content_ids: {
        x: "eval-x:" + id,
        y: lenY > 0 ? "eval-y:" + id : null,
      },
      rng_stream: rngStream,
      created_by: createdBy,
      ...(provenanceExtra || {}),
    },
    hashes: {},
  };
  row.hashes = {
    input_sha256: inputSha256(observationTokens),
    target_sha256: targetSha256(targetTokens),
    row_sha256: rowSha256(row),
  };
  return row;
}

export function sealRow(row) {
  row.hashes = {
    input_sha256: inputSha256(row.observation.tokens),
    target_sha256: targetSha256(row.teacher.tokens),
    row_sha256: rowSha256(row),
  };
  return row;
}
