// research/tools/validate_phase_a.mjs -- phase-A acceptance selftest.
//
// Verifies, deterministically and without writing anything:
//   1. strategies/library.json satisfies the record fields required by
//      strategies/SCHEMA.md section 2, and covers all four tasks with active
//      strategies at round 1.
//   2. The round-1 plan derived twice by research/tools/plan_lib.mjs is
//      identical, sums to config quotas, meets the per-round cell floor and the
//      closed-form capacity guard.
//   3. The seven strategy cards in strategies/cards/ are exactly the bytes the
//      deterministic builder produces from the current library, contain every
//      required card section, and carry each library field verbatim (design
//      motivation, target capability, failure modes, assumptions, limitations,
//      verifiable expectations).
//   4. research/GENESIS_APPENDIX.md exists and contains the required review
//      sections plus at least the minimum number of verified_metric and
//      hypothesis-labelled findings.
//
// Usage:  node research/tools/validate_phase_a.mjs [--verbose]
// Exit 0 = PASS, exit 1 = FAIL. Output is a deterministic JSON report; running
// it twice must produce byte-identical output (phase-A determinism selftest).

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { TASKS } from "../../src/protocol.mjs";
import { buildCards } from "./build_cards.mjs";
import {
  DATA_GROWTH_ROOT,
  canonicalPlanIdentityJson,
  canonicalPlanJson,
  deriveRoundPlan,
  loadConfig,
  loadLibrary,
  strategyCellRows,
} from "./plan_lib.mjs";

const CARD_DIR = path.join(DATA_GROWTH_ROOT, "strategies", "cards");
const APPENDIX_PATH = path.join(DATA_GROWTH_ROOT, "research", "GENESIS_APPENDIX.md");

const CARD_REQUIRED_HEADINGS = [
  "## Design motivation (library record, verbatim)",
  "## Target capability (library record, verbatim)",
  "## Targeted failure modes (library record, verbatim)",
  "## Design hypotheses (library record, verbatim)",
  "## Generation rules (plain language)",
  "### Round-1 plan allocation (independent derivation)",
  "## Potential limitations (library record, verbatim)",
  "## Verifiable expectations (library record, verbatim)",
  "## What would falsify this strategy",
  "## Historical evidence trail (read-only E019 sources)",
  "## Genesis review status",
  "## Record provenance",
];

const APPENDIX_REQUIRED_MARKERS = [
  "# Genesis appendix",
  "## Method and classification",
  "## Verified metrics at genesis",
  "## Contract gaps and inconsistencies",
  "## Hypotheses about the genesis design",
  "## Risks for round 1",
  "## Open questions the first growth round must measure",
  "## Non-claims",
];

const APPENDIX_MIN_VERIFIED = 8;
const APPENDIX_MIN_HYPOTHESIS = 6;

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}

function deepEqualJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

const failures = [];
const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok, detail: detail === undefined ? null : detail });
  if (!ok) failures.push(name + (detail ? " :: " + detail : ""));
}

// ---- 1. Library record completeness -------------------------------------------
const library = loadLibrary();
const config = loadConfig();
const requiredStrategyFields = [
  "strategy_id", "version", "name", "status", "proposed_by", "introduced_round",
  "retired_round", "design_motivation", "target_capability",
  "targeted_failure_modes", "design_hypotheses", "task_shares", "cell_weights",
  "cell_excludes", "content_rules", "potential_limitations",
  "verifiable_expectations", "observed_effect", "retired_reason",
];
const libraryIssues = [];
for (const strategy of library.strategies) {
  for (const field of requiredStrategyFields) {
    if (!(field in strategy)) libraryIssues.push(strategy.strategy_id + " missing " + field);
  }
  if (!["active", "probation", "retired"].includes(strategy.status)) libraryIssues.push(strategy.strategy_id + " bad status");
  if (typeof strategy.introduced_round !== "number") libraryIssues.push(strategy.strategy_id + " bad introduced_round");
  if (strategy.verifiable_expectations.length === 0) libraryIssues.push(strategy.strategy_id + " has no verifiable expectations");
  const ids = strategy.verifiable_expectations.map((e) => e.metric + "|" + e.expected);
  if (new Set(ids).size !== ids.length) libraryIssues.push(strategy.strategy_id + " duplicate expectation");
}
check("library.records.schema", libraryIssues.length === 0, libraryIssues.join("; "));
check("library.version", typeof library.library_version === "number" && library.library_version >= 1, String(library.library_version));
check("library.protocol", library.protocol === config.protocol, library.protocol + " vs " + config.protocol);

