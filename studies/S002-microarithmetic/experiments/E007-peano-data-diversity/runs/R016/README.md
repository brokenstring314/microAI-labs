# R016

## R016 — 32-epoch continuation of arm C

R015 lacked optimizer/RNG state, so recreated from seed 42 with identical architecture/data/optimizer/loss. First 16 histories and epoch-16 weight tensors matched exactly. Initial execution timed out after saved epoch 17, resumed to 24 then 32 with complete optimizer and RNG state; no restart of AdamW. 832 updates, 572096 scored candidate entries, 7116224 unpadded recurrent tokens. Loss 0.313184; local train 372/405, validation 87/100, public test 88/100; rollout validation 15/24, public test 14/24. Historical flat B002 train 77/81, validation 16/16, test 14/64. No OOD 21–64 evaluation this run. Improvement after plateau is evidence of ongoing learning, not proof of grokking or semantic axiom comprehension. One seed, public diagnostics, no additional teacher. Exact dataset hashes unchanged. Full local archive peano_v2_epoch32.zip (357541 bytes) includes source, histories, data, checkpoints epochs 8/16/24/32, final optimizer/RNG state and metrics. SHA256 0530dd3c03222ff69d4c549c68825e886600472c85b499248c170b16c3a02bce. Archive not uploaded to GitHub; summary and hashes recorded. Total wall time not reliably measured because first segment timed out; final two training segments took 12.871 and 14.771 s.

Curve rows: epoch, mean training batch loss, training legal count, validation legal count.
