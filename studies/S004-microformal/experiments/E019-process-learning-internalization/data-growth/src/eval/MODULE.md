# src/eval -- evaluation facility (owner: eval-engineer)

Zero-parameter shortcut baselines, the public dev panel (512 rows), the public
diagnostic panels (~1,500 rows), and the registered blanking-variant facility for
E019-DG-1. All code is Node 24 ESM, standard library only, deterministic, and
Windows-safe. Nothing here trains a model or writes into `data/pool`.

Run the selftest:

    node src/eval/selftest.mjs

## Files

| File | Purpose |
|---|---|
| `baselines.mjs` | `evaluateBaselines(rows)` pinned-shape report; zero-parameter policies unigram / copy_shift / first_match / length_only + separately-reported symbolic host reference |
| `panels.mjs` | dev/diag plan descriptors + the `buildAllPanels` pipeline materializer that writes `data/dev/dev-512.jsonl.gz` and the four `data/diagnostics/*.jsonl.gz` files |
| `blanking.mjs` | `buildBlankingVariant(...)` for the registered `config/blanking/*.json` variants (held_out_tags + held_out_features), with a removal/substitution manifest |
| `synth.mjs` | deterministic protocol-valid row materializer (content construction, canonical layout/features/hashes) used when the generator's panel interface is unavailable |
| `common.mjs` | shared row parsing, metric helpers, config loaders |
| `selftest.mjs` | acceptance checks (see the observed output below) |

All modules import only Node stdlib and the Lead-owned `src/protocol.mjs`,
`src/rng.mjs`, `src/util.mjs` read-only. The eval directory does not read or write
the core pool, the state file, or any training artifact.

## 1. `baselines.mjs` -- pinned interface (BUILD_CONTRACT section 2.6)

    evaluateBaselines(rows, options?) -> {
      available: true,
      policies: {
        unigram:            { overall: {exact, token_accuracy, length_rate, length_exact},
                              tasks: {COPY:{...}, REPEAT:{...}, CONCAT:{...}, AX1:{...}},
                              notes: "..." },
        copy_shift:         { overall, tasks, notes },
        first_match:        { overall, tasks, notes, relations: {<relation>: {...}} },
        length_only:        { overall, tasks, notes },
        symbolic_reference: { overall, tasks,
                              reported_as: "host computation, not a learned capability" }
      },
      notes: [ "...", ... ]
    }

`options.fitRows` selects the rows used to estimate the unigram token (the Lead
pipeline calls `evaluateBaselines(passedRows)`, i.e. fits on the evaluated batch;
pass the accepted pool as `fitRows` for audit-grade scores).

Metric definitions (research/METRIC_DICTIONARY.md):

- `exact` -- full target sequence match, including exactly one trailing `<eos>`.
- `token_accuracy` -- aligned token accuracy over `max(|prediction|, |target|)`;
  the target includes `<eos>`; extra emitted tokens are penalised by the
  symmetric denominator.
- `length_rate` (BUILD_CONTRACT name) = `length_exact` (METRIC_DICTIONARY name)
  -- predicted full length (incl `<eos>`) equals target length. Both keys carry
  the same value for policies that always emit one `<eos>`.
- Rates are in [0,1]; a policy that cannot run on a task emits `null` for that
  task and `notes` explains why (no such case in v1).

Policy definitions (all zero-parameter; no learned weights):

- **unigram** -- emit the most frequent target token (fit per task) repeated over
  the output length derived from the observation, then `<eos>`. Content-blind,
  length-aware.
- **copy_shift** -- canonical fixed-offset aligned pointer copy:
  content position *i* copies `observation[(xStart + i) mod |observation|]`
  where `xStart` is the protocol operand start (3 for COPY/REPEAT/CONCAT, 8 for
  AX1), then `<eos>`. COPY exact = 1.0 is **inherent** (copying the operand IS
  the COPY task; METRIC_DICTIONARY says the same about first_match on COPY).
  `evaluateBaselinesDetail` additionally exposes **copy_shift_blind** (shift 0,
  copy the observation prefix) so the Lead/audit can distinguish an aligned
  copy route from a blind prefix copy.
- **first_match** -- copy-by-first-match: for each target operand segment
  (lengths known from the observation layout) copy the FIRST contiguous
  observation window of that length whose tokens are all plausible operand tokens
  (content alphabet; content+I for AX1 formulas); AX1 fixed I outputs copy the
  first observation `I`; the repeated operand segment copies the first
  occurrence of the previously selected operand content. It never compares
  content across roles before selecting. `relations` breaks exact accuracy down
  by CONCAT relation class (`shortcut_baselines.first_match.relation.<relation>`
  in the metric dictionary).
