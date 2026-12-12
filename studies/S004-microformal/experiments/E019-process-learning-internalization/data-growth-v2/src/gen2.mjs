// src/gen2.mjs -- deterministic E019-DG-2 row generator.
// Contract: generateRound({round, cfg, used}) -> {rows, stats}; the plan from
// plan2.mjs is authoritative for per-cell counts. Rows are unique by row_key;
// operand reuse across rows is deliberate (PROTOCOL-V2.md 5.3). Owner: Lead.

import {
  ALPHABET, CAPS, I_TOKEN, TASK, TASKS, TEMPLATE_STRING, bandOfLength,
  buildObservation, buildTarget, canonicalLayoutObject, computeFeatures, relationClass,
  isWellFormedFormula, formulaClass, parseCellId,
} from "./protocol2.mjs";
import {
  anchorFormula, anchorSizeFor, basicFormulaAt, deepFormula, atomCountsForBandFamily,
  localFormula, randomFormulaOfFamily, randomSequenceOf, concatRelationAcceptsTokens,
  pickFromAllowed, singleFormulaAt, sequenceClassMixFor,
} from "./content2.mjs";
import { deriveRng, hash32, splitCounts } from "../../data-growth/src/rng.mjs";
import { inputSha256, targetSha256, rowSha256, rowKey } from "../../data-growth/src/util.mjs";
import { deriveRoundPlan, cellBaseRows } from "./plan2.mjs";

const MAX_ATTEMPTS = 64;
function justLastErr(err) { return err ? " | last error: " + err.message : ""; }

function pad(num, width) { return String(num).padStart(width, "0"); }
function weightedPick(rng, entries) {
  const total = entries.reduce((a, e) => a + e.weight, 0);
  if (!(total > 0)) throw new Error("weightedPick: empty weights");
  let r = rng.float() * total;
  for (const e of entries) { r -= e.weight; if (r <= 0) return e; }
  return entries[entries.length - 1];
}

function mixEntries(mix) { return Object.entries(mix).map(([key, weight]) => ({ key, weight })).filter((e) => e.weight > 0); }

function familyWeightsForBand(task, band, cfg, isAx1X) {
  if (band === "S") {
    if (task === "AX1") {
      return mixEntries(cfg.ax1_s_family_mix).map((e) => ({ family: e.key, weight: e.weight }));
    }
    return mixEntries(cfg.nonax1_s_family_mix).map((e) => ({ family: e.key, weight: e.weight }));
  }
  if (band === "M" || band === "L") {
    return mixEntries(cfg.deep_family_mix).map((e) => ({ family: e.key, weight: e.weight }));
  }
  if (band === "XL") {
    return [{ family: "left", weight: 1 }, { family: "right", weight: 1 }, { family: "mixed", weight: 1 }];
  }
  throw new Error("unknown band " + band);
}

// ---- X operand selection ---------------------------------------------------

function formulaX({ band, family, familySeq, attempt, cfg, flags, cell, seedSalt, round, uniqueX, anchorOffset = 0 }) {
  const salt = (flags && flags.seedSalt ? flags.seedSalt : seedSalt) + "|local|" + round + "|" + cell + "|" + familySeq + "|" + attempt;
  const anchorsOff = flags.anchors === false;
  const size = anchorSizeFor(band, family, cfg);
  if (family === "atom" || family === "single") {
    const pool = family === "atom" ? 10 : 100;
    if (uniqueX) {
      return { tokens: basicFormulaAt(family, familySeq % pool), anchor: !anchorsOff && familySeq < size };
    }
    if (!anchorsOff) return { tokens: basicFormulaAt(family, (anchorOffset + familySeq) % size), anchor: true };
    return { tokens: localFormula({ band, family, salt }), anchor: false };
  }
  if (band === "S") {
    if (uniqueX) {
      if (!anchorsOff && familySeq < size) return { tokens: basicFormulaAt(family, familySeq), anchor: true };
      const localSeq = familySeq - (anchorsOff ? 0 : size);
      return { tokens: basicFormulaAt(family, 100 + (localSeq % 900)), anchor: false };
    }
    if (flags && flags.panel) return { tokens: basicFormulaAt(family, 900 + (familySeq % 100)), anchor: false };
    if (!anchorsOff && familySeq % 2 === 0) return { tokens: basicFormulaAt(family, (anchorOffset + Math.floor(familySeq / 2)) % size), anchor: true };
    return { tokens: basicFormulaAt(family, 100 + (hash32(salt, "local") % 900)), anchor: false };
  }
  if (uniqueX) {
    if (!anchorsOff && familySeq < size) return { tokens: anchorFormula({ band, family, index: familySeq, cfg }), anchor: true };
    return { tokens: localFormula({ band, family, salt }), anchor: false };
  }
  if (!anchorsOff && familySeq % 2 === 0) {
    return { tokens: anchorFormula({ band, family, index: (anchorOffset + Math.floor(familySeq / 2)) % size, cfg }), anchor: true };
  }
  return { tokens: localFormula({ band, family, salt }), anchor: false };
}

