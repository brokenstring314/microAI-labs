# E011 — PeanoPolicy recurrent memory-readout comparison

Compare original M002-family execution and three parameter-free readout variants. A: original shared GRU. B: reinject fixed global expression state after every candidate path token (including ROOT). C: scaled dot-product attention over expression encoder states after final path token, before END. D: same attention after every path token. Residual gain 0.5; no learned projections. All 9937 parameters, identical initial seed/config and D005 set loss, no AST edges or local child features, no validity mask. Not PeanoPolicy V3. Equal 832 cumulative updates and 572096 candidate scores per arm/seed; unequal FLOPs. Batch16, AdamW .001, wd0, clip1, seeds42/43/44. Continuation from exact epoch8 model, optimizer and Python/Torch RNG state; original epoch8 checkpoint hashes and final resume weight equality verified. 624 additional updates and 429072 additional candidate scores. Source and D005 hashes unchanged. Native Python3.13.5, torch2.10.0+cpu, one thread per run, up to four concurrent processes.

| Arm | Epoch8 local /300 | Epoch32 local /300 | Proof /72 (8→32) | Old 13–20 /192 (8→32) | RIGHT /42 (32) |
|---|---:|---:|---:|---:|---:|
|A|223|256|16→35|0→32|7|
|B|170|267|4→61|32→184|26|
|C|221|251|22→32|0→0|7|
|D|194|234|8→35|0→64|12|

B best at matched 32-epoch budget, all seeds local89/100, proof17/24,22/24,22/24, old64/64,64/64,56/64. RIGHT probe uses Add(n,Add(1,b)) with n=0,4,8,16,32,64,128 and b=0/1; sole legal target RIGHT, B seeds14/14,2/14,10/14. At epoch32 all twelve correctly rank the two rules at RIGHT on all fourteen examples; global candidate ranking still fails. D43 also passes old flat64/64 but RIGHT0/14. This does not establish general navigation or causal localization of state loss. Same public diagnostic data, no sealed confirmation or longer full proof OOD. Attention comparison is limited to this residual no-projection implementation. A42 is a new trajectory, not a bitwise replay of R016; different historical evaluation conditions should not be conflated. All results exploratory.

Continuation segment times sum 2279.2946 seconds (training and per-epoch train/val, excluding final test evaluation; concurrent runs, not end-to-end elapsed). A 205.231, B 387.046, C 799.244, D 887.773 seconds aggregate. No equal-compute claim.

Archive: peano_attention_abcd_epoch32.zip, 3488336 bytes, SHA256 14a2d3c923cd09b65e7e7ec2dea6be65aa04e163b7ffa1220d9a66ebad947d0a. Includes exact code, D005, logs, epoch4/8/16/32 weights, complete epoch32 optimizer/RNG, epoch8 and epoch32 metrics, summary. ZIP integrity and original source hashes checked. Prior archive SHA256 2030c761b090fb6a84ea6ef8e7eea92c407b162ca3e01aef46a8d1593d2e57f0. attention.py SHA256 8cf6ffe7508f893586bd9d8294d1bac51e7688b0f617d63ed85f531d3e9bb748; train32.py SHA256 79b9814ad32aa529a1353bf7522175472c48f39e30ecf8d9e44737ca8ac46743. ZIP remains conversation attachment; not uploaded to repository. Extract and run python attention.py B --seed 42 --resume --epochs 64 --evaluate in a copy for future continuation (not executed). All previous runs preserved.

## Frozen B43 diagnostic

[R046](runs/R046/README.md) identifies two distinct RIGHT failure modes: terminal left-ZERO score growth for b=0 and stable ROOT preference for b=1. Gain-zero frozen intervention suppresses state norm growth but does not fix navigation. No new training.
