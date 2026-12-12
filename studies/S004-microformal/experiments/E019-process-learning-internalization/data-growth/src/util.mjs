// src/util.mjs -- shared utilities for the E019 data-growth pipeline.
// Node >= 18, no external dependencies. Owned by Lead.

import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const TOKEN_SEP = "\u001f";
export const RECORD_SEP = "\u001e";

export function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function sha256File(filePath) {
  return sha256Hex(fs.readFileSync(filePath));
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

export function joinTokens(tokens) {
  return tokens.join(TOKEN_SEP);
}

export function rowKey(task, observationTokens, targetTokens) {
  return task + RECORD_SEP + joinTokens(observationTokens) + RECORD_SEP + joinTokens(targetTokens);
}

// Canonical hash recipes -- see SCHEMA.md section 1.3. The generator MUST use
// these helpers; the independent verifier recomputes the same recipes.
export function inputSha256(observationTokens) {
  return sha256Hex(joinTokens(observationTokens));
}

export function targetSha256(targetTokens) {
  return sha256Hex(joinTokens(targetTokens));
}

export function rowSha256(row) {
  const clone = { ...row };
  delete clone.hashes;
  return sha256Hex(canonicalJson(clone));
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n");
}

export function writeJsonCompact(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value) + "\n");
}

export function readJsonl(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const rows = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length > 0) rows.push(JSON.parse(trimmed));
  }
  return rows;
}

export function writeJsonl(filePath, rows) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

export function writeJsonlGzip(filePath, rows) {
  ensureDir(path.dirname(filePath));
  const text = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
  const buf = zlib.gzipSync(Buffer.from(text, "utf8"), { level: 6, mtime: 0 });
  fs.writeFileSync(filePath, buf);
}

export function readJsonlGzip(filePath) {
  const buf = zlib.gunzipSync(fs.readFileSync(filePath));
  const text = buf.toString("utf8");
  const rows = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length > 0) rows.push(JSON.parse(trimmed));
  }
  return rows;
}

export function isMainModule(importMetaUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return importMetaUrl === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return false;
  }
}

export function utcNow() {
  return new Date().toISOString();
}

export function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function roundTo(value, digits) {
  const f = Math.pow(10, digits);
  return Math.round(value * f) / f;
}

export function summarizeNumbers(values) {
  if (values.length === 0) return { count: 0, min: null, max: null, mean: null, median: null };
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    count: values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    mean: roundTo(sum / values.length, 4),
    median: median(values),
  };
}