function formulaDistinctAtoms(tokens) {
  const set = new Set();
  for (const tok of tokens) if (ALPHABET.includes(tok)) set.add(tok);
  return set.size;
}

export function concatFamilyOrdinal(cellId, family, round, i, fp, cfg, flags) {
  const band = parseCellId(cellId).band;
  if (flags && flags.standalone) return (i - fp.offset) + 0;
  const plan = deriveRoundPlan(round, cfg);
  const cells = Object.keys(plan.tasks.CONCAT.cell_rows).sort();
  let base = 0;
  const share = cfg.formula_share_non_ax1;
  for (let ci = 0; ci < cells.length; ci++) {
    if (cells[ci] === cellId) break;
    if (parseCellId(cells[ci]).band !== band) continue;
    const rows = plan.tasks.CONCAT.cell_rows[cells[ci]];
    const fc = splitCounts(rows, [share, 1 - share])[0];
    const q = familyQuotaPlan("CONCAT", parseCellId(cells[ci]).band, fc, cfg, flags, round).find((e) => e.family === family);
    base += (q ? q.count : 0) * cfg.corpus.rounds;
  }
  return base + (round - 1) * fp.count + (i - fp.offset);
}

function singleCapForRound(cfg, round, flags) {
  if (flags && flags.standalone) return cfg.anchor.basic.single;
  const allocation = splitCounts(cfg.anchor.basic.single, new Array(cfg.corpus.rounds).fill(1));
  return allocation[(round || 1) - 1];
}

function familyQuotaPlan(task, band, formulaCount, cfg, flags, round) {
  const weights = familyWeightsForBand(task, band, cfg, false);
  const quotas = splitCounts(formulaCount, weights.map((w) => w.weight));
  if ((task === "COPY" || task === "REPEAT") && band === "S") {
    const sIdx = weights.findIndex((w) => w.family === "single");
    const cap = flags && flags.panel ? 0 : singleCapForRound(cfg, round, flags);
    if (sIdx >= 0 && quotas[sIdx] > cap) {
      let excess = quotas[sIdx] - cap;
      quotas[sIdx] = cap;
      const others = weights.map((w, i) => i).filter((i) => i !== sIdx);
      let k = 0;
      while (excess > 0) { quotas[others[k % others.length]] += 1; excess -= 1; k += 1; }
    }
  }
  const plan = [];
  let offset = 0;
  for (let i = 0; i < weights.length; i++) {
    plan.push({ family: weights[i].family, count: quotas[i], offset });
    offset += quotas[i];
  }
  return plan;
}

function sequenceX({ band, ordinal, attempt, cfg, cell, round, relation, flags }) {
  const rng = deriveRng(cfg.rng_base_seed + (flags && flags.seedOffset ? flags.seedOffset : 0),
    "seq-x", round, cell, ordinal, attempt, flags && flags.seedSalt ? flags.seedSalt : "");
  const accept = relation ? (tokens) => concatRelationAcceptsTokens(relation, tokens) : null;
  const tokens = randomSequenceOf({ rng, band, cfg, accept });
  if (relation === "disjoint" && new Set(tokens.filter((t) => ALPHABET.includes(t))).size > 9) return null;
  return { tokens, anchor: false };
}

// ---- Y construction -------------------------------------------------------

