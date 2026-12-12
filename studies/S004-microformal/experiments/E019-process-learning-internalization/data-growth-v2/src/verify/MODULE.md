# src/verify — independent E019-DG-2 verifier

Owner: verifier-engineer. Independent Python verifier for E019-DG-2 rows, written
from `PROTOCOL-V2.md` and `SCHEMA-V2.md` only (the DG-2 spec is the authority;
generator modules were not read). It only *reports* correctness: it never
repairs, rewrites or normalizes a row.

Files:

| File | Purpose |
|---|---|
| `verify_pool_v2.py` | CLI verifier + report/stats writer (Python 3.13 stdlib only) |
| `selftest_v2.py` | black-box end-to-end selftest of the CLI (valid + adversarial fixtures) |
| `MODULE.md` | this document |

## 1. Commands

```
py -3 src/verify/verify_pool_v2.py --input <rows.jsonl|rows.jsonl.gz> --report <report.json> [--max-failures 200] [--stats <stats.json>]
py -3 src/verify/selftest_v2.py
```

- `--input` accepts uncompressed JSONL or gzip JSONL (detected by extension and/or
  the `\x1f\x8b` magic bytes; blank lines are skipped; every other record is
  `checked`).
- `--report` is required; `--max-failures` (default 200, >=0) caps
  `failure_samples` only (counts are complete in `failures_by_reason`).
- `--stats` optionally writes derived-observation statistics (section 5); stats
  never affect row verdicts.
- Exit code: `0` iff the report `status` is `"pass"`; `2` when the report was
  written with `status == "fail"` (some row failed), or for a CLI/input/output
  error (in that case no report is written). The pipeline must treat
  `status == "pass"` as the acceptance authority.

## 2. Report (SCHEMA-V2 section 4)

```json
{
  "protocol": "E019-DG-2",
  "verifier": { "implementation": "python", "version": "verify2-1.0.0",
                "spec": ["PROTOCOL-V2.md", "SCHEMA-V2.md"] },
  "input_file": "<the --input argument verbatim>",
  "input_sha256": "<sha256 of the raw input file bytes (gzip file bytes for .gz)>",
  "checked": 8192, "passed": 8192, "failed": 0,
  "failures_by_reason": {},
  "failure_samples": [],
  "passed_ids": ["dg2-r01-000001", "..."],
  "passed_ids_sha256": "<sha256 of UTF-8 ''.join(id + '\n' for passed ids)>",
  "warnings": [],
  "status": "pass"
}
```

Notes (all Lead-confirmed for the pipeline):

- `passed_ids` is included (input order) even though the SCHEMA example omits it:
  the pipeline needs the passed set; `passed_ids_sha256` is the frozen
  `sha256("".join(id+"\n"))` digest of that list.
- `failures_by_reason` contains only reasons that occurred, in the fixed
  vocabulary order below (no zero-filled keys; SCHEMA example shows `{}` for a
  healthy file). Counts are per record with that reason (a row may have several).
- `failure_samples` are in input-record order, capped by `--max-failures`;
  each entry is `{id, reasons, detail}` (detail is a deterministic diagnostic,
  truncated at 500 chars).
- `status = "pass"` only when `failed == 0` and `checked == number of non-blank
  JSONL records in the file` (both conditions are quoted from SCHEMA-V2 section 4;
  since every record is attempted and counted, the latter holds by construction).
- `input_file` is echoed verbatim; the report contains no timestamps, no wall
  clock and no randomness (byte-identical reports for identical input + args).

Fixed failure-reason vocabulary, in order:

`parse_error`, `bad_task_marker`, `bad_template`, `layout_mismatch`,
`bad_operand_token`, `operand_cap_violation`, `malformed_ax1_formula`,
`target_mismatch`, `eos_error`, `feature_mismatch`, `cell_mismatch`,
`exposure_mismatch`, `hash_mismatch`, `row_key_mismatch`,
`content_id_mismatch`, `protocol_mismatch`, `missing_field`.

## 3. What is checked per row (PROTOCOL-V2 section 10 / SCHEMA-V2 section 2)

