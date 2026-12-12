# E019-DG-1 — data and record schema (v1)

Machine-readable contract for the growth pipeline, the independent verifier,
the audit suite and all AI research records. All JSON is UTF-8, one object per
line (JSONL) for row collections; manifests and reports are pretty-printed
JSON/Markdown.

## 1. Candidate / pool row

~~~json
{
  "id": "dg-r01-000123",
  "protocol": "E019-DG-1",
  "task": "AX1",
  "split": "train",
  "split_group": "tr-g000017",
  "round": 1,
  "strategy_id": "DG-S02",
  "cell": "AX1/XL/atomic-compound",
  "observation": {
    "task_marker": "AX1",
    "tokens": ["AX1","I","x","I","y","x","SEP","x","I","a","b","SEP","y","a"],
    "layout": { "x_start": 8, "x_len": 3, "y_start": 13, "y_len": 1 }
  },
  "teacher": { "tokens": ["I","I","a","b","I","a","I","a","b","<eos>"], "eos": true },
  "features": {
    "len_x": 3, "len_y": 1, "len_out": 9,
    "band_x": "S", "band_y": "S",
    "content_class_x": "balanced", "content_class_y": "atom",
    "structure_class": "x_compound|y_atomic",
    "relation_class": null,
    "exposures": ["ax1.x1","ax1.x2","ax1.y","x.length_band:S"],
    "row_key": "task + U+001E + joined observation tokens + U+001E + joined target tokens"
  },
  "provenance": {
    "generator_version": "dg-gen-1.0.0",
    "content_ids": { "x": "seq-001234", "y": "fml-000042" },
    "rng_stream": "gen:r01:cell=AX1/XL/atomic-compound:idx=57",
    "created_by": "deterministic-generator"
  },
  "hashes": { "input_sha256": "...", "target_sha256": "...", "row_sha256": "..." }
}
~~~

Required fields: id, protocol, task, split, split_group, round, strategy_id,
cell, observation, teacher, features, provenance, hashes. Optional: none in
v1. The observation object is the only thing a model may read at inference;
teacher/features/provenance are supervision/metadata and must be stripped by
the exporter for inference runs (the row already keeps them structurally
separate; there is no combined flat record).

### 1.1 Feature vocabulary

| Feature | Values | Computed from |
|---|---|---|
| len_x, len_y | 1..24 (y=0 for COPY/REPEAT) | token sequences |
| len_out | target tokens excluding <eos> | target |
| band_x, band_y | S/M/L/XL | length bands |
| content_class_x/y | sequence: primitive/repeated/periodic/uniform; formula: atom/chain_right/chain_left/balanced/mixed | content construction |
| structure_class | AX1: x_atomic or x_compound, y_atomic or y_compound, joined by '|'; CONCAT: X/Y shape; COPY/REPEAT: '-' | operands |
| relation_class | CONCAT only: equal / overlap_prefix / overlap_suffix / contained_xy / contained_yx / disjoint | canonical operand strings |
| exposures | list of exposure tags | layout + content |
| row_key | canonical join of task + observation tokens + target tokens | deterministic |

### 1.2 Feature recomputation algorithms (canonical)

The independent verifier must reproduce these definitions from this document
(not by importing src/protocol.mjs). A row whose recomputed feature disagrees
with the recorded feature is rejected.

- len_x, len_y, len_out: len_x = token count of the X tokens extracted from the
  observation layout; len_y = token count of Y for CONCAT/AX1 and 0 otherwise;
  len_out = teacher.tokens.length - 1 (every target ends with exactly one <eos>).
- band_x, band_y: S=[1,5], M=[6,10], L=[11,16], XL=[17,24] applied to len_x /
  len_y; band_y is null for COPY/REPEAT.
- sequence content class (COPY/REPEAT/CONCAT operands): len 1 -> uniform;
  all tokens equal -> uniform; else find the smallest period p with
  2 <= p <= floor(len/2) such that t[i] == t[i-p] for every i in [p, len);
  if found -> periodic; else if any token value occurs at least twice ->
  repeated; else -> primitive.
- formula content class (AX1 operands): parse prefix F ::= atom | I F F and
  require exactly one complete formula (no leftovers). nodeCount: atom=1, I
  node = 1 + left + right; for a prefix formula nodeCount equals the token
  length and equals 2*atomCount-1. depth: atom=1, I node = 1 + max(left, right).
  Compute bottom-up per-node FLAGS: atom = leaf; spineRight(node) = node is I,
  left child is atom, and right child is atom or spineRight; spineLeft(node) =
  node is I, right child is atom, and left child is atom or spineLeft;
  balanced(node) = every I node in the subtree satisfies
  |nodeCount(left) - nodeCount(right)| <= 1. Class of the whole formula:
  atom if nodeCount==1; else chain_right if the root flag spineRight; else
  chain_left if the root flag spineLeft; else balanced if the root flag
  balanced; else mixed. Precedence is exactly atom > chain_right > chain_left >
  balanced > mixed. Example: I(I(a,b),c) is chain_left under this flag rule
  (inner I(a,b) has both spine flags, the root has spineLeft because its left
  child has the spineLeft flag).
