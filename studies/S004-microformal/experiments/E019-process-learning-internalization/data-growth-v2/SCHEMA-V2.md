# E019-DG-2 — data and record schema (v2)

Machine-readable contract for the DG-2 generator, independent verifier, audit
suite and research records. JSON is UTF-8; row collections are JSONL (one object
per line); manifests/reports are pretty-printed JSON/Markdown. This schema
extends `../data-growth/SCHEMA.md` (v1) and keeps its hash recipes byte-compatible.

## 1. Candidate / pool row

```json
{
  "id": "dg2-r01-000123",
  "protocol": "E019-DG-2",
  "task": "AX1",
  "split": "train",
  "split_group": "tr-g000017",
  "round": 1,
  "cell": "AX1/S/single",
  "observation": {
    "task_marker": "AX1",
    "template": "IxIyx",
    "tokens": ["AX1","I","x","I","y","x","SEP","x","I","a","b","SEP","y","a"],
    "layout": { "x_start": 8, "x_len": 3, "y_start": 13, "y_len": 1 }
  },
  "teacher": { "tokens": ["I","I","a","b","I","a","I","a","b","<eos>"], "eos": true },
  "features": {
    "len_x": 3, "len_y": 1, "len_out": 9,
    "band_x": "S", "band_y": "S",
    "x_kind": "formula", "y_kind": "formula",
    "x_structure": "single", "y_structure": "atom",
    "content_class_x": "chain_right", "content_class_y": "atom",
    "structure_class": "x_compound|y_atomic",
    "relation_class": null,
    "exposures": ["ax1.x1","ax1.x2","ax1.y","x.length_band:S","y.length_band:S",
                  "content.x:chain_right","content.y:atom",
                  "structure.x_compound","structure.y_atomic",
                  "template:IxIyx","x.kind:formula","y.kind:formula",
                  "x.structure:single","y.structure:atom"],
    "row_key": "task U+001E observation tokens U+001E target tokens"
  },
  "provenance": {
    "generator_version": "dg2-gen-1.0.0",
    "content_ids": { "x": "fml-Iab", "y": "fml-a" },
    "content_anchors": { "x": true, "y": false },
    "rng_stream": "gen2:r01:task=AX1:cell=AX1/S/single:idx=57:try=0",
    "created_by": "deterministic-generator"
  },
  "hashes": { "input_sha256": "...", "target_sha256": "...", "row_sha256": "..." }
}
```

Required fields: id, protocol, task, split, split_group, round, cell, observation,
teacher, features, provenance, hashes. Row ids: `dg2-r<round:02>-<index:06>`.
Only `observation.tokens` may be shown to a model at inference; teacher/features/
provenance must be stripped by exporters.

`provenance.content_anchors` records whether X/Y came from the declared anchor
pool (section 5.3 of PROTOCOL-V2.md). It is metadata for the audit, not part of
the verifier's correctness checks (the verifier checks content ids and hashes).

## 2. Feature recomputation (canonical)

The verifier reproduces these from PROTOCOL-V2.md and this document; it must not
import generator code.

- Layout: parse the observation exactly per PROTOCOL-V2.md section 3. Task marker
  at index 0; the task-determined template tokens immediately after; `SEP` then
  region label `x`, then `<X>`; for CONCAT/AX1 another `SEP`, region label `y`,
  then `<Y>`. `x_start` / `y_start` must equal the layout object; no extra/missing
  tokens; every token must be in the protocol vocabulary; `<pad>`/`<eos>` may not
  appear in the observation.
- len_x = number of X tokens; len_y = Y tokens or 0 for COPY/REPEAT;
  len_out = teacher.tokens.length - 1.
- band_x / band_y: S [1,5], M [6,10], L [11,16], XL [17,24]; band_y null for COPY/REPEAT.
- kind: formula if (task == "AX1") or (the string contains "I" and parses as exactly
  one well-formed prefix formula F ::= atom | I F F with no leftover tokens);
  else sequence. AX1 operands MUST parse; a non-parsing AX1 operand is a rejection.
  For non-AX1 operands, a string containing "I" that does not parse is sequence.
- formula class (DG-1 algorithm): bottom-up flags; class precedence
  atom > chain_right > chain_left > balanced > mixed; nodeCount = token length = 2*atoms-1.
