# R049 — E004-G001 continuation from R048

Black selected independently in chat. F16 D14 O3 H3 H4 J3 K4 J4. Next Black 33. No captures. Exploratory CPU port without official parity validation.

Ran `python lab/play.py --game-dir match --weights *.bin --threads 5 --simulations 64 --move F16` on a copy. Torch 2.16 failed loading weights after Black 25. Installed torch==2.10.0+cpu and resumed without --move. Repeated with --move O3, H4, K4. Output pipe closed after ply 30 was saved. Verified with play.replay and SGF comparison for all 32 plies. White search 17.8099s excluding loading.