- structure_class: "-" for COPY/REPEAT; otherwise two parts joined by "|"
  (X part first), each part "x_atomic"/"x_compound"/"y_atomic"/"y_compound"
  with atomic = operand token length 1 and compound = length >= 2.
- relation_class (CONCAT only; null otherwise), precedence order:
  1 equal (x == y as strings); 2 contained_xy (len(x) > len(y) and x contains y
  as contiguous substring); 3 contained_yx (symmetric); 4 overlap_prefix
  (non-empty common prefix); 5 overlap_suffix (non-empty common suffix);
  6 disjoint (X and Y token sets have no shared token value); 7 mixed_overlap
  (anything else; not used by the v1 cell grid, the generator must avoid it in
  relation cells).
- exposures (canonical set; verifier compares as a set):
  role tags: COPY ["copy.x"]; REPEAT ["repeat.x_prefix","repeat.x_suffix"];
  CONCAT ["concat.x_first","concat.x_last","concat.y"];
  AX1 ["ax1.x1","ax1.x2","ax1.y"];
  for AX1 only: "ax1.route.copy_I_possible" if the first X token is "I", else
  "ax1.route.generate_I_required";
  then "x.length_band:<band_x>" and, for CONCAT/AX1, "y.length_band:<band_y>";
  then "content.x:<content_class_x>" and, for CONCAT/AX1,
  "content.y:<content_class_y>";
  then for AX1 only "structure.x_atomic" if len_x==1 else "structure.x_compound",
  and the same for y.
- cell: task + "/" + band_x, plus for CONCAT "/" + relation_class and for AX1
  "/" + shape, where shape = ("a" if len_x==1 else "c") + "-" + ("a" if len_y==1
  else "c"). Atomic-formula X has length 1, so no AX1 "a*-" cell exists outside
  band S. A row's cell must equal this recomputation.

### 1.3 Hashes (canonical recipes)

All hashes are lowercase hex SHA-256 of a UTF-8 string:
- input_sha256 = SHA256(joinTokens(observation.tokens)), where joinTokens joins
  token strings with U+001F (no trailing separator);
- target_sha256 = SHA256(joinTokens(teacher.tokens));
- row_sha256 = SHA256(canonicalJson(row with the "hashes" member omitted)),
  where canonicalJson is compact JSON with object keys sorted lexicographically
  at every level, arrays in order and no whitespace (src/util.mjs canonicalJson);
- row_key (also used by audit/dedupe) = task + U+001E + joinTokens(observation
  tokens) + U+001E + joinTokens(teacher tokens).

src/util.mjs exposes inputSha256 / targetSha256 / rowSha256 helpers implementing
exactly these recipes; the generator must use them. The verifier recomputes all
three hashes and the row_key and rejects mismatches.

Exposure tag vocabulary v1 (canonical ordered list defined in section 1.2; the
verifier compares the set):
role tags: 'ax1.x1', 'ax1.x2', 'ax1.y', 'copy.x', 'repeat.x_prefix',
'repeat.x_suffix', 'concat.x_first', 'concat.x_last', 'concat.y';
band tags: 'x.length_band:<S|M|L|XL>', 'y.length_band:<S|M|L|XL>';
AX1 route tags: 'ax1.route.generate_I_required', 'ax1.route.copy_I_possible';
content tags: 'content.x:<class>', 'content.y:<class>';
AX1 shape tags: 'structure.x_atomic', 'structure.x_compound',
'structure.y_atomic', 'structure.y_compound'.

## 2. Round artifacts

Per round r (1-based; genesis round is round 1):

| Path | Content |
|---|---|
| data/candidates/round-XX.candidates.jsonl | all generated candidates (accepted + rejected), uncompressed scratch |
| data/candidates/round-XX.verification.json | independent verifier report |
| data/candidates/round-XX.audit.json | pre-acceptance audit metrics |
| data/pool/round-XX.jsonl.gz | accepted rows for this round (gzip JSONL) |
| data/manifests/round-XX.manifest.json | counts, hashes, cell quotas, strategy mix |
| research/round-XX/ | AI review packet + review + decision + proposals (section 5) |
| state/growth-state.json | global growth state (section 6) |

## 3. Independent verification report

~~~json
{
  "protocol": "E019-DG-1",
  "verifier": { "implementation": "python", "version": "verify-1.0.0" },
  "input_file": "data/candidates/round-01.candidates.jsonl",
  "input_sha256": "...",
  "checked": 9000, "passed": 8560, "failed": 440,
  "failures_by_reason": { "target_mismatch": 12, "malformed_layout": 0 },
  "failure_samples": [ { "id": "dg-r01-000004", "reasons": ["target_mismatch"] } ],
  "passed_ids_sha256": "...",
  "status": "pass" 
}
~~~

