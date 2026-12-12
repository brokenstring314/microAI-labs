# DG-2 round 06 growth report

Protocol E019-DG-2, generator dg2-gen-1.0.0, config c383ef5a15ca.
Rows accepted: **8192**; independent verifier pass (8192/8192); audit pass.

## Task rows
| task | rows |
|---|---:|
| COPY | 2048 |
| REPEAT | 2048 |
| CONCAT | 2048 |
| AX1 | 2048 |

## AX1 X structure (this round)
| structure | rows |
|---|---:|
| balanced | 212 |
| left | 529 |
| mixed | 356 |
| right | 529 |
| atom | 192 |
| single | 230 |

## Formula / I-containing operand rows
| task | formula rows | I-containing operand rows |
|---|---:|---:|
| COPY | 820 | 820 |
| REPEAT | 820 | 820 |
| CONCAT | 816 | 816 |
| AX1 | 2048 | 1856 |

## Content reuse
Distinct X content ids: 7186; rows per distinct id: 1.14 (reuse is deliberate).

## Shortcut baselines (token accuracy)
| baseline | COPY | REPEAT | CONCAT | AX1 |
|---|---:|---:|---:|---:|
| unigram | 0.1803 | 0.1804 | 0.1591 | 0.4845 |
| position-copy | 0.1632 | 0.1101 | 0.1381 | 0.1819 |

Baselines are zero-parameter shortcut probes; COPY's position-copy score is structurally inherent and is not a defect measure.

## Artifacts
- candidates: data/candidates/round-06.candidates.jsonl (sha256 94c6992f1ff00e21...)
- pool shard: data/pool/round-06.jsonl.gz (sha256 1266ac8c1e39dfe7...)
- verification: data/candidates/round-06.verification.json
- audit: data/candidates/round-06.audit.json

Non-claims: this report verifies construction, not learning value.