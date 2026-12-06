# D8 — E100 continuation (2026-12-06)

Sequential continuation after D100 (948cbe2). E100 92,078 registered trainable parameters, seed42, batch32, original D3 data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e. Restored epoch32 weights, optimizer, both RNG states, verified full original predictions, 512 further updates, cumulative 1536. Deterministic CPU, one thread, AdamW .001 wd .01 clip1. Final reloaded label-free predictions identical. All train tasks 256/256 and all four new-content tasks 64/64 at each listed checkpoint.

| Epoch | Loss | New shape AX1 /64 | Shape control /64 | Long COPY /64 |
|---|---:|---:|---:|---:|
|32|.00664827|6|64|3|
|36|.00466228|7|64|3|
|40|.00347390|12|64|2|
|44|.00270582|13|64|2|
|48|.00217281|15|64|2|

All other long and all very-long scores zero. Improvement in limited shape panel, no robust length extrapolation; fixed public single-seed tests, not H1 or independent confirmation. New elapsed time incl final verification 20.6523s.

External archive E019-B0-D8-E100-epoch48.zip (5,343,085 bytes), SHA256 754421dcb8438564f2741258d030f00eee80feeef066e4d75d31a5be53f8287b. ZIP integrity passed; includes original epoch32 and new epoch36/40/44/48, optimizer/RNG, source, data, histories, predictions and SHA256SUMS. Not binary-published to git. Reproduce in disposable extracted copy: python resume_d8.py E100; python pack_d8.py E100. Next F100 then G100, commit after each. No H/I or beyond-48 training authorized.
