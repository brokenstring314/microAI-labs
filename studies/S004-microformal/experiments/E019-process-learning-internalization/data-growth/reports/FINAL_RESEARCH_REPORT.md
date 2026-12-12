# E019 data-growth — final research report

Status: first batch complete and frozen for research-lead review.
Scope: data design, production, review, strategy evolution and audit only —
**no model training was performed or authorized by this round**.

## 1. What was asked and what was delivered

GenData.md asked for an AI-designed, AI-reviewed, growing training corpus of
65,536 verified samples compatible with the existing COPY / REPEAT / CONCAT / AX1
task protocol, plus a strategy library, review records, audits, reproducible
configs and git handoff. Delivered:

| Requirement | Delivery |
|---|---|
| Runnable AI-assisted growth system | src/ (protocol, deterministic generator + content registry, independent Python verifier, audit, eval, pipeline, tools), README with commands |
| 65,536 verified training rows | data/pool/train-65536.jsonl.gz, 8 round shards, FINAL-CORPUS.json; 65,536/65,536 independently verified |
| Independent evaluation/diagnostic facilities | src/verify (separate Python implementation), dev 512 + 4 diagnostic panels, 6 zero-parameter baselines, blanking variants |
| Data generation strategy library | strategies/library.json (v3, 9 strategies) + schema + 7+ cards; evolution recorded |
| Actual AI research records | reports/GENESIS_ANALYSIS.md, research/GENESIS_APPENDIX.md, CONTRACT_RESOLUTION_ROUND1.md, METRIC_DICTIONARY.md, per-round packet/review/proposals/decision/review.md, RESEARCH_LOG.md |
| Per-round growth and review reports | reports/round-01..08-growth-report.md, research/round-0X/review.md |
| Quality/coverage/leakage audits | research/round-0X packet+audit, data/candidates/round-0X.audit.json, data/manifests/final-audit.json, this report's audit companion |
| Reproducible configs and checklist | config/, generation-time snapshots per round, reproduce tool (8/8 byte-identical) |
| Local run instructions | README.md |
| Git commits and handoff | local branch research/e019-data-growth, staged commits; push deferred by owner (see HANDOFF.md) |

## 2. How the AI actually participated (not an interface stub)

1. **Genesis design (AI-authored).** Analysed the historical B-phase failure
   record (D5-D7.1, B100, C/E, G, H/I) into a failure taxonomy F1-F7 and data
   hypotheses D1-D7; designed the E019-DG-1 reconstructed protocol, the cell grid
   (42 cells), the data schema, the growth loop and the genesis strategy library.
2. **Independent review (AI-authored).** A separate reviewer re-derived the round
   plan from the library by an independent implementation and audited the genesis
   design, raising contract gaps C-01..C-11; the Lead adjudicated each gap in
   research/CONTRACT_RESOLUTION_ROUND1.md before generation.
3. **Per-round review + adjudication.** Every round produced a bounded packet
   (aggregates + <= 80 sampled rows + anomalies) and an AI review with findings
   labelled verified_metric vs hypothesis, concrete decisions, evidence refs and
   non-claims. The Lead adjudicated the library changes, recorded diffs and
   evolution entries, and only then accepted rows.
4. **Rejections/rewrites are visible.** Contract bugs were found by review and
   fixed with records, not silently patched: formula node-count cap semantics
   (12 vs 23 nodes), row_key/hash preimages, exposure vocabulary, boundary-mode
   discriminability, AX1 node2 capacity exhaustion, acceptance tail clipping,
   plan-fidelity measurement, audit threshold calibration.

## 3. Strategies the AI proposed that did not exist before

- DG-S01 balanced length/content core (COPY/REPEAT).
- DG-S02 CONCAT relation factorial (equal / contained both ways / prefix /
  suffix overlap / disjoint), later mutated toward disjoint.
- DG-S03 AX1 shape factorial, with DG-S07 atomic-X mass to break the
  copy-template-I route.
- DG-S04 boundary-length emphasis, later moved to edge-only emphasis after the
  round-1 audit showed the 4-value boundary metric was non-discriminative.
- DG-S05 symbol scarcity (2-3 symbol alphabets) to force counting/period
  structure instead of symbol memorisation.
- DG-S06 XL density control, later reduced after round 1 showed 41% XL was
  above the genesis intent.
- DG-S08 periodic-dominant core (round 2) after periodic content showed the
  clearest anti-copy signal.
- DG-S09 relation-diversity CONCAT core (round 3) after first_match CONCAT stayed
  high.

## 4. How the AI changed the final dataset

Round 1 (library v1): balanced bands + relation/shape factorial + boundary/XL/
scarcity/atomic strategies produced S 25.1 / M 17.0 / L 16.7 / XL 41.2%,
CONCAT disjoint 11.6%, AX1 atomic 32.8%.
Round 2 (v2): DP-1..DP-4 moved XL to 28.5%, disjoint to 17.2%, periodic COPY to
34.4%, atomic to 40.3%; required a documented AX1 node2 capacity repair.
Round 3 (v3): DP-5 added DG-S09 and pulled atomic back to 37.4%, equal to 11.3%.
Rounds 4-8: design point frozen; composition stable to within sampling noise.
Final pool: 65,536 rows, 42/42 cells, 0 duplicates, 0 forbidden rows,
first_match CONCAT 0.353, unigram ~0, determinism 8/8.

## 5. Judgements that still need training experiments

- Whether any of the declared levers (length ladder, edge emphasis, relation
  factorial, atomic mass, periodic mass, scarcity) actually improves
  generalisation in a tiny model — all are hypotheses, reviewed but untested.
- Whether the residual CONCAT first-match success (0.353) is a semantic
  limitation or just copyable contained/prefix rows; resolving it needs a
  protocol extension (contrast pairs) or training evidence.
- Whether the 30% XL mass is beneficial or dead weight at <=100K parameters.
- Whether the reconstructed protocol is close enough to the external D3 condition
  that historical checkpoints transfer; this corpus is declared a new data
  condition.
- Whether near-duplicate skeleton pairs matter at 65,536 rows (the final audit's
  near-duplicate scan is bounded/truncated).

## 6. Integrity statement

Historical E019 experiments, reports, models and external archives are untouched;
all work is confined to the data-growth directory on branch
research/e019-data-growth. The AI review is not a certificate of learning value;
the corpus is frozen for the research lead to decide on training experiments.
