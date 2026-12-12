// src/tools/verify-artifacts.mjs -- run the independent verifier over dev/diag
// panels and transfer variants, write reports and annotate manifests.

import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson } from "../../../data-growth/src/util.mjs";
import { loadDesignConfig, ROOT } from "../plan2.mjs";
import { runVerifier } from "../pipeline2.mjs";

const cfg = loadDesignConfig();
const out = [];
function verifyFile(file, manifestFile, key) {
  const reportFile = file.replace(/\.jsonl\.gz$/i, ".verification.json");
  const report = runVerifier(path.join(ROOT, file), path.join(ROOT, reportFile), null);
  const rec = { artifact: key, file, rows: report.checked, passed: report.passed, failed: report.failed, status: report.status, report: reportFile };
  if (manifestFile && fs.existsSync(path.join(ROOT, manifestFile))) {
    const mf = readJson(path.join(ROOT, manifestFile));
    mf.verification = { status: report.status, checked: report.checked, passed: report.passed, failed: report.failed, report: reportFile };
    writeJson(path.join(ROOT, manifestFile), mf);
  }
  out.push(rec);
}

const devDir = cfg.paths.dev;
const diagDir = cfg.paths.diagnostics;
if (fs.existsSync(path.join(ROOT, devDir))) {
  for (const f of fs.readdirSync(path.join(ROOT, devDir)).filter((x) => x.endsWith(".jsonl.gz")).sort()) {
    verifyFile(path.join(devDir, f), path.join(devDir, f.replace(/\.jsonl\.gz$/i, ".manifest.json")), "dev");
  }
}
if (fs.existsSync(path.join(ROOT, diagDir))) {
  for (const f of fs.readdirSync(path.join(ROOT, diagDir)).filter((x) => x.endsWith(".jsonl.gz")).sort()) {
    verifyFile(path.join(diagDir, f), path.join(diagDir, f.replace(/\.jsonl\.gz$/i, ".manifest.json")), "diag");
  }
}
if (fs.existsSync(path.join(ROOT, cfg.paths.variants))) {
  for (const v of fs.readdirSync(path.join(ROOT, cfg.paths.variants)).sort()) {
    const dir = path.join(cfg.paths.variants, v);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".jsonl.gz"))) {
      verifyFile(path.join(dir, f), path.join(dir, "variant-manifest.json"), "variant:" + v);
    }
  }
}
const summaryFile = path.join(ROOT, cfg.paths.manifests, "artifact-verification.json");
writeJson(summaryFile, { verified_at: new Date().toISOString(), artifacts: out, status: out.every((o) => o.status === "pass") ? "pass" : "fail" });
console.log(JSON.stringify({ artifacts: out.length, failed: out.filter((o) => o.status !== "pass").length, status: out.every((o) => o.status === "pass") ? "pass" : "fail" }));
for (const o of out) console.log(JSON.stringify(o));
