"""R053 pilot: DG-2 condition, reconstructed 1M RelD, seed 42, bounded CPU training.

Frozen before any training: 1024 train rows sampled without replacement from the
65,536-row DG-2 pool with seed 42; batch 32; AdamW lr 1e-3, wd 0.01, grad clip 1;
512 updates = 16 epochs over the 1024 rows, matching the historical D3-scale
budget and the R052 DG-1 pilot.  Same architecture/seed/optimizer as R052.
Reimplementation whose only historical fingerprint is parameter count; NOT the
historical checkpoint.
"""
from __future__ import annotations

import argparse, gzip, hashlib, json, os, random, sys, time
from pathlib import Path

import torch
import torch.nn.functional as F

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reld_model import build, count_parameters
from data import (read_rows, encode_row, collate, VOCAB, TOK2ID, PAD_ID, BOS_ID, EOS_ID)

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / 'data-growth-v2' / 'data' / 'pool' / 'train-65536.jsonl.gz'


def make_order(n, seed):
    idx = list(range(n))
    random.Random(seed).shuffle(idx)
    return idx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--updates', type=int, default=512)
    ap.add_argument('--rows', type=int, default=1024)
    ap.add_argument('--threads', type=int, default=1)
    ap.add_argument('--seed', type=int, default=42)
    ap.add_argument('--save-every', type=int, default=64)
    args = ap.parse_args()

    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed); random.seed(args.seed)

    rows = read_rows(DATA)
    order = make_order(len(rows), args.seed)
    train_ids = order[:args.rows]
    train = [encode_row(rows[i]) for i in train_ids]
    print('rows', len(rows), 'train', len(train), 'updates', args.updates, flush=True)

    model = build(160, 320, vocab_size=22, seed=args.seed)
    nparams = count_parameters(model)
    assert nparams == 1040022, nparams
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=0.01)

    torch.manual_seed(args.seed + 1)
    order_rng = random.Random(args.seed + 1)

    log = []
    t_start = time.time()
    batch = 32
    epochs = args.updates // (args.rows // batch)
    ptr = 0
    for step in range(1, args.updates + 1):
        if ptr == 0:
            order_rng.shuffle(train)
        b = train[ptr:ptr + batch]; ptr = (ptr + batch) % len(train)
        src, tgt, sv, tv = collate([(e.ids, e.n) for e in b])
        out_logits = model(src, tgt, sv, tv)
        loss = F.cross_entropy(out_logits.reshape(-1, out_logits.shape[-1]), tgt.reshape(-1), ignore_index=PAD_ID)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step(); opt.zero_grad(set_to_none=True)
        if step % 32 == 0 or step == 1:
            rec = {'update': step, 'epoch': round(step / (args.rows // batch), 2), 'loss': float(loss.item()),
                   'elapsed_s': round(time.time() - t_start, 2)}
            log.append(rec); print(rec, flush=True)
        if step % args.save_every == 0 or step == args.updates:
            ckpt = {'config': {'width': 160, 'ff': 320, 'heads': 4, 'enc_layers': 2, 'dec_layers': 2,
                                'vocab_size': 22, 'rope_base': 10000.0},
                    'vocab': VOCAB, 'state_dict': model.state_dict(),
                    'optimizer': opt.state_dict(), 'seed': args.seed, 'update': step}
            torch.save(ckpt, out / ('ckpt_%04d.pt' % step))
    elapsed = time.time() - t_start
    meta = {'run_id': 'R053', 'condition': 'DG-2', 'model': 'RelD-reconstruction-1M',
            'params': nparams, 'seed': args.seed, 'updates': args.updates, 'rows': args.rows,
            'batch': batch, 'lr': 1e-3, 'weight_decay': 0.01, 'clip': 1.0, 'threads': args.threads,
            'data': 'data-growth-v2/data/pool/train-65536.jsonl.gz', 'data_sha256': '1bffd16e8857012bc961dd5533aa47159c7a074ca46816800cac61fb1a8353b3',
            'train_ids_sha256': hashlib.sha256('\n'.join(rows[i]['id'] for i in train_ids).encode()).hexdigest(),
            'train_shuffle_seed': args.seed + 1, 'epochs': epochs, 'elapsed_s': round(elapsed, 1),
            'log': log}
    with open(out / 'train_meta.json', 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=2)
    with open(out / 'train_log.jsonl', 'w', encoding='utf-8') as f:
        for rec in log: f.write(json.dumps(rec) + '\n')
    print('done', round(elapsed, 1), 's', flush=True)


if __name__ == '__main__':
    main()