# S003 — MicroGo

## Research question
Can a general LLM match a fixed historical specialist at Go? How do model scale and search budget affect skill?

## Motivation
ELF OpenGo is an independently trained historical reference with documented professional matches (https://proceedings.mlr.press/v97/tian19a.html). A fixed opponent avoids converting unrelated Elo ratings.

## Scope
No training in E004. External frozen ELF and hosted LLM references are outside the 50K trainable-parameter programme, which remains unchanged. CPU-first; report search and compute separately. Preserve negative results and partial games.

## Experiments
| ID | Hypothesis | Status |
|---|---|---|
| E004 | A general LLM can win against a fixed historical Go specialist without an analysis engine | exploratory |

See [E004](experiments/E004-llm-vs-elf/README.md).
