# E013 — Public infrastructure smoke report

All 17 test groups passed (11 kernel, 6 search), first on authored functions and again on the fetched GitHub source. No neural parameters or training. These are infrastructure checks, not evidence of learned reasoning, complete formal-system soundness or cross-system transfer.

## Results
- Hilbert: 24 truth-assignment checks over three schemas; verified a manually constructed five-line p -> p proof. Bounded pool [p,q,p->p], two MP rounds, 5000-attempt cap: 45 distinct axiom-instance lines plus 11 distinct new MP conclusions (56 total); 4986 attempted actions, not truncated. These conclusions are not counted as new theorem schemas.
- Equality: verified all five structural operations, substitution and repeated-variable matching; unknown axiom, malformed term, incorrect path, invalid premises, wrong-system and tampered certificates rejected. Automatic search excludes missing variable bindings; explicit supplied bindings can still be verified.
- Tarski relation algebra: all ten equations exhaustively checked on the full algebra of binary relations over a two-element set (16 relations; 13,600 axiom assignments). A noncommuting composition witness was also checked. This finite check is supplementary, not a general proof. A manually supplied 11-rewrite proof of left distribution of composition over join was replayed using only the ten axioms and equality logic.
- BFS: two optimal first moves in a diamond, disjoint paired-goal labels and proof certificates; a same-start/same-goal/same-initial-moves counterfactual flips the optimal first action when only a downstream axiom changes. Depth/state/inspection caps are distinguished from logical impossibility. A bounded RA goal also replays.
- Initial test development encountered an incorrect repeated-variable assertion (failed to distinguish forward root match from reverse/subterm match), then a script syntax error. Neither failed draft was committed. Final tests and fixtures are preserved.

Tarski axioms reference: J. Hirsch et al., "Monk algebras and Ramsey theory", DOI 10.1016/j.jlamp.2022.100759 (ten equations; labels RA1–RA10 follow the displayed order). Core equations are mathematical facts; no external implementation copied. The Hilbert schemas match E001.

Source revision for fetched-source confirmation: ce26dece582d61e04731e892c536880a38bd5d35. Core blob d3600ec23b89358486f22786d744ebb6c649e779, kernel tests fc3adf109ffe2c8791ed6d0ad6e58804b32dd5cf, search module f4c05c0a27692c7104d885ccadb1023362bdec3a. Environment: isolated V8 JS execution; host hardware, memory, elapsed and Node version not measured. No GPU/LLM API/optimizer used. Node CLI reproduction is pending; source bodies verified via V8.

## Next gate
Build a public difficulty pilot across the three environments, measure cheap heuristics against bounded search and account for all symbolic work. Only if tasks expose a genuine goal-directed choice/transfer problem should neural training be designed. Do not add derived identities as primitive axioms merely to simplify tasks. Freeze independent test specifications before any learning.
