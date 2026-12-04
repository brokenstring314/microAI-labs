# E017 — Hilbert stage 1: schema matching and substitution primitives

Exploratory pilot, 2026-12-04. No MP, proof ledger, planning, theorem discovery or Peano weight transfer. Historical B unchanged. Random initialization for both architectures. The exact symbolic matcher remains the correctness baseline.

Train/validation/test/deeper/novel splits: 1200/180/240/240/240 matched pairs of valid instances and same-shape noninstances with one changed leaf. Five novel patterns are generic matching tests, not extra mathematical axioms. 4200 formula alpha classes, no cross-split collisions, 4200 independent pattern checks and 29760 truth assignments. Three seeds 42/43/44, 12 epochs. Global model: shared GRU, 6017 parameters, 228 updates/seed, lr .003. Factored model: 489-parameter raw token comparator and 253-parameter schema dispatcher, 742 total, 384 joint updates/seed, lr .01. Deterministic structural traversal, first-occurrence binding, token alignment, AND, copying and assembly are supplied; the model does not learn structural retrieval. Global only predicts match, not binding/instantiation.

| Test (3 seeds) | Global paired accuracy | Factored paired accuracy |
|---|---:|---:|
| Ordinary |90/720|720/720|
| Deeper |23/720|720/720|
| Novel patterns |58/720|720/720|

Factored exact bindings and instantiation: 720/720 each on each of the three splits. Global training paired accuracy 537/3600, not fit. Initial comparator trained on 26 ordered token combinations, full table accuracy only 36/49,38/49,38/49. Fresh post-hoc structural/unequal-binding challenge (240 pairs each): global 122/720 and 61/720; factored 720/720 and 705/720. A fresh local comparator trained exhaustively on all 49 primitive token pairs, 384 updates/seed, retains original dispatcher and attains 49/49 table coverage, all challenge pairs correct. This is finite-table learning, not generalization on unseen primitive inputs. The exact zero-parameter algorithm solves all cases.

Existing public B006 H schema_match: all 90 cases (51 positive,39 negative) evaluated with learned comparator tables and equivalent JS traversal, all seeds 90/90, 51/51 exact bindings; deterministic reconstruction 51/51. No global GRU B006 result; no B006 labels used for training. Source archive-H blob aaadf3539ee72a5f4d7b8fd409572205c887881f.

No autonomous neural matcher demonstrated. Before MP, isolate actual learned structural alignment/binding retrieval; do not merely scale GRU or mistake symbolic traversal for acquired neural reasoning. Stage 1 remains exploratory.

Full source, frozen protocol, training data, challenge data, per-seed initial/final weights, optimizer/RNG states, audits and SHA256 manifest are preserved in the external conversation attachment microformal_E017_schema_stage1.zip (494859 bytes, SHA256 61688fa7eb5622041c6c9662e7f05bf63d72e7f8f5400f88a6a395a14ffcd9bd). ZIP integrity checked. The binary archive and source are not uploaded to GitHub. See archive README for reproduction. No new R IDs allocated.
