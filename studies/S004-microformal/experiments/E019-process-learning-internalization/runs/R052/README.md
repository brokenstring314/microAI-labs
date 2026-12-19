# R052 — DG-1 first condition: reconstructed 1M RelD pilot (seed 42, 512 updates)

Status: **completed** (exploratory single-seed pilot; registered 2026-12-20).
Parent: E019 / S004. Frozen condition: E019-DG-1 (`../data-growth/`).
Owner authorization: the continuing plan accepted on 2026-12-20 ("first train 1M-parameter D
on DG-1, then DG-2 as a second condition"). The 1M budget is used only for this
exploratory pilot, following the D7.1 capacity-control precedent; it does not change
the <=50K micro-model ceiling.

## What this is — and is not

This is a **reconstruction**, not the historical D-RelD source or a recovered checkpoint.
The historical model code, `data.json`, vocabulary mapping and checkpoints were not found
in the repository or session material. The only historical fingerprints used were the
reported width 160, FF 320, 4 heads, 2 encoder + 2 decoder layers, full adjacent-pair RoPE
(base 10000), post-LN, vocab-output decoder and the two trainable parameter counts
96,982 (width 48) and 1,040,022 (width 160). With a 22-symbol vocabulary (19 corpus tokens +
`<pad>`, `<bos>`, `<unk>`) and an output linear **with** bias and **no** final LayerNorm,
one standard post-LN encoder-decoder recipe gives both counts exactly (see
`src/reld_model.py`; verifier: 1,040,022 at width 160, 96,982 at width 48). Parameter count
alone is a weak fingerprint and does not identify the historical architecture uniquely:
other bias/normalisation placements can match the same totals. Token ids, BOS convention,
weight initialisation and optimisation internals are this run's own choices.

Consequently: **no claim of historical-compatible checkpoint, no comparison of absolute
numbers with D-D3/D7.1, and no claim that outcomes reproduce D6/D7.1.** This pilot is a
self-contained, reproducible test of whether this documented model learns DG-1 under the
historical D3-scale budget.

## Registered configuration (`config.json`)

| Item | Value |
|---|---|
| Model | `RelD-reconstruction-1M`: width 160, FF 320, 4 heads (head dim 40), 2 enc + 2 dec, full RoPE base 10000, post-LN, GELU, dropout 0 |
| Parameters | 1,040,022 trainable, 0 frozen |
| Vocabulary | 22 = 19 DG-1 tokens + `<pad>` + `<bos>` + `<unk>` (ids: corpus tokens 0-18, pad 19, bos 20, unk 21) |
| Init | seed 42; Linear xavier_uniform_, bias 0; Embedding N(0,0.02); LayerNorm ones/zeros |
| Data | `data-growth/data/pool/train-65536.jsonl.gz` sha256 `504620dd…1609c` (65536 rows) |
| Sampled train | 1024 of 65536: `random.Random(42).shuffle(range(65536))[:1024]`; reshuffled per epoch with seed 43; R053 uses the same sampled **index positions** on DG-2 (different corpus, different row content) |
| Batch | 32 (32 updates/epoch, 16 epochs, 512 updates) |
| Optimizer | AdamW lr 1e-3, wd 0.01, betas 0.9/0.999, eps 1e-8, grad clip 1.0 |
| Loss | cross-entropy over target tokens incl `<eos>`, ignore pad; decoder input `[<bos>] + tgt[:-1]` |
| Compute | CPU, 4 threads, float32, Windows, Python 3.12.12, torch 2.15.0+cpu |

## Results (final update 512)

Free-running greedy exact match (all target tokens incl `<eos>`, output cap 80) and
teacher-forced token accuracy over valid gold tokens incl `<eos>`. The final checkpoint
was fixed in advance; panels were not used for selection.

| Panel | Exact | Rate | TF tokens | TF acc |
|---|---:|---:|---:|---:|
| dev-512 | 159/512 | 31.1% | 10617/12706 | 0.8356 |
| length-ood | 31/180 | 17.2% | 7246/9282 | 0.7807 |
| shape-control | 10/600 | 1.7% | 19847/23032 | 0.8617 |
| structure-ood | 7/360 | 1.9% | 11632/13850 | 0.8399 |
| template-collision | 126/360 | 35.0% | 6123/6528 | 0.9380 |

dev-512 by task: COPY 124/128, REPEAT 14/128, CONCAT 5/128, AX1 16/128.
dev-512 by band: S 61/147, M 33/122, L 33/122, XL 32/121.

Learning curve (dev-512 exact at the saved checkpoints, updates 64…512):
65, 115, 139, 135, 145, 113, 149, 159. The curve is non-monotone; the final
checkpoint is reported because it is the pre-declared endpoint, not because it scores best.

Controls (post-hoc, `artifacts/controls.json`):
- protocol oracle (symbolic, uses task marker and layout only): 512/512 dev, 180/180, 600/600, 360/360, 360/360 — the panels are protocol-solvable, so 100% is the ceiling;
- untrained seed-42 init: 0/512 dev exact (279/12706 TF);
- fit to the 1024 training rows at update 512: 494/1024 greedy exact (26,048 TF tokens).

Training: final logged minibatch loss 0.322997 (update 512); 84.8 s pure train,
36.2 s evaluation for all five panels. Determinism: a fresh repeat run reproduced the
bit-identical final checkpoint sha256 `1cef8632…dc58` (and the same loss).

## Files

- `config.json` — frozen registration (written before training).
- `src/reld_model.py`, `src/data.py`, `src/train_r052.py`, `src/eval_r052.py`, `src/controls_r052.py`.
- `artifacts/ckpt_0064.pt … ckpt_0512.pt` — 8 full checkpoints (model, optimizer, vocab, metadata; 12.6 MB each, git-ignored, present locally only).
- `artifacts/train_meta.json`, `train_log.jsonl`, `train_ids.json`, `train_stdout.txt`, `eval_stdout.txt`.
- `artifacts/eval_final/` — per-panel JSON incl per-row outputs and breakdowns; `eval_dev_step*/` — dev curves only.
- `artifacts/controls.json` — oracle, untrained, train-fit.
- `SHA256SUMS` — checksums of tracked files.

Binary checkpoints are git-ignored by repo policy and were not committed; all metrics, config,
code and per-row predictions are in Git. A full archive is available locally at
`runs/R052/artifacts/`.

## Caveats

- Reimplementation, not recovery (see above). Single seed; no multi-seed replication.
- Only 1024 of 65536 DG-1 rows were seen (random sample; task counts 237/244/265/278,
  rounds 1-8 all represented). This is the historical D3-scale data budget, not a claim
  that 1M on 65K rows was tested.
- Dev/diagnostics are public, correlated panels generated separately; not a sealed test.
  dev X-token-string overlap with the 1024 used training rows is 36; exact observation and id overlap 0.
- In this run R052 is DG-1; R053 is the paired DG-2 condition. Neither includes the DG-2
  transfer variants, the DG-1 template adapter, or the DG-2 structure-OOD panels.
- 1M is used here as the owner-approved exploratory capacity exception; no H1 claim.