- **length_only** -- correct number of content positions filled with `<pad>`
  (a reserved token that never occurs in targets) then `<eos>`. `length_rate`
  is 1 by construction; `exact`/`token_accuracy` are the content-free floor (0
  by construction).
- **symbolic_reference** -- host prefix-formula/sequence parser recomputes the
  protocol target from the observation. Reported separately as host computation,
  never as a model capability.

Other exports: `evaluateBaselinesDetail(rows, options?)` (per-cell detail +
first_match relation detail + mismatch rows, internal/reviewer view),
`evaluatePolicy(policyId, rows, options?)`, `predictWithPolicy(...)`,
`fitUnigram(rows)`, `BASELINE_POLICY_IDS`, `AUDIT_POLICY_IDS`.

## 2. `panels.mjs` -- dev/diag panels

Plan descriptors (pure data, deterministic):

- `buildDevPanelSpec({count=512})` -- one spec, `target_rows=count`,
  task-balanced (512 -> 128/task), COPY/REPEAT over the four length bands,
  CONCAT over 4 bands x 6 relations, AX1 over the 10 constructible cells
  (S/a-a, S/a-c, S/c-a, S/c-c, M/c-a, M/c-c, L/c-a, L/c-c, XL/c-a, XL/c-c).
  Observed round-1 allocation: S/a-a=3, S/a-c=21, S/c-a=10, S/c-c=10,
  M/c-a=14, M/c-c=14, L/c-a=14, L/c-c=14, XL/c-a=14, XL/c-c=14.
  Requests carry task, cell, band, length/node-count value lists, class mixes,
  pair=null, reserved content-lane and rng-stream labels.
- `buildDiagPanelSpecs({config?})` -- `{spec_version, protocol, target_rows_total:
  1500, panels:[...], reservation, warnings}` with four panels:

| panel_id | rows | material | purpose |
|---|---:|---|---|
| `length-ood` | 180 | extension `DGX-LEN-OOD` | COPY/REPEAT X 25-32 tokens (above the core 24 cap); CONCAT X 25-26 with output content <= 79 |
| `structure-ood` | 360 | core AX1 | structure depth/nesting extremes (chain depth 9-12, i.e. 17-23-token formulas), mixed/imbalanced structures, and seen structure classes in combinations outside the round-1 cell plan; declared OOD relative to the training content rules, not a sealed set |
| `shape-control` | 600 | core AX1 | 300 matched pairs: 150 X-changed pairs (Y content/length held), 150 Y-changed pairs (X held) over bands S/M/L/XL; pair rows share one split_group; matched operand lengths |
| `template-collision` | 360 | core AX1 | 180 matched-target-length pairs: atomic-X row (X = one content atom, target first I must be generated) vs compound-X row (X begins with I, target first I collides with operand content) |

- `buildAllPanelSpecs({config?})` -- both layers plus reservation summary.
- `materializePanelSpecs({config, specs, poolRows, generateRowsForSpec})` -- pure
  in-memory materialization (used by the selftest).

Pipeline entry point (called by `src/pipeline/finalize.mjs` synchronously):

    buildAllPanels({ config, generateCandidates, derivePlan, makeContentRegistry,
                    poolRows, paths })
    -> { status: "materialized",
         dev: { path, rows, sha256, split: "dev" },
         diagnostics: [ { name, path, rows, sha256, protocol_note, split, ood_axes } ],
         warnings: [...], reservation: {...},
         materialized_by, generator_interface_used, generator_args_accepted }

It writes (gzip JSONL, mtime 0 -> reproducible bytes):

    <paths.dev>/dev-512.jsonl.gz       512 rows, 128/task
    <paths.diagnostics>/length-ood.jsonl.gz       180 rows
    <paths.diagnostics>/structure-ood.jsonl.gz    360 rows
    <paths.diagnostics>/shape-control.jsonl.gz    600 rows
    <paths.diagnostics>/template-collision.jsonl.gz 360 rows

