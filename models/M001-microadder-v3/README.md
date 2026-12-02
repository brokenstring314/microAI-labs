# M001 — MicroAdder V3

<badge>Archived baseline</badge>

MicroAdder V3 is the direct-answer baseline for S002/E003. It has **977 trainable parameters**: a single-layer GRU with input size 2 and hidden size 16, followed by a 16-to-1 linear output head.

## Checkpoints

The three V3 seeds are preserved as one FP32 safetensors bundle, split into four text fragments to keep the repository artifact transportable:

- `checkpoints.safetensors.b64.part01`
- `checkpoints.safetensors.b64.part02`
- `checkpoints.safetensors.b64.part03`
- `checkpoints.safetensors.b64.part04`

Run `python restore_checkpoint.py` in this directory to reconstruct `checkpoints.safetensors`. The restored file must have SHA-256:

`35ea8c9f20b61b14ad78e613a7ee6e19e3c676ac3755f57d72d38d9c5845a3b5`

The bundle contains tensor keys prefixed by `v3_seed42.`, `v3_seed43.`, and `v3_seed44.`. Each seed has 977 FP32 parameters. The original archive also contained a V2 reference checkpoint and source/evaluation files; its SHA-256 was `9cd9f697150a50c76d61cb4d719d81f443052da6ba096a5ffa3a681ef75c0e7a`. The original archive is retained as a conversation attachment; the bundle in this repository preserves the three V3 checkpoints, not the original ZIP byte stream.

## Training record

- Seeds: 42, 43, 44
- 3,000 optimizer steps per seed
- Batch size: 64
- Curriculum maximum operand lengths: 8, 16, 32, 64 bits
- Optimizer: AdamW, learning rate 0.006, weight decay 0
- Loss: binary cross-entropy plus 0.3 times a top-5%-hard-output margin term
- Input: LSB-first bit pairs with a trailing (0,0) step for final carry
- Supervision: every answer bit; no carry labels or hidden-state loss
- Training distributions: uniform, propagate, biased, sticky
- Training targets were computed from Python integer sums

## Evaluation caveats

All three seeds passed the archived uniform tests from 8 through 16,384 bits. All three also passed the small sampled 65,536-bit and 100,000-bit uniform stress tests. On 4,096-bit propagate stress, seeds 42 and 44 each solved 22/32 examples while seed 43 solved 32/32. At 65,536-bit propagate stress, seeds 42 and 44 solved 2/4 each while seed 43 solved 4/4. Seed 43 passed all sampled stress tests in the archive; this is not a formal correctness proof.

Carry-state probes were post-hoc analyses, not training objectives. Probe scores and sampled hidden-state transition tests are descriptive evidence, not causal proof of an internal carry circuit.