function buildAx1Y({ xTokens, ordinal, attempt, cfg, cell, round, flags }) {
  const rng = deriveRng(cfg.rng_base_seed + (flags && flags.seedOffset ? flags.seedOffset : 0),
    "ax1-y", round, cell, ordinal, attempt, flags && flags.seedSalt ? flags.seedSalt : "");
  const xAtomic = xTokens.length === 1;
  for (let tries = 0; tries < 24; tries++) {
    const bandEntry = weightedPick(rng, mixEntries(cfg.y_band_mix).map((e) => ({ band: e.key, weight: e.weight })));
    const band = bandEntry.band;
    let families;
    if (band === "S") families = mixEntries(cfg.y_s_family_mix).map((e) => ({ family: e.key, weight: e.weight }));
    else if (band === "XL") families = [{ family: "left", weight: 1 }, { family: "right", weight: 1 }, { family: "mixed", weight: 1 }];
    else families = mixEntries(cfg.deep_family_mix).map((e) => ({ family: e.key, weight: e.weight }));
    if (xAtomic) families = families.filter((f) => f.family !== "atom");
    if (families.length === 0) continue;
    const famEntry = weightedPick(rng, families);
    const family = famEntry.family;
    let tokens = null;
    if (family === "atom") tokens = [ALPHABET[rng.int(10)]];
    else if (family === "single") tokens = singleFormulaAt(rng.int(100));
    else if (band === "S" && (family === "left" || family === "right")) tokens = basicFormulaAt(family, rng.int(1000));
    else tokens = randomFormulaOfFamily({ rng, band, family });
    if (!isWellFormedFormula(tokens) || tokens.length > CAPS.maxFormulaNodes) continue;
    if (xAtomic && tokens.length < 3) continue;
    return { tokens, family };
  }
  return null;
}

function buildConcatY({ xTokens, relation, ordinal, attempt, cfg, cell, round, flags }) {
  const rng = deriveRng(cfg.rng_base_seed + (flags && flags.seedOffset ? flags.seedOffset : 0),
    "concat-y", round, cell, ordinal, attempt, flags && flags.seedSalt ? flags.seedSalt : "");
  const xLen = xTokens.length;
  const xContentSet = new Set(xTokens.filter((t) => ALPHABET.includes(t)));
  const tick = ordinal + attempt;
  if (relation === "equal") return xTokens.slice();
  if (relation === "contained_xy") {
    if (xLen < 2) return null;
    const yLen = 1 + (tick % (xLen - 1));
    const off = tick % (xLen - yLen + 1);
    return xTokens.slice(off, off + yLen);
  }
  if (relation === "contained_yx") {
    if (xLen > 23) return null;
    const yLen = Math.min(24, xLen + 1 + (tick % 4));
    const extra = yLen - xLen;
    const head = 1 + (tick % extra);
    const prefix = pickFromAllowed(rng, new Set(ALPHABET), head);
    const suffix = pickFromAllowed(rng, new Set(ALPHABET), extra - head);
    return [...prefix, ...xTokens, ...suffix];
  }
  if (relation === "overlap_prefix") {
    if (xLen < 2) return null;
    const p = 1 + (tick % (xLen - 1));
    const allowed = new Set(ALPHABET.filter((t) => t !== xTokens[p]));
    const fills = pickFromAllowed(rng, allowed, xLen - p);
    return [...xTokens.slice(0, p), ...fills];
  }
  if (relation === "overlap_suffix") {
    if (xLen < 2) return null;
    const p = 1 + (tick % (xLen - 1));
    const allowed = new Set(ALPHABET.filter((t) => t !== xTokens[0]));
    const fills = pickFromAllowed(rng, allowed, xLen - p);
    return [...fills, ...xTokens.slice(xLen - p)];
  }
  if (relation === "disjoint") {
    const allowed = new Set(ALPHABET.filter((t) => !xContentSet.has(t)));
    if (allowed.size === 0) return null;
    const yLen = 1 + (tick % 24);
    return pickFromAllowed(rng, allowed, yLen);
  }
  return null;
}

// ---- row assembly ---------------------------------------------------------

