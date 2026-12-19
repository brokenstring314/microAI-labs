"""R052 post-hoc controls: protocol oracle, untrained init, train-set fit."""
from __future__ import annotations

import argparse, json, sys
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reld_model import build
from data import read_rows, encode_row, collate, BOS_ID, EOS_ID, VOCAB

ROOT = Path(__file__).resolve().parents[3]
DG1 = ROOT / 'data-growth' / 'data'
ART = Path(__file__).resolve().parents[1] / 'artifacts'

PANELS = {
    'dev-512': DG1 / 'dev' / 'dev-512.jsonl.gz',
    'length-ood': DG1 / 'diagnostics' / 'length-ood.jsonl.gz',
    'shape-control': DG1 / 'diagnostics' / 'shape-control.jsonl.gz',
    'structure-ood': DG1 / 'diagnostics' / 'structure-ood.jsonl.gz',
    'template-collision': DG1 / 'diagnostics' / 'template-collision.jsonl.gz',
}


def oracle_target(obs):
    """Symbolic protocol oracle using the row's task_marker and layout."""
    t = obs['task_marker']; toks = obs['tokens']; lay = obs['layout']
    xs, xl = lay['x_start'], lay['x_len']; X = toks[xs:xs + xl]
    if t == 'COPY':
        out = list(X)
    elif t == 'REPEAT':
        out = list(X) + list(X)
    elif t == 'CONCAT':
        Y = toks[lay['y_start']:lay['y_start'] + lay['y_len']]; out = list(X) + list(Y) + list(X)
    elif t == 'AX1':
        Y = toks[lay['y_start']:lay['y_start'] + lay['y_len']]; out = ['I'] + list(X) + ['I'] + list(Y) + list(X)
    else:
        raise ValueError(t)
    return out + ['<eos>']


@torch.no_grad()
def greedy_exact(model, encs, batch=64, max_new=80):
    model.eval(); exact = 0; total_tf = 0; correct_tf = 0
    for i in range(0, len(encs), batch):
        sub = encs[i:i + batch]
        src, tgt, sv, tv = collate([(e.ids, e.n) for e in sub])
        mem = model.encode(src, sv)
        y = torch.full((len(sub), 1), BOS_ID, dtype=torch.long)
        done = torch.zeros(len(sub), dtype=torch.bool)
        for _ in range(max_new):
            nxt = model.decode(y, mem, sv)[:, -1].argmax(-1)
            y = torch.cat([y, nxt[:, None]], 1); done |= (nxt == EOS_ID)
            if done.all(): break
        for j, e in enumerate(sub):
            seq = y[j, 1:].tolist(); seq = seq[:seq.index(EOS_ID) + 1] if EOS_ID in seq else seq
            exact += int(seq == e.n)
        logits = model(src, tgt, sv, tv); pred = logits.argmax(-1)
        correct_tf += int((pred[tv] == tgt[tv]).sum()); total_tf += int(tv.sum())
    return exact, len(encs), correct_tf, total_tf


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--threads', type=int, default=8)
    args = ap.parse_args(); torch.set_num_threads(args.threads)
    out = {'note': 'Post-hoc controls; not used to select the checkpoint.', 'oracle': {}, 'untrained': {}, 'train_fit': {}}
    for name, path in PANELS.items():
        rows = read_rows(path)
        out['oracle'][name] = {'exact': sum(oracle_target(r['observation']) == r['teacher']['tokens'] for r in rows), 'n': len(rows)}
    dev = [encode_row(r) for r in read_rows(PANELS['dev-512'])]
    torch.manual_seed(42)
    m0 = build(160, 320, vocab_size=22, seed=42)
    ex, n, tc, tt = greedy_exact(m0, dev)
    out['untrained']['dev-512'] = {'exact': ex, 'n': n, 'tf_correct': tc, 'tf_total': tt, 'seed': 42}
    ck = torch.load(ART / 'ckpt_0512.pt', map_location='cpu', weights_only=False)
    m = build(160, 320, vocab_size=22, seed=42); m.load_state_dict(ck['state_dict'])
    rows = read_rows(DG1 / 'pool' / 'train-65536.jsonl.gz'); ids = json.load(open(ART / 'train_ids.json'))['ids']; by = {r['id']: r for r in rows}
    train = [encode_row(by[i]) for i in ids]
    ex, n, tc, tt = greedy_exact(m, train)
    out['train_fit']['update_512'] = {'exact': ex, 'n': n, 'tf_correct': tc, 'tf_total': tt}
    with open(ART / 'controls.json', 'w', encoding='utf-8') as f: json.dump(out, f, indent=2)
    print(json.dumps(out, indent=1))


if __name__ == '__main__':
    main()
