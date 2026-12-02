# R004 — 8-epoch exploratory pilot

Actual CPU run, 2026-12-02. Globally unique run ID R004 (R001–R003 belong to E001).
Base source revision: 8fef96015f4dffa27750bc9c4099cd219950052a.
The pilot uses the same 9937-parameter M002 GRU and unfiltered rule/path candidate space, with shared-prefix evaluation to avoid recomputing the expression for each candidate. It is an exploratory short run, not the predeclared 100-epoch run. The exact pilot script, weights and full JSON records are retained in a downloadable local archive; they are not yet in Git. The source and checkpoint hashes are in metrics-summary.json.

Checks: 36 ground cases replayed, an illegal action rejected, exact parameter count verified, and shared-prefix scorer numerically compared with full-sequence scorer on a training group (atol 1e-6). These are pilot checks, not execution of the repository's complete test suite.

## Results

| Split | PeanoPolicy | Untrained | Random | Symbolic | MicroAdder V3 (each seed) |
|---|---:|---:|---:|---:|---:|
| Train 0–8 | 79/81 | 0/81 | 1/81 | 81/81 | 81/81 |
| Validation 9–12 | 12/16 | 0/16 | 0/16 | 16/16 | 16/16 |
| Test 13–20 | 0/64 | 0/64 | 0/64 | 64/64 | 64/64 |
| OOD 21–64 | 0/128 | 0/128 | 0/128 | 128/128 | 128/128 |

Final validation teacher-forced action accuracy 180/184 (97.826%). Complete proofs fail after the first illegal action; no retries or legality masking. Integer addition is only used to evaluate the resulting numeral.

## Diagnostic intervention (exploratory)

Using the familiar variable-token pair instead of a held-out pair produces identical validation and test completion counts (12/16 and 0/64). Replacing the 31 axiom-prefix tokens with padding IDs leaves 78/81 train, 12/16 validation, and 0/64 test completions. This is evidence against strong dependence on the supplied axiom text for these examples, not proof of total independence. The task uses only a single fixed rewrite system, and a learned fixed policy can solve it without interpreting the definitions.

The next experiment should vary rule semantics across episodes, permute rule IDs and require the model to condition on the supplied definitions. Separately test length generalization with a more local/tree-aware action interface while retaining an unmasked action space. Do not claim induction, theorem discovery, shared internal mechanisms or emergence from this pilot.
