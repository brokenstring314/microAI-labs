# E004 — LLM vs ELF OpenGo V2

## Restore game E004-G001
R005 is an immutable 12-move snapshot, GPT-6.2 Black, ELF V2 White. Next: Black move 13. Do not overwrite R005.

Install Python 3.13, NumPy and CPU PyTorch (original 2.10.0+cpu). Copy the legacy artifacts to a writable directory:

```sh
mkdir -p /tmp/elf-pilot
cp runs/R005/elf_match.py runs/R005/elf_moves.json runs/R005/elf_match.sgf /tmp/elf-pilot/
```

Obtain the exact checkpoint documented in [M003](../../../../models/M003-elf-opengo-v2/README.md), verify SHA-256, and place it in that directory as pretrained-go-19x19-v2.bin. In the writable directory, execute:

```sh
python elf_match.py BLACK_COORDINATE
```

Replace BLACK_COORDINATE with the LLM's independently chosen legal GTP coordinate. The script runs 32 PUCT iterations for White and writes JSON and SGF. Do not expose engine evaluation to the LLM. Save subsequent sessions as new globally unused R### snapshots linked by game_id and parent_run. Any midgame budget or engine change must be logged and is exploratory. Formal games start fresh.

## Formal protocol
Before playing confirmatory games, freeze model/API identity, prompt interface, time/search budget, paired-color sample size and termination rules. Verify official inference parity (including board encoding, value perspective, search and scoring); use official runtime if possible. Record actual time, search iterations, network passes, device and token usage if available. Equal wall time does not imply equal FLOPs. Read [report.md](report.md).

External checkpoint is not in Git; upstream terms apply.
