# D8 — G100 continuation (2026-12-06)

Sequential after D/E/F. G100 94,055 registered trainable parameters; same original D3 dataset SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e, seed42, batch32, AdamW .001 wd .01 clip1, deterministic CPU one thread. Restored epoch32 weights, optimizer and both RNG states; reproduced original full-panel predictions; added 512 updates, cumulative 1536. Final checkpoint reloaded, label-free predictions identical.

| Epoch | Loss | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content (/64) | New shape | Shape control | Long COPY/REPEAT/CONCAT/AX1 |
|---|---:|---|---|---:|---:|---|
|32|.03265974|256/253/227/256|60/41/10/61|0|60|13/4/0/0|
|36|.02313890|256/256/242/256|59/43/11/61|0|61|12/2/0/0|
|40|.01798868|256/256/252/256|59/41/12/60|0|60|13/3/0/0|
|44|.01333035|256/256/253/256|59/50/14/60|0|60|9/3/0/0|
|48|.01091096|256/255/256/256|59/48/16/60|0|61|7/5/0/0|

Very-long COPY 3→2, others zero. Near-perfect train fit, modest content composition gains but no new tree structure transfer; long COPY declines. Single seed, public diagnostic, no independent confirmation or H1 claim. New elapsed time including verification 20.6995s.

External archive E019-B0-D8-G100-epoch48.zip, 5,429,325 bytes, SHA256 c7ba62e5a908ad5c4614018a419ce98f84cecc4a4ab0f628e5b635a48d3ae1df. ZIP integrity passed. Includes original epoch32 and new epoch36/40/44/48, optimizer/RNG, source/data, histories, predictions, SHA256SUMS. Not binary-published to git. Reproduce in disposable extracted copy: python resume_d8.py G100; python pack_d8.py G100. All D8 arms complete, A–G now at 48 epochs; H/I remain deferred. Stop at 48.
