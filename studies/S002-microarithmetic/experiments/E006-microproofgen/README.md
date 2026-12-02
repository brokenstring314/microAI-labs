# E006 — MicroProofGen v0.1

Generic bounded first-order rewrite infrastructure, tested on Peano addition and a toy Boolean signature. See [research design](DESIGN.md). JavaScript ES modules, no dependencies, Node >=18 for local reproduction. No third-party code copied. This is not a complete proof assistant or autonomous theorem-discovery system.

From repository root:

```sh
node studies/S002-microarithmetic/experiments/E006-microproofgen/src/smoke.mjs datasets/D003-peano-generalization-diagnostic/cases.jsonl --check datasets/D004-microproofgen-smoke/cases.jsonl
````

The exact functions were executed in the connector's V8 JS isolate; CLI filesystem wrapper has not been separately executed in Node. Smoke run R010 records counts and corpus. The generator uses nested arrays (e.g. ["A",["S",["Z"]],["Z"]]), zero-based child paths and explicit direction. To feed R004, map A/S/Z to 5/4/3 and child paths according to parent type; adapter is pending. Legal labels are offline supervision only, not policy inputs. Ground terms only, untyped signature, no arbitrary fresh substitutions, binders, induction, MP, or theorem schema discovery. All reverse steps are bounded and exactly reversible under the registered rules; forward replay confirms the trace, not shortest proof.

D004 is a public infrastructure smoke corpus, NOT V2 training or final test data. Split by invariant numeral value (interleaved values), audit all stored states across splits, count D003 input overlaps; this split also changes values and is not suitable as a final structural-generalization benchmark. Need controlled distribution, grouped splits, frozen unseen confirmatory tests and independent Python kernel cross-check before V2 training.