const coverage = {};
for (const task of TASKS) {
  coverage[task] = library.strategies.filter(
    (s) => ["active", "probation"].includes(s.status) && (s.task_shares[task] || 0) > 0,
  ).length;
}
check("library.task.coverage", TASKS.every((task) => coverage[task] >= 2), JSON.stringify(coverage));

// ---- 2. Plan derivation ------------------------------------------------------
const planA = deriveRoundPlan({ library, config, round: 1 });
const planB = deriveRoundPlan({ library, config, round: 1 });
check("plan.deterministic", canonicalPlanJson(planA) === canonicalPlanJson(planB), sha256(canonicalPlanJson(planA)));
check("plan.identity.deterministic", canonicalPlanIdentityJson(planA) === canonicalPlanIdentityJson(planB), sha256(canonicalPlanIdentityJson(planA)));
const quotasOk = TASKS.every((task) => {
  const taskCount = planA.tasks[task].count === config.rounds.counts_per_task[task];
  const cellSum =
    Object.values(planA.tasks[task].cell_rows).reduce((a, b) => a + b, 0) === config.rounds.counts_per_task[task];
  return taskCount && cellSum;
});
check("plan.quotas", quotasOk, JSON.stringify(TASKS.map((task) => [task, planA.tasks[task].count])));
check("plan.pool.rows", planA.checks.per_round_pool_rows === config.rounds.accepted_per_round, String(planA.checks.per_round_pool_rows));
check("plan.coverage.floor", planA.warnings.coverage.length === 0, JSON.stringify(planA.warnings.coverage));
check("plan.capacity.guard", planA.warnings.capacity.every((w) => w.ok !== false), JSON.stringify(planA.warnings.capacity.filter((w) => w.ok === false)));
check("plan.allocation", planA.warnings.allocation.length === 0, JSON.stringify(planA.warnings.allocation));
check("plan.cell.round.caps", planA.warnings.cell_round_caps.every((w) => w.ok !== false), JSON.stringify(planA.warnings.cell_round_caps.filter((w) => w.ok === false)));
check("plan.recovery.a-a.excluded", (config.coverage.recovery_rounds_cell_excludes || []).includes("AX1/S/a-a"), JSON.stringify(config.coverage.recovery_rounds_cell_excludes || []));
const minCell = Object.entries(planA.checks.cell_rows).reduce((best, [cell, rows]) => (rows < best[1] ? [cell, rows] : best), ["", Infinity]);
check("plan.min.cell", minCell[1] >= config.coverage.per_round_cell_min, JSON.stringify(minCell));
const perRoundGuard = {};
for (const record of planA.warnings.capacity) perRoundGuard[record.cell] = record.per_round_guard;
const aAPlan = planA.checks.cell_rows["AX1/S/a-a"];
check("plan.ax1.a-a.capacity.margin", aAPlan <= perRoundGuard["AX1/S/a-a"], JSON.stringify({ requested: aAPlan, guard: perRoundGuard["AX1/S/a-a"] }));

// ---- 3. Cards -----------------------------------------------------------------
const builtA = buildCards({ root: DATA_GROWTH_ROOT });
const builtB = buildCards({ root: DATA_GROWTH_ROOT });
check("cards.deterministic", deepEqualJson(builtA.cards, builtB.cards), sha256(JSON.stringify(builtA.cards)));
const libraryIds = library.strategies.map((s) => s.strategy_id).sort();
const cardIds = Object.keys(builtA.cards).sort();
check("cards.cover.library", deepEqualJson(libraryIds, cardIds), JSON.stringify({ libraryIds, cardIds }));