1. **Record / metadata** — required fields exist with the right types
   (`id`, `protocol`, `task`, `split`, `split_group`, `round`, `cell`,
   `observation`, `teacher`, `features`, `provenance`, `hashes`);
   `protocol == "E019-DG-2"`; `task` in COPY/REPEAT/CONCAT/AX1; `split`,
   `split_group` non-empty strings; `round` integer >= 1; `cell` non-empty.
2. **Observation layout** (PROTOCOL-V2 section 3) — exact token positions:
   - COPY: `[COPY, x, SEP, x, <X>]`, x_start 4;
   - REPEAT: `[REPEAT, x, x, SEP, x, <X>]`, x_start 5;
   - CONCAT: `[CONCAT, x, y, x, SEP, x, <X>, SEP, y, <Y>]`, x_start 6,
     y_start = 6 + |X| + 2;
   - AX1: `[AX1, I, x, I, y, x, SEP, x, <X>, SEP, y, <Y>]`, x_start 8,
     y_start = 8 + |X| + 2.
   `observation.task_marker` and `observation.tokens[0]` must equal `task`;
   `observation.template` must be present and equal to the task template string
   (`x`/`xx`/`xyx`/`IxIyx`); no unknown observation token, and
   `<pad>`/`<eos>` may not appear in the observation; the `observation.layout`
   object must equal the recomputed `{x_start, x_len, y_start, y_len}` (for
   COPY/REPEAT the canonical layout carries `y_start: null, y_len: null`; null
   or absent is accepted, `0` is not).
3. **Operand domain and caps** (PROTOCOL-V2 section 5.1) — every operand:
   - COPY/REPEAT/CONCAT: non-empty token string over the content alphabet plus
     `I`; length <= 24; any other token -> `bad_operand_token`;
   - AX1: X and Y must each parse as exactly one complete well-formed prefix
     formula `F ::= atom | I F F` (else `malformed_ax1_formula`), token length
     <= 23 and atoms <= 12 (else `operand_cap_violation`), and the same
     24-token operand bound;
   - an operand over the 24-token bound anywhere -> `operand_cap_violation`.
4. **Kind rule** (SCHEMA-V2 section 2) — `formula` iff `task == AX1` or the
   token string contains `I` **and** parses as exactly one well-formed formula;
   otherwise `sequence`. A non-parsing `I`-containing string in
   COPY/REPEAT/CONCAT is a valid **sequence** (not an error); a non-parsing AX1
   operand is rejected.
5. **Target** (PROTOCOL-V2 section 4) — recompute
   `COPY: <X> <eos>`; `REPEAT: <X> <X> <eos>`; `CONCAT: <X> <Y> <X> <eos>`;
   `AX1: I <X> I <Y> <X> <eos>` and compare token-for-token
   (`target_mismatch`). `teacher.eos` must be true, the target must contain
   exactly one `<eos>` as its final token, and no `<pad>` (`eos_error`).