Every panel row is a full E019-DG-1 row: canonical snake_case
`observation.layout` from `protocol.canonicalLayoutObject`, `features` from
`protocol.computeFeatures` (`features.row_key` from `util.rowKey`), three
canonical hashes from `util.inputSha256/targetSha256/rowSha256`, canonical
`cell`, `split` dev/diag, unique id, split_group (shared per contrastive pair),
and provenance labels `eval_panel / panel_usage` ("never training rows; never
mixed into data/pool"). Extension (`DGX-LEN-OOD`) rows use canonical layout and
hashes but carry `features.band_x="OOD"` because their lengths are outside the
core bands; they are diagnostic-only and never enter verifier acceptance or the
core pool.

Split/content reservation: content lanes are `panel:dev`, `panel:length-ood`, ... ;
rng streams are `deriveRng(config.rng_base_seed, 'panel', <panel>, <request>,
'slot|pair', i, 'attempt', k)`, distinct from every training-round stream. The
materializer additionally removes/regenerates any row whose canonical content key
(`task|x|y`, the same definition as `src/pipeline/lib.mjs contentKeyOfRow`) or
exact row_key already appears in the provided `poolRows`, so the emitted dev/diag
files are cross-split collision-free against the actual pool. When a cell/content
capacity is exhausted (e.g. the corpus-capped AX1/S/a-a cell), the row count is
repaired inside its task and a deterministic warning is emitted; the observed
selftest run has no warnings.

**Generator interface status (Lead decision, accepted).** The dev/diagnostic
panels are generated independently of the training generator: `buildAllPanels`
materializes them with the deterministic local `src/eval/synth.mjs` builder
(protocol helpers + canonical hash recipes), NOT with `generateCandidates` /
`src/gen` / `src/content`. This is a declared methodological choice -- a panel
produced independently from the training generator is cleaner for diagnostics --
and the panel rows are still protocol-valid E019-DG-1 rows that the verifier
recipe can recompute. `finalize.mjs` calls
`buildAllPanels({config, generateCandidates, derivePlan, makeContentRegistry,
poolRows, paths})` synchronously; the generator arguments are accepted only for
signature compatibility and are recorded in `generator_args_accepted` but are
not used for panel construction. An optional
`generateRowsForSpec({panel, request, count, config})` callback can still be
injected to adopt externally generated rows (re-validated, re-hashed,
re-labelled, collision-checked); the panel materializer itself will not be
changed if generator panel wiring appears later.

Panel provenance: every panel row records
`provenance.created_by = "deterministic-eval-materializer"` and
`provenance.generator_version = "eval-synth-1.0.0"`, so downstream training /
analysis records can tell these rows were not produced by the training generator.

## 3. `blanking.mjs` -- registered blanking variants

    buildBlankingVariant(arg, options?)
      arg: registered config object | config id/path string |
           {config | config_id, trainRows?, poolRows?, generateRowsForSpec?}
      -> { config_id, rows: Row[], manifest: {...} }

Registered configs are read from `config/blanking/*.json` (Lead-owned action
configs, currently BLANK-AX1-ATOMIC / BLANK-CONCAT-EQUAL / BLANK-XL-BAND /
BLANK-CROSS-TASK-REUSE). Supported semantics:

- `held_out_tags` -- canonical SCHEMA 1.2 exposure tags; a row in `task_scope`
  carrying any of them is removed.
- `held_out_features` -- feature-derived selectors, keys AND-combined:
  `task: [..]`, `relation_class: [..]`, `structure_class_contains: ["x_atomic"]`,
  `derived_selector: ["cross_task_content_reuse"]` (operand content shared by
  more than one task in the source rows).
- `substitute_cells` -- cell ids with per-segment `*` wildcards; replacement
  rows are generated in those cells, matched on `match_on` (`task`,
  `band_x`, `band_x_lower`: lower the X band when the removed row's X band is a
  held-out band, otherwise preserve it; rows held out only by a Y-band tag keep
  their X band). If a per-row target band has no matching substitute cell, the
  replacement bands declared by `substitute_cells` are tried (documented fallback;
  the resulting band shift is reported as an expected shift).
- `substitute_tags_forbidden` -- replacement rows must not carry those tags.
- `size` -- variant row count. When the source has more rows than `size`, a
  deterministic stratified selection by (task, band_x) is applied first; the
  manifest records `source_pool_rows` and `source_rows`.
- `tolerance` -- `task_count_max_abs_deviation` and
  `band_count_max_abs_deviation`. Task-count deviations are always checked.
  When `held_out_tags` hold out a length band, the band-distribution change is
  the intended treatment effect: every band delta is recorded under
  `expected_band_shift` instead of being tolerance-checked (the check still
  requires residual=0, exact size, and task-count conformity).

Manifest fields required by the Lead contract:

    { config_id, partition: "data/blanking/<config_id-lower>",
      never_mixed_into: "core-pool", size, removed: [{id, tags}],
      added: [{id, cell}], held_out_tag_residual: <int, must be 0>,
      task_count: {COPY,REPEAT,CONCAT,AX1}, band_count: {S,M,L,XL},
      tolerance_ok: <bool>, manifest_sha256: <sha256 of canonical manifest> }

Also recorded: requested_size, source_rows, source_pool_rows, task_deviation,
band_deviation, expected_band_shift, removed_count, added_count, unmatched_slots,
match_on, held_out_tags, held_out_features, substitute_cells, task_scope,
strategy_id ("BLANK-<CONFIG_ID>"), materialized_by, warnings.

Rows: kept rows are the original pool rows (variant is a separate partition;
they keep their ids); replacement rows get `bk-<config_id>-NNNNNN` ids, new
split_groups, `provenance.blanking_variant / blanking_fill_for / blanking_usage`
labels, protocol features/cell/hashes and `split: "train"` (they are training
variants, not training corpus rows). The source `poolRows` array is never
mutated and no file under `data/pool` is touched. Substitution uses
`src/eval/synth.mjs` when no `generateRowsForSpec` callback is injected.

## 4. `synth.mjs` -- row materializer (internal, used by panels + blanking)

Deterministic construction of protocol-valid rows: `genSequence` (primitive /
repeated / periodic / uniform classes with feasibility-aware fallbacks),
`genFormula` (atom / chain_right / chain_left / mixed / balanced for node counts
1,3,5,7,9,11), `genConcatPair` (six canonical CONCAT relations constructed then
verified by `protocol.relationClass`), `makeRow` (canonical layout, features,
cell, hashes), `sealRow` (recompute hashes after relabelling an injected row).

**Formula cap semantics (corrected globally by the Lead):** for this prefix
grammar an atom is one token; each `I` node adds one token plus its two children,
so total nodes = token length = `2*atoms - 1`, with `CAPS.maxFormulaAtoms = 12`
and `CAPS.maxFormulaNodes = 23`. Valid formula token lengths are the odd values
1..23, mapped to bands by token length: S {1,3,5}, M {7,9}, L {11,13,15},
XL {17,19,21,23} (9-12 atoms). The materializer's `genFormula` constructors
(atom / chain_right / chain_left / mixed / balanced) are verified against
`protocol.formulaClass`; `balanced` is realizable at 7 and 15 tokens (atoms 4
and 8) under the every-I-node subtree-difference condition.

## 5. Verified behaviors (node src/eval/selftest.mjs)

149 checks, 0 failures. Highlights:

- Selftest itself is deterministic: two consecutive runs produce byte-identical
  output (SHA256 `5F7EFD6F679FC926D79246E6A035DED99359F1192D6BC8B3DCEC0203C26A5306`).
- Baseline fixture (400 rows, 100/task, schema-valid): unigram exact 0.0075
  ("near 0.01"); COPY/REPEAT 0.02/0.01; symbolic_reference exact = 1.0
  (per task); length_only length_rate = 1 and exact = 0 by construction;
  copy_shift COPY exact = 1.0 and first_match COPY exact = 1.0 (documented
  aligned-copy routes, not data defects); rates bounded [0,1]; JSON-serializable
  and deterministic; empty input handled; `fitRows` option honored.
- Panel specs: dev 512 rows / 128 per task with all 10 AX1 cells including
  AX1/XL/c-a and AX1/XL/c-c, scaling and rejection checks, deterministic; diag
  total 1500 with the four required panels (180/360/600/360), DGX-LEN-OOD
  bounds, 150+150 shape-control pairs and 8 template-collision families
  (5/1, 7/3, 9/5, 11/7, 13/9, 17/13, 21/17, 23/19 atomic/compound Y node
  counts, 180 pairs), distinct content lanes.
- Panel materialization: files named and sized exactly as the Lead contract;
  rows readable back; dev task-balanced; all core rows schema-valid
  (canonical snake_case layout, features recomputation, cell, hashes) including
  XL AX1 formulas; extension rows carry canonical layout+hashes and OOD labels;
  300 complete shape-control pairs with held operand/lengths verified; 180
  complete template-collision matched-target-length pairs; structure-OOD
  formulas satisfy nodeCount<=23 and atoms<=12; zero row_key and zero canonical-
  content collisions against the provided poolRows; two independent runs write
  byte-identical gzip files; pool input not mutated; zero materialization
  warnings.
- Blanking: all four registered configs load and build variants of the requested
  size with residual held-out exposure = 0, tolerance_ok = true, consistent
  removed/added manifests + manifest_sha256, schema-valid rows, deterministic
  rows/manifest, source pool not mutated; size reduction exercises the
  deterministic stratified selection.

Observed selftest tail:

    ...
    PASS unigram exact is near 0.01 on content rows (observed 0.0075)
    PASS unigram COPY/REPEAT exact <= 0.05 (observed 0.02/0.01)
    ...
    149 checks, 0 failures
    SELFTEST OK: node src/eval/selftest.mjs

## 6. Known limits / residual risks

1. **Panels are intentionally generator-independent (Lead decision).**
   `buildAllPanels` uses `src/eval/synth.mjs` (deterministic protocol-valid
   materializer), not the training generator; this is documented above and
   recorded in each row's provenance. Consequence: panel rows are not drawn from
   `src/content` content ids, so cross-split content isolation against the real
   training pool is enforced by the materializer's collision checks (row_key +
   task-scoped canonical content key) rather than by a shared content registry.
   An injected `generateRowsForSpec` remains available but is not required.
