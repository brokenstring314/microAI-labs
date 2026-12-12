// src/content/registry.mjs -- deterministic E019-DG-1 content construction registry.
// Sequences are strings over ALPHABET (10 symbols); formulas are prefix formulas
// over atoms + 'I'. Content is content-addressed:
//   sequence id = "seq-" + tokens.join("")
//   formula  id = "fml-" + tokens.join("")
// The registry records id -> owning split and refuses to reuse content across
// splits (SCHEMA.md section 7). Owner: generator-engineer.

import {
  ALPHABET, TASKS, TASK, bandOfLength, formulaClass, formulaMetrics,
  isWellFormedFormula, sequenceClass,
} from "../protocol.mjs";

export const RANK_LIMITS = Object.freeze({ sequence: 200000, formula: 200000 });
const MAX_CAP = 1e9;

export class ContentConflictError extends Error {
  constructor(message, fields) {
    super(message);
    this.name = "ContentConflictError";
    this.fields = fields || {};
  }
}
export class ContentCapacityError extends Error {
  constructor(message, fields) {
    super(message);
    this.name = "ContentCapacityError";
    this.fields = fields || {};
  }
}
export class ContentRestrictionError extends Error {
  constructor(message, fields) {
    super(message);
    this.name = "ContentRestrictionError";
    this.fields = fields || {};
  }
}

function capNum(value) {
  if (!Number.isFinite(value)) return Infinity;
  if (value > MAX_CAP) return Infinity;
  return value;
}

function falling(n, k) {
  if (k < 0 || k > n) return 0;
  let v = 1;
  for (let i = 0; i < k; i++) v *= n - i;
  return v;
}

function powCapped(base, exp) {
  if (exp > Math.log(MAX_CAP) / Math.log(base)) return Infinity;
  return Math.pow(base, exp);
}

function minPeriodLowerBound(p) {
  // #length-p patterns over 10 symbols whose minimal working period is exactly p
  // lower bound: 10^p - sum_{d=2..p-1} 10^d - 10 (patterns forced by a smaller d
  // are determined by their first d symbols; constants are the d=1 class).
  const pow = powCapped(10, p);
  if (!Number.isFinite(pow)) return Infinity;
  let forced = 10;
  for (let d = 2; d <= p - 1; d++) forced += powCapped(10, d);
  return Math.max(0, pow - forced);
}

export function sequenceBucketCapacity({ length, clazz }) {
  if (!Number.isInteger(length) || length < 1 || length > 24) {
    throw new Error("sequenceBucketCapacity: length out of range " + length);
  }
  if (clazz === "uniform") return 10;
  if (clazz === "primitive") {
    if (length < 2 || length > 10) return 0;
    return falling(10, length);
  }
  if (clazz === "periodic") {
    if (length < 4) return 0;
    let total = 0;
    const half = Math.floor(length / 2);
    for (let p = 2; p <= half; p++) {
      const lb = minPeriodLowerBound(p);
      total += lb;
      if (!Number.isFinite(total)) return Infinity;
    }
    return capNum(total);
  }
  if (clazz === "repeated") {
    if (length < 3) return 0;
    const total = powCapped(10, length);
    if (!Number.isFinite(total)) return Infinity;
    const primitive = length <= 10 ? falling(10, length) : 0;
    let periodicUpper = 0;
    const half = Math.floor(length / 2);
    for (let p = 2; p <= half; p++) {
      const pat = powCapped(10, p);
      if (!Number.isFinite(pat)) return Infinity;
      periodicUpper += pat;
    }
    return Math.max(0, total - 10 - primitive - periodicUpper);
  }
  throw new Error("unknown sequence class " + clazz);
}

// ---- formula shape tables (cached; canonical formulaClass from protocol.mjs) ----

// Content-rule "node counts" (strategies/SCHEMA.md 2.2) are ATOM counts:
// atom-containing formula token length is 2*atoms-1, so band S atoms {1,2,3},
// M {4,5}, L {6,7,8}, XL {9,10,11,12}; capacity model 2100 for atoms 2..3
// matches SCHEMA.md 2.3 (1 shape x 10^2 + 2 shapes x 10^3).
const shapeCache = new Map();

function shapesFor(atomCount) {
  if (shapeCache.has(atomCount)) return shapeCache.get(atomCount);
  let shapes;
  if (atomCount === 1) {
    shapes = [["#"]];
  } else {
    shapes = [];
    for (let leftAtoms = 1; leftAtoms <= atomCount - 1; leftAtoms++) {
      const left = shapesFor(leftAtoms);
      const right = shapesFor(atomCount - leftAtoms);
      for (const l of left) for (const r of right) shapes.push(["I", ...l, ...r]);
    }
  }
  shapeCache.set(atomCount, shapes);
  return shapes;
}

