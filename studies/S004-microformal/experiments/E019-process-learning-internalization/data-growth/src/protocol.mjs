// src/protocol.mjs -- canonical E019-DG-1 protocol helpers.
// Source of truth: ../PROTOCOL.md and ../SCHEMA.md. Owned by Lead; import only.

export const PROTOCOL_ID = "E019-DG-1";
export const PROTOCOL_VERSION = "1.0.0";

export const PAD = "<pad>";
export const EOS = "<eos>";
export const SEP = "SEP";
export const I_TOKEN = "I";
export const X_TOKEN = "x";
export const Y_TOKEN = "y";

export const TASK = Object.freeze({
  COPY: "COPY",
  REPEAT: "REPEAT",
  CONCAT: "CONCAT",
  AX1: "AX1",
});
export const TASKS = [TASK.COPY, TASK.REPEAT, TASK.CONCAT, TASK.AX1];

export const ALPHABET = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

export const TOKEN_INVENTORY = {
  special: [PAD, EOS, SEP],
  tasks: [TASK.COPY, TASK.REPEAT, TASK.CONCAT, TASK.AX1],
  template: [X_TOKEN, Y_TOKEN],
  operator: [I_TOKEN],
  content: ALPHABET,
};

export const TEMPLATE_TOKENS = [I_TOKEN, X_TOKEN, I_TOKEN, Y_TOKEN, X_TOKEN];

export const CAPS = Object.freeze({
  maxOperandTokens: 24,
  maxFormulaAtoms: 12,
  maxFormulaNodes: 23, // total nodes = token length = 2*atoms-1; implied by maxFormulaAtoms
  maxObservationTokens: 58,
  maxTargetTokens: 80,
});

