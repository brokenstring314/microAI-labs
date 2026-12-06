# D8 — D100 continuation (2026-12-06)

Owner authorized D/E/F/G near-100K exact continuation to epoch48, sequentially commit after each arm; H/I stay deferred. D100 96,982 registered trainable parameters, seed42, batch32, same data SHA256 0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e, optimizer and both RNG states restored at epoch32, complete original predictions reproduced. AdamW .001 wd .01 clip1; deterministic CPU single thread; Xeon Platinum 8573C, 4 CPU-equivalent quota, 4 GiB limit. 512 new updates, cumulative 1536, final checkpoint label-free predictions reproduced. No other arm trained in this commit.

| Epoch | Loss | Train COPY/REPEAT/CONCAT/AX1 (/256) | New content COPY/REPEAT/CONCAT/AX1 (/64) | New shape | Shape control | Long COPY/REPEAT/CONCAT/AX1 |
|---|---:|---|---|---:|---:|---|
|32|.04569281|253/209/154/164|60/51/26/27|0|16|3/0/0/0|
|36|.03367419|254/224/227/221|60/51/36/43|0|28|5/1/0/0|
|40|.03499462|254/250/227/210|62/52/39/43|0|27|6/2/0/0|
|44|.02208316|256/252/246/221|62/56/44/46|0|33|6/1/0/0|
|48|.03393491|255/249/235/235|63/53/40/48|1|39|6/3/0/0|

All very-long scores zero. Still learning content; no robust systematic OOD. One seed, public panels, not H1 or independent confirmation. 23.8687s new continuation incl final reload verification.

Archive E019-B0-D8-D100-epoch48.zip (5,713,570 bytes), SHA256 7f6af76a6a7c3573300944298b70c972576c6ed4921dc36ceeafc4304000f4fd; external conversation attachment, not binary-published to git. Contains exact original checkpoint, ep36/40/44/48, optimizer/RNG, original and updated logs/predictions, code, data, SHA256SUMS; ZIP test passed. Reproduce in disposable extracted copy: python resume_d8.py D100; python pack_d8.py D100. Next E100, F100, G100 sequentially; commit after each. No budget beyond 48 authorized.
