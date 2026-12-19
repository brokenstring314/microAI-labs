# R053 — DG-2 second condition: reconstructed 1M RelD pilot (seed 42, 512 updates)

Status: **completed** (exploratory single-seed pilot; registered 2026-12-20).
Parent: E019 / S004. Frozen condition: E019-DG-2 (`../data-growth-v2/`).
Paired with R052 (DG-1): identical architecture, seed, sampled index positions,
optimizer and update budget; only the training corpus and its panels differ.
The 1M budget follows the owner-approved D7.1 exploratory capacity-control precedent and
does not change the <=50K micro-model ceiling.

## What this is — and is not

Same reconstruction and caveats as R052: this is **not** the historical RelD source,
checkpoint or `data.json`. Parameter-count fingerprints 1,040,022 (w=160) / 96,982 (w=48)
are matched by one standard post-LN recipe with a 22-symbol vocabulary, output bias, and
no final LayerNorm; this does not uniquely identify the historical architecture. No
absolute comparison with D-D3/D7.1 and no claim that results reproduce D6/D7.1.

DG-2 is the template-restored, structure-balanced successor corpus: 65,536 rows, 16,384
per task, 8 rounds, 47 cells, distinct globals ids, independently reviewed (PASS).
The DG-1 template adapter and the four DG-2 transfer variants are NOT used here.

## Registered configuration (`config.json`)

| Item | Value |
|---|---|
| Model | `RelD-reconstruction-1M`: width 160, FF 320, 4 heads (head dim 40), 2 enc + 2 dec, full RoPE base 10000, post-LN, GELU, dropout 0 |
| Parameters | 1,040,022 trainable, 0 frozen |
| Vocabulary | 22 = 19 DG-2 tokens + `<pad>` + `<bos>` + `<unk>`; ids: corpus tokens 0-18, pad 19, bos 20, unk 21 |
| Init | seed 42; Linear xavier_uniform_, bias 0; Embedding N(0,0.02); LayerNorm ones/zeros |
| Data | `data-growth-v2/data/pool/train-65536.jsonl.gz` sha256 `1bffd16e…53b3` (65,536 rows; content sha `fa6b624f…375d`) |
| Sampled train | 1024 rows at the same sampled index positions as R052: `random.Random(42).shuffle(range(65536))[:1024]`; reshuffled each epoch with seed 43 |
| Batch / budget | 32; 32 updates/epoch; 16 epochs; 512 updates |
| Optimizer | AdamW lr 1e-3, wd 0.01, betas 0.9/0.999, eps 1e-8, grad clip 1.0 |
| Loss | cross-entropy over target tokens incl `<eos>`, ignore pad; decoder input `[<bos>] + tgt[:-1]` |
| Compute | CPU, 4 threads, float32, Windows, Python 3.12.12, torch 2.15.0+cpu |

`train_ids_sha256 = 00ae3561…db9` (hash of the 1024 DG-2 row ids in sample order).
Sampled task counts 237/244/265/278 (COPY/REPEAT/CONCAT/AX1); bands S 308 / M 236 /
L 238 / XL 242; rounds 1-8 all represented (114-151 rows each).

## Results (final update 512)

Greedy exact match (all target tokens incl `<eos>`, output cap 80) and teacher-forced
token accuracy over valid gold tokens incl `<eos>`. Final checkpoint fixed in advance.

| Panel | Exact | Rate | TF tokens | TF acc |
|---|---:|---:|---:|---:|
| dev-512 | 280/512 | 54.7% | 11914/12450 | 0.9569 |
| ax1-balanced-heldout | 50/256 | 19.5% | 8503/8988 | 0.9460 |
| ax1-deep-left-heldout | 7/256 | 2.7% | 12831/13950 | 0.9198 |
| ax1-right-nested-heldout | 45/256 | 17.6% | 9178/9742 | 0.9421 |

dev-512 by task: COPY 128/128, REPEAT 55/128, CONCAT 50/128, AX1 47/128.
dev-512 by band: S 130/164, M 74/128, L 41/110, XL 35/110.
Structure-OOD bands: balanced-heldout M 49/144, L 1/112; deep-left-heldout all XL 7/256;
right-nested-heldout M 37/108, L 7/110, XL 1/38.

Learning curve (dev-512 exact at updates 64…512): 13, 114, 148, 184, 226, 255, 261, 280.

Controls (post-hoc, `artifacts/controls.json`):
- protocol oracle: 512/512 dev; 256/256 on each of the three structure-OOD panels;
- untrained seed-42 init: 0/512 dev exact (225/12450 TF);
- fit to the 1024 training rows at update 512: 602/1024 greedy exact (26764 TF tokens).

Training: final logged minibatch loss 0.110571 (update 512); 92.3 s pure train,
21.4 s for dev + three panels. Determinism: a fresh repeat reproduced the bit-identical
final checkpoint sha256 `3437c79d…05ba`.

## Paired reading against R052 (same architecture/seed/budget)

| Panel (own corpus panels) | R052 DG-1 | R053 DG-2 |
|---|---:|---:|
| dev-512 exact | 159/512 (31.1%) | 280/512 (54.7%) |
| dev TF token acc | 0.8356 | 0.9569 |
| own diagnostic panels | length-ood 31/180, shape-control 10/600, structure-ood 7/360, template-collision 126/360 | balanced 50/256, deep-left 7/256, right-nested 45/256 |

DG-2 differs from DG-1 in many ways at once (template tokens restored, structure-balanced
AX1, cross-task formula operands, different cell ids and band mix), and the two use different
diagnostic panels. The higher DG-2 numbers are therefore **descriptive** for this one seed and
budget: they do not isolate which corpus property matters, do not compare like-for-like
OOD panels, and do not establish a general data-condition effect. R052/R053 show both
corpora are learnable by this reconstructed model at the D3-scale budget; a multi-seed
matched comparison on common panels remains future work.

## Files

- `config.json`; `src/{reld_model,data,train_r053,eval_r053,controls_r053}.py`
- `artifacts/ckpt_0064.pt … ckpt_0512.pt` (12.6 MB each, git-ignored, local only), `train_meta.json`, `train_log.jsonl`, `train_ids.json`, `train_stdout.txt`, `eval_stdout.txt`
- `artifacts/eval_final/` — per-panel JSON with per-row outputs; `eval_dev_step*/` — dev curves
- `artifacts/controls.json`; `SHA256SUMS`.

## Caveats

- Reconstruction, not recovery; single seed; 1024 of 65,536 rows; no sealed test.
- Dev X-token overlap with the 1024 used training rows: 25; exact observation overlap 0; id overlap 0.
- Public correlated panels; no H1 claim; no DG-2 variant or adapter conditions trained.
- A single final checkpoint is reported (pre-declared); dev curves are diagnostics only.