export function buildRow({ task, cell, cid, round, split, splitPrefix, xTokens, yTokens, xAnchor, yAnchor, attempt, cfg, flags, cellOrdinal, rowIndex }) {
  const obsTokens = buildObservation({ task, xTokens, yTokens });
  const targetTokens = buildTarget({ task, xTokens, yTokens });
  const layout = canonicalLayoutObject(task, xTokens.length, (yTokens || []).length);
  const features = computeFeatures({ task, xTokens, yTokens });
  features.row_key = rowKey(task, obsTokens, targetTokens);
  const ov = CAPS.maxObservationByTask[task];
  if (obsTokens.length > ov) throw new Error("observation cap violated for " + task + ": " + obsTokens.length + " > " + ov);
  const tv = CAPS.maxTargetByTask[task];
  if (targetTokens.length > tv) throw new Error("target cap violated for " + task + ": " + targetTokens.length + " > " + tv);
  const xKind = features.x_kind;
  const yKind = features.y_kind;
  const xContentId = (xKind === "formula" ? "fml-" : "seq-") + xTokens.join("");
  const yContentId = yTokens ? ((yKind === "formula" ? "fml-" : "seq-") + yTokens.join("")) : null;
  const groupHash = hash32("dg2-group", xContentId) % 1000000;
  const idPrefix = flags && flags.idPrefix ? flags.idPrefix : "dg2";
  const id = idPrefix + "-r" + pad(round, 2) + "-" + pad(rowIndex, 6);
  const seedSalt = flags && flags.seedSalt ? flags.seedSalt : "core";
  const row = {
    id,
    protocol: "E019-DG-2",
    task,
    split,
    split_group: (splitPrefix || "tr") + "-g" + pad(groupHash, 6),
    round,
    cell,
    observation: { task_marker: task, template: TEMPLATE_STRING[task], tokens: obsTokens, layout },
    teacher: { tokens: targetTokens, eos: true },
    features,
    provenance: {
      generator_version: cfg.generator_version + (flags && flags.variant ? "+" + flags.variant : ""),
      content_ids: yContentId ? { x: xContentId, y: yContentId } : { x: xContentId },
      content_anchors: yTokens ? { x: Boolean(xAnchor), y: Boolean(yAnchor) } : { x: Boolean(xAnchor) },
      rng_stream: "gen2:" + seedSalt + ":r" + pad(round, 2) + ":" + cell + ":ordinal=" + cellOrdinal + ":try=" + attempt,
      created_by: flags && flags.createdBy ? flags.createdBy : "deterministic-generator",
    },
    hashes: {},
  };
  row.hashes.input_sha256 = inputSha256(obsTokens);
  row.hashes.target_sha256 = targetSha256(targetTokens);
  row.hashes.row_sha256 = rowSha256(row);
  return row;
}

// ---- cell generation ------------------------------------------------------

function formulaShareFor(task, flags, cfg) {
  if (task === "AX1") return 1;
  if (flags && flags.formulaShareNonAx1 != null) return flags.formulaShareNonAx1;
  return cfg.formula_share_non_ax1;
}

function ax1CellFamily(cellMeta, ordinal) { return cellMeta.structure; }