- sequence class (DG-1): len 1 -> uniform; all tokens equal -> uniform; smallest
  period p in [2, floor(len/2)] with t[i]==t[i-p] -> periodic; else repeated if any
  token occurs >= 2; else primitive.
- x_structure / y_structure: null for kind=sequence. For kind=formula:
  len 1 -> "atom"; len 3 -> "single"; else class chain_left -> "left",
  chain_right -> "right", balanced -> "balanced", mixed -> "mixed".
- content_class: formula class for kind=formula; sequence class for kind=sequence.
- Derived distribution metrics used in reports and audit (not row fields):
  - `reuse_ratio` = rows / distinct X content ids;
  - `i_operand_rows` = rows whose **X** operand contains `I`;
    `any_i_operand_rows` = rows where **X or Y** contains `I` (for COPY/REPEAT the
    two coincide);
  - `alpha_family` = task + U+001E + alpha(X) + U+001E + alpha(Y), where
    alpha(token string) maps every content token to its first-occurrence index
    (0,1,2,…) and keeps `I` unchanged, and alpha(Y) is empty when Y does not
    exist. `alpha_families` is the number of distinct keys; with this exact
    recipe the DG-2 pool has **41,124** families over 65,536 rows
    (rows/family 1.594). Other normalisation readings (e.g. symbol-multiset
    skeletons) give different counts and are different metrics.
- structure_class: "-" for COPY/REPEAT; else "<x>_atomic|<y>_atomic" style using
  operand token lengths (atomic = 1).
- relation_class: CONCAT only, DG-1 precedence: equal; contained_xy; contained_yx;
  overlap_prefix; overlap_suffix; disjoint (no shared token value); mixed_overlap
  (must not appear in DG-2 rows).
- template: "x" (COPY), "xx" (REPEAT), "xyx" (CONCAT), "IxIyx" (AX1).
- exposures (set), DG-1 vocabulary plus v2 tags:
  - role: COPY ["copy.x"]; REPEAT ["repeat.x_prefix","repeat.x_suffix"];
    CONCAT ["concat.x_first","concat.x_last","concat.y"]; AX1 ["ax1.x1","ax1.x2","ax1.y"];
  - AX1 route: "ax1.route.copy_I_possible" if X[0]=="I" else "ax1.route.generate_I_required";
  - "x.length_band:<band_x>", and for CONCAT/AX1 "y.length_band:<band_y>";
  - "content.x:<content_class_x>", and for CONCAT/AX1 "content.y:<content_class_y>";
  - AX1 only: "structure.x_atomic|structure.x_compound",
    "structure.y_atomic|structure.y_compound";
  - "template:<x|xx|xyx|IxIyx>";
  - "x.kind:<formula|sequence>", and for CONCAT/AX1 "y.kind:<...>";
  - "x.structure:<family>" when x_kind=formula; "y.structure:<family>" when y exists
    and y_kind=formula.
- cell: "task/" + band_x; CONCAT adds "/" + relation_class; AX1 adds "/" + x_structure.
  Valid AX1 cells: S/{atom,single,left,right}; M|L|XL/{left,right,balanced,mixed}.
  A row whose recomputed cell differs from `cell` is rejected.

## 3. Hashes and keys (frozen recipes, identical to v1)

- joinTokens(tokens) = tokens joined by U+001F, no trailing separator.
- input_sha256 = SHA256(joinTokens(observation.tokens)).
- target_sha256 = SHA256(joinTokens(teacher.tokens)).
- row_sha256 = SHA256(canonicalJson(row with the "hashes" member removed)),
  canonicalJson = compact JSON, object keys sorted lexicographically at every
  level, arrays in order, no whitespace.
- row_key = task + U+001E + joinTokens(observation.tokens) + U+001E +
  joinTokens(teacher.tokens).
- content ids: series "seq-<tokens joined>" for kind=sequence and
  "fml-<tokens joined>" for kind=formula (DG-1 convention).
- The verifier recomputes all hashes, row_key and content ids and rejects any mismatch.

## 4. Independent verification report

```json
{
  "protocol": "E019-DG-2",
  "verifier": { "implementation": "python", "version": "verify2-1.0.0", "spec": ["PROTOCOL-V2.md","SCHEMA-V2.md"] },
  "input_file": "data/candidates/round-01.candidates.jsonl",
  "input_sha256": "...",
  "checked": 8192, "passed": 8192, "failed": 0,
  "failures_by_reason": {},
  "failure_samples": [],
  "passed_ids_sha256": "...",
  "warnings": [],
  "status": "pass"
}
```