function formulaTokensFromShape(shape) {
  return shape.map((t) => (t === "#" ? "a" : "I"));
}

const classTableCache = new Map();

export function formulaShapeTable(atomCount) {
  if (!Number.isInteger(atomCount) || atomCount < 1 || atomCount > 12) {
    throw new Error("formulaShapeTable: atomCount out of range " + atomCount);
  }
  if (classTableCache.has(atomCount)) return classTableCache.get(atomCount);
  const shapes = shapesFor(atomCount);
  const byClass = {};
  for (const shape of shapes) {
    const clazz = formulaClass(formulaTokensFromShape(shape));
    if (!byClass[clazz]) byClass[clazz] = [];
    byClass[clazz].push(shape);
  }
  const countByClass = {};
  for (const k of Object.keys(byClass)) countByClass[k] = byClass[k].length;
  const table = { atomCount, atomSpace: Math.pow(10, atomCount), byClass, countByClass, totalShapes: shapes.length };
  classTableCache.set(atomCount, table);
  return table;
}

export function formulaBucketCapacity({ atomCount, clazz, alphabetSize = 10 }) {
  const table = formulaShapeTable(atomCount);
  const count = table.countByClass[clazz] || 0;
  if (count === 0) return 0;
  return capNum(count * powCapped(alphabetSize, atomCount));
}

// ---- deterministic rank enumerators (union space over all 10 symbols) -------

export function sequenceAtRank({ length, clazz, rank }) {
  if (!Number.isInteger(rank) || rank < 0) throw new Error("sequenceAtRank: invalid rank " + rank);
  if (!Number.isInteger(length) || length < 1 || length > 24) throw new Error("sequenceAtRank: invalid length " + length);
  if (clazz === "uniform") {
    if (rank >= 10) throw new ContentCapacityError("uniform rank out of range", { length, clazz, rank });
    return new Array(length).fill(ALPHABET[rank]);
  }
  if (clazz === "primitive") {
    const total = length >= 2 && length <= 10 ? falling(10, length) : 0;
    if (rank >= total) throw new ContentCapacityError("primitive rank out of range", { length, clazz, rank, total });
    const remaining = ALPHABET.slice();
    const tokens = [];
    let rem = rank;
    for (let pos = 0; pos < length; pos++) {
      const block = length - pos - 1 === 0 ? 1 : falling(10 - pos - 1, length - pos - 1);
      const choice = Math.floor(rem / block);
      rem %= block;
      if (choice >= remaining.length) throw new ContentCapacityError("primitive decode overrun", { length, clazz, rank });
      tokens.push(remaining[choice]);
      remaining.splice(choice, 1);
    }
    return tokens;
  }
  if (clazz === "periodic") {
    if (length < 4) throw new ContentCapacityError("no periodic content at length " + length);
    let want = rank;
    const half = Math.floor(length / 2);
    for (let p = 2; p <= half; p++) {
      const patSpace = powCapped(10, p);
      if (!Number.isFinite(patSpace)) throw new ContentCapacityError("periodic pattern space too large", { length, clazz, rank });
      for (let code = 0; code < patSpace; code++) {
        let c = code;
        const pattern = [];
        for (let i = 0; i < p; i++) { pattern.push(ALPHABET[c % 10]); c = Math.floor(c / 10); }
        const tokens = [];
        for (let i = 0; i < length; i++) tokens.push(pattern[i % p]);
        const info = sequenceClass(tokens);
        if (info.class !== "periodic" || info.period !== p) continue;
        if (want === 0) return tokens;
        want -= 1;
      }
    }
    throw new ContentCapacityError("periodic rank out of range", { length, clazz, rank });
  }
  if (clazz === "repeated") {
    if (length < 3) throw new ContentCapacityError("no repeated content at length " + length);
    const space = powCapped(10, length);
    if (!Number.isFinite(space)) throw new ContentCapacityError("repeated scan space too large", { length, clazz, rank });
    let want = rank;
    for (let code = 0; code < space; code++) {
      let c = code;
      const tokens = [];
      for (let i = 0; i < length; i++) { tokens.push(ALPHABET[c % 10]); c = Math.floor(c / 10); }
      if (sequenceClass(tokens).class !== "repeated") continue;
      if (want === 0) return tokens;
      want -= 1;
    }
    throw new ContentCapacityError("repeated rank out of range", { length, clazz, rank });
  }
  throw new Error("unknown sequence class " + clazz);
}