export function generateCellRows({ task, cellRows, cellId, split, splitPrefix, round, cfg, flags, used, baseOrdinal, rowIdCounter }) {
  const meta = parseCellId(cellId);
  const band = meta.band;
  const rows = [];
  const rejected = { duplicates: 0, infeasible: 0 };
  let placed = 0;
  let attemptFailures = 0;
  const targetRows = cellRows;
  const formulaShare = formulaShareFor(task, flags, cfg);
  const formulaCount = splitCounts(targetRows, [formulaShare, 1 - formulaShare])[0];
  const familyPlan = task === "AX1" ? null : familyQuotaPlan(task, band, formulaCount, cfg, flags, round);
  const uniqueX = task === "COPY" || task === "REPEAT" || (task === "CONCAT" && meta.relation === "equal");
  const familyBefore = {};
  if (familyPlan) {
    for (const fp of familyPlan) {
      let before = 0;
      for (let r = 1; r < round; r++) {
        const q = familyQuotaPlan(task, band, formulaCount, cfg, flags, r);
        const hit = q.find((e) => e.family === fp.family);
        if (hit) before += hit.count;
      }
      familyBefore[fp.family] = before;
    }
  }
  const usedSet = used || new Set();
  let localCounter = rowIdCounter || 0;
  const CONCAT_NON_EQUAL_ORDER = ["contained_xy", "contained_yx", "disjoint", "overlap_prefix", "overlap_suffix"];
  const concatCellRank = task === "CONCAT" ? Math.max(0, CONCAT_NON_EQUAL_ORDER.indexOf(meta.relation)) : 0;
  const anchorStep = (family) => Math.floor(anchorSizeFor(band, family, cfg) / 5);

  for (let i = 0; i < targetRows; i++) {
    let row = null;
    let lastErr = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && row === null; attempt++) {
      const ordinal = (baseOrdinal || 0) + i;
      const rng = deriveRng(cfg.rng_base_seed, "cell", round, cellId, ordinal, attempt, flags && flags.seedSalt ? flags.seedSalt : "");
      let xTokens = null; let yTokens = null; let xAnchor = false;
      try {
        if (task === "AX1") {
          // atomic-atomic witness block: 100 rows total, unique X-Y atom pairs
          if (meta.structure === "atom" && ordinal < 100 && !(flags && flags.panel)) {
            xTokens = [ALPHABET[ordinal % 10]];
            yTokens = [ALPHABET[Math.floor(ordinal / 10) % 10]];
            xAnchor = true;
          } else {
            const family = ax1CellFamily(meta, ordinal);
            const xChoice = formulaX({
              band, family, familySeq: i + (baseOrdinal || 0), attempt, cfg, flags,
              cell: cellId, seedSalt: "core", round, uniqueX: false,
              anchorOffset: 0,
            });
            if (!xChoice) continue;
            xTokens = xChoice.tokens; xAnchor = xChoice.anchor;
            const yBuilt = buildAx1Y({ xTokens, ordinal, attempt, cfg, cell: cellId, round, flags });
            if (!yBuilt) { attemptFailures += 1; continue; }
            yTokens = yBuilt.tokens;
          }
        } else {
          const isFormula = i < formulaCount;
          if (isFormula) {
            if (!familyPlan) continue;
            let famIdx = 0;
            while (famIdx < familyPlan.length - 1 && i >= familyPlan[famIdx].offset + familyPlan[famIdx].count) famIdx += 1;
            const fp = familyPlan[famIdx];
            const familySeq = uniqueX
              ? ((i - fp.offset) + (familyBefore[fp.family] || 0))
              : (task === "CONCAT" ? ((round - 1) * fp.count + (i - fp.offset)) : ordinal);
            const xChoice = formulaX({
              band, family: fp.family, familySeq, attempt, cfg, flags, cell: cellId, seedSalt: "core", round,
              uniqueX,
              anchorOffset: task === "CONCAT" ? concatCellRank * anchorStep(fp.family) : 0,
            });
            if (!xChoice) continue;
            xTokens = xChoice.tokens; xAnchor = xChoice.anchor;
            if (meta.relation === "disjoint" && formulaDistinctAtoms(xTokens) > 9) {
              const alt = localFormula({ band, family: fp.family, salt: "disjoint|" + cellId + "|" + ordinal + "|" + attempt });
              if (formulaDistinctAtoms(alt) > 9) { attemptFailures += 1; continue; }
              xTokens = alt; xAnchor = false;
            }
          } else {
            if (formulaShare >= 1) continue;
            const sx = sequenceX({
              band, ordinal, attempt, cfg, cell: cellId, round,
              relation: meta.relation, flags,
            });
            if (!sx) { attemptFailures += 1; continue; }
            xTokens = sx.tokens; xAnchor = false;
          }
          if (meta.relation === "disjoint" && new Set(xTokens.filter((t) => ALPHABET.includes(t))).size > 9) { attemptFailures += 1; continue; }
          if (meta.relation) {
            const yBuilt = buildConcatY({ xTokens, relation: meta.relation, ordinal, attempt, cfg, cell: cellId, round, flags });
            if (!yBuilt) { attemptFailures += 1; continue; }
            yTokens = yBuilt;
            if (relationClass(xTokens, yTokens) !== meta.relation) { attemptFailures += 1; yTokens = null; continue; }
          }
        }
        if (!xTokens || xTokens.length === 0 || xTokens.length > CAPS.maxOperandTokens) continue;
        if (yTokens != null && (yTokens.length === 0 || yTokens.length > CAPS.maxOperandTokens)) continue;
        if (xTokens.includes(I_TOKEN) && xTokens.length > CAPS.maxFormulaNodes) continue;
        const candidate = buildRow({
          task, cell: cellId, cid: 0, round, split, splitPrefix, xTokens, yTokens,
          xAnchor, yAnchor: false, attempt, cfg, flags, cellOrdinal: ordinal, rowIndex: localCounter + 1,
        });
        if (usedSet.has(candidate.features.row_key)) { rejected.duplicates += 1; row = null; continue; }
        usedSet.add(candidate.features.row_key);
        row = candidate;
        localCounter += 1;
      } catch (err) {
        attemptFailures += 1;
        lastErr = err;
      }
    }
    if (row === null) {
      rejected.infeasible += 1;
      throw new Error("cannot place row " + (i + 1) + "/" + targetRows + " in " + cellId + " (" + task + justLastErr(lastErr) + ")");
    }
    rows.push(row);
    placed += 1;
  }
  return { rows, placed, rejected, attemptFailures, nextRowIdCounter: localCounter };
}