`status` is "pass" only when failed == 0 and checked == the number of rows in the
input file. The pipeline accepts only rows whose ids are in the passed set.

## 5. Round artifacts

Per round r (1..8):

| Path | Content |
|---|---|
| data/candidates/round-XX.candidates.jsonl.gz | generated candidate rows (gzipped; raw candidate sha256 is recorded in the round manifest) |
| data/candidates/round-XX.verification.json | independent verifier report |
| data/candidates/round-XX.audit.json | post-verification audit metrics |
| data/pool/round-XX.jsonl.gz | accepted rows (gzip JSONL) |
| data/manifests/round-XX.plan.json | frozen plan for the round (cells, quotas, derives from config) |
| data/manifests/round-XX.manifest.json | counts, sha256, cell rows, structure mix, content stats |
| reports/round-XX-growth-report.md | short narrative metrics report |
| state/growth-state.json | global state (section 8) |

## 6. Audit report (pre-acceptance)

```json
{
  "round": 1,
  "protocol": "E019-DG-2",
  "rows": 8192,
  "uniqueness": { "row_key_duplicates": 0, "exact_duplicate_rows": 0 },
  "hashes": { "input_sha256_mismatches": 0, "...": 0 },
  "layout": { "template_violations": 0, "layout_mismatches": 0 },
  "caps": { "operand_length_violations": 0, "...": 0 },
  "plan_fidelity": { "cell_rows": {}, "planned_rows": {}, "shortfalls": 0 },
  "structure_mix": { "AX1": { "atom": 0, "single": 0, "left": 0, "right": 0, "balanced": 0, "mixed": 0 } },
  "content": { "distinct_x_content_ids": 0, "rows": 8192, "reuse_ratio": 0.0 },
  "cross_task": { "anchor_instances": 0, "anchor_coverage_min_tasks": 0 },
  "baselines": { "unigram": {}, "position_copy": {} },
  "warnings": []
}
```

Pool-scope audit (final) adds cross-round duplicate, split-leakage and
determinism checks; the FINAL_AUDIT report lists status pass/warn/fail with
counts by severity.

## 7. Transfer variants and panels

- `data/variants/<variant-id>/rounds/*.jsonl.gz` and `variant-manifest.json`
  (`variant`, `condition`, `rows`, `sha256`, `cell_rows`, `structure_mix`,
  `content_overlap_with_core`). Variants are separate corpora, never merged.
- `data/dev/dev-512.jsonl.gz` (split=dev) and
  `data/diagnostics/*.jsonl.gz` (split=diag) are public correlated diagnostics.
- `data/adapters/dg1-template-view.jsonl.gz` + `adapter-manifest.json`
  (source sha256, rows, verifier report). Rows carry their DG-1 id and a
  `provenance.adapter` link; protocol is `E019-DG-2`.

## 8. State file

```json
{
  "protocol": "E019-DG-2",
  "generator_version": "dg2-gen-1.0.0",
  "config_sha256": "...",
  "current_round": 8,
  "accepted_rows": 65536,
  "remaining_to_accepted_total": 0,
  "pool_manifest_chain": [ { "round": 1, "rows": 8192, "sha256": "..." } ],
  "rounds": { "1": { "status": "accepted", "candidate_sha256": "...", "verified": 8192 } },
  "rng_base_seed": 20261213,
  "last_updated_utc": "..."
}
```

State updates are append-only per round. Rerunning a round must reproduce
byte-identical candidate and pool artifacts or be rejected by the determinism
check.

## 9. Uniqueness and split isolation keys

- row_key as section 3: exact duplicates forbidden in the core pool and across
  splits.
- content_key(operand) = kind + "|" + tokens joined. The same content may appear
  across rows and tasks (deliberate, section 5.3 PROTOCOL-V2.md); cross-split
  overlap is measured and reported by the leakage audit (dev/diag are public
  correlated diagnostics).
- skeleton_key(operand) = structural class with atoms alpha-normalised to
  first-occurrence index (formula) or symbol multiset pattern (sequence).
  Skeleton overlap across splits is reported, not forbidden.

## 10. Determinism

Every row records its rng_stream label. Regenerating a round from config +
protocol + state must produce byte-identical JSONL. The final audit regenerates
all 8 rounds and compares SHA256; success is required before the freeze.
