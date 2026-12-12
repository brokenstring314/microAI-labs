// src/content2.mjs -- DG-2 content construction: formula instance pools, anchors,
// sequence curriculum. Reuses DG-1's pure shape tables and sequence samplers
// (identical classification algorithms are part of the DG-2 spec).
// Owner: Lead; dependencies: ../data-growth/src/content/registry.mjs.

import { formulaShapeTable, randomSequenceTokens, sequenceBucketCapacity } from "../../data-growth/src/content/registry.mjs";
import { deriveSeed, hash32 } from "../../data-growth/src/rng.mjs";
import { ALPHABET, LENGTH_BANDS, bandRange, formulaClass, isWellFormedFormula, sequenceClass } from "./protocol2.mjs";

export const FAMILY_CLASS = Object.freeze({
  atom: "atom", single: "chain_right", left: "chain_left",
  right: "chain_right", balanced: "balanced", mixed: "mixed",
});

export const BASIC_FAMILIES = ["atom", "single", "left", "right"];
export const DEEP_FAMILIES = ["left", "right", "balanced", "mixed"];

export function classShapes(atomCount, family) {
  const table = formulaShapeTable(atomCount);
  const cls = FAMILY_CLASS[family];
  const shapes = table.byClass[cls] || [];
  return { table, cls, shapes, count: shapes.length };
}

// Atom counts usable for (band, family): token length = 2*atoms-1 must fall in band.
export function atomCountsForBandFamily(band, family) {
  const range = bandRange(band);
  const candidates = [];
  for (let a = 1; a <= 12; a++) {
    const len = 2 * a - 1;
    if (len < range.min || len > range.max) continue;
    if (family === "atom" && a !== 1) continue;
    if (family === "single" && a !== 2) continue;
    if (family !== "atom" && family !== "single" && a < 3) continue;
    const { count } = classShapes(a, family);
    if (count <= 0) continue;
    candidates.push(a);
  }
  return candidates;
}

export function familyCapacityAtBand(band, family) {
  let total = 0;
  for (const a of atomCountsForBandFamily(band, family)) {
    total += classShapes(a, family).count * Math.pow(10, a);
  }
  return total;
}

function digitsOf(index, count) {
  const out = [];
  let v = index;
  for (let i = 0; i < count; i++) { out.push(v % 10); v = Math.floor(v / 10); }
  return out;
}

export function singleFormulaAt(index) {
  const idx = ((index % 100) + 100) % 100;
  return ["I", ALPHABET[Math.floor(idx / 10)], ALPHABET[idx % 10]];
}

function spineShape(atomCount, family) {
  const { shapes } = classShapes(atomCount, family);
  if (shapes.length !== 1) throw new Error("expected one spine shape for " + family + "/" + atomCount);
  return shapes[0];
}

export function basicFormulaAt(family, index) {
  if (family === "atom") return [ALPHABET[((index % 10) + 10) % 10]];
  if (family === "single") return singleFormulaAt(index);
  if (family === "left" || family === "right") {
    const shape = spineShape(3, family);
    const atoms = digitsOf(((index % 1000) + 1000) % 1000, 3);
    let ai = 0;
    return shape.map((t) => (t === "#" ? ALPHABET[atoms[ai++]] : t));
  }
  throw new Error("not a basic family: " + family);
}

export function buildFormulaInstance({ atomCount, family, shapeIndex, atomDigits }) {
  const { shapes, cls } = classShapes(atomCount, family);
  if (shapes.length === 0) throw new Error("no shapes for " + family + "/" + atomCount);
  const shape = shapes[((shapeIndex % shapes.length) + shapes.length) % shapes.length];
  let ai = 0;
  const tokens = shape.map((t) => (t === "#" ? ALPHABET[atomDigits[ai++ % atomDigits.length] % 10] : t));
  if (formulaClass(tokens) !== cls) throw new Error("shape/class mismatch for " + family);
  return tokens;
}

// Deterministic hash-derived deep instance (used for anchors, local pools, Y and panels).
export function deepFormula({ band, family, salt }) {
  const counts = atomCountsForBandFamily(band, family);
  if (counts.length === 0) throw new Error("no atom counts for " + band + "/" + family);
  const a = counts[deriveSeed(0, salt, "ac") % counts.length];
  const { shapes, cls } = classShapes(a, family);
  const si = deriveSeed(0, salt, "shape") % shapes.length;
  const atomDigits = [];
  for (let k = 0; k < a; k++) atomDigits.push(deriveSeed(0, salt, "atom", k) % 10);
  const tokens = buildFormulaInstance({ atomCount: a, family, shapeIndex: si, atomDigits });
  if (tokens.length < bandRange(band).min || tokens.length > bandRange(band).max) throw new Error("deep formula band violation");
  if (formulaClass(tokens) !== cls) throw new Error("deep formula class mismatch");
  return tokens;
}