2. **copy_shift.COPY exact = 1.0 is inherent.** The aligned fixed-offset copy
   route solves COPY by construction (copying the operand IS the COPY task), so
   it is reported as-is, not as a data defect. Per the Lead's adjudication,
   DG-S01's expectation is now `unigram.COPY.exact <= 0.02` (the earlier,
   unsatisfiable copy_shift.COPY line was removed); `evaluateBaselinesDetail`
   still exposes the `copy_shift_blind` (prefix copy, shift 0) diagnostic if a
   blind-copy score is ever wanted.
3. **unigram fit scope.** The pipeline calls `evaluateBaselines(rows)`, which
   fits the unigram token on the evaluated batch; audit-grade scores should pass
   the accepted pool as `options.fitRows`.
4. **Extension row feature convention.** DGX-LEN-OOD rows keep the canonical
   layout/hashes/row_key but use `features.band_x = "OOD"` (their lengths are
   outside the core bands). They are diagnostic-only, are never accepted by the
   verifier and are never mixed into `data/pool`.
5. **Cross-split collision check scope.** Collision-freedom is enforced for
   exact row_key and the task-scoped canonical content key
   (`task|x|y`, matching `contentKeyOfRow`). Skeleton overlap is reported by the
   audit, not forbidden by this module.
6. **Short-content capacity.** The corpus-capped AX1/S/a-a cell and some len-1
   sequence content can be exhausted by the training pool; the panel materializer
   retries deterministically and repairs deficits inside the same task with a
   warning rather than emitting collisions. The selftest exercises this at small
   scale only; the final 65,536-row pool is the real stress test.
