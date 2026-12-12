// src/pipeline/selfcheck.mjs -- pipeline-level structural recomputation.
// Defence in depth on top of the independent verifier; shared by run-round and accept.

import { buildTarget, CAPS, bandOfLength } from "../protocol.mjs";
import { rowKey } from "../util.mjs";

export function pipelineSelfCheck(row) {
  const reasons = [];
  try {
    const obs = row.observation && row.observation.tokens;
    const tgt = row.teacher && row.teacher.tokens;
    if (!Array.isArray(obs) || !Array.isArray(tgt)) return ["missing token arrays"];
    if (row.observation.task_marker !== row.task) reasons.push("task_marker mismatch");
    if (obs[0] !== row.task) reasons.push("observation does not start with task marker");
    const layout = row.observation.layout;
    if (!layout || typeof layout.x_start !== "number") return reasons.concat(["missing layout"]);
    const x = obs.slice(layout.x_start, layout.x_start + layout.x_len);
    const hasY = row.features.len_y > 0;
    const y = hasY ? obs.slice(layout.y_start, layout.y_start + layout.y_len) : [];
    const expected = buildTarget({ task: row.task, xTokens: x, yTokens: hasY ? y : null });
    if (expected.length !== tgt.length) reasons.push("target length mismatch");
    else if (expected.join("\u001f") !== tgt.join("\u001f")) reasons.push("target mismatch");
    if (tgt[tgt.length - 1] !== "<eos>") reasons.push("target does not end with eos");
    if (tgt.indexOf("<eos>") !== tgt.length - 1) reasons.push("eos not exactly once at end");
    if (tgt.includes("<pad>")) reasons.push("pad in target");
    if (obs.length > CAPS.maxObservationTokens) reasons.push("observation over cap");
    if (tgt.length > CAPS.maxTargetTokens) reasons.push("target over cap");
    if (row.features.len_x !== x.length) reasons.push("len_x mismatch");
    if (hasY && row.features.len_y !== y.length) reasons.push("len_y mismatch");
    if (row.features.len_out !== tgt.length - 1) reasons.push("len_out mismatch");
    if (row.features.band_x !== bandOfLength(x.length)) reasons.push("band_x mismatch");
    if (row.features.row_key !== rowKey(row.task, obs, tgt)) reasons.push("row_key mismatch");
  } catch (err) {
    reasons.push("exception: " + String(err && err.message ? err.message : err));
  }
  return reasons;
}
