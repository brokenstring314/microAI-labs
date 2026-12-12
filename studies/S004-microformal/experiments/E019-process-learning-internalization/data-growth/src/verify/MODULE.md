# src/verify — independent E019-DG-1 verifier

Owner: verifier-engineer. Independent Python verifier for E019-DG-1 candidate
rows, written from PROTOCOL.md / SCHEMA.md and kept deliberately separate from
the JavaScript generator. This module only *reports* correctness; it never
repairs, rewrites or normalizes a row.

Files:

| File | Purpose |
|---|---|
| `verify_pool.py` | CLI verifier + report writer (Python 3.13 stdlib only) |
| `selftest.py` | black-box end-to-end selftest of the CLI (fixtures + adversarial rows) |
| `MODULE.md` | this document |

## 1. Command

```
py -3 src/verify/verify_pool.py --input <rows.jsonl> --output <report.json> [--max-failures-samples N]
py -3 src/verify/selftest.py
```

`--max-failures-samples` defaults to 50 and must be >= 0.

Exit codes:

- `0` — a verification report was written, regardless of how many rows failed
  (the pipeline reads `status` / `passed_ids`, it does not rely on the exit code
  for row verdicts).
- `2` — CLI / input / output error (missing or unreadable input, non-UTF-8
  input, `--output` equal to `--input`, unwritable output); no report is written.

The verifier reads the input file exactly once, never writes to it, and emits no
timestamps, randomness or wall-clock-dependent content (byte-identical reports
for byte-identical input and identical CLI arguments).

## 2. Report (SCHEMA.md section 3)

```json
{
  "protocol": "E019-DG-1",
  "verifier": { "implementation": "python", "version": "verify-1.0.0" },
  "input_file": "<the --input argument verbatim>",
  "input_sha256": "<sha256 of the input file bytes>",
  "checked": 9000, "passed": 8560, "failed": 440,
  "failures_by_reason": { "<reason>": 0, "...": 0 },
  "failure_samples": [ { "id": "dg-r01-000004", "reasons": ["target_mismatch"], "detail": "..." } ],
  "passed_ids": ["dg-r01-000001", "..."],
  "passed_ids_sha256": "<sha256 of UTF-8 '\n'.join(passed_ids)>",
  "status": "pass"
}
```

- `status`: `"pass"` iff `failed == 0`, else `"fail"`.
- `checked` = number of non-blank JSONL records; every record is either passed
  or failed, so `passed + failed == checked`.
- `failures_by_reason` always contains every reason key of the vocabulary below,
  in fixed order, with counts of *records* having that reason (zeros included).
- `failure_samples` is in input-record order, capped by
  `--max-failures-samples`; it never hides the counts. `detail` is a compact
  diagnostic string for the reasons listed (deterministic).
- `passed_ids` is the acceptance authority used by the pipeline: ids of rows with
  no failure reason, in input order. A row whose id appears more than once in the
  file fails (all rows sharing the id), so duplicate ids never reach it.
- A JSON-parse failure is a failed record with `"id": null` and reason
  `malformed_record`; blank lines are skipped (same as `src/util.mjs readJsonl`).

Reason vocabulary (fixed order):
`malformed_record`, `protocol_mismatch`, `task_mismatch`,
`metadata_mismatch`, `malformed_layout`, `unknown_token`,
`reserved_token_misuse`, `empty_operand`, `operand_cap`,
`malformed_formula`, `formula_cap`, `target_cap`, `eos_violation`,
`target_mismatch`, `feature_mismatch`, `hash_mismatch`, `duplicate_id`,
`internal_error`.

## 3. Checks performed (PROTOCOL.md section 9)

1. **Record/metadata structure**: required top-level fields exist with the right
   types; `protocol == "E019-DG-1"`; `task` in COPY/REPEAT/CONCAT/AX1; `split`
   in train/dev/diag; `split_group` non-empty string; `round` integer >= 1;
   `strategy_id`, `cell`, `id` non-empty strings; `provenance` is an object
   (its field *values* are generator metadata and are not interpreted).
