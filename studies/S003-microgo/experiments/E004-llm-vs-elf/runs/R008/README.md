# R008 — E004-G001 continuation

Parent: R005. Four new plies: B G3, W G2, B E4, W R15. ELF used 64 MCTS iterations and 5 CPU threads per white move. GPT-6.2 selected the black moves without external analysis. White search times 4.6800 and 4.6674 s exclude model load.

Executed play.py in a separate writable directory with --from-pilot --threads 5 --simulations 64 --move G3, then resumed without --from-pilot with --move E4. Original R005 unchanged. No result; next Black 17. Copy game.json and game.sgf into a writable directory and resume using play.py without --from-pilot. This remains exploratory due to the budget change and unvalidated CPU port.
