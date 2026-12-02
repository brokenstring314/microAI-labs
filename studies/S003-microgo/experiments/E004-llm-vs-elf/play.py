"""Exploratory E004 runner. R005 is read-only; all new state is local."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import time
from datetime import datetime, timezone
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
PILOT = HERE / 'runs/R005'
_spec = importlib.util.spec_from_file_location('elf_legacy', PILOT / 'elf_match.py')
elf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(elf)
SHA = 'b28dc0551f2b83bc43619f954d37f4d85a628448f7aacf3a62945d06d96be29f'


def positive(s):
    n = int(s)
    if n < 1:
        raise argparse.ArgumentTypeError('must be positive')
    return n


def utc():
    return datetime.now(timezone.utc).isoformat()


def parse_move(s):
    if not isinstance(s, str):
        raise ValueError('move must be text')
    s = s.strip().upper()
    if s in ('PASS', 'RESIGN'):
        return s.lower()
    if not re.fullmatch(r'[A-HJ-T](?:[1-9]|1[0-9])', s):
        raise ValueError('expected exactly one GTP coordinate, PASS or RESIGN')
    return s


def replay(moves):
    state = elf.State()
    for move in moves:
        move = parse_move(move)
        if state.passes >= 2 or move == 'resign':
            raise ValueError('invalid move history (resignation is stored separately)')
        state = state.play(elf.idx(move))
        if state is None:
            raise ValueError('illegal move in history: ' + move)
    return state


def color(state):
    return 'black' if state.t == 1 else 'white'


def board_text(state):
    return '   ' + ' '.join(elf.COL) + '\n' + '\n'.join(
        f'{y:2} ' + ' '.join({0:'.', 1:'X', -1:'O'}[int(state.b[x*19+y-1])] for x in range(19))
        for y in range(19, 0, -1))


def prompt(state, moves):
    legal = [elf.coord(i).upper() for i in range(361) if state.play(i) is not None]
    return (f'19x19 Go; positional superko, no suicide, Chinese area scoring intended, white komi 7.5. '
            f'You play {color(state)}. X=black, O=white.\n{board_text(state)}\n'
            f'Move history (alternating black/white): {" ".join(moves) or "empty"}\n'
            f'Legal moves: {" ".join(legal)} PASS RESIGN\n'
            'Return exactly one legal GTP coordinate, PASS or RESIGN. No explanation.')


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def api_move(args, state, moves):
    key = os.environ.get(args.api_key_env)
    if not key:
        raise ValueError('missing API key environment variable: ' + args.api_key_env)
    base = args.api_base.rstrip('/')
    parsed = urlsplit(base)
    if (parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password
            or parsed.query or parsed.fragment):
        raise ValueError('API base must be an HTTP(S) URL without credentials, query or fragment')
    if parsed.scheme == 'http' and parsed.hostname not in ('localhost', '127.0.0.1', '::1'):
        raise ValueError('non-local API must use HTTPS')
    endpoint = base if base.endswith('/chat/completions') else base + '/chat/completions'
    payload = {'model': args.api_model, 'messages': [
        {'role':'system', 'content':'You are a Go player. Choose a move using only the supplied position and legal moves. No external tools.'},
        {'role':'user', 'content':prompt(state, moves)}]}
    if args.reasoning_effort:
        payload['reasoning_effort'] = args.reasoning_effort
    if args.max_completion_tokens:
        payload['max_completion_tokens'] = args.max_completion_tokens
    request = Request(endpoint, data=json.dumps(payload).encode(), headers={
        'Content-Type':'application/json', 'Authorization':'Bearer ' + key}, method='POST')
    started = time.monotonic()
    try:
        with build_opener(NoRedirect()).open(request, timeout=args.api_timeout) as response:
            obj = json.load(response)
    except HTTPError as exc:
        raise ValueError(f'API returned HTTP {exc.code}; no fallback move') from None
    except (URLError, TimeoutError, OSError) as exc:
        raise ValueError(f'API transport failed ({type(exc).__name__}); no fallback move') from None
    try:
        move = parse_move(obj['choices'][0]['message']['content'])
    except (KeyError, IndexError, TypeError, ValueError):
        raise ValueError('API did not return exactly one valid coordinate; no fallback move') from None
    usage = obj.get('usage') or {}
    return move, {'model_requested':args.api_model, 'model_returned':obj.get('model'),
                  'request_id':obj.get('id'), 'reasoning_effort':args.reasoning_effort,
                  'max_completion_tokens':args.max_completion_tokens, 'usage':usage,
                  'seconds':round(time.monotonic()-started, 4), 'prompt_version':'e004-gtp-v1'}


def load_model(args):
    path = Path(args.weights).resolve()
    with path.open('rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    if digest != SHA:
        raise ValueError('ELF weight SHA-256 mismatch; refusing to load')
    elf.torch.set_num_threads(args.threads)
    checkpoint = elf.torch.load(path, weights_only=True, map_location='cpu')
    model = elf.Net()
    model.load_state_dict({k.replace('.module.', '.'):v for k,v in checkpoint['state_dict'].items()}, strict=True)
    return model.eval().to(memory_format=elf.torch.channels_last)


def atomic(path, text):
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(text, encoding='utf-8')
    os.replace(tmp, path)


def save(directory, game):
    atomic(directory/'game.json', json.dumps(game, indent=2, ensure_ascii=False)+'\n')
    result = game.get('result')
    sgf = '(;GM[1]FF[4]SZ[19]KM[7.5]RU[Chinese]C[Exploratory E004; unvalidated CPU port]'
    if result:
        sgf += 'RE[' + result + ']'
    for i, move in enumerate(game['moves']):
        j = elf.idx(move)
        sgf += ';' + ('B' if i%2==0 else 'W') + '[' + ('' if j==361 else chr(97+j//19)+chr(97+18-j%19)) + ']'
    atomic(directory/'game.sgf', sgf+')\n')


def init_game(directory, args):
    path = directory/'game.json'
    if path.exists():
        if args.from_pilot:
            raise ValueError('--from-pilot is only for a new workspace')
        game = json.loads(path.read_text(encoding='utf-8'))
        if game['llm_color'] != args.llm_color:
            raise ValueError('cannot change LLM color in an existing game')
        if args.game_id and args.game_id != game['game_id']:
            raise ValueError('game ID does not match existing workspace')
        return game
    if args.from_pilot and args.llm_color != 'black':
        raise ValueError('R005 pilot has LLM as black')
    moves = json.loads((PILOT/'elf_moves.json').read_text()) if args.from_pilot else []
    game = {'schema_version':1, 'game_id':args.game_id or ('E004-G001' if args.from_pilot else directory.name), 'source_run':'R005' if args.from_pilot else None,
            'status':'in_progress', 'result':None, 'llm_color':args.llm_color, 'created_utc':utc(),
            'moves':moves, 'events':[], 'attempts':[], 'weight_sha256':SHA, 'engine':'R005 legacy CPU port'}
    save(directory, game)
    return game


def run(args, directory):
    game = init_game(directory, args)
    state = replay(game['moves'])
    if game['status'] != 'in_progress':
        print('Game finished:', game['status'], game['result'])
        return
    if state.passes >= 2:
        game['status'] = 'awaiting_scoring'
        save(directory, game)
        return
    model = None
    manual = args.move
    limit = args.max_plies if args.mode == 'auto' else 2
    for _ in range(limit):
        player = color(state)
        is_llm = player == game['llm_color']
        if is_llm and args.mode == 'manual' and manual is None:
            break
        meta = {'ply':len(game['moves'])+1, 'color':player, 'utc':utc()}
        try:
            if is_llm:
                if args.mode == 'auto':
                    move, details = api_move(args, state, game['moves'])
                    meta.update(details)
                    meta['actor'] = 'api'
                else:
                    move = parse_move(manual)
                    manual = None
                    meta['actor'] = 'manual'
            else:
                if model is None:
                    model = load_model(args)
                start = time.monotonic()
                move = elf.coord(elf.search(model, state, args.simulations))
                meta.update(actor='elf', simulations=args.simulations, threads=args.threads,
                            seconds=round(time.monotonic()-start, 4))
            meta['move'] = move
            if move == 'resign':
                game['status'] = 'completed'
                game['result'] = ('W' if player=='black' else 'B') + '+R'
            else:
                nxt = state.play(elf.idx(move))
                if nxt is None:
                    raise ValueError('illegal move: ' + move)
                game['moves'].append(move)
                state = nxt
                if state.passes >= 2:
                    game['status'] = 'awaiting_scoring'
            game['events'].append(meta)
            save(directory, game)
            print(f"{meta['ply']} {player}: {move} ({meta['actor']})", flush=True)
        except (ValueError, OSError, RuntimeError) as exc:
            # Do not log provider response bodies, keys or arbitrary exception text.
            game['attempts'].append({'ply':meta['ply'], 'color':player, 'utc':utc(), 'error_type':type(exc).__name__})
            save(directory, game)
            raise
        if game['status'] != 'in_progress':
            break
    print(board_text(state))
    print('Status:', game['status'], 'next:', color(state), 'moves:', len(game['moves']))


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--game-dir', required=True, type=Path, help='writable local workspace, outside runs/')
    p.add_argument('--game-id')
    p.add_argument('--weights', required=True, type=Path)
    p.add_argument('--simulations', type=positive, default=400)
    p.add_argument('--threads', type=positive, default=5)
    p.add_argument('--mode', choices=['manual','auto'], default='manual')
    p.add_argument('--llm-color', choices=['black','white'], default='black')
    p.add_argument('--move', help='manual move; omit to finish a pending ELF turn')
    p.add_argument('--from-pilot', action='store_true')
    p.add_argument('--max-plies', type=positive, help='explicit bound on moves this invocation in auto mode')
    p.add_argument('--api-base', default=os.environ.get('LLM_API_BASE'))
    p.add_argument('--api-model', default=os.environ.get('LLM_MODEL'))
    p.add_argument('--api-key-env', default='LLM_API_KEY')
    p.add_argument('--api-timeout', type=positive, default=180)
    p.add_argument('--reasoning-effort')
    p.add_argument('--max-completion-tokens', type=positive)
    args = p.parse_args(argv)
    if args.mode == 'auto' and (args.move or not args.max_plies or not args.api_base or not args.api_model):
        p.error('auto requires --max-plies, API base/model, and no --move')
    directory = args.game_dir.resolve()
    if directory == HERE or HERE in directory.parents:
        p.error('game directory must be outside the experiment (protects immutable runs)')
    directory.mkdir(parents=True, exist_ok=True)
    lock = directory/'.lock'
    try:
        fd = os.open(lock, os.O_CREAT|os.O_EXCL|os.O_WRONLY, 0o600)
    except FileExistsError:
        p.error('workspace locked; remove stale .lock only after verifying no process is running')
    os.close(fd)
    try:
        run(args, directory)
    except (ValueError, OSError, RuntimeError) as exc:
        p.exit(1, f'Error: {exc}\n')
    finally:
        lock.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