6. **Feature recomputation** (SCHEMA-V2 section 2) — compared exactly with
   type-aware equality:
   - `len_x`, `len_y` (0 for COPY/REPEAT), `len_out = teacher.tokens.length-1`;
   - `band_x`/`band_y` from S[1,5] M[6,10] L[11,16] XL[17,24]; band_y null for
     COPY/REPEAT;
   - `x_kind`/`y_kind` (kind rule above; y_kind null for COPY/REPEAT);
   - `x_structure`/`y_structure` (PROTOCOL-V2 section 5.2: null for sequence
     kind; for formula kind: len 1 -> atom, len 3 -> single, else formula class
     chain_left -> left, chain_right -> right, balanced -> balanced,
     mixed -> mixed);
   - `content_class_x/y` (formula class atom/chain_right/chain_left/balanced/
     mixed for formula kind; sequence class uniform/periodic/repeated/primitive
     for sequence kind; null for absent Y);
   - `structure_class` (`-` for COPY/REPEAT, else `x_atomic|x_compound` style
     from operand token lengths);
   - `relation_class` (CONCAT only: equal; contained_xy; contained_yx;
     overlap_prefix; overlap_suffix; disjoint (no shared token value);
     mixed_overlap (must not appear in a DG-2 cell));
   - `template` (task template string);
   - `row_key` = `task + U+001E + joinTokens(observation.tokens) + U+001E +
     joinTokens(teacher.tokens)` (`row_key_mismatch`);
   - `exposures` as a **set** (`exposure_mismatch`): DG-1 role tags; AX1 route
     tag (`copy_I_possible` iff X[0]=="I", else `generate_I_required`);
     `x.length_band:<band>` and (CONCAT/AX1) `y.length_band:<band>`;
     `content.x:<class>` and (CONCAT/AX1) `content.y:<class>`;
     AX1 `structure.x_atomic|compound` and `structure.y_atomic|compound`;
     `template:<x|xx|xyx|IxIyx>`; `x.kind:<kind>` (and `y.kind` for
     CONCAT/AX1); `x.structure:<family>` (and `y.structure` for CONCAT/AX1)
     when the corresponding kind is formula.
   The formula class is the DG-1/DG-2 canonical bottom-up flag rule
   (atom > chain_right > chain_left > balanced > mixed, with spine flags
   quantified over all I nodes and no depth gate).
7. **Cell** (SCHEMA-V2 section 2 / PROTOCOL-V2 section 7) — recomputed
   `task / band_x`, plus `/ relation_class` for CONCAT and `/ x_structure` for
   AX1; must equal `row.cell` (`cell_mismatch`). A CONCAT row whose recomputed
   relation is `mixed_overlap` is rejected (no DG-2 cell exists for it).
8. **Content ids** (SCHEMA-V2 section 3) — `provenance.content_ids.x`
   (and `.y` for CONCAT/AX1) must equal
   `("fml-"/"seq-") + "".join(tokens)` per operand kind
   (`content_id_mismatch`; missing key/value -> `missing_field`).
   `provenance.content_anchors` and other provenance metadata are audit
   scope and ignored.
9. **Hashes** (SCHEMA-V2 section 3, frozen v1 recipes) —
   `input_sha256 = sha256(joinTokens(observation.tokens))`;
   `target_sha256 = sha256(joinTokens(teacher.tokens))`;
   `row_sha256 = sha256(canonicalJson(row without "hashes"))` with compact,
   key-sorted, no-whitespace JSON; lowercase hex (`hash_mismatch`).

Not checked here (audit scope per the DG-2 spec): duplicate ids / duplicate
row keys within or across files, split-group and split-value validity,
cross-file/split leakage, content-anchor usage, cell/quota coverage, strategy
plan fidelity, determinism regeneration and shortcut baselines. The verifier
decides only per-row correctness.

## 4. Resolved spec ambiguities / deliberate conventions

- **CONCAT offsets**: the original PROTOCOL-V2 section 3 table had
  `x_start = 7 / y_start = 7+|X|+2`, contradicting its own token sequence
  (index 0 marker, template at 1-3, SEP at 4, region label at 5 => X at 6) and
  the `CONCAT observation cap 56 = 8+|X|+|Y|`. The Lead confirmed the table was
  an off-by-one typo; the corrected spec now says `x_start = 6`,
  `y_start = 6+|X|+2`, and the verifier implements exactly that.
- One-operand layouts: `y_start`/`y_len` must be null (generator writes explicit
  nulls); null-or-absent is tolerated, any other value is `layout_mismatch`.
- `observation.template` is required (missing -> `missing_field`, wrong ->
  `bad_template`); `features.template` is independently recomputed.
- A non-parsing `I`-containing operand in COPY/REPEAT/CONCAT is classified
  `sequence`, per the literal kind rule (only AX1 requires formulas).
- Floats are not part of the row schema; a float value anywhere in a row cannot
  be canonicalized by the frozen JS-compatible rule and is reported as
  `parse_error`. Integer/string/bool/null/list/object values are supported.
- `failures_by_reason` and `passed_ids` conventions are the Lead-confirmed
  pipeline contract (see section 2).

## 5. --stats output (derived observations only)