export const LENGTH_BANDS = Object.freeze([
  { name: "S", min: 1, max: 5 },
  { name: "M", min: 6, max: 10 },
  { name: "L", min: 11, max: 16 },
  { name: "XL", min: 17, max: 24 },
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

export function taskUsesY(task) {
  return task === TASK.CONCAT || task === TASK.AX1;
}

export function buildObservation({ task, xTokens, yTokens }) {
  if (!TASKS.includes(task)) throw new Error("unknown task: " + task);
  if (!Array.isArray(xTokens) || xTokens.length === 0) throw new Error("xTokens must be non-empty");
  const obs = [];
  obs.push(task);
  if (task === TASK.AX1) {
    for (const t of TEMPLATE_TOKENS) obs.push(t);
    obs.push(SEP, X_TOKEN, ...xTokens, SEP, Y_TOKEN, ...(yTokens || []));
    return obs;
  }
  if (task === TASK.CONCAT) {
    if (!Array.isArray(yTokens) || yTokens.length === 0) throw new Error("yTokens required for CONCAT");
    obs.push(SEP, X_TOKEN, ...xTokens, SEP, Y_TOKEN, ...yTokens);
    return obs;
  }
  obs.push(SEP, X_TOKEN, ...xTokens);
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
  if (task === TASK.COPY || task === TASK.REPEAT) {
    return { taskMarkerIndex: 0, sepIndex: 1, regionIndex: 2, xStart: 3, xLen: lenX, yStart: null, yLen: null };
  }
  if (task === TASK.CONCAT) {
    return { taskMarkerIndex: 0, sepIndex: 1, regionIndex: 2, xStart: 3, xLen: lenX, yStart: 3 + lenX + 2, yLen: lenY };
  }
  if (task === TASK.AX1) {
    return { taskMarkerIndex: 0, templateStart: 1, sepIndex: 6, regionIndex: 7, xStart: 8, xLen: lenX, yStart: 8 + lenX + 2, yLen: lenY };
  }
  throw new Error("unknown task: " + task);
}

// Canonical row-level layout object (snake_case) used inside observation.layout.
// y_* are null for COPY/REPEAT. The independent verifier compares this exactly.
export function canonicalLayoutObject(task, lenX, lenY) {
  if (task === TASK.COPY || task === TASK.REPEAT) {
    return { x_start: 3, x_len: lenX, y_start: null, y_len: null };
  }
  if (task === TASK.CONCAT) {
    return { x_start: 3, x_len: lenX, y_start: 3 + lenX + 2, y_len: lenY };
  }
  if (task === TASK.AX1) {
    return { x_start: 8, x_len: lenX, y_start: 8 + lenX + 2, y_len: lenY };
  }
  throw new Error("unknown task: " + task);
}

export function isSequenceOperand(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  if (tokens.length > CAPS.maxOperandTokens) return false;
  return tokens.every((t) => typeof t === "string" && ALPHABET.includes(t));
}

// Prefix formula parser: returns null when malformed, else metrics object.
export function parseFormula(tokens) {
  let pos = 0;
  function parseNode() {
    if (pos >= tokens.length) return null;
    const tok = tokens[pos];
    if (ALPHABET.includes(tok)) {
      pos += 1;
      return { nodeCount: 1, depth: 1 };
    }
    if (tok === I_TOKEN) {
      pos += 1;
      const left = parseNode();
      if (!left) return null;
      const right = parseNode();
      if (!right) return null;
      return {
        nodeCount: 1 + left.nodeCount + right.nodeCount,
        depth: 1 + Math.max(left.depth, right.depth),
        leftNodes: left.nodeCount,
        rightNodes: right.nodeCount,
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
  // Canonical bottom-up flag classification (SCHEMA.md section 1.2):
  //   spineRight(node) = I node, left child atom, right child atom or spineRight
  //   spineLeft(node)  = I node, right child atom, left child atom or spineLeft
  //   balanced(node)   = every I node has |nodeCount(left)-nodeCount(right)| <= 1
  // Precedence: chain_right, then chain_left, then balanced, else mixed.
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
      atom: false,
      spineRight,
      spineLeft,
      balanced,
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
  return {
    nodeCount: m.nodeCount,
    depth: m.depth,
    class: formulaClass(tokens),
    tokenLength: tokens.length,
    band: bandOfLength(tokens.length),
  };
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
  const hasRepeat = [...counts.values()].some((c) => c >= 2);
  return { class: hasRepeat ? "repeated" : "primitive", period: null };
}

export function relationClass(xTokens, yTokens) {
  const x = xTokens.join("");
  const y = yTokens.join("");
  if (x === y) return "equal";
  if (x.length > y.length && x.includes(y)) return "contained_xy";
  if (y.length > x.length && y.includes(x)) return "contained_yx";
  let prefix = 0;
  let suffix = 0;
  while (prefix < Math.min(x.length, y.length) && x[prefix] === y[prefix]) prefix += 1;
  while (suffix < Math.min(x.length, y.length) && x[x.length - 1 - suffix] === y[y.length - 1 - suffix]) suffix += 1;
  if (prefix > 0) return "overlap_prefix";
  if (suffix > 0) return "overlap_suffix";
  const xs = new Set(xTokens);
  const shared = yTokens.some((t) => xs.has(t));
  return shared ? "mixed_overlap" : "disjoint";
}

export function structureClass(task, xTokens, yTokens) {
  if (task === TASK.COPY || task === TASK.REPEAT) return "-";
  const xShape = xTokens.length >= 2 ? "x_compound" : "x_atomic";
  const yShape = yTokens.length >= 2 ? "y_compound" : "y_atomic";
  return xShape + "|" + yShape;
}

export function contentClassOf(task, tokens) {
  if (task === TASK.AX1) return formulaClass(tokens);
  return sequenceClass(tokens).class;
}

export function exposureTagsFor({ task, xTokens, yTokens }) {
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
  const xContent = contentClassOf(task, xTokens);
  tags.push("content.x:" + xContent);
  if (taskUsesY(task)) tags.push("content.y:" + contentClassOf(task, yTokens));
  if (task === TASK.AX1) {
    tags.push(xTokens.length > 1 ? "structure.x_compound" : "structure.x_atomic");
    tags.push(yTokens.length > 1 ? "structure.y_compound" : "structure.y_atomic");
  }
  return tags;
}

export function computeFeatures({ task, xTokens, yTokens }) {
  const lenX = xTokens.length;
  const lenY = taskUsesY(task) ? yTokens.length : 0;
  const target = buildTarget({ task, xTokens, yTokens });
  const xContent = contentClassOf(task, xTokens);
  const yContent = taskUsesY(task) ? contentClassOf(task, yTokens) : null;
  return {
    len_x: lenX,
    len_y: lenY,
    len_out: target.length - 1,
    band_x: bandOfLength(lenX),
    band_y: taskUsesY(task) ? bandOfLength(lenY) : null,
    content_class_x: xContent,
    content_class_y: yContent,
    structure_class: structureClass(task, xTokens, yTokens),
    relation_class: task === TASK.CONCAT ? relationClass(xTokens, yTokens) : null,
    exposures: exposureTagsFor({ task, xTokens, yTokens }),
  };
}

export function cellId(task, band, extra) {
  if (task === TASK.COPY || task === TASK.REPEAT) return task + "/" + band;
  if (task === TASK.CONCAT) return task + "/" + band + "/" + extra;
  if (task === TASK.AX1) return task + "/" + band + "/" + extra;
  throw new Error("unknown task: " + task);
}

export const CONCAT_RELATIONS = ["equal", "contained_xy", "contained_yx", "overlap_prefix", "overlap_suffix", "disjoint"];
export const AX1_SHAPES = ["a-a", "a-c", "c-a", "c-c"];

export function allCells() {
  const cells = [];
  for (const band of LENGTH_BANDS) {
    cells.push({ cell: cellId(TASK.COPY, band.name, null), task: TASK.COPY, band: band.name, relation: null, shape: null });
    cells.push({ cell: cellId(TASK.REPEAT, band.name, null), task: TASK.REPEAT, band: band.name, relation: null, shape: null });
    for (const rel of CONCAT_RELATIONS) {
      cells.push({ cell: cellId(TASK.CONCAT, band.name, rel), task: TASK.CONCAT, band: band.name, relation: rel, shape: null });
    }
    for (const shape of AX1_SHAPES) {
      // atomic X only exists at formula length 1 -> band S
      if (shape.startsWith("a") && band.name !== "S") continue;
      cells.push({ cell: cellId(TASK.AX1, band.name, shape), task: TASK.AX1, band: band.name, relation: null, shape });
    }
  }
  return cells;
}

export function parseCellId(cellIdString) {
  const found = allCells().find((c) => c.cell === cellIdString);
  if (!found) throw new Error("unknown cell: " + cellIdString);
  return found;
}

export function rowKeyOf(row) {
  return row.features.row_key;
}