The verifier (Python) is the only authority for row correctness. It writes one
report per candidate file; the pipeline refuses to accept rows not listed in
passed_ids.

## 4. Audit report

~~~json
{
  "round": 1,
  "pool_size_after": 8192,
  "uniqueness": { "exact_duplicate_rows": 0, "row_key_duplicate_rows": 0 },
  "coverage": { "cell_counts": {"...": 12}, "min_cell_count": 0, "empty_cells": [] },
  "length_distribution": { "COPY": {"S": 0} },
  "leakage": { "cross_split_exact": 0, "cross_split_content": 0 },
  "shortcut_baselines": { "copy_shift": {"COPY": 0.0}, "unigram": {} },
  "address_fixity": { "AX1.x1": 1.0 },
  "novelty": { "new_content_ids": 0, "reused_content_ids": 0 },
  "determinism": { "regenerated_rows": 8192, "hash_match": true },
  "warnings": []
}
~~~

## 5. AI research records

Per round directory research/round-XX/:

- `packet.json` — the review packet built by the pipeline (structured stats,
  stratified sample of <=80 rows with full tokens, anomaly rows, baseline
  scores, coverage deltas, open questions; no full corpus in context).
- `review.json` — the AI reviewer's verdict: per-check findings with
  classification `verified_metric` vs `hypothesis`, decisions
  (accept / reject / reweight / add_strategy / retire_strategy / regenerate),
  reasons, confidence, and a list of `unresolved` questions.
- `proposals.json` — new strategy proposals or strategy mutations (schema in
  section 5.1).
- `decision.json` — the Lead adjudication applied to the next round: accepted
  proposals, strategy weight changes, cell quota changes, rejection filters, and
  the exact config diff hash.
- `review.md` — narrative balance sheet shared with humans.

Research-level files: `research/GENESIS_ANALYSIS.md`,
`research/ROUND_INDEX.md`, `RESEARCH_LOG.md`, `STRATEGY_EVOLUTION.md`.

### 5.1 Strategy record

~~~json
{
  "strategy_id": "DG-S02",
  "version": 1,
  "name": "AX1 template decoupling",
  "status": "active|probation|retired",
  "proposed_by": "AI-researcher",
  "introduced_round": 2,
  "design_motivation": "...",
  "target_capability": "content-conditioned role addressing",
  "targeted_failure_modes": ["template token copy shortcut","position memory"],
  "generation_rules": { "cell_weights": {}, "content_rules": {}, "filters": [] },
  "potential_limitations": "...",
  "verifiable_expectations": [ { "metric": "shortcut_baseline.copy_shift.ax1", "expected": "<= 0.05" } ],
  "observed_effect": { "round": 2, "metrics": {} },
  "retired_reason": null
}
~~~

## 6. State file

~~~json
{
  "protocol": "E019-DG-1",
  "generator_version": "dg-gen-1.0.0",
  "config_sha256": "...",
  "current_round": 1,
  "accepted_rows": 8192,
  "remaining_to_65536": 57344,
  "strategy_library_version": 1,
  "strategy_library_sha256": "...",
  "pool_manifest_chain": [ { "round": 1, "rows": 8192, "sha256": "..." } ],
  "rounds": { "1": { "status": "accepted", "candidate_sha256": "..." } },
  "rng_base_seed": 20261212,
  "last_updated_utc": "..."
}
~~~

State updates are append-only per round; a rerun of the same round must produce
byte-identical artifacts or be rejected (see determinism audit).

## 7. Uniqueness and split isolation keys

- `row_key` = task + U+001E + joinTokens(observation.tokens) + U+001E +
  joinTokens(teacher.tokens), with joinTokens joining token strings by U+001F
  (exactly src/util.mjs rowKey). Exact row duplicates are forbidden in the pool
  and across splits.
- `content_key(operand)` = canonical operand string (sequences: as-is; formulas:
  symbol-preserving canonical prefix string). Cross-split content collisions are
  forbidden for train vs dev/diag by this key; same content across different
  trains rows is allowed but tracked (content reuse is a deliberate design variable).
- `skeleton_key(task, operand)` = structural class with atoms alpha-normalized
  to their first-occurrence index (formulas) or symbol multiset pattern (sequences).
  Same skeleton may cross splits; the leakage audit reports it and does not treat
  skeleton overlap as forbidden (it is a declared correlated-diagnostic risk).

## 8. Determinism

Every row records its rng_stream label. Regenerating a round from
state/growth-state.json + config + strategy library version must reproduce
byte-identical JSONL. The audit's determinism job regenerates all pool rows and
compares SHA256; success is required before final freeze.