export function anchorFormula({ band, family, index, cfg }) {
  if (family === "atom") return [ALPHABET[index % 10]];
  if (family === "single") {
    if (index >= (cfg.anchor.basic.single || 100)) throw new Error("single anchor out of range");
    return singleFormulaAt(index);
  }
  if ((family === "left" || family === "right") && band === "S") {
    return basicFormulaAt(family, index);
  }
  return deepFormula({ band, family, salt: "dg2-anchor|" + band + "|" + family + "|" + index });
}

export function anchorSizeFor(band, family, cfg) {
  if (family === "atom" && band === "S") return cfg.anchor.basic.atom;
  if (family === "single" && band === "S") return cfg.anchor.basic.single;
  if (family === "left" && band === "S") return cfg.anchor.basic.left_s;
  if (family === "right" && band === "S") return cfg.anchor.basic.right_s;
  if (band === "M" || band === "L" || band === "XL") return cfg.anchor.deep_per_band_family;
  throw new Error("no anchor size for " + band + "/" + family);
}

export function usesAnchorPool(band, family) {
  return family === "atom" || family === "single" || ((family === "left" || family === "right") && band === "S") || (band !== "S" && DEEP_FAMILIES.includes(family));
}

export function localFormula({ band, family, salt }) {
  if (family === "atom") return [ALPHABET[deriveSeed(0, salt, "atom0") % 10]];
  if (family === "single") return singleFormulaAt(deriveSeed(0, salt, "single0"));
  if ((family === "left" || family === "right") && band === "S") {
    const index = 100 + (hash32(salt, "local") % 900); // local pool excludes the 100 anchors
    return basicFormulaAt(family, index);
  }
  return deepFormula({ band, family, salt });
}

export function randomFormulaOfFamily({ rng, band, family }) {
  const counts = atomCountsForBandFamily(band, family);
  if (counts.length === 0) throw new Error("no family " + family + " in band " + band);
  const a = counts[rng.int(counts.length)];
  const { shapes } = classShapes(a, family);
  const si = rng.int(shapes.length);
  const atoms = [];
  for (let k = 0; k < a; k++) atoms.push(rng.int(10));
  return buildFormulaInstance({ atomCount: a, family, shapeIndex: si, atomDigits: atoms });
}

// ---- sequence curriculum ---------------------------------------------------

export function sequenceClassMixFor(band, cfg) {
  const mix = band === "S" || band === "M" ? cfg.sequence_class_mix.SM : cfg.sequence_class_mix.LXL;
  return Object.entries(mix).map(([clazz, weight]) => ({ clazz, weight })).filter((e) => e.weight > 0);
}

export function feasibleLengthsFor(band, clazz) {
  const range = bandRange(band);
  const out = [];
  for (let len = Math.max(1, range.min); len <= Math.min(24, range.max); len++) {
    if (sequenceBucketCapacity({ length: len, clazz }) > 0) out.push(len);
  }
  return out;
}

export function randomSequenceOf({ rng, band, cfg, accept = null }) {
  const classes = sequenceClassMixFor(band, cfg);
  for (let attempt = 0; attempt < 96; attempt++) {
    const entry = classes[rng.weightedIndex(classes.map((e) => e.weight))];
    const lengths = feasibleLengthsFor(band, entry.clazz);
    if (lengths.length === 0) continue;
    const len = lengths[rng.int(lengths.length)];
    try {
      const tokens = randomSequenceTokens(rng, { length: len, clazz: entry.clazz, poolMin: 10, poolMax: 10, accept });
      if (sequenceClass(tokens).class !== entry.clazz) continue;
      if (accept && !accept(tokens)) continue;
      return tokens;
    } catch (err) { continue; }
  }
  throw new Error("sequence construction exhausted for band " + band);
}

export function concatRelationAcceptsTokens(relation, tokens) {
  const n = tokens.length;
  if (relation === "equal") return true;
  if (relation === "contained_xy") return n >= 2;
  if (relation === "contained_yx") return n <= 23;
  if (relation === "overlap_prefix" || relation === "overlap_suffix") return n >= 2;
  if (relation === "disjoint") return new Set(tokens.filter((t) => ALPHABET.includes(t))).size <= 9;
  return false;
}

export function pickFromAllowed(rng, allowedSet, count) {
  const pool = [...allowedSet];
  if (pool.length === 0) throw new Error("empty token pool");
  const out = [];
  for (let i = 0; i < count; i++) out.push(pool[rng.int(pool.length)]);
  return out;
}