Deterministic JSON, written only when `--stats` is given. It is NOT a
correctness authority; fields are derived from the verifier's own recomputation
where the operands parsed, and from row metadata for the file-level counts:

```json
{
  "protocol": "E019-DG-2",
  "input_file": "<--input argument>",
  "rows": 8192,
  "rows_with_recomputed_operands": 8192,
  "task_counts": {"AX1": 2048, "COPY": 2048, "CONCAT": 2048, "REPEAT": 2048},
  "split_counts": {"train": 8192},
  "template_counts": {"IxIyx": 2048, "x": 2048, "xyx": 2048, "xx": 2048},
  "cell_counts": {"AX1/M/balanced": 212, "...": 0},
  "kind_counts": {"x": {"formula": 0, "sequence": 0}, "y": {"formula": 0, "sequence": 0}},
  "i_operand_rows": {"COPY": 0, "REPEAT": 0, "CONCAT": 0, "AX1": 0},
  "ax1_structure_matrix": {"atom": {"S": 0}, "single": {"S": 0},
                           "left": {"M": 0, "S": 0, "XL": 0}, "...": {}},
  "relation_counts": {"contained_xy": 0, "...": 0},
  "band_matrix": {"x": {"COPY": {"S": 0}}, "y": {"CONCAT": {"M": 0}}},
  "distinct_x_content_ids": 0,
  "x_content_id_rows": 0,
  "x_content_id_reuse_ratio": 0.0,
  "x_content_id_max_reuse": 0,
  "x_content_id_top_reused": [{"content_id": "seq-abc", "rows": 2}],
  "warnings": []
}
```

`i_operand_rows` counts rows whose X or Y token string contains `I` (any kind).
Counts include only rows whose layout parsed far enough to derive the field;
`rows` is the complete checked count.

## 6. Selftest — exact command and observed result

Command (run from `data-growth-v2/`):

```
py -3 src/verify/selftest_v2.py
```

Observed (2026-12-13, Python 3.14.3 via `py -3`; 129 assertions):

```
...
[ok] valid file: status pass
[ok] gzip input: status pass
[ok] adversarial file: exit code 2 (status fail)
...
PASS 129/129: DG-2 verifier selftest (valid rows=21 adversarial records=32)
```

Exit code 0; two consecutive runs produced byte-identical stdout
(SHA-256 `3a7d7c4e6534f66c4a6f4411bc8d315485906354b087e67308277a18b1bbbeee`),
and the selftest itself asserts byte-identical verifier reports across runs.
Fixture coverage: 21 hand-written valid rows (four tasks; template-restored
layouts; formula operands in COPY/REPEAT/CONCAT; an I-containing non-parsing
sequence operand; all six CONCAT relations; AX1 all six structure families incl.
XL/right; dev split) and 32 adversarial records covering every reason in the
vocabulary (wrong target/EOS, template/layout/task-marker mutations, malformed
AX1 formulas X and Y, oversize operands, bad operand tokens, feature/cell/
exposure/hash/row_key/content-id tampering, wrong protocol, missing fields,
forbidden mixed_overlap CONCAT). Also tested: JSONL and gzip input, --stats,
--max-failures cap (counts vs samples), report determinism, input immutability,
empty file, CLI errors and input/report path collision.

Throughput sanity: a 9,000-row all-valid candidate file (round size) verified in
1.67 s wall (report ~208 KB), well inside the round budget.

## 7. Known limits

- No real DG-2 generator output was available when this module was written
  (generator modules were intentionally not read), so integration was validated
  only with independently hand-built fixtures; run the command in section 1 on
  `data/candidates/round-01.candidates.jsonl` for the true cross-module check.
- Duplicate ids/row_keys and all pool/split/leakage/coverage properties are
  audit scope (see section 3).
- The verifier intentionally checks recorded values strictly; it cannot detect a
  row that the generator marked with wrong provenance metadata beyond content
  ids (anchors, rng stream, generator version are unchecked).
- Stats are informational and may miss rows that failed before operand
  extraction (they are still counted in `rows`).
