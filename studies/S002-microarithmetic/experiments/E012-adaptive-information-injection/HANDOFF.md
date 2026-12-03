# E012 research handoff — 2026-12-04

Owner requested stopping information-injection research and handing the project to another AI. This document is an inventory, not a recommendation to continue the same approach. No additional experiments were performed for this handoff.

## Read in order
- DESIGN.md and pilot-config.yaml: unchanged original design.
- RELATED_WORK.md: earlier literature notes.
- report.md: frozen fusion scan, B2/B4/B025 and initial B audit.
- MECHANISM_CLOSURE.md: accumulator and edge ablation, signal repair, downstream tracing, paired-context counterexamples.
- STAGE1_B5_REPORT.md: final six matched training runs and locally locked B5R protocol.

## Final results
Three seeds, epoch32. Local /300, proof /72, old flat /192, RIGHT /42:
| Arm | Local | Proof | Old flat | RIGHT |
|---|---:|---:|---:|---:|
| B historical |267|61|184|26|
| B2 |238|22|24|3|
| B025 |244|24|117|8|
| B4 |245|14|3|19|
| B5 |222|6|3|3|
| B5R |267|60|90|29|

15 fresh training runs total (12,480 optimizer updates, 8,581,440 candidate entries), in addition to frozen analyses. Original additive B remains strongest across the jointly considered historical metrics; none of the new arms demonstrates comprehensive improvement. B5R has a small observed RIGHT improvement but substantial flat extrapolation regression. B44 has accumulator-like dynamics and sensitive recurrent interactions, but no verified minimal reasoning circuit, universal tree traversal, legality flag, or strict emergence. The paired-panel RIGHT preference is shared across three seeds, and aggregate legality is confounded by legal ROOT alternatives. All findings exploratory, repeatedly evaluated on public panels, with no sealed independent confirmation. No general conclusion about all adaptive injection methods.

## Status
- Executed: Stage0, B2, B025 (supplemental), B4, B5, B5R (supplemental), and frozen B mechanism audits.
- Not executed: B6, B7, prospective B6-R/B7-R. Do not label them failed.
- E013 was only discussed; not registered, not executed, not an assigned direction.
- Original E012 protocol retained. No new R identifiers were assigned for these runs; do not fabricate them. Earlier R037–R039 checkpoints remain historical references.
- Owner's next AI is free to choose a different research direction. No commitment to proposed follow-up arms.

## External archive manifest
All nine E012 ZIPs passed integrity checks and their original SHA256 digests were recomputed on actual archive bytes. Original source, metrics, logs and checkpoints remain in these external archives, not uploaded into GitHub. Do not confuse this documentation commit with binary artifact publication.

| Archive | SHA256 |
|---|---|
| e012_stage0_frozen_scan.zip | d5083a2334db4bf7508251533c92c53347846479d16c93b7caa2e53dc54f3ccd |
| e012_stage1_b2.zip | fcbbd6f82b64f35f8a478ca73246250e3733d76232348351806d202d9b52e31e |
| e012_stage1_b4.zip | f52448abf1a9c0f5b6efea1ec2a19bd73e0f147e936371f0ab8c7204a4eaaa47 |
| e012_B_mechanism_audit.zip | 20f3183cd5f47b54add1664e18014504d63e0777d5bab5a5e50df6898d4eefa3 |
| e012_accumulator_ablation.zip | ef8291f1cf66739b21530aa0c07fbe7b8d1771f4c757699f8689b9d9c2fc94d1 |
| e012_B44_edge_circuit.zip | ec432f6af047b21e9016ff2919e090bec821b117efeca3fbb8ec58b50144f2d3 |
| e012_B44_downstream_circuit.zip | b1a4118f60ee964a95cc0ead57f9a965f1a610988bc7a7c2123662db9e35af1a |
| e012_B44_final_audit.zip | 8c00fcb5c974ddf58a258b43012fd309cc8c662c11bf486192e39fe90434baba |
| e012_stage1_b5.zip | 0e1004c0c17f7eb587abd7e2a6b841dcd868d8824c443e3c345075cbe1574cb8 |
| files/peano_attention_abcd_epoch32.zip | 14a2d3c923cd09b65e7e7ec2dea6be65aa04e163b7ffa1220d9a66ebad947d0a |
| files/b43_frozen_diagnostic.zip | 56dcac7a9c02d90ef27dd4e3f89b895b363ea97b1520e31f5fbabe5271dcdcf9 |

The owner receives a single external handoff bundle, microAI-labs_E012_handoff.zip (36,970,937 bytes), SHA256 c44928afda21bebaae264e1a558ff3f8c265936fa9156f9c33f912252e330cad. Contains all nine original E012 ZIPs byte-for-byte, both historical reference ZIPs, available readable reports, manifest and handoff text. Bundle integrity and each included file digest checked. It is not a repository file or public URL. Extract it, verify SHA256SUMS, then extract individual archives into disposable copies. Full reproducibility requires access to the bundle; GitHub reports alone do not contain the complete executable artifacts.
