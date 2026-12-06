# D11 — F-Path100: generic tree address encoding (2026-12-06)

Owner authorized an F architecture improvement and initial 16 epochs. D10 motivated the controlled change. No original weights/checkpoints were modified. Fresh seed42 initialization, explicitly checked identical to WideF initial weights; same 93,497 trainable parameters, original 1,024 D3 rows (SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e), batch32, AdamW lr .001 wd .01, clip1, 512 updates, deterministic CPU single thread. Historical source D8 F100 archive SHA256 c6d14522a5ef91d5897460d3f86b26f449a4bf9fd7a827bb849b6e1f5e226631 verified.

## Intervention
FPath inherits WideF. After original four bottom-up rounds, add deterministic sinusoidal node addresses to attention memory: first 32 dimensions encode node depth, last 32 encode local preorder index; indices restart per forest component. Padding masked. Root controller unchanged; no feedback, no new trainable parameters, no target-derived position labels, no new symbolic copy/concat operators. Generic host traversal supplies these addresses and must be counted as external processing. Identical original loss and tree generation interface. This tests position information in memory, not bidirectional propagation or a complete pointer-feedback controller.

## Results
All counts exact, single public seed, not independent confirmation or formal H1.

| Model | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content (/64) | New shape AX1 | Long COPY/REPEAT/CONCAT/AX1 | Very long COPY/REPEAT/CONCAT/AX1 |
|---|---|---|---:|---|---|
| Original F100 ep16 (historical) | 256/34/3/256 | 64/5/2/64 | 64 | 23/0/0/25 | 8/0/0/4 |
| Original F100 ep48 (historical) | 256/73/8/256 | 64/9/1/64 | 64 | 15/0/0/22 | 5/0/0/1 |
| F-Path100 ep16 | 256/256/163/256 | 64/64/34/64 | 49 | 64/0/0/51 | 64/0/0/50 |

Shape control 64/64 at ep4/8/12/16. F-Path new content curve (COPY/REPEAT/CONCAT/AX1): ep1 0/0/0/0; ep4 64/11/0/64; ep8 64/46/0/64; ep12 64/49/6/64; ep16 64/64/34/64. New structure AX1 0/62/53/55/49 across same checkpoints. Loss ep1 1.582791, ep4 .405768, ep8 .213520, ep12 .147815, ep16 .083260 versus original ep16 .289948. Saved all five checkpoints with optimizer, torch/Python RNG, tokens and step count.

## Residual failure
Long REPEAT X lengths 6–10: all 64 predictions are exactly length len(X)+5, all end in correct X; 57/64 produce X[:5]+X exactly. Very long X lengths 11–20: 57/64 end in X, 26/64 produce X[:5]+X exactly. This supports a persistent learned length/boundary shortcut, despite improved within-range positional addressing. New AX1 shape degrades after ep4; preserve early weights. Generic positional signal helped at same parameter count and initialization, but the observed improvement is a single-seed comparison, not a general architecture claim. No new independent evaluation; host parsing and subtree copying remain supplied.

## Resources and reproduction
AMD EPYC 9V74, 4 CPU-equivalent quota, 4 GiB RAM, Python 3.13.5, torch 2.10.0+cpu. Train loop 27.498 s, eval 10.633 s, total 39.473 s including reload verification, process CPU 39.435 s, peak RSS 814496 KiB. Historical baseline runtime is not matched hardware; cannot conclude compute-efficiency ratio. All 1920 predictions were generated without target field; exact equality after checkpoint reload across every panel.

External archive E019-D11-FPath100-epoch16.zip, 5,399,497 bytes, SHA256 c9a2c969d59250d87c51271e6a0ccd0bd305fe190dd2071b23884eb1fb831983. ZIP test and internal SHA256SUMS passed. Includes source d3.py/d4.py/original_model.py/capacity_d5.py/fpath.py, data, historical F100 history, checkpoints ep1/4/8/12/16, training history, logs, all predictions. fpath.py SHA256 7611dbcd9baae0c41295e9f3aa5c216e377b57e9829479ec034e2e6fb7807e3a; result JSON SHA256 f23465230d124c5b4c9e9f208b189e56a480c88687184512862fa4d3d12d1c09. Extract into clean disposable directory; sha256sum -c SHA256SUMS; OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python fpath.py reproduces fresh run. Script is fresh run only; adapt explicitly for future resume, restore optimizer and RNG. Binary archive not published to git. No further training authorized or executed. Next candidate: matched short continuation if approved; separate read-context feedback or length-boundary study if needed. Preserve original F100 as control and do not silently replace it.
