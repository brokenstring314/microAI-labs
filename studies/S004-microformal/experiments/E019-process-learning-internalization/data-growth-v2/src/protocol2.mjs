// src/protocol2.mjs -- canonical E019-DG-2 protocol helpers.
// Source of truth: ../PROTOCOL-V2.md and ../SCHEMA-V2.md. Owned by Lead; import only.
// The formula/sequence classification algorithms are identical to DG-1 by spec.

export const PROTOCOL_ID = "E019-DG-2";
export const PROTOCOL_VERSION = "2.0.0";

export const PAD = "<pad>";
export const EOS = "<eos>";
export const SEP = "SEP";
export const I_TOKEN = "I";
export const X_TOKEN = "x";
export const Y_TOKEN = "y";

export const TASK = Object.freeze({ COPY: "COPY", REPEAT: "REPEAT", CONCAT: "CONCAT", AX1: "AX1" });
export const TASKS = [TASK.COPY, TASK.REPEAT, TASK.CONCAT, TASK.AX1];
export const ALPHABET = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

export const TEMPLATES = Object.freeze({
  [TASK.COPY]: [X_TOKEN],
  [TASK.REPEAT]: [X_TOKEN, X_TOKEN],
  [TASK.CONCAT]: [X_TOKEN, Y_TOKEN, X_TOKEN],
  [TASK.AX1]: [I_TOKEN, X_TOKEN, I_TOKEN, Y_TOKEN, X_TOKEN],
});
export const TEMPLATE_STRING = Object.freeze({
  [TASK.COPY]: "x", [TASK.REPEAT]: "xx", [TASK.CONCAT]: "xyx", [TASK.AX1]: "IxIyx",
});

export const TOKEN_INVENTORY = {
  special: [PAD, EOS, SEP],
  tasks: [TASK.COPY, TASK.REPEAT, TASK.CONCAT, TASK.AX1],
  template: [X_TOKEN, Y_TOKEN],
  operator: [I_TOKEN],
  content: ALPHABET,
};
export const OBSERVATION_TOKEN_VALUES = new Set([...TOKEN_INVENTORY.special.slice(0, 3), ...TOKEN_INVENTORY.tasks, ...TOKEN_INVENTORY.template, I_TOKEN, ...ALPHABET]);

export const CAPS = Object.freeze({
  maxOperandTokens: 24,
  maxFormulaAtoms: 12,
  maxFormulaNodes: 23,
  maxObservationTokens: 58,
  maxTargetTokens: 80,
  maxObservationByTask: Object.freeze({ COPY: 28, REPEAT: 29, CONCAT: 56, AX1: 58 }),
  maxTargetByTask: Object.freeze({ COPY: 25, REPEAT: 49, CONCAT: 73, AX1: 75 }),
});

export const LENGTH_BANDS = Object.freeze([
  { name: "S", min: 1, max: 5 }, { name: "M", min: 6, max: 10 },
  { name: "L", min: 11, max: 16 }, { name: "XL", min: 17, max: 24 },
]);

export function bandOfLength(len) {
  for (const band of LENGTH_BANDS) if (len >= band.min && len <= band.max) return band.name;
  throw new Error("length out of bands: " + len);
}
export function bandRange(bandName) {
  const band = LENGTH_BANDS.find((b) => b.name === bandName);
  if (!band) throw new Error("unknown band: " + bandName);
  return { min: band.min, max: band.max };
}
export function taskUsesY(task) { return task === TASK.CONCAT || task === TASK.AX1; }

export function buildObservation({ task, xTokens, yTokens }) {
  if (!TASKS.includes(task)) throw new Error("unknown task: " + task);
  if (!Array.isArray(xTokens) || xTokens.length === 0) throw new Error("xTokens must be non-empty");
  const obs = [task, ...TEMPLATES[task], SEP, X_TOKEN, ...xTokens];
  if (taskUsesY(task)) {
    if (!Array.isArray(yTokens) || yTokens.length === 0) throw new Error("yTokens required for " + task);
    obs.push(SEP, Y_TOKEN, ...yTokens);
  }
  return obs;
}

