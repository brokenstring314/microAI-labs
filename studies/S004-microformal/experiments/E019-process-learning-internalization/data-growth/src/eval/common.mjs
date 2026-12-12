// src/eval/common.mjs -- shared parsing and metric helpers for the E019 eval facility.
// Eval-engineer module (src/eval only). Imports only Node stdlib + Lead-owned
// src/protocol.mjs, src/rng.mjs, src/util.mjs (read-only).
//
// The parsers here are deliberately tolerant: they validate the E019-DG-1 layout
// and operand syntax so baselines/blanking can run on core rows AND on
// extension-protocol diagnostic rows (e.g. DGX-LEN-OOD operands longer than the
// core 24-token cap). Core-cap violations are reported as warnings, not hard
// parse failures; the independent verifier (src/verify) is the authority for
// core-pool acceptance.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TASKS, EOS, PAD, SEP, X_TOKEN, Y_TOKEN, I_TOKEN, ALPHABET, TEMPLATE_TOKENS,
  TASK, buildTarget, bandOfLength,
} from "../protocol.mjs";
import { canonicalJson, readJson, sha256Hex } from "../util.mjs";

export const EVAL_VERSION = "eval-1.0.0";
export const EVAL_MODULE_PATHS = {
  baselines: "src/eval/baselines.mjs",
  panels: "src/eval/panels.mjs",
  blanking: "src/eval/blanking.mjs",
  common: "src/eval/common.mjs",
};

// Absolute data-growth/ project root, independent of the caller's cwd.
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const AX1_OPERAND_TOKENS = [...ALPHABET, I_TOKEN];
export const SEQUENCE_OPERAND_TOKENS = ALPHABET;

export function sha256Canonical(value) {
  return sha256Hex(canonicalJson(value));
}

function tokensOf(container) {
  if (Array.isArray(container)) return container;
  if (container && Array.isArray(container.tokens)) return container.tokens;
  return null;
}

export function observationTokensOf(row) {
  return tokensOf(row ? row.observation : null);
}

export function teacherTokensOf(row) {
  return tokensOf(row ? row.teacher : null);
}

export function targetTokensOf(row) {
  const teacher = teacherTokensOf(row);
  if (teacher) return teacher;
  if (row && Array.isArray(row.target)) return row.target;
  return null;
}

// Arbitrary-length prefix-formula parse (no 24-token/12-node caps).
// Returns {nodeCount, depth, class} or null when malformed.
export function parsePrefixFormula(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return null;
  let pos = 0;
  let nodeCount = 0;
  function parseNode() {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];
    if (ALPHABET.includes(tok)) {
      pos += 1;
      nodeCount += 1;
      return { nodes: 1, depth: 1, spine: "atom" };
    }
    if (tok === I_TOKEN) {
      pos += 1;
      const left = parseNode();
      if (!left) return null;
      const right = parseNode();
      if (!right) return null;
      nodeCount += 1;
      let spine = "mixed";
      if (left.spine === "atom" && (right.spine === "chain_right" || right.spine === "atom")) spine = "chain_right";
      else if (left.spine === "chain_left" && right.spine === "atom") spine = "chain_left";
      const balanced = Math.abs(left.nodes - right.nodes) <= 1 && left.depth <= 12 && right.depth <= 12;
      return { nodes: 1 + left.nodes + right.nodes, depth: 1 + Math.max(left.depth, right.depth), spine, balanced };
    }
    return null;
  }
  const root = parseNode();
  if (!root || pos !== tokens.length) return null;
  let cls;
  if (root.nodes === 1) cls = "atom";
  else if (root.spine === "chain_right") cls = "chain_right";
  else if (root.spine === "chain_left") cls = "chain_left";
  else if (root.balanced) cls = "balanced";
  else cls = "mixed";
  return { nodeCount: root.nodes, depth: root.depth, class: cls };
}