2. **Layout parse and reconstruction** (PROTOCOL.md section 3): the observation
   token sequence is parsed at canonical addresses:
   - COPY/REPEAT: `[TASK, SEP, x, <X>]`, `x_start = 3`;
   - CONCAT: `[TASK, SEP, x, <X>, SEP, y, <Y>]`, `x_start = 3`;
   - AX1: `[AX1, I, x, I, y, x, SEP, x, <X>, SEP, y, <Y>]`, template at 1..5,
     `SEP=6`, `x=7`, `x_start = 8`.
   The recorded `observation.layout` must equal the recomputed
   `{x_start, x_len, y_start, y_len}`. For COPY/REPEAT the canonical layout has
   `y_start: null, y_len: null` (null or absent is accepted; `0` is not).
   `observation.task_marker` and `observation.tokens[0]` must agree with `task`.
3. **Well-formedness / caps** (PROTOCOL.md sections 2 and 5): sequence operands
   are non-empty strings over the 10-symbol content alphabet (`a`..`j`); AX1
   operands are exactly one complete prefix formula `F ::= atom | I F F`
   (iterative parser, no leftovers); reserved tokens (`<pad>`, `<eos>`, `SEP`,
   `x`, `y`, `I`, task markers) never occur inside operands; `<pad>`/`<eos>`
   never occur in observations; operand token caps (24 sequence / 24 formula
   tokens) and the AX1 formula node/token-length cap are enforced — formula
   total nodes == token length == 2*atoms-1 <= 23 (12 atoms; CAPS key
   `max_formula_nodes` = 23 compares against the parser's total `nodeCount`);
   target token caps
   (25/49/73/75 incl `<eos>` for COPY/REPEAT/CONCAT/AX1) are enforced.
4. **EOS rules**: `teacher.eos === true`; the teacher target contains exactly one
   `<eos>` and it is the final token; `<pad>` never appears in the target.
5. **Expected-target recomputation and exact comparison** (PROTOCOL.md section 4):
   `COPY: <X> <eos>`; `REPEAT: <X> <X> <eos>`; `CONCAT: <X> <Y> <X> <eos>`;
   `AX1: I <X> I <Y> <X> <eos>`. Token-for-token comparison; any difference is
   `target_mismatch`.
6. **Recomputable features** (SCHEMA.md section 1.2, canonical algorithms): every
   feature is independently recomputed and compared with type-aware equality:
   - `len_x`, `len_y` (0 for single-operand tasks), `len_out = teacher.tokens.length - 1`;
   - `band_x`, `band_y` (S 1–5 / M 6–10 / L 11–16 / XL 17–24; null for single);
   - `content_class_x/y`: sequence = uniform / periodic (smallest period p with
     `2 <= p <= floor(len/2)`) / repeated / primitive; formula = atom /
     chain_right / chain_left / balanced / mixed using the bottom-up flag rules
     of SCHEMA 1.2 (chain_right tested before chain_left; balanced quantifies over
     every I node);
   - `structure_class` (`x_atomic|x_compound|y_*|-`) and `relation_class`
     (CONCAT precedence equal → contained_xy → contained_yx → overlap_prefix →
     overlap_suffix → disjoint → mixed_overlap; null otherwise);
   - `exposures`: recomputed canonical tag list, compared as a **set**;
   - `row_key`: exactly `task + U+001E + joinTokens(observation.tokens) +
     U+001E + joinTokens(teacher.tokens)` (U+001F token join; SCHEMA 1.3 /
     `src/util.mjs rowKey`). No second convention is accepted;
   - `cell`: must equal `task + "/" + band_x` (+ `"/" + relation_class` for
     CONCAT, + `"/" + "a|c-a|c"` shape for AX1).
   Extra feature keys are tolerated; expected keys are mandatory.
7. **Hashes** (SCHEMA.md section 1.3): lowercase-hex SHA-256 recomputation of
   `input_sha256 = sha256(joinTokens(observation.tokens))`,
   `target_sha256 = sha256(joinTokens(teacher.tokens))`,
   `row_sha256 = sha256(canonicalJson(row without the "hashes" member))`
   (compact JSON, object keys sorted lexicographically at every level, arrays in
   order, no whitespace — same as `src/util.mjs canonicalJson`).
8. **Duplicate ids within the file**: every record sharing an id fails
   (`duplicate_id`).

The verifier never accepts an unverified shortcut: everything above is recomputed
from tokens/record content, not trusted from the row.

## 4. Cross-module assumptions / notes

- Class computation follows **SCHEMA.md section 1.2**, not the older
  `src/protocol.mjs formulaClass()`. Concrete divergence (flagged to Lead):
  `X = ["I","I","a","b","c"]` is `chain_left` per SCHEMA 1.2, while the
  current `protocol.mjs` spine-propagation returns `mixed`. Generator rows
  must record the SCHEMA-1.2 classes; otherwise the verifier rejects them
  (`feature_mismatch`).
- AX1 formula cap semantics (Lead correction, CONTRACT_RESOLUTION addendum
  2026-12-12): "node count" means total tree nodes, which equals the token
  length and `2*atoms-1`; 12 atoms => 23 nodes/tokens. The verifier therefore
  caps `nodeCount <= 23` (and separately operand tokens <= 24), so a 23-token
  12-atom formula passes and a 25-token 13-atom formula is rejected
  (`formula_cap`). Boundary fixtures `dg-sv-0019` (pass) and
  `dg-adv-0026` (fail) lock this.
- `split_group`/`provenance` are checked only for presence and type; their
  values (content ids, rng stream labels) are generator metadata.
- `input_file` is echoed exactly as passed on the command line; the report
  itself contains no paths other than that and no timestamps.
- Floats are not part of the row schema and cannot be canonicalized with the
  JavaScript number rule; a record containing a float value is reported as
  `malformed_record`. Integer JSON numbers, strings, booleans, null, arrays and
  objects are fully supported.
- Out of scope (owned by `src/audit`): split-group family consistency,
  cross-split leakage, cell quotas/coverage, strategy mix, determinism
  regeneration, shortcut baselines. The verifier only decides per-row
  correctness.
- Pipeline interface (`src/pipeline/run-round.mjs`, `src/tools/verify-pool.mjs`,
  `src/pipeline/finalize.mjs`) is compatible: they spawn
  `py -3 src/verify/verify_pool.py --input <candidates.jsonl> --output
  <verification.json>` and consume `status`, `passed_ids`, `checked`,
  `passed`, `failed`.
- Observed throughput: a 9,000-row candidate file (round-size, all valid)
  verified in 1.43 s wall time (Python 3.14.3, local CPU), report 199 KB;
  well inside the 30-minute round budget.

## 5. Selftest — exact command and observed result

Command (run from `data-growth/`):

```
py -3 src/verify/selftest.py
```

Observed (2026-12-12, Python 3.14.3 via `py -3`; stdlib only; 106 checks):

```
...
[ok] valid file: report status pass (observed='pass' expected='pass')
[ok] valid file: checked count (observed=19 expected=19)
[ok] valid file: passed count (observed=19 expected=19)
...
[ok] adversarial file: checked count (observed=27 expected=27)
[ok] adversarial file: every record fails
...
[ok] adversarial file: byte-identical reports across runs
...
[ok] missing input: exit code 2 (observed=2 expected=2)
[ok] input==output guard: exit code 2 (observed=2 expected=2)
[ok] empty file: exit code 0 (observed=0 expected=0)

SELFTEST OK: 106 checks passed; verifier bytes deterministic; valid rows=19 adversarial records=27
```

Exit code 0. Two consecutive runs produced byte-identical stdout
(SHA-256 `2c38fc5653bb743f56891d0fcb00b4a77bcd2643ce7c7a059ba8410682ec2490`),
and the selftest itself asserts that each verifier report is byte-identical
across two runs. `py -3 -m py_compile src/verify/*.py` passes.

Fixture coverage:

- 19 hand-written valid rows: COPY (len 1/S/uniform, S/primitive, XL/periodic),
  REPEAT (S, M/periodic, XL at the 49-token target cap), CONCAT with all six
  relation classes (incl. a disjoint pair with XL Y), AX1 a-a, a-c, c-a and
  c-c including chain_right, chain_left and balanced formulas, plus a 12-atom
  AX1 formula (23 tokens/nodes, cap boundary, must pass; `dg-sv-0019`), plus
  dev-split metadata.
- 27 adversarial records: wrong target, bad layout offset, malformed formula,
  extra EOS, missing EOS, eos flag false, out-of-cap operand, out-of-cap formula
  (13-atom/25-token AX1 boundary partner `dg-adv-0026` must fail with
  `formula_cap`), reserved token in operand, unknown token, empty operand,
  `<pad>` in target,
  feature mismatch (len_x and exposure set), cell mismatch, corrupted
  input/target/row hashes, duplicate id (both rows rejected), invalid JSON,
  missing required field, protocol mismatch, invalid split, task-marker mismatch,
  observation token-0 mismatch, malformed observation order. Each asserts the
  exact expected reason set.
