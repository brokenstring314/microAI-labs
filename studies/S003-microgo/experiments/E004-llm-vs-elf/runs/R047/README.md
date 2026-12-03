# R047 — E004-G001 continuation

Parent: R008. Four new plies: B Q14, W O16, B F17, W C13. GPT-6.2 selected Black's moves independently, without an analysis engine. White used the original R005 CPU port, 64 MCTS iterations and 5 threads per move; measured search times 3.8508 and 3.9181 s, excluding model loading. Checkpoint hash verified. The complete move history was replayed and new moves validated by the existing rules implementation.

No result. Next Black 21. Copy game.json and game.sgf to a writable workspace to resume. The original CPU port was called directly via a temporary continuation script; no source changes. Still exploratory, not a verified historical-strength match.