// Parse one E019-DG-1 row observation into task + operands + layout + the
// symbolic (host) target. Structural issues are collected, not thrown.
//   return {ok, issues, warnings, task, observationTokens, xTokens, yTokens,
//           xStart, yStart, targetTokens, contentLen, lenX, lenY}
export function parseRowObservation(row) {
  const obs = observationTokensOf(row);
  const issues = [];
  const warnings = [];
  if (!obs || obs.length === 0) {
    return { ok: false, issues: ["missing observation.tokens"], warnings, task: row && row.task ? row.task : null, observationTokens: [], xTokens: [], yTokens: [], xStart: null, yStart: null, targetTokens: null, contentLen: null, lenX: 0, lenY: 0 };
  }
  const task = row && row.task ? row.task : obs[0];
  const result = {
    ok: false, issues, warnings, task,
    observationTokens: obs, xTokens: [], yTokens: [], xStart: null, yStart: null,
    targetTokens: null, contentLen: null, lenX: 0, lenY: 0,
  };
  if (!TASKS.includes(task)) {
    issues.push("unknown task: " + String(task));
    return result;
  }
  if (obs[0] !== task) issues.push("task marker mismatch: row.task=" + task + " observation[0]=" + String(obs[0]));

  if (task === TASK.COPY || task === TASK.REPEAT) {
    if (obs.length < 4) { issues.push("single-operand layout too short"); return result; }
    if (obs[1] !== SEP) issues.push("observation[1] must be SEP");
    if (obs[2] !== X_TOKEN) issues.push("observation[2] must be region label x");
    const xTokens = obs.slice(3);
    result.xTokens = xTokens;
    result.xStart = 3;
    result.lenX = xTokens.length;
    if (xTokens.length === 0) issues.push("empty X operand");
    if (!xTokens.every((t) => SEQUENCE_OPERAND_TOKENS.includes(t))) issues.push("X operand contains non-content token");
    if (xTokens.length > 24) warnings.push("X operand exceeds core operand cap (extension profile)");
  } else if (task === TASK.CONCAT) {
    if (obs.length < 7) { issues.push("two-operand layout too short"); return result; }
    if (obs[1] !== SEP) issues.push("observation[1] must be SEP");
    if (obs[2] !== X_TOKEN) issues.push("observation[2] must be region label x");
    const sep = obs.indexOf(SEP, 3);
    if (sep < 0) { issues.push("missing second SEP"); return result; }
    if (obs[sep + 1] !== Y_TOKEN) issues.push("region label y missing after second SEP");
    const xTokens = obs.slice(3, sep);
    const yStart = sep + 2;
    const yTokens = obs.slice(yStart);
    result.xTokens = xTokens;
    result.yTokens = yTokens;
    result.xStart = 3;
    result.yStart = yStart;
    result.lenX = xTokens.length;
    result.lenY = yTokens.length;
    if (xTokens.length === 0) issues.push("empty X operand");
    if (yTokens.length === 0) issues.push("empty Y operand");
    if (!xTokens.concat(yTokens).every((t) => SEQUENCE_OPERAND_TOKENS.includes(t))) issues.push("operand contains non-content token");
    if (xTokens.length > 24 || yTokens.length > 24) warnings.push("operand exceeds core operand cap (extension profile)");
  } else if (task === TASK.AX1) {
    if (obs.length < 12) { issues.push("AX1 layout too short"); return result; }
    for (let i = 0; i < TEMPLATE_TOKENS.length; i++) {
      if (obs[1 + i] !== TEMPLATE_TOKENS[i]) issues.push("AX1 template token mismatch at index " + (1 + i));
    }
    if (obs[6] !== SEP) issues.push("AX1 observation[6] must be SEP");
    if (obs[7] !== X_TOKEN) issues.push("AX1 observation[7] must be region label x");
    const sep = obs.indexOf(SEP, 8);
    if (sep < 0) { issues.push("AX1 missing SEP before Y"); return result; }
    if (obs[sep + 1] !== Y_TOKEN) issues.push("AX1 region label y missing after SEP");
    const xTokens = obs.slice(8, sep);
    const yStart = sep + 2;
    const yTokens = obs.slice(yStart);
    result.xTokens = xTokens;
    result.yTokens = yTokens;
    result.xStart = 8;
    result.yStart = yStart;
    result.lenX = xTokens.length;
    result.lenY = yTokens.length;
    const xf = parsePrefixFormula(xTokens);
    const yf = parsePrefixFormula(yTokens);
    if (xf === null) issues.push("X operand is not a well-formed prefix formula");
    if (yf === null) issues.push("Y operand is not a well-formed prefix formula");
    if (xTokens.length > 24 || yTokens.length > 24) warnings.push("formula exceeds core operand cap (extension profile)");
    result.xFormula = xf;
    result.yFormula = yf;
  }
  if (issues.length === 0) {
    result.ok = true;
    try {
      result.targetTokens = buildTarget({ task, xTokens: result.xTokens, yTokens: task === TASK.COPY || task === TASK.REPEAT ? undefined : result.yTokens });
      result.contentLen = result.targetTokens.length - 1;
    } catch (err) {
      result.issues.push("cannot build symbolic target: " + String(err && err.message ? err.message : err));
      result.ok = false;
    }
  }
  return result;
}

// Canonical content key of an operand: sequences as-is; formulas are the
// symbol-preserving canonical prefix string (single-char tokens -> concatenation).
export function contentKeyOfTokens(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return null;
  return tokens.join("");
}

export function roleContentKey(parsed, role) {
  if (role === "x") return contentKeyOfTokens(parsed.xTokens);
  if (role === "y") return contentKeyOfTokens(parsed.yTokens);
  return null;
}

// Cell id for metric aggregation. Prefers row.cell; otherwise derives from
// features and finally from parsed operand lengths. Extension/OOD lengths (>24)
// map to "<task>/OOD".
export function rowCellId(row, parsed) {
  if (row && typeof row.cell === "string" && row.cell.length > 0) return row.cell;
  if (!parsed || !parsed.task) return "unknown";
  const features = (row && row.features) || {};
  const bandSafe = (len) => {
    try { return bandOfLength(len); } catch { return "OOD"; }
  };
  const task = parsed.task;
  if (task === TASK.COPY || task === TASK.REPEAT) {
    return task + "/" + (features.band_x || bandSafe(parsed.lenX));
  }
  if (task === TASK.CONCAT) {
    return task + "/" + (features.band_x || bandSafe(parsed.lenX)) + "/" + (features.relation_class || "unknown");
  }
  if (task === TASK.AX1) {
    let shape = null;
    if (typeof features.structure_class === "string" && features.structure_class.includes("|")) {
      const parts = features.structure_class.split("|");
      shape = (parts[0] === "x_atomic" ? "a" : "c") + "-" + (parts[1] === "y_atomic" ? "a" : "c");
    } else {
      shape = (parsed.lenX > 1 ? "c" : "a") + "-" + (parsed.lenY > 1 ? "c" : "a");
    }
    return task + "/" + (features.band_x || bandSafe(parsed.lenX)) + "/" + shape;
  }
  return task;
}

// Per-row metrics of one predicted token sequence against the teacher target.
// Pinned metric names (BUILD_CONTRACT section 2.6):
//   exact          : 1 iff the full sequence (incl exactly one trailing <eos>) matches.
//   token_accuracy : aligned token accuracy over max(|prediction|, |target|); target
//                    includes <eos>; extra emitted tokens are penalised by the
//                    symmetric denominator.
//   length_rate    : 1 iff predicted full length (incl <eos>) equals target length.
export function rowMetrics(predictedTokens, expectedTokens) {
  const predicted = Array.isArray(predictedTokens) ? predictedTokens : [];
  const expected = Array.isArray(expectedTokens) ? expectedTokens : [];
  const exact = predicted.length === expected.length && predicted.every((t, i) => t === expected[i]) ? 1 : 0;
  const denom = Math.max(predicted.length, expected.length);
  let matches = 0;
  for (let i = 0; i < Math.min(predicted.length, expected.length); i++) if (predicted[i] === expected[i]) matches += 1;
  const tokenAccuracy = denom === 0 ? 1 : matches / denom;
  const lengthRate = predicted.length === expected.length ? 1 : 0;
  return { exact, token_accuracy: tokenAccuracy, length_rate: lengthRate, pred_len: predicted.length, expected_len: expected.length };
}

export function round6(value) {
  return Math.round(value * 1e6) / 1e6;
}

// Recompute exposure tags for a row; uses row.features.exposures when present.
export function exposuresOf(row, parsed) {
  if (row && row.features && Array.isArray(row.features.exposures) && row.features.exposures.length > 0) {
    return row.features.exposures;
  }
  const p = parsed || parseRowObservation(row);
  if (!p.ok || p.task === null) return [];
  try {
    return exposureTagsForRow(p);
  } catch {
    return [];
  }
}

export function exposureTagsForRow(parsed) {
  // Local re-derivation to keep eval independent of optional feature fields.
  const tags = [];
  const task = parsed.task;
  if (task === TASK.COPY) tags.push("copy.x");
  if (task === TASK.REPEAT) tags.push("repeat.x_prefix", "repeat.x_suffix");
  if (task === TASK.CONCAT) tags.push("concat.x_first", "concat.x_last", "concat.y");
  if (task === TASK.AX1) {
    tags.push("ax1.x1", "ax1.x2", "ax1.y");
    if (parsed.xTokens[0] === I_TOKEN) tags.push("ax1.route.copy_I_possible");
    else tags.push("ax1.route.generate_I_required");
  }
  try { tags.push("x.length_band:" + bandOfLength(parsed.lenX)); } catch { /* extension lengths */ }
  if (parsed.yTokens.length > 0) {
    try { tags.push("y.length_band:" + bandOfLength(parsed.lenY)); } catch { /* extension lengths */ }
  }
  const xf = task === TASK.AX1 ? parsePrefixFormula(parsed.xTokens) : null;
  const yf = task === TASK.AX1 ? parsePrefixFormula(parsed.yTokens) : null;
  if (task === TASK.AX1) {
    tags.push("content.x:" + (xf ? xf.class : "unknown"));
    tags.push("content.y:" + (yf ? yf.class : "unknown"));
    tags.push(parsed.lenX > 1 ? "structure.x_compound" : "structure.x_atomic");
    tags.push(parsed.lenY > 1 ? "structure.y_compound" : "structure.y_atomic");
  }
  return tags;
}

export function canonicalRowKeyOf(row, parsed) {
  const p = parsed || parseRowObservation(row);
  const target = targetTokensOf(row) || p.targetTokens || [];
  return p.task + "" + p.observationTokens.join("") + "" + target.join("");
}

export function isEosTerminated(tokens) {
  return Array.isArray(tokens) && tokens.length > 0 && tokens[tokens.length - 1] === EOS;
}

export const RESERVED_TARGET_TOKENS = { EOS, PAD };

// ---------------------------------------------------------------------------
// project config loaders (read-only; config/** is Lead-owned)
// ---------------------------------------------------------------------------
export function loadGrowthConfig() {
  return readJson(path.join(PROJECT_ROOT, "config", "growth.config.json"));
}

export function blankingConfigDir() {
  return path.join(PROJECT_ROOT, "config", "blanking");
}

export function loadBlankingConfigById(configId) {
  const candidate = path.join(blankingConfigDir(), configId + ".json");
  if (fs.existsSync(candidate)) return readJson(candidate);
  return null;
}

export function listRegisteredBlankingConfigs() {
  const dir = blankingConfigDir();
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith(".json")) continue;
    const parsed = readJson(path.join(dir, name));
    if (parsed && typeof parsed === "object") out.push(parsed);
  }
  return out;
}

