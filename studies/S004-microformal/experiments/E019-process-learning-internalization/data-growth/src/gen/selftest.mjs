// src/gen/selftest.mjs -- deterministic generator/plan/registry selftest.
// Owner: generator-engineer. Run from data-growth/: node src/gen/selftest.mjs
// Exits 0 only if all checks pass; output is deterministic (no clock/random).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { derivePlan } from "./plan.mjs";
import { generateCandidates } from "./index.mjs";
import { makeContentRegistry } from "../content/registry.mjs";
import { loadConfig, loadLibrary } from "../pipeline/lib.mjs";
import {
  PROTOCOL_ID, TASKS, CAPS, buildObservation, buildTarget, computeFeatures,
  canonicalLayoutObject, allCells, bandOfLength,
} from "../protocol.mjs";
import { canonicalJson, sha256Hex, joinTokens, rowKey, inputSha256, targetSha256, rowSha256 } from "../util.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const config = loadConfig();
const library = loadLibrary();
const checks = [];
function check(name, ok, observed) {
  checks.push({ name, ok: Boolean(ok), observed });
  console.log((ok ? "[ok]  " : "[FAIL] ") + name + (observed === undefined ? "" : "  (" + JSON.stringify(observed) + ")"));
}

// 1. plan determinism + structure
const plan1 = derivePlan({ round: 1, config, library });
const plan2 = derivePlan({ round: 1, config, library });
check("plan deterministic", canonicalJson(plan1) === canonicalJson(plan2));
check("plan identity hash stable", sha256Hex(canonicalJson(plan1)) === sha256Hex(canonicalJson(plan2)));
const canonicalCells = allCells().map((c) => c.cell).sort();
const planCells = Object.values(plan1.tasks).flatMap((t) => Object.keys(t.cell_rows)).sort();
check("plan covers all 42 canonical cells", canonicalCells.length === 42 && canonicalCells.every((c) => planCells.includes(c)), planCells.length);
check("plan per-task counts", TASKS.every((t) => plan1.tasks[t].count === config.rounds.counts_per_task[t]));
check("plan AX1/S/a-a <= round cap", (plan1.tasks.AX1.cell_rows["AX1/S/a-a"] || 0) <= 10, plan1.tasks.AX1.cell_rows["AX1/S/a-a"]);

// 2. generate twice -> byte-identical rows
function generateOnce() {
  const registry = makeContentRegistry({ seedSalt: "content-v1", config });
  return generateCandidates({ round: 1, config, library, plan: plan1, contentRegistry: registry });
}
const a = generateOnce();
const b = generateOnce();
const sha = (rows) => sha256Hex(rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
check("row count >= round target", a.rows.length >= config.rounds.accepted_per_round && a.rows.length <= config.rounds.max_candidate_rows_per_round, a.rows.length);
check("generation byte-identical across runs", sha(a.rows) === sha(b.rows), sha(a.rows).slice(0, 16));

// 3. structural recomputation on a bounded sample
const sample = a.rows.slice(0, 200);
let structErrors = 0;
const seen = new Set();
for (const row of sample) {
  const obs = row.observation.tokens;
  const tgt = row.teacher.tokens;
  const layout = row.observation.layout;
  const x = obs.slice(layout.x_start, layout.x_start + layout.x_len);
  const hasY = row.features.len_y > 0;
  const y = hasY ? obs.slice(layout.y_start, layout.y_start + layout.y_len) : [];
  const expectedObs = buildObservation({ task: row.task, xTokens: x, yTokens: hasY ? y : null });
  const expectedTarget = buildTarget({ task: row.task, xTokens: x, yTokens: hasY ? y : null });
  const expectedLayout = canonicalLayoutObject(row.task, x.length, hasY ? y.length : 0);
  const features = computeFeatures({ task: row.task, xTokens: x, yTokens: hasY ? y : null });
  if (JSON.stringify(expectedObs) !== JSON.stringify(obs)) structErrors++;
  if (JSON.stringify(expectedTarget) !== JSON.stringify(tgt)) structErrors++;
  if (JSON.stringify(expectedLayout) !== JSON.stringify(layout)) structErrors++;
  for (const k of ["len_x", "len_y", "len_out", "band_x", "band_y", "content_class_x", "content_class_y", "structure_class", "relation_class"]) {
    if (JSON.stringify(features[k]) !== JSON.stringify(row.features[k])) structErrors++;
  }
  if (JSON.stringify([...features.exposures].sort()) !== JSON.stringify([...row.features.exposures].sort())) structErrors++;
  if (row.features.row_key !== rowKey(row.task, obs, tgt)) structErrors++;
  if (row.hashes.input_sha256 !== inputSha256(obs)) structErrors++;
  if (row.hashes.target_sha256 !== targetSha256(tgt)) structErrors++;
  if (row.hashes.row_sha256 !== rowSha256(row)) structErrors++;
  if (seen.has(row.id)) structErrors++;
  seen.add(row.id);
  if (obs.length > CAPS.maxObservationTokens || tgt.length > CAPS.maxTargetTokens) structErrors++;
  if (bandOfLength(x.length) !== row.features.band_x) structErrors++;
}
check("sample structural/feature/hash recomputation", structErrors === 0, structErrors);

// 4. no CONCAT mixed_overlap rows; cell ids all canonical
const mixed = a.rows.filter((r) => r.task === "CONCAT" && r.features.relation_class === "mixed_overlap").length;
check("no CONCAT mixed_overlap rows", mixed === 0, mixed);
const badCells = a.rows.filter((r) => !canonicalCells.includes(r.cell)).length;
check("all cells canonical", badCells === 0, badCells);

// 5. near-fixture verifier integration (optional; only reports)
const tmpDir = path.join(ROOT, "state", "_selftest");
fs.mkdirSync(tmpDir, { recursive: true });
const fixturePath = path.join(tmpDir, "gen_selftest_fixture.jsonl");
fs.writeFileSync(fixturePath, sample.map((r) => JSON.stringify(r)).join("\n") + "\n");
check("fixture written for independent verifier", fs.existsSync(fixturePath), fixturePath);
console.log("NOTE: run py -3 src/verify/verify_pool.py --input " + fixturePath + " --output <report> for cross-implementation check.");

const failed = checks.filter((c) => !c.ok);
console.log("");
console.log("SELFTEST " + (failed.length === 0 ? "OK" : "FAILED") + ": " + (checks.length - failed.length) + "/" + checks.length + " checks passed");
if (failed.length) process.exit(1);
