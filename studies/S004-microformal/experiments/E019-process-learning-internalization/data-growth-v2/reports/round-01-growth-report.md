# DG-2 round 01 growth report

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
Distinct X content ids: 5539; rows per distinct id: 1.479 (reuse is deliberate).

## Shortcut baselines (token accuracy)
| baseline | COPY | REPEAT | CONCAT | AX1 |
|---|---:|---:|---:|---:|
| unigram | 0.1826 | 0.1835 | 0.157 | 0.4842 |
| position-copy | 0.1903 | 0.1226 | 0.1403 | 0.179 |

Baselines are zero-parameter shortcut probes; COPY's position-copy score is structurally inherent and is not a defect measure.

## Artifacts
- candidates: data/candidates/round-01.candidates.jsonl (sha256 02e0da8665347fcc...)
- pool shard: data/pool/round-01.jsonl.gz (sha256 186265eba2cf14ba...)
- verification: data/candidates/round-01.verification.json
- audit: data/candidates/round-01.audit.json

Non-claims: this report verifies construction, not learning value.