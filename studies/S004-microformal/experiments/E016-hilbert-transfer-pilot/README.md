# E016 — Hilbert goal-conditioned MP policy pilot

Status: exploratory negative result, completed 2026-12-04. Four matched model configurations, three seeds (42/43/44), 12 epochs per run; 9,937 total parameters each. H-A fresh ordinary GRU; H-B fresh residual-read GRU; H-BT transfers original B's trained GRU only and fine-tunes it; H-BF freezes the same GRU and trains the new interface (433 trainable, 9,504 frozen). Old checkpoints are unchanged. No cross-system capability demonstrated.

The bounded task provides six valid axiom instances and a target; it scores all ordered premise pairs for Modus Ponens, with no legality mask. Each paired ledger has two goals with disjoint sets of shortest first actions. Horizons one or two. It does not generate new axiom instances or attempt open-ended Hilbert proof discovery. See [report.md](report.md). No B006 task labels are used for training.

The full executable artifact, data, all 12 model checkpoints and complete optimizer/RNG states, diagnostics, original B archive, and integrity manifests are in the external conversation attachment `microformal_E016_hilbert_pilot.zip` (7,115,145 bytes; SHA256 `6d34a7a029a425c9eca122b19d5baacf94087d9a7695f434954eedc33a6d0256`). It is not a file in GitHub. Extract into a disposable directory; see its README. Historical E011/E012 records are not modified.

Next experiment should test goal representation and premise addressing separately; no follow-up training has been executed.
