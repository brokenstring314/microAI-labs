# Round 1 AI review (accept_with_changes)

Actor: AI reviewer (Lead-integrated; the fresh round-reviewer teammate stalled before
producing output — incident recorded in RESEARCH_LOG.md). Packet:
research/round-01/packet.json, sha256 989771e5adc2cb24f9f23cae1b8b38a2ff9c3201129554ee13db1e27b6eb7f78.

## Verified measurements

- Independent verifier: 9421/9421 candidates pass (0 failures); pipeline self-check
  rejected 0. Audit over the candidate batch: pass, 0 errors, 4 informational warnings
  (a-a occupancy report, determinism-not-run, bounded near-duplicate scan).
- Plan fidelity: planned/per-strategy accepted rows match exactly (DG-S01 1024,
  S02 512, S03 512, S04 2048, S05 1536, S06 2048, S07 512); plan identity
  8d1255d3... equals the reviewer-side independent derivation. 42/42 cells populated.
- Band shares: S 0.251, M 0.170, L 0.167, XL 0.412. XL is high because DG-S06
  contributes an XL-only 25% of the round; M/L interior mass is correspondingly thin.
- Relations: equal .167, contained_xy .185, contained_yx .184, prefix .174, suffix
  .174, disjoint .116. Disjoint (the strongest anti-copy class) is thinnest.
- AX1 atomic share .328; a-a 9-10 rows/round vs capacity 100 (guard); mixed_overlap 0.
- Uniqueness: 8192/8192 distinct row_keys; content reuse max 1; near-duplicate scan
  133 pairs at >= .9 similarity but bounded/truncated (info, revisit at final audit).
- Shortcut baselines: unigram exact .005 (multi-operand tasks ~0); copy_shift exact
  0 on REPEAT/CONCAT/AX1, 1.0 on COPY (inherent); first_match exact 1.0 on
  COPY/REPEAT (inherent aligned-copy), .404 on CONCAT, .121 on AX1.

## Expectation scoring (DG-S01..S07)

| Strategy | Expectation | Verdict | Observed |
|---|---|---|---|
| DG-S01 | COPY S share 0.15-0.35 | met | 0.251 |
| DG-S01 | COPY XL share >= 0.15 | met | 0.44 (see XL note) |
| DG-S01 | unigram.COPY.exact <= 0.02 | met | 0.010 |
| DG-S02 | each CONCAT relation >= 0.10 | met | disjoint 0.116 (thinnest) |
| DG-S02 | first_match.CONCAT.exact <= 0.10 | UNMET | 0.404 |
| DG-S03 | AX1 atomic share >= 0.20 | met | 0.328 |
| DG-S03 | first_match.AX1.exact <= 0.10 | UNMET (marginal) | 0.121 |
| DG-S04 | boundary_row_share >= 0.15 | met but non-discriminative | 0.694 |
| DG-S04 | length_value_min >= 24 | unmet for length 1 (structural) and CONCAT 16 pre-fix | min 9 |
| DG-S05 | scarcity rows >= 0.08 | met | 0.1875 |
| DG-S05 | unigram.COPY.exact <= 0.02 | met | 0.010 |
| DG-S06 | XL share >= 0.25 | met | 0.412 |
| DG-S06 | S06 XL share reported | met (100% XL) | - |
| DG-S07 | AX1 atomic share >= 0.25 | met | 0.328 |
| DG-S07 | reuse concentration reported | met | max 1 |

## Interpretation and round-2 decisions

CONCAT is the weak family: first_match solves 40.4% of it exactly because equal
and contained rows are copy-friendly and together are 53% of CONCAT. DP-1
up-weights disjoint (1.0 -> 1.8) and down-weights equal (1.0 -> 0.6).
XL mass is above genesis intent (41.2%); DP-2 lowers DG-S06's task shares to 0.3
so XL approaches ~30-32% and interior M/L mass returns.
The frozen 4-value boundary set makes DG-S04's boundary expectation
non-discriminative (0.694): DP-2/D3 use a new edge_emphasis mode ({min,max},
share 0.5) so the anti-threshold lever is measurable; round-1 behaviour is kept
as a frozen version-1 snapshot for reproduction.
Periodic content (26%) is the cheapest anti-shortcut family for COPY/REPEAT;
DP-3 adds DG-S08 (periodic-dominant core) and DP-4 modestly increases AX1
atomic mass (S07 share 1 -> 1.2).

All four proposals are capacity-feasible: AX1/S/a-a round cap 10 stays binding,
disjoint construction skips primitive X length >= 10, and no CONCAT mixed_overlap
rows are permitted.

## Non-claims

This review is not evidence that the corpus improves learning or any capability;
met expectations are materialisation checks only. The X-length gap at CONCAT 1
and 16 is disclosed as structural/selection behaviour, not a defect (16 was
restored by the length-stratified acceptance fix). Near-duplicate information is
from a bounded scan and must be re-measured at the final audit. The protocol is a
declared compatible reconstruction, not a bit-exact D3 reproduction.
