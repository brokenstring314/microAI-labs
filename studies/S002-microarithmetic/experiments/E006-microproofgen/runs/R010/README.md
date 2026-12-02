# R010 — MicroProofGen smoke execution

Executed library() and smoke() functions in V8 isolate, config seed 42, no external learned components or optimizer steps. Reproduce with the command in E006 README; exact corpus is deterministic, wall time is not. The Node filesystem wrapper is untested. No FLOPs/memory/hardware measurement. D003 input overlap deliberately audited, not filtered. Source in E006/src, results in D004.
