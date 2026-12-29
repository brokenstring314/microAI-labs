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


## Configurable runner (recommended for new local work)

The original R005 snapshot remains immutable. From the E004 directory, install Python >=3.11 and dependencies (tested with Python 3.13.5, CPU PyTorch 2.10 and NumPy 2.3.5):

```sh
python -m venv .venv
source .venv/bin/activate
pip install numpy
pip install torch --index-url https://download.pytorch.org/whl/cpu
python play.py --help
```

### Manual move / restore

```sh
python play.py --game-dir ~/microgo/E004-G001 \
  --weights ~/weights/pretrained-go-19x19-v2.bin \
  --from-pilot --threads 8 --simulations 400 --move G3
```

G3 is only an example. Omit --from-pilot on subsequent invocations and supply the next manually chosen LLM move. If interrupted after the LLM move, omit --move to finish the pending ELF turn. Every ELF turn uses the specified simulations and thread count. A fresh workspace without --from-pilot starts from the empty board.

### Automatic API play

Use an OpenAI-compatible Chat Completions endpoint. Supply the actual provider base URL and supported model ID (not a ChatGPT subscription name). The API key is read from LLM_API_KEY, or the environment variable named by --api-key-env. Do not commit it. For example:

```sh
export LLM_API_BASE='https://YOUR-PROVIDER/v1'
export LLM_MODEL='YOUR-MODEL-ID'
read -rsp 'API key: ' LLM_API_KEY; echo
export LLM_API_KEY
python play.py --mode auto --game-dir ~/microgo/E004-G002 \
  --weights ~/weights/pretrained-go-19x19-v2.bin \
  --threads 8 --simulations 400 --max-plies 20
```

The explicit --max-plies bounds total moves per invocation (both colors), limiting automatic API usage; costs depend on the provider. Repeat against the same directory to resume, or choose a new directory for a new game. --llm-color white is supported; repeat the same color on resume. --reasoning-effort and --max-completion-tokens are optional and only work with providers that accept those fields. --api-timeout defaults to 180 seconds. No external tools or engine values are sent to the LLM. Server-side behavior is not independently verifiable.

JSON is the canonical local state; SGF is regenerated after accepted moves. Each move logs actor, color, timing, search/threads or model and provider token usage when returned. Invalid replies/illegal moves stop play rather than substituting a move; API failures may still incur provider charges. Resignation ends the game; two passes stop with awaiting_scoring (no automatic winner claim). A lock prevents concurrent writers. Remove stale .lock only after confirming the process is dead. Workspaces are local, not automatically pushed to Git. For research archival, copy a snapshot into a new globally unused R### per lab rules, with source commit, parent run, game ID, configuration, metrics and checksums. Do not commit secrets.

The runner reuses the R005 exploratory engine; it does not repair or validate the legacy feature encoding, value backup or terminal scoring. Do not interpret high simulation counts as verified historical strength. Any model or budget changes are experimental; use fresh games and a fixed protocol for formal evaluation.

### Validation

```sh
python -m unittest discover -s tests -v
```

2026-12-02: four tests passed using a local mock HTTP server (no paid API calls); tests cover coordinates, R005 replay, API payload/response, resumption, illegal moves, resignation and two-pass termination. CPU smoke test used the actual V2 weight: R005 replay, G3 then G2, 4 simulations, 2 threads. This was a disposable test, not a continuation of the research game. No actual third-party API, i5-12500H, complete match or original-engine parity test was performed.

## Latest archived game snapshot

E004-G001: [R008](runs/R008/README.md), 16 plies, next Black 17. Copy its game.json and game.sgf into a writable directory outside the experiment and resume with play.py (without --from-pilot). White used 64 MCTS iterations at plies 14 and 16; earlier plies used 32. Keep R005 and R008 immutable.

## Game snapshot update — 2026-12-03

E004-G001: [R047](runs/R047/README.md), 20 plies, next Black 21. Copy its game.json and game.sgf into a writable workspace; continue at 64 simulations, 5 threads. Preserve R005, R008 and R047.

## Game snapshot update — R048

E004-G001: [R048](runs/R048/README.md), 24 plies, next Black 25. Continue at 64 simulations and 5 threads from a writable copy of its game.json and game.sgf. Preserve older snapshots.

## Game snapshot update — R049

E004-G001: [R049](runs/R049/README.md), 32 plies, next Black 33. Continue from a writable copy at 64 simulations and 5 threads.

## Game snapshot update — R050

E004-G001: [R050](runs/R050/README.md), 40 plies, next Black 41. Continue from a writable copy at 64 simulations and 5 threads.

## Game snapshot update — R051

E004-G001: [R051](runs/R051/README.md), 48 plies, next Black 49. Continue from a writable copy at 64 simulations and 5 threads.