export function generateRound({ round, cfg, used, split = "train", splitPrefix = "tr", flags = {} }) {
  const plan = deriveRoundPlan(round, cfg);
  const base = cellBaseRows(round, cfg);
  const rows = [];
  const stats = {
    round, rows: 0, by_task: {}, by_cell: {}, by_relation: {}, by_structure: {}, by_band: {},
    by_x_kind: {}, by_y_kind: {}, formula_rows: {}, i_operand_rows: {}, anchor_rows: {},
    distinct_x_ids: {}, distinct_x_rows: {}, duplicate_rejects: 0, infeasible_attempts: 0,
  };
  let usedSet = used || new Set();
  const counters = {};
  for (const task of TASKS) {
    stats.by_task[task] = 0;
    const cellRows = plan.tasks[task].cell_rows;
    const cellIds = Object.keys(cellRows).sort();
    for (const cellId of cellIds) {
      const r = generateCellRows({
        task, cellRows: cellRows[cellId], cellId,
        split, splitPrefix, round, cfg, flags, used: usedSet,
        baseOrdinal: (base[cellId] || 0), rowIdCounter: counters[cellId] || 0,
      });
      counters[cellId] = r.nextRowIdCounter;
      stats.duplicate_rejects += r.rejected.duplicates;
      stats.infeasible_attempts += r.attemptFailures;
      for (const row of r.rows) {
        rows.push(row);
        const f = row.features;
        stats.by_task[task] += 1;
        stats.by_cell[cellId] = (stats.by_cell[cellId] || 0) + 1;
        stats.by_band[f.band_x] = (stats.by_band[f.band_x] || 0) + 1;
        if (f.relation_class) stats.by_relation[f.relation_class] = (stats.by_relation[f.relation_class] || 0) + 1;
        if (f.x_structure) stats.by_structure[f.x_structure] = (stats.by_structure[f.x_structure] || 0) + 1;
        stats.by_x_kind[f.x_kind] = (stats.by_x_kind[f.x_kind] || 0) + 1;
        if (f.y_kind) stats.by_y_kind[f.y_kind] = (stats.by_y_kind[f.y_kind] || 0) + 1;
        if (f.x_kind === "formula") stats.formula_rows[task] = (stats.formula_rows[task] || 0) + 1;
        if (row.observation.tokens.includes(I_TOKEN) && f.x_kind === "sequence") {
          stats.i_operand_rows[task] = (stats.i_operand_rows[task] || 0) + 1;
        }
        if (f.x_kind === "formula" || (row.observation.tokens.slice(row.observation.layout.x_start, row.observation.layout.x_start + row.observation.layout.x_len).includes(I_TOKEN))) {
          stats.i_operand_rows[task] = (stats.i_operand_rows[task] || 0) + 1;
        }
        if (row.provenance.content_anchors && row.provenance.content_anchors.x) stats.anchor_rows[task] = (stats.anchor_rows[task] || 0) + 1;
        const xid = row.provenance.content_ids.x;
        stats.distinct_x_ids[xid] = true;
      }
    }
  }
  stats.rows = rows.length;
  stats.distinct_x_count = Object.keys(stats.distinct_x_ids).length;
  delete stats.distinct_x_ids;
  return { rows, stats, plan };
}
