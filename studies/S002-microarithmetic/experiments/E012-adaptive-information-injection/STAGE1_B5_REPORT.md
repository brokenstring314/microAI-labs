# E012 Stage 1.3 — B5 and B5-R

Exploratory six-run matched pilot, completed 2026-12-04. Original B5 is the hard threshold convex arm; B5R is a supplementary residual arm, frozen locally in protocol.json before execution, not preregistered in Git. No changes to historical records. No model selection on test or validation; report epoch32. CPU PyTorch 2.10.0+cpu, one thread per process; four concurrent workers. Each run: 9937 parameters, D005 405 groups, 32 epochs, 832 AdamW updates, 572096 candidate scores, 5232384 eligible path events. Same initialized tensors and batch order as prior B2 verified. D005 canonical blob hashes reproduced. Gate g=.5 if mean((q-m)^2)>.25, else 0; nondifferentiable threshold; B5 convex and B5R additive; no legality mask or RULE/END injection. Training gate fraction counts candidate-weighted events over all epochs, not inference traffic or compute savings.

## Locally locked protocol (transcribed from archive protocol.json)

```json
{"status":"frozen before training","arms":{"B5":"h=(1-g)*q+g*m","B5R":"h=q+g*m"},"gain":"0.5 if mean((q-m)^2)>0.25 else 0 (hard non-differentiable decision)","seeds":[42,43,44],"epochs":32,"batch":16,"lr":0.001,"optimizer":"AdamW","weight_decay":0,"gradient_clip":1,"parameters":9937,"data":"D005 same packed canonical data","diagnostics_sha256":"e41141a4eb9c52efe5af973b1edff654d97a0705ee77e4f5808d5c6fb28c1a38","historical_comparison":"epoch32 only, no hyperparameter selection","note":"B5R is extra residual control; same event gate, no boundedness guarantee; gate strength and measured reads not actual compute savings. Original E012 unchanged. No gradient through hard threshold."}
```

|Arm|Seed|Local/100|Proof/24|Old/64|RIGHT/14|Training trigger %|
|---|---:|---:|---:|---:|---:|---:|
|B historical|42|89|17|64|14|100|
|B historical|43|89|22|64|2|100|
|B historical|44|89|22|56|10|100|
|B5|42|74|0|0|0|73.155|
|B5|43|78|4|3|1|62.691|
|B5|44|70|2|0|2|79.077|
|B5R|42|89|18|0|14|81.595|
|B5R|43|86|19|64|5|71.496|
|B5R|44|92|23|26|10|80.583|

Historical aggregate B 267/300,61/72,184/192,26/42; B5 222,6,3,3; B5R 267,60,90,29. B5R improves RIGHT by three successes, not established statistical superiority, and falls substantially on old flat proofs. Total 4992 optimizer updates and 3432576 training candidate scores. B5R44 local and D005 proof slightly exceed its matched B seed, but old flat proof worsens. B5R43 retains 64/64, not all seeds. No overall winner vs B.

Locked prior 73-case panel per seed (hash in protocol.json):
|Panel|B|B5|B5R|
|---|---:|---:|---:|
|Flat single step /75|68|68|57|
|INNER /48|33|17|30|
|Mixed /42|27|24|26|
|RIGHT /54|30|3|33|
|All legal /219|158|112|146|
|Proof /129|70|31|61|
|Sampled max L2|1159.2333|6.0688|789.8603|

Max L2 is a sampled metric, B5R remains mathematically unbounded; B5 convex bound sqrt(48). Shared-prefix score audit on 58 short cases per run: max absolute deviation across B5 <=4.30e-6, B5R <=1.23e-4. Seven changed argmax in B5 seed43, all illegal in both implementations; zero legality changes in tested cases. Larger cases/rollouts not fully audited. Historical metrics and paired panel use original batch scorer. Longest diagnostic cases single-step only. No sealed confirmation.

Paired context panel (previous closure, 48 pairs per seed): B5R designated RIGHT/LEFT target top1 0/144 and 0/144; B historical 48/144 and 0/144. B5R all-legal top1 216/288 vs B 264/288. B5R R-oriented designated legal R outranks opposite illegal L in 138/144; L-oriented designated legal L outranks opposite illegal R in 6/144 (B 144/144 and 0/144). This small change does not establish symmetric navigation. ROOT legal alternatives confound aggregate legality. B5R paired raw cross-context right discrimination 83/144, left 78/144; root-normalized 92/144 and 41/144. Different metrics, do not equate with exact target selection. No rollout on paired panel.

Interpretation: distance-triggered additive preserves more ability than hard convex gating, but RMS difference is not a demonstrated information-need metric, and a fixed threshold can produce discontinuous transitions. Learned residual gate initialized at 0.5 is a prospective B6-R, not trained here. B6/B7 unexecuted. No statistical significance claim, no assertion of unique causal mechanism. Comparison is on public exploratory diagnostics. No run IDs allocated.

Reproduce in fresh writable extraction: `sha256sum -c SHA256SUMS` and `sha256sum -c pretrain_sha256.txt`; `bash run.sh` expects new output directories (move old B5*/ checkpoint directories out first); equivalent per-run `OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 python train_b5.py B5R --seed 42 --epochs 32 --evaluate`, both arms and seeds42/43/44; `python eval_diagnostics.py B5R 42` and `python paired.py B5R 42` for each; `python summarize.py`. Checkpoints epoch0/4/8/16/32, latest optimizer/RNG state, batch orders, per-case metrics and full diagnostic scores included. Resume with --resume in a copy. Gate training count is recorded but not full per-token traces. Prior B baselines imported from prior archived baseline_summary.json and closure report, not retrained here.

Archive e012_stage1_b5.zip, SHA256 0e1004c0c17f7eb587abd7e2a6b841dcd868d8824c443e3c345075cbe1574cb8, passed ZIP integrity check at handoff. Full ZIP is external to Git; see HANDOFF.md. The owner requested stopping the injection direction and handing over research to another AI; no prospective B6/B7 or E013 execution is implied.