const cardIssues = [];
const cardHashes = {};
for (const strategy of library.strategies) {
  const id = strategy.strategy_id;
  const filePath = path.join(CARD_DIR, id + ".md");
  if (!fs.existsSync(filePath)) {
    cardIssues.push(id + " missing card file");
    continue;
  }
  const onDisk = readText(filePath);
  const rendered = builtA.cards[id] + "\n";
  cardHashes[id] = sha256(onDisk);
  if (onDisk !== rendered) cardIssues.push(id + " disk bytes differ from builder output");
  const text = normalize(onDisk);
  const raw = onDisk;
  for (const heading of CARD_REQUIRED_HEADINGS) {
    if (!raw.includes(heading)) cardIssues.push(id + " missing heading: " + heading);
  }
  if (!raw.startsWith("# " + id)) cardIssues.push(id + " heading does not start with id");
  const verbatim = [
    strategy.design_motivation,
    strategy.target_capability,
    strategy.potential_limitations,
    ...strategy.targeted_failure_modes,
    ...strategy.design_hypotheses,
    ...strategy.verifiable_expectations.map((e) => e.metric),
    ...strategy.verifiable_expectations.map((e) => e.expected),
  ];
  for (const fragment of verbatim) {
    if (!text.includes(normalize(fragment))) cardIssues.push(id + " missing verbatim library fragment: " + normalize(fragment).slice(0, 60));
  }
  for (const metadata of ["strategy_id | " + id, "version | " + strategy.version, "status | " + strategy.status, "introduced_round | " + strategy.introduced_round]) {
    if (!raw.includes(metadata)) cardIssues.push(id + " missing metadata row: " + metadata);
  }
  if (!raw.includes("verified_metric:")) cardIssues.push(id + " has no verified_metric record");
  if (!raw.includes("hypothesis:")) cardIssues.push(id + " has no hypothesis record");
  const sz = strategyCellRows(planA)[id];
  if (sz) {
    const expectedRows = Object.values(sz.task_rows).reduce((a, b) => a + b, 0);
    if (!raw.includes("| " + strategy.task_shares[Object.keys(sz.task_rows)[0]] + " |")) {
      // metadata table does not carry rows; per-task rows are checked below.
    }
    const taskRowText = Object.entries(sz.task_rows)
      .map(([task, rows]) => "| " + task + " | " + rows + " |")
      .join("\n");
    if (!raw.includes(taskRowText)) cardIssues.push(id + " plan task-rows table mismatch");
    for (const [task, cells] of Object.entries(sz.cell_rows)) {
      void task; void cells;
    }
    void expectedRows;
  }
}
check("cards.content", cardIssues.length === 0, cardIssues.slice(0, 12).join("; "));
check("cards.disk.bytes.match.builder", cardIssues.length === 0, "");

// ---- 4. Appendix ---------------------------------------------------------------
let appendixOk = false;
let appendixDetail = {};
if (fs.existsSync(APPENDIX_PATH)) {
  const appendix = readText(APPENDIX_PATH);
  const missing = APPENDIX_REQUIRED_MARKERS.filter((marker) => !appendix.includes(marker));
  const verifiedCount = (appendix.match(/verified_metric/g) || []).length;
  const hypothesisCount = (appendix.match(/hypothesis/g) || []).length;
  appendixOk = missing.length === 0 && verifiedCount >= APPENDIX_MIN_VERIFIED && hypothesisCount >= APPENDIX_MIN_HYPOTHESIS;
  appendixDetail = { missingMarkers: missing, verifiedCount, hypothesisCount, sha256: sha256(appendix) };
} else {
  appendixOk = false;
  appendixDetail = { error: "missing appendix" };
}
check("appendix.exists.and.labelled", appendixOk, JSON.stringify(appendixDetail));

// ---- report --------------------------------------------------------------------
const report = {
  phase: "A",
  validator: "validate_phase_a-1.0.0",
  protocol: config.protocol,
  library_version: library.library_version,
  checks,
  passed: failures.length === 0,
  failures,
  observables: {
    plan_canonical_sha256: sha256(canonicalPlanJson(planA)),
    plan_identity_sha256: sha256(canonicalPlanIdentityJson(planA)),
    plan_summary: {
      per_round_pool_rows: planA.checks.per_round_pool_rows,
      projected_pool_rows: planA.checks.projected_pool_rows,
      min_cell: minCell,
      capacity_violations: planA.warnings.capacity.filter((w) => w.ok === false).length,
      ax1_a_a: {
        requested_round_rows: aAPlan,
        per_round_guard: perRoundGuard["AX1/S/a-a"],
        adjudicated_round_cap: config.coverage.cell_round_caps ? config.coverage.cell_round_caps["AX1/S/a-a"] : null,
        eight_round_projection: aAPlan * config.rounds.total,
        capacity: 100,
      },
    },
    card_sha256: cardHashes,
    appendix: appendixDetail,
  },
};
console.log(JSON.stringify(report, null, 2));
if (failures.length > 0) process.exitCode = 1;
