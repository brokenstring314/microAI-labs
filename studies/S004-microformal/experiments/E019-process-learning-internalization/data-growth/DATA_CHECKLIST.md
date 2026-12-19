# Data checklist — E019 data growth first batch

Use this list to accept or reject the frozen corpus for a training experiment.
Every item is backed by a machine-readable file; nothing here is a claim about
model capability.

## Corpus identity

- [x] Protocol id: E019-DG-1 (PROTOCOL.md), protocol config config/protocol-v1.json.
- [x] Exactly 65,536 accepted rows (8 rounds x 8,192).
- [x] Combined shard sha256: 504620dd67d9858957a77e8be77c55eccd2f0901b41567fc10bdd542b121609c
      (data/manifests/FINAL-CORPUS.json).
- [x] Content sha256 recorded: ea8b2e9a... (same manifest).
- [x] Round manifest chain 8/8 present with shard hashes.

## Correctness

- [x] Independent Python verifier (separate implementation from the generator):
      65,536 checked / 65,536 passed / 0 failed (data/manifests/final-verification.json).
- [x] Pipeline structural self-check rejected 0 rows in every round.
- [x] Deterministic regeneration: 8/8 rounds byte-identical
      (data/manifests/final-determinism.json).
- [x] 0 exact duplicate rows, 0 duplicate row_keys.

## Coverage / design variables

- [x] 42/42 cells populated; min cell 67 (AX1/S/a-a, capacity 100, guard 10/round).
- [x] Band shares S 0.271 / M 0.216 / L 0.212 / XL 0.301.
- [x] CONCAT relation factorial: all six classes 12.2%-18.5%.
- [x] AX1 atomic-X share 0.372; shape cells a-a 67 / a-c 6,027 / c-a 5,152 / c-c 5,138.
- [x] 9 strategies materialised; per-round accepted strategy rows equal plan
      (research/round-0X/packet.json plan_fidelity).
- [x] 0 CONCAT mixed_overlap rows.

## Splits / leakage

- [x] train 65,536; dev 512; diag 1,500 (public correlated diagnostics).
- [x] 0 cross-split exact row collisions; 0 cross-split content-id collisions.
- [x] 298 operand-content-key overlaps and 32.1% skeleton overlap disclosed as
      info (declared correlated diagnostics, not a sealed set).
- [x] No sealed final test set exists for this round (declared).
- [x] Blanking variants registered and generated (4 configs, residual 0).

## Exports / provenance

- [x] data/pool/exports/inference-view.jsonl.gz: id + observation only.
- [x] data/pool/exports/supervision-view.jsonl.gz: observation + teacher + features
      (a model runner must strip teacher/features at inference).
- [x] Full records are the frozen canonical shard (not duplicated in exports/).
- [x] Generation-time library/config snapshot per round under
      data/manifests/snapshots/round-0X/.
- [x] AI review/proposal/decision/review.md records per round under research/.
- [x] Strategy cards and evolution log match library v3 (build_cards.mjs --check).

## Known limitations (do not treat as defects)

- [ ] AX1 token length 3 (node2 formulas) NOT absent: 11 AX1 X and 111 AX1 Y
      occurrences (lead audit 2026-12-13; X round 1 only). Only 100 distinct node2
      formulas exist corpus-wide; disclosed capacity repair in library v2 history.
      Original "absent" wording corrected 2026-12-20.
- [ ] CONCAT x length 1 structurally impossible/rare; excluded from length floor.
- [ ] AX1/S/a-a capacity-starved by design (67/100 rows).
- [ ] Near-duplicate final scan is bounded/truncated; full scan is future work.
- [ ] Protocol is a compatible reconstruction, not bit-exact external D3; token IDs differ.