export function formulaAtRank({ atomCount, clazz, rank, alphabetSize = 10 }) {
  const table = formulaShapeTable(atomCount);
  const shapes = table.byClass[clazz];
  if (!shapes || shapes.length === 0) throw new ContentCapacityError("no shape for class", { atomCount, clazz });
  if (!Number.isSafeInteger(rank) || rank < 0) throw new Error("formulaAtRank: invalid rank " + rank);
  const atomSpace = powCapped(alphabetSize, atomCount);
  if (!Number.isSafeInteger(atomSpace)) throw new ContentCapacityError("formula atom space too large", { atomCount, clazz, rank });
  const shapeIndex = Math.floor(rank / atomSpace);
  if (shapeIndex >= shapes.length) throw new ContentCapacityError("formula rank out of range", { atomCount, clazz, rank });
  let atomCode = rank % atomSpace;
  const atoms = [];
  for (let i = 0; i < atomCount; i++) { atoms.push(ALPHABET[atomCode % alphabetSize]); atomCode = Math.floor(atomCode / alphabetSize); }
  const shape = shapes[shapeIndex];
  let ai = 0;
  return shape.map((t) => (t === "#" ? atoms[ai++] : t));
}

export function distinctSymbolCount(tokens) {
  const seen = new Set();
  for (const t of tokens) if (ALPHABET.includes(t)) seen.add(t);
  return seen.size;
}

function pickPool(rng, poolMin, poolMax) {
  const size = poolMin + rng.int(poolMax - poolMin + 1);
  const shuffled = rng.shuffle(ALPHABET.slice());
  return shuffled.slice(0, size);
}

export function randomSequenceTokens(rng, { length, clazz, poolMin = 10, poolMax = 10, accept = null }) {
  if (!Number.isInteger(length) || length < 1 || length > 24) throw new Error("randomSequenceTokens: invalid length " + length);
  const pMin = Math.max(1, Number(poolMin));
  const pMax = Math.min(10, Number(poolMax));
  if (pMax < pMin) throw new Error("randomSequenceTokens: invalid alphabet range");
  for (let attempt = 0; attempt < 256; attempt++) {
    const pool = pickPool(rng, pMin, pMax);
    let tokens;
    if (clazz === "uniform") {
      const sym = pool[rng.int(pool.length)];
      tokens = new Array(length).fill(sym);
    } else if (clazz === "primitive") {
      if (length > pool.length) throw new ContentCapacityError("primitive needs " + length + " symbols but pool has " + pool.length, { length, clazz });
      const remaining = pool.slice();
      tokens = [];
      for (let i = 0; i < length; i++) tokens.push(remaining.splice(rng.int(remaining.length), 1)[0]);
    } else if (clazz === "periodic") {
      if (length < 4) throw new ContentCapacityError("periodic needs length >= 4", { length, clazz });
      const half = Math.floor(length / 2);
      let built = null;
      for (let inner = 0; inner < 64 && built === null; inner++) {
        const p = 2 + rng.int(half - 1);
        const pattern = [];
        for (let i = 0; i < p; i++) pattern.push(pool[rng.int(pool.length)]);
        const candidate = [];
        for (let i = 0; i < length; i++) candidate.push(pattern[i % p]);
        const info = sequenceClass(candidate);
        if (info.class === "periodic" && info.period === p) built = candidate;
      }
      if (built === null) continue;
      tokens = built;
    } else if (clazz === "repeated") {
      if (length < 3) throw new ContentCapacityError("repeated needs length >= 3", { length, clazz });
      let built = null;
      for (let inner = 0; inner < 256 && built === null; inner++) {
        const candidate = [];
        for (let i = 0; i < length; i++) candidate.push(pool[rng.int(pool.length)]);
        if (sequenceClass(candidate).class === "repeated") built = candidate;
      }
      if (built === null) continue;
      tokens = built;
    } else {
      throw new Error("unknown sequence class " + clazz);
    }
    if (sequenceClass(tokens).class !== clazz) continue;
    if (accept && !accept(tokens)) continue;
    return tokens;
  }
  throw new ContentCapacityError("random sequence construction exhausted attempts", { length, clazz });
}

