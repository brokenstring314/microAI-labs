"""R052 evaluation: DG-1 dev-512 and the four DG-1 diagnostic panels.

Metrics: free-running greedy exact match (all target tokens incl <eos>),
teacher-forced token accuracy over valid target tokens, and per-task,
per-band, and per-structure breakdowns.  No teacher tokens are fed to the
model during greedy decoding.
"""
from __future__ import annotations

import argparse, gzip, json, sys, time, collections
from pathlib import Path

import torch
import torch.nn.functional as F

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reld_model import build
from data import read_rows, encode_row, collate, VOCAB, TOK2ID, PAD_ID, BOS_ID, EOS_ID

ROOT = Path(__file__).resolve().parents[3]
DG1 = ROOT / 'data-growth' / 'data'
PANELS = {
    'dev-512': DG1 / 'dev' / 'dev-512.jsonl.gz',
    'length-ood': DG1 / 'diagnostics' / 'length-ood.jsonl.gz',
    'shape-control': DG1 / 'diagnostics' / 'shape-control.jsonl.gz',
    'structure-ood': DG1 / 'diagnostics' / 'structure-ood.jsonl.gz',
    'template-collision': DG1 / 'diagnostics' / 'template-collision.jsonl.gz',
}
MAX_NEW = 80


@torch.no_grad()
def greedy(model, encs, batch=64, max_new=80):
    model.eval()
    preds = []
    for i in range(0, len(encs), batch):
        sub = encs[i:i + batch]
        src, _, sv, _ = collate([(e.ids, e.n) for e in sub])
        mem = model.encode(src, sv)
        y = torch.full((len(sub), 1), BOS_ID, dtype=torch.long)
        done = torch.zeros(len(sub), dtype=torch.bool)
        for step in range(max_new):
            logits = model.decode(y, mem, sv)
            nxt = logits[:, -1].argmax(-1)
            y = torch.cat([y, nxt[:, None]], 1)
            done |= (nxt == EOS_ID)
            if done.all(): break
        for j in range(len(sub)):
            seq = y[j, 1:].tolist()
            if EOS_ID in seq:
                seq = seq[:seq.index(EOS_ID) + 1]
            preds.append(seq)
    return preds


@torch.no_grad()
def tf_eval(model, encs, batch=64):
    model.eval(); correct = 0; total = 0
    for i in range(0, len(encs), batch):
        sub = encs[i:i + batch]
        src, tgt, sv, tv = collate([(e.ids, e.n) for e in sub])
        logits = model(src, tgt, sv, tv)
        pred = logits.argmax(-1)
        m = tv
        correct += (pred[m] == tgt[m]).sum().item(); total += int(m.sum())
    return correct, total


def eval_panel(model, rows, name, batch=64):
    encs = [encode_row(r) for r in rows]
    t0 = time.time()
    preds = greedy(model, encs, batch=batch)
    exact = sum(1 for p, e in zip(preds, encs) if p == e.n)
    tc, tt = tf_eval(model, encs, batch=batch)
    groups = {'task': collections.defaultdict(lambda: [0, 0]),
              'band': collections.defaultdict(lambda: [0, 0]),
              'structure': collections.defaultdict(lambda: [0, 0])}
    for r, p, e in zip(rows, preds, encs):
        ok = int(p == e.n)
        f = r.get('features', {})
        for key, val in [('task', r.get('task')), ('band', f.get('band_x')), ('structure', f.get('structure_class'))]:
            g = groups[key][str(val)]; g[0] += ok; g[1] += 1
    return {'panel': name, 'n': len(rows), 'exact': exact, 'exact_rate': round(exact / len(rows), 4),
            'tf_token_acc': round(tc / tt, 4), 'tf_correct': tc, 'tf_total': tt,
            'by_task': {k: {'exact': v[0], 'n': v[1]} for k, v in groups['task'].items()},
            'by_band': {k: {'exact': v[0], 'n': v[1]} for k, v in groups['band'].items()},
            'by_structure': {k: {'exact': v[0], 'n': v[1]} for k, v in groups['structure'].items()},
            'outputs': [{'id': r['id'], 'pred': [VOCAB[i] for i in p], 'exact': int(p == e.n)}
                        for r, p, e in zip(rows, preds, encs)],
            't': round(time.time() - t0, 1)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ckpt', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--panels', default='')
    ap.add_argument('--max-rows', type=int, default=0)
    args = ap.parse_args()
    torch.set_num_threads(args.threads)
    ck = torch.load(args.ckpt, map_location='cpu', weights_only=False)
    model = build(160, 320, vocab_size=22, seed=ck['seed'])
    model.load_state_dict(ck['state_dict'])
    print('loaded', args.ckpt, 'update', ck['update'], flush=True)
    report = {'checkpoint': str(args.ckpt), 'update': ck['update'], 'panels': {}}
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    wanted = [x for x in args.panels.split(',') if x] or list(PANELS)
    for name in wanted:
        path = PANELS[name]
        rows = read_rows(path)
        if args.max_rows: rows = rows[:args.max_rows]
        res = eval_panel(model, rows, name, batch=64)
        print(name, res['n'], 'exact', res['exact'], 'tf', res['tf_token_acc'], 't', res['t'], flush=True)
        report['panels'][name] = res
        with open(out / (name + '.json'), 'w', encoding='utf-8') as f:
            json.dump(res, f)
        del res['outputs']
    with open(out / 'eval-summary.json', 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=2)
    print('done')


if __name__ == '__main__':
    main()