export function buildTarget({ task, xTokens, yTokens }) {
  if (task === TASK.COPY) return [...xTokens, EOS];
  if (task === TASK.REPEAT) return [...xTokens, ...xTokens, EOS];
  if (task === TASK.CONCAT) return [...xTokens, ...yTokens, ...xTokens, EOS];
  if (task === TASK.AX1) return [I_TOKEN, ...xTokens, I_TOKEN, ...yTokens, ...xTokens, EOS];
  throw new Error("unknown task: " + task);
}

export function observationLayout(task, lenX, lenY) {
  if (task === TASK.COPY) return { xStart: 4, xLen: lenX, yStart: null, yLen: null };
  if (task === TASK.REPEAT) return { xStart: 5, xLen: lenX, yStart: null, yLen: null };
  if (task === TASK.CONCAT) return { xStart: 6, xLen: lenX, yStart: 8 + lenX, yLen: lenY };
  if (task === TASK.AX1) return { xStart: 8, xLen: lenX, yStart: 8 + lenX + 2, yLen: lenY };
  throw new Error("unknown task: " + task);
}

export function canonicalLayoutObject(task, lenX, lenY) {
  if (task === TASK.COPY) return { x_start: 4, x_len: lenX, y_start: null, y_len: null };
  if (task === TASK.REPEAT) return { x_start: 5, x_len: lenX, y_start: null, y_len: null };
  if (task === TASK.CONCAT) return { x_start: 6, x_len: lenX, y_start: 8 + lenX, y_len: lenY };
  if (task === TASK.AX1) return { x_start: 8, x_len: lenX, y_start: 8 + lenX + 2, y_len: lenY };
  throw new Error("unknown task: " + task);
}

export function parseFormula(tokens) {
  let pos = 0;
  function parseNode() {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];
    if (ALPHABET.includes(tok)) { pos += 1; return { nodeCount: 1, depth: 1 }; }
    if (tok === I_TOKEN) {
      pos += 1;
      const left = parseNode();
      if (!left) return null;
      const right = parseNode();
      if (!right) return null;
      return {
        nodeCount: 1 + left.nodeCount + right.nodeCount,
        depth: 1 + Math.max(left.depth, right.depth),
        leftNodes: left.nodeCount, rightNodes: right.nodeCount,
      };
    }
    return null;
  }
  const root = parseNode();
  if (!root || pos !== tokens.length) return null;
  return root;
}

export function isWellFormedFormula(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  if (tokens.length > CAPS.maxOperandTokens || tokens.length > 2 * CAPS.maxFormulaAtoms - 1) return false;
  return parseFormula(tokens) !== null;
}

export function formulaClass(tokens) {
  const m = parseFormula(tokens);
  if (!m) throw new Error("malformed formula");
  if (m.nodeCount === 1) return "atom";
  let pos = 0;
  function info() {
    const tok = tokens[pos];
    if (ALPHABET.includes(tok)) {
      pos += 1;
      return { nodes: 1, depth: 1, atom: true, spineRight: false, spineLeft: false, balanced: true };
    }
    pos += 1;
    const left = info();
    const right = info();
    if (left === null || right === null) throw new Error("malformed formula");
    const spineRight = Boolean(left.atom) && (Boolean(right.atom) || right.spineRight);
    const spineLeft = Boolean(right.atom) && (Boolean(left.atom) || left.spineLeft);
    const balanced = Boolean(left.balanced) && Boolean(right.balanced) && Math.abs(left.nodes - right.nodes) <= 1;
    return {
      nodes: 1 + left.nodes + right.nodes,
      depth: 1 + Math.max(left.depth, right.depth),
      atom: false, spineRight, spineLeft, balanced,
    };
  }
  const root = info();
  if (root.spineRight) return "chain_right";
  if (root.spineLeft) return "chain_left";
  if (root.balanced) return "balanced";
  return "mixed";
}

export function formulaMetrics(tokens) {
  const m = parseFormula(tokens);
  if (!m) throw new Error("malformed formula");
  return { nodeCount: m.nodeCount, depth: m.depth, class: formulaClass(tokens), tokenLength: tokens.length, band: bandOfLength(tokens.length) };
}

export function sequenceClass(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) throw new Error("sequence operand must be non-empty");
  const len = tokens.length;
  if (len === 1) return { class: "uniform", period: 1 };
  if (tokens.every((t) => t === tokens[0])) return { class: "uniform", period: 1 };
  let period = null;
  for (let p = 2; p <= Math.floor(len / 2); p++) {
    let ok = true;
    for (let i = p; i < len; i++) if (tokens[i] !== tokens[i - p]) { ok = false; break; }
    if (ok) { period = p; break; }
  }
  if (period !== null) return { class: "periodic", period };
  const counts = new Map();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
  return { class: [...counts.values()].some((c) => c >= 2) ? "repeated" : "primitive", period: null };
}

export function relationClass(xTokens, yTokens) {
  const x = xTokens.join("");
  const y = yTokens.join("");
  if (x === y) return "equal";
  if (x.length > y.length && x.includes(y)) return "contained_xy";
  if (y.length > x.length && y.includes(x)) return "contained_yx";
  let prefix = 0; let suffix = 0;
  while (prefix < Math.min(x.length, y.length) && x[prefix] === y[prefix]) prefix += 1;
  while (suffix < Math.min(x.length, y.length) && x[x.length - 1 - suffix] === y[y.length - 1 - suffix]) suffix += 1;
  if (prefix > 0) return "overlap_prefix";
  if (suffix > 0) return "overlap_suffix";
  const xs = new Set(xTokens);
  return yTokens.some((t) => xs.has(t)) ? "mixed_overlap" : "disjoint";
}

export function structureClass(task, xTokens, yTokens) {
  if (task === TASK.COPY || task === TASK.REPEAT) return "-";
  const xShape = xTokens.length >= 2 ? "x_compound" : "x_atomic";
  const yShape = yTokens.length >= 2 ? "y_compound" : "y_atomic";
  return xShape + "|" + yShape;
}

export function kindOf(task, tokens) {
  if (task === TASK.AX1) return isWellFormedFormula(tokens) ? "formula" : null;
  if (tokens.includes(I_TOKEN) && parseFormula(tokens) !== null) return "formula";
  return "sequence";
}

export function xStructureOf(kind, tokens) {
  if (kind !== "formula") return null;
  if (tokens.length === 1) return "atom";
  if (tokens.length === 3) return "single";
  const cls = formulaClass(tokens);
  if (cls === "chain_left") return "left";
  if (cls === "chain_right") return "right";
  if (cls === "balanced") return "balanced";
  if (cls === "mixed") return "mixed";
  throw new Error("unexpected formula class " + cls);
}

export function contentClassOf(kind, tokens) {
  return kind === "formula" ? formulaClass(tokens) : sequenceClass(tokens).class;
}

export function exposureTagsFor({ task, xTokens, yTokens }) {
  const xKind = kindOf(task, xTokens);
  const yKind = taskUsesY(task) ? kindOf(task, yTokens) : null;
  const tags = [];
  if (task === TASK.COPY) tags.push("copy.x");
  if (task === TASK.REPEAT) tags.push("repeat.x_prefix", "repeat.x_suffix");
  if (task === TASK.CONCAT) tags.push("concat.x_first", "concat.x_last", "concat.y");
  if (task === TASK.AX1) {
    tags.push("ax1.x1", "ax1.x2", "ax1.y");
    if (xTokens[0] === I_TOKEN) tags.push("ax1.route.copy_I_possible");
    else tags.push("ax1.route.generate_I_required");
  }
  tags.push("x.length_band:" + bandOfLength(xTokens.length));
  if (taskUsesY(task)) tags.push("y.length_band:" + bandOfLength(yTokens.length));
  tags.push("content.x:" + contentClassOf(xKind, xTokens));
  if (taskUsesY(task)) tags.push("content.y:" + contentClassOf(yKind, yTokens));
  if (task === TASK.AX1) {
    tags.push(xTokens.length > 1 ? "structure.x_compound" : "structure.x_atomic");
    tags.push(yTokens.length > 1 ? "structure.y_compound" : "structure.y_atomic");
  }
  tags.push("template:" + TEMPLATE_STRING[task]);
  tags.push("x.kind:" + xKind);
  if (taskUsesY(task)) tags.push("y.kind:" + yKind);
  if (xKind === "formula") tags.push("x.structure:" + xStructureOf("formula", xTokens));
  if (taskUsesY(task) && yKind === "formula") tags.push("y.structure:" + xStructureOf("formula", yTokens));
  return tags;
}

export function computeFeatures({ task, xTokens, yTokens }) {
  const lenX = xTokens.length;
  const lenY = taskUsesY(task) ? yTokens.length : 0;
  const target = buildTarget({ task, xTokens, yTokens });
  const xKind = kindOf(task, xTokens);
  const yKind = taskUsesY(task) ? kindOf(task, yTokens) : null;
  return {
    len_x: lenX, len_y: lenY, len_out: target.length - 1,
    band_x: bandOfLength(lenX),
    band_y: taskUsesY(task) ? bandOfLength(lenY) : null,
    x_kind: xKind, y_kind: yKind,
    x_structure: xStructureOf(xKind, xTokens),
    y_structure: taskUsesY(task) ? xStructureOf(yKind, yTokens) : null,
    content_class_x: contentClassOf(xKind, xTokens),
    content_class_y: taskUsesY(task) ? contentClassOf(yKind, yTokens) : null,
    structure_class: structureClass(task, xTokens, yTokens),
    relation_class: task === TASK.CONCAT ? relationClass(xTokens, yTokens) : null,
    template: TEMPLATE_STRING[task],
    exposures: exposureTagsFor({ task, xTokens, yTokens }),
  };
}

export const CONCAT_RELATIONS = ["equal", "contained_xy", "contained_yx", "overlap_prefix", "overlap_suffix", "disjoint"];
export const AX1_STRUCTURES = Object.freeze({
  S: ["atom", "single", "left", "right"],
  M: ["left", "right", "balanced", "mixed"],
  L: ["left", "right", "balanced", "mixed"],
  XL: ["left", "right", "mixed"],
});
export const STRUCTURE_FAMILIES = ["atom", "single", "left", "right", "balanced", "mixed"];

export function cellIdOf(task, band, extra) {
  if (task === TASK.COPY || task === TASK.REPEAT) return task + "/" + band;
  return task + "/" + band + "/" + extra;
}
export function allCells2() {
  const cells = [];
  for (const band of LENGTH_BANDS) {
    cells.push({ cell: cellIdOf(TASK.COPY, band.name, null), task: TASK.COPY, band: band.name, relation: null, structure: null });
    cells.push({ cell: cellIdOf(TASK.REPEAT, band.name, null), task: TASK.REPEAT, band: band.name, relation: null, structure: null });
    for (const rel of CONCAT_RELATIONS) cells.push({ cell: cellIdOf(TASK.CONCAT, band.name, rel), task: TASK.CONCAT, band: band.name, relation: rel, structure: null });
    for (const st of AX1_STRUCTURES[band.name]) cells.push({ cell: cellIdOf(TASK.AX1, band.name, st), task: TASK.AX1, band: band.name, relation: null, structure: st });
  }
  return cells;
}
export function parseCellId(cellIdString) {
  const found = allCells2().find((c) => c.cell === cellIdString);
  if (!found) throw new Error("unknown cell: " + cellIdString);
  return found;
}