export function randomFormulaTokens(rng, { atomCount, clazz, alphabetSize = 10, atomPolicy = "uniform", accept = null }) {
  const table = formulaShapeTable(atomCount);
  const shapes = table.byClass[clazz];
  if (!shapes || shapes.length === 0) throw new ContentCapacityError("no shape for formula class", { atomCount, clazz });
  for (let attempt = 0; attempt < 64; attempt++) {
    const shape = shapes[rng.int(shapes.length)];
    const atoms = [];
    if (atomPolicy === "distinct_first") {
      const perm = rng.shuffle(ALPHABET.slice());
      for (let i = 0; i < atomCount; i++) atoms.push(perm[i % perm.length]);
    } else {
      for (let i = 0; i < atomCount; i++) atoms.push(ALPHABET[rng.int(alphabetSize)]);
    }
    let ai = 0;
    const tokens = shape.map((t) => (t === "#" ? atoms[ai++] : t));
    if (formulaClass(tokens) !== clazz) continue;
    if (accept && !accept(tokens)) continue;
    return tokens;
  }
  throw new ContentCapacityError("random formula construction exhausted attempts", { atomCount, clazz });
}

// ---- skeletons / content keys / ids ---------------------------------------

export function sequenceSkeleton(tokens) {
  const map = new Map();
  let next = 0;
  const out = [];
  for (const t of tokens) {
    if (!map.has(t)) { map.set(t, next); next += 1; }
    out.push(String(map.get(t)));
  }
  return out.join("");
}

export function formulaSkeleton(tokens) {
  const map = new Map();
  let next = 0;
  const out = [];
  for (const t of tokens) {
    if (t === "I") { out.push("I"); continue; }
    if (!map.has(t)) { map.set(t, next); next += 1; }
    out.push(String(map.get(t)));
  }
  return out.join("");
}

export function contentKey(kind, tokens) {
  if (kind === "sequence") return tokens.join("");
  if (kind === "formula") return tokens.join("");
  throw new Error("unknown content kind " + kind);
}

export function contentId(kind, tokens) {
  if (kind === "sequence") return "seq-" + tokens.join("");
  if (kind === "formula") return "fml-" + tokens.join("");
  throw new Error("unknown content kind " + kind);
}

export function lookupSequenceById(id) {
  if (typeof id !== "string" || !id.startsWith("seq-")) return null;
  const body = id.slice(4);
  if (body.length < 1 || body.length > 24) return null;
  const tokens = body.split("");
  if (!tokens.every((t) => ALPHABET.includes(t))) return null;
  return { id, kind: "sequence", tokens, class: sequenceClass(tokens).class, skeleton: sequenceSkeleton(tokens) };
}

export function lookupFormulaById(id) {
  if (typeof id !== "string" || !id.startsWith("fml-")) return null;
  const body = id.slice(4);
  if (body.length < 1 || body.length > 24) return null;
  const tokens = body.split("");
  if (!isWellFormedFormula(tokens)) return null;
  const metrics = formulaMetrics(tokens);
  return { id, kind: "formula", tokens, class: metrics.class, nodeCount: metrics.nodeCount, depth: metrics.depth, skeleton: formulaSkeleton(tokens) };
}

// ---- registry ------------------------------------------------------------

function normalizeSplits(splits, split) {
  if (Array.isArray(splits)) return splits.map(String);
  if (splits && Array.isArray(splits.names)) return splits.names.map(String);
  if (splits && typeof splits === "object") return Object.keys(splits);
  return [String(split || "train")];
}

