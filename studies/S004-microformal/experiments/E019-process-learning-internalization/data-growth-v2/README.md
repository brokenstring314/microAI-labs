# E019-DG-2 — template-restored, structure-balanced growth corpus

Status: **frozen** 2026-12-13. 65,536 independently verified rows, 16,384 per task
(COPY / REPEAT / CONCAT / AX1), 8 growth rounds, 47 cells. This directory is the
second data-design iteration of E019 data growth; `../data-growth/` (E019-DG-1)
stays frozen and is untouched.

## Why DG-2 exists

An independent audit of DG-1 (reproduced in `DESIGN.md` section 1) found four
defects that are design issues, not correctness errors: basic AX1 expression
shapes collapsed (11 single-implication X in 16,384 rows vs 85/256 in the original
1K D3 corpus), the logic operator `I` appeared only in AX1 operands, the
original computation templates for COPY/REPEAT/CONCAT were dropped from the
reconstructed protocol, and no transfer-withholding variants existed. DG-2
addresses all four; see `DESIGN.md` for the rationale and `reports/` for the
measured outcome.

## What is here

| Path | Content |
|---|---|
| `PROTOCOL-V2.md` | template-restored observation/target contract, caps, feature and cell rules |
| `SCHEMA-V2.md` | row schema, hash recipes, verifier report, manifest shapes, split rules |
| `DESIGN.md` | design rationale, plan arithmetic, frozen coverage floors, caveats |
| `config/` | `design-v2.json` (quotas/anchors/floors/variants), `protocol-v2.json` |
| `src/` | deterministic generator, plan, audit, pipeline, adapter, export, reproduce tools |
| `src/verify/` | **independent** Python verifier (`verify_pool_v2.py`) + selftest, written from the specs only |
| `data/pool/` | 8 round shards + `train-65536.jsonl.gz` + `exports/` (inference/supervision views) |
| `data/candidates/`, `data/manifests/` | per-round candidates, verification, audit, plan, manifest |
| `data/dev/`, `data/diagnostics/` | 512-row dev panel, 768-row structure-OOD diagnostics |
| `data/variants/` | 4 registered 16,384-row transfer/blanking variants |
| `data/adapters/` | DG-1 → template-layout compatibility view (65,536 rows, verified) |
| `state/growth-state.json` | append-only growth state and pool manifest chain |
| `reports/` | per-round growth reports, final audit, research report, topic reports |
| `research/` | design decisions, round notes, independent review record |

## Frozen facts

- rows 65,536; tasks 16,384 each; 47 cells (min cell 680); 8 rounds × 8,192.
- AX1 X structure: atom 1,536; single 1,840; left 4,232; right 4,232;
  balanced 1,696; mixed 2,848. Bands: S 6,144 / M 3,392 / L 3,392 / XL 3,456.
- I-containing formula operands: COPY 6,560; REPEAT 6,560; CONCAT 6,528; AX1 16,384.
- Cross-task anchor population: 1,630 declared operand instances, all appearing
  in all four tasks.
- 41,124 alpha-normalised families (variable-renaming) among 65,536 rows.
- Combined sha256: `a0691839c25251d474c2164e6514e1869758682d809431f0e528b5d1455bf71b`.

## Verification (do not take the AI's word for it)

```
cd data-growth-v2
py -3 src/verify/selftest_v2.py                                   # 129/129 PASS
py -3 src/verify/verify_pool_v2.py --input data/pool/train-65536.jsonl.gz \
       --report tmp/verification.json                             # 65536/65536 pass
node src/tools/reproduce2.mjs                                     # determinism: match
node src/audit/selftest.mjs                                       # (DG-1 suite unchanged)
```

Every artifact (core pool, dev, diagnostics, 4 variants, DG-1 adapter view) was
independently verified; reports live next to each file. The final audit is
`data/manifests/final-audit.json` (status `pass`, 0 error, 0 warn).

## Training consumption

`data/pool/exports/inference-view.jsonl.gz` contains only the observation object
(task marker, template string, token sequence, layout); `supervision-view.jsonl.gz`
adds teacher tokens. Loaders must strip `teacher` for inference runs. Token
vocabulary: `<pad> <eos> SEP x y I` + content `a`-`j`; the task is identified by
the marker, the computation by the template.

## Non-claims

- No learning-value claim: DG-2 is a training condition to be tested.
- Not bit-exact D3 compatibility: token IDs, padding and exact schedules remain
  unrecoverable; old checkpoints need a documented adapter.
- Dev/diag panels are public correlated diagnostics; no sealed final test exists.
- Transfer variants are experimental conditions, not results.
- AI review/QA records are engineering records, not certificates of capability.
