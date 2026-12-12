// src/tools/reproduce.mjs -- byte-exact regeneration of accepted rounds from snapshots.
// Usage: node src/tools/reproduce.mjs [--round N | --all]
// Owned by Lead. A round reproduces iff the regenerated candidate JSONL hash equals
// the hash recorded at generation time (research/round-XX run summary / state).

import fs from "node:fs";
import path from "node:path";
import {
  paths, roundPaths, readJson, sha256File, writeAtomicJsonl,
} from "../pipeline/lib.mjs";
import { canonicalJson, sha256Hex } from "../util.mjs";
import { isMainModule } from "../pipeline/lib.mjs";

async function loadOptional(relPath, exportName) {
  try { const mod = await import(relPath); return typeof mod[exportName] === "function" ? mod[exportName] : null; }
  catch { return null; }
}

function planSha(plan) {
  return sha256Hex(canonicalJson(plan));
}

export async function reproduceRound(round, options = {}) {
  const rp = roundPaths(round);
  const snapshotDir = path.join(paths().manifests, "snapshots", rp.tag);
  if (!fs.existsSync(snapshotDir)) throw new Error("missing snapshot for " + rp.tag);
  const library = readJson(path.join(snapshotDir, "library.json"));
  const config = readJson(path.join(snapshotDir, "growth.config.json"));
  const plan = readJson(rp.planJson);
  const derivePlan = await loadOptional("../gen/plan.mjs", "derivePlan");
  const generateCandidates = await loadOptional("../gen/index.mjs", "generateCandidates");
  const makeContentRegistry = await loadOptional("../content/registry.mjs", "makeContentRegistry");
  if (!derivePlan || !generateCandidates || !makeContentRegistry) throw new Error("generator modules unavailable for reproduction");
  const rePlan = derivePlan({ round, config, library });
  const registry = makeContentRegistry({ seedSalt: "content-v1", config });
  const protocol = await import("../protocol.mjs");
  const generated = generateCandidates({ round, config, library, plan: rePlan, contentRegistry: registry, protocol });
  const tmpPath = path.join(paths().candidates, rp.tag + ".reproduced.jsonl");
  writeAtomicJsonl(tmpPath, generated.rows);
  const reproducedSha = sha256File(tmpPath);
  fs.unlinkSync(tmpPath);
  const returnRows = Boolean(options && options.returnRows);
  const expected = readJson(path.join(paths().state)).rounds[String(round)] || {};
  const expectedSha = expected.candidate_sha256 || expected.generated_sha256 || expected.sha256;
  const planMatch = planSha(rePlan) === planSha(plan);
  return {
    round,
    plan_match: planMatch,
    reproduced_candidate_sha256: reproducedSha,
    expected_candidate_sha256: expectedSha || null,
    match: expectedSha ? reproducedSha === expectedSha && planMatch : null,
    reproduced_rows: generated.rows.length,
    rows: returnRows ? generated.rows : null,
  };
}

if (isMainModule(import.meta.url)) {
  const argv = process.argv.slice(2);
  let round = null;
  for (let i = 0; i < argv.length; i++) if (argv[i] === "--round") round = Number(argv[i + 1]);
  const all = argv.includes("--all");
  const resolve = (r) => (async () => {
    const { loadState } = await import("../pipeline/lib.mjs");
    const state = loadState();
    return { maxRound: state.current_round };
  })();
  const { maxRound } = await resolve();
  const rounds = all ? Array.from({ length: maxRound }, (_, i) => i + 1) : [round];
  const results = [];
  for (const r of rounds) results.push(await reproduceRound(r));
  console.log(JSON.stringify(results, null, 2));
  const failed = results.filter((r) => r.match === false || r.plan_match === false);
  if (failed.length) process.exit(1);
}