export function makeContentRegistry({ seedSalt = "content-v1", config = null, split = "train", splits = null } = {}) {
  const splitNames = normalizeSplits(splits, split);
  const usedBySplit = new Map();
  const reuseCounts = new Map();
  const warnings = [];

  function claimContent(kind, tokens, useSplit) {
    let id;
    if (kind === "sequence") {
      if (!Array.isArray(tokens) || tokens.length === 0) throw new Error("claim: bad sequence tokens");
      id = contentId("sequence", tokens);
    } else if (kind === "formula") {
      if (!isWellFormedFormula(tokens)) throw new Error("claim: malformed formula tokens " + JSON.stringify(tokens));
      id = contentId("formula", tokens);
    } else {
      throw new Error("claim: unknown kind " + kind);
    }
    const prev = usedBySplit.get(id);
    if (prev === undefined) {
      usedBySplit.set(id, useSplit);
      return { id, reused: false };
    }
    if (prev !== useSplit) {
      throw new ContentConflictError("content id " + id + " already reserved for split '" + prev + "', cannot reuse in '" + useSplit + "'", { id, prev, split: useSplit });
    }
    reuseCounts.set(id, (reuseCounts.get(id) || 0) + 1);
    return { id, reused: true };
  }

  function nextSequence(rng, options = {}) {
    const useSplit = options.split || split;
    const length = options.length;
    const clazz = options.clazz;
    const poolMin = options.poolMin == null ? 10 : options.poolMin;
    const poolMax = options.poolMax == null ? 10 : options.poolMax;
    const accept = options.accept || null;
    if (options.mode === "rank") {
      const tokens = sequenceAtRank({ length, clazz, rank: options.rank });
      if (distinctSymbolCount(tokens) > poolMax) {
        throw new ContentRestrictionError("rank content uses more symbols than available pool", { id: contentId("sequence", tokens), poolMax });
      }
      if (accept && !accept(tokens)) {
        throw new ContentRestrictionError("rank content rejected by accept predicate", { id: contentId("sequence", tokens) });
      }
      const claimed = claimContent("sequence", tokens, useSplit);
      return {
        tokens, id: claimed.id, kind: "sequence", class: sequenceClass(tokens).class,
        skeleton: sequenceSkeleton(tokens), contentKey: contentKey("sequence", tokens), reused: claimed.reused,
      };
    }
    let lastError = null;
    for (let attempt = 0; attempt < 64; attempt++) {
      let tokens;
      try {
        tokens = randomSequenceTokens(rng, { length, clazz, poolMin, poolMax, accept });
      } catch (err) {
        lastError = err;
        continue;
      }
      try {
        const claimed = claimContent("sequence", tokens, useSplit);
        return {
          tokens, id: claimed.id, kind: "sequence", class: sequenceClass(tokens).class,
          skeleton: sequenceSkeleton(tokens), contentKey: contentKey("sequence", tokens), reused: claimed.reused,
        };
      } catch (err) {
        lastError = err;
      }
    }
    throw new ContentCapacityError("nextSequence could not place content for split " + useSplit, { lastError: lastError ? lastError.message : null });
  }

  function nextFormula(rng, options = {}) {
    const useSplit = options.split || split;
    const atomCount = options.atomCount == null ? options.nodeCount : options.atomCount;
    const clazz = options.clazz;
    const alphabetSize = options.alphabetSize == null ? 10 : options.alphabetSize;
    const atomPolicy = options.atomPolicy || "uniform";
    const accept = options.accept || null;
    if (options.mode === "rank") {
      const tokens = formulaAtRank({ atomCount, clazz, rank: options.rank, alphabetSize });
      if (accept && !accept(tokens)) throw new ContentRestrictionError("rank content rejected by accept predicate", { id: contentId("formula", tokens) });
      const claimed = claimContent("formula", tokens, useSplit);
      const metrics = formulaMetrics(tokens);
      return {
        tokens, id: claimed.id, kind: "formula", class: metrics.class, nodeCount: metrics.nodeCount,
        depth: metrics.depth, skeleton: formulaSkeleton(tokens), contentKey: contentKey("formula", tokens), reused: claimed.reused,
      };
    }
    let lastError = null;
    for (let attempt = 0; attempt < 64; attempt++) {
      let tokens;
      try {
        tokens = randomFormulaTokens(rng, { atomCount, clazz, alphabetSize, atomPolicy, accept });
      } catch (err) {
        lastError = err;
        continue;
      }
      try {
        const claimed = claimContent("formula", tokens, useSplit);
        const metrics = formulaMetrics(tokens);
        return {
          tokens, id: claimed.id, kind: "formula", class: metrics.class, nodeCount: metrics.nodeCount,
          depth: metrics.depth, skeleton: formulaSkeleton(tokens), contentKey: contentKey("formula", tokens), reused: claimed.reused,
        };
      } catch (err) {
        lastError = err;
      }
    }
    throw new ContentCapacityError("nextFormula could not place content for split " + useSplit, { lastError: lastError ? lastError.message : null });
  }

  function isReservedForSplit(id, splitName) {
    const owner = usedBySplit.get(id);
    return owner !== undefined && owner === splitName;
  }

  function stats() {
    let reused = 0;
    for (const v of reuseCounts.values()) reused += v;
    return { splitNames, ids: usedBySplit.size, reusedContent: reused, warnings: warnings.slice() };
  }

  return {
    seedSalt, config, split, splitNames,
    claimContent, nextSequence, nextFormula, lookupSequenceById, lookupFormulaById,
    isReservedForSplit, stats,
    sequenceBucketCapacity, formulaBucketCapacity, sequenceAtRank, formulaAtRank,
    randomSequenceTokens, randomFormulaTokens, distinctSymbolCount,
    sequenceSkeleton, formulaSkeleton, contentKey, contentId,
  };
}
