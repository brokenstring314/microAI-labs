// src/tools/round-metrics.mjs -- print the key round metrics used by AI review.
// Usage: node src/tools/round-metrics.mjs --round N [--json]
// Owned by Lead. Reads the bounded packet only (not the full candidate corpus).
import fs from "node:fs";
import { roundPaths } from "../pipeline/lib.mjs";

const argv = process.argv.slice(2);
let round = null;
for (let i = 0; i < argv.length; i++) if (argv[i] === "--round") round = Number(argv[i + 1]);
if (!Number.isInteger(round)) { console.error("usage: node src/tools/round-metrics.mjs --round N [--json]"); process.exit(2); }
const rp = roundPaths(round);
const p = JSON.parse(fs.readFileSync(rp.packetJson, "utf8"));
const m = p.metrics || {};
const policies = (p.shortcut_baselines && p.shortcut_baselines.policies) || {};
const exact = (name) => policies[name] && policies[name].tasks
  ? Object.fromEntries(Object.entries(policies[name].tasks).map(([t, v]) => [t, v.exact])) : null;
const accepted = {};
for (const [sid, n] of Object.entries(m["pool.strategy_rows"] || {})) accepted[sid] = n;
const out = {
  round,
  totals: p.totals,
  band_share: m["pool.length_band_share"],
  edge_share: m["pool.length_edge_row_share"],
  boundary_share: m["pool.boundary_row_share"],
  ax1_atomic_share: m["pool.ax1.x_atomic_share"],
  ax1_a_a_cell: p.distribution.cell_counts["AX1/S/a-a"],
  mixed_overlap_rows: m["pool.mixed_overlap_rows"],
  relation_counts: p.distribution.relation_counts,
  class_counts: p.distribution.class_counts,
  strategy_rows: accepted,
  strategy_band_share: m["pool.strategy_band_share"],
  length_value_min: m["pool.length_value_min"],
  exact_unigram: exact("unigram"),
  exact_copy_shift: exact("copy_shift"),
  exact_first_match: exact("first_match"),
  first_match_relations: policies.first_match && policies.first_match.relations ? policies.first_match.relations : null,
  uniqueness: { exact_duplicates: p.uniqueness && p.uniqueness.exact_duplicates, content_reuse_top: p.uniqueness && p.uniqueness.content_reuse_top },
  plan_fidelity_deviations: p.plan_fidelity && p.plan_fidelity.deviations,
  address_fixity: p.address_fixity,
  open_questions: p.open_questions,
};
if (argv.includes("--json")) console.log(JSON.stringify(out, null, 2));
else {
  for (const [k, v] of Object.entries(out)) console.log(k + ": " + JSON.stringify(v));
}