7. **Blanking variants are data, not runs.** The module returns rows + manifest;
   the pipeline must write them under `data/blanking/<config_id>/` and register
   its own audit. Variants are controlled experimental material and must never be
   concatenated with the 65,536-row core pool.
8. **Formula cap semantics now corrected.** `CAPS.maxFormulaAtoms = 12` /
   `CAPS.maxFormulaNodes = 23`; formula nodeCount == token length == 2*atoms-1.
   The eval materializer generated against this corrected contract (AX1/XL cells
   included); any older document text that says "12 nodes" should be read as
   "12 atoms / 23 nodes".
9. **No sealed test set.** Dev/diag are public correlated diagnostics, not
   independent confirmation; `buildAllPanels` does not and must not create a
   sealed final evaluation set.

## 7. Integration notes for the Lead

- `src/pipeline/run-round.mjs` and `src/pipeline/build-packet.mjs` already call
  `evaluateBaselines(rows)`; the pinned shape is emitted, including the
  `symbolic_reference.reported_as` host-computation label.
- `src/pipeline/finalize.mjs` imports `buildAllPanels` from this module and calls
  it synchronously when `generateCandidates` + `makeContentRegistry` exist;
  `buildAllPanels` writes the dev/diag gz files itself and returns the
  `{status, dev, diagnostics}` record stored in `FINAL-CORPUS.json`.
- The audit may consume `evaluateBaselinesDetail` for per-cell/relation scores;
  the compact pinned object is the pipeline contract.
