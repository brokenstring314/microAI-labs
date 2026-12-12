# DG-2 data checklist (for a training consumer)

Use this before any DG-2 training run. It is a consumer checklist, not a claim
that the data teaches anything.

## 1. Integrity

- [ ] `sha256(data/pool/train-65536.jsonl.gz)` ==
      `a0691839c25251d474c2164e6514e1869758682d809431f0e528b5d1455bf71b`.
- [ ] The 8 shards `data/pool/round-01..08.jsonl.gz` concatenate to exactly
      65,536 rows and hash to `686b5fede69a6fd84b967c2a3a99e65aaa4f7a1654b5ab1434db920672e29d14`
      as JSONL row text (see `reproduce-check.json`).
- [ ] Your loader re-reads `data/manifests/final-verification.json` and refuses to
      train if `status != "pass"` or `checked != 65536`.
- [ ] Row count per task exactly 16,384; no duplicate ids or row keys.

## 2. Observation-only inference

- [ ] Inference input is `row.observation` only: `task_marker`, `template`,
      `tokens`, `layout`. Never feed `teacher`, `features` or `provenance`.
- [ ] Or use `data/pool/exports/inference-view.jsonl.gz` (observation only).
- [ ] Token vocabulary frozen: `<pad> <eos> SEP x y I` + content `a`-`j`.
      Token ids must be assigned by your own protocol table; do not reuse DG-1/D3
      embedding ids.
- [ ] Layout reconstruction: COPY x_start 4; REPEAT 5; CONCAT 6 (y_start 6+|X|+2);
      AX1 8 (y_start 8+|X|+2). COPY/REPEAT have no Y (layout y fields null).

## 3. Label contract

- [ ] Teacher ends with exactly one `<eos>`; no padding inside rows.
- [ ] COPY/REPEAT/CONCAT operands are token strings (may contain `I`);
      AX1 X and Y are well-formed prefix formulas and the target is the AX1
      schema instance `I X I Y X`.
- [ ] `features`/`cell`/`relation_class`/`x_structure` are metadata; do not feed
      them to the model unless your experiment explicitly defines that input.

## 4. Split hygiene

- [ ] Train on `data/pool/*` (split `train`); model selection on `data/dev/`
      (512 rows, public correlated diagnostic).
- [ ] `data/diagnostics/` is structure-OOD diagnostic material, public; report it
      as correlated, never as an independent confirmation set.
- [ ] No sealed test exists. Do not claim sealed-test performance.
- [ ] Variants (`data/variants/`) are separate training conditions: never mix them
      into the core corpus; report which condition a run used.

## 5. Reporting

- [ ] Report task/band/structure mixes of the data you actually consumed.
- [ ] Report baselines (unigram / position-copy) from `final-audit.json` baselines.
- [ ] State explicitly that DG-2 is a compatible reconstruction, not bit-exact D3,
      and that no learning-value claim is made by the data project itself.
