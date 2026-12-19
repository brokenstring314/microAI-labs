"""DG-1 / DG-2 row loading and a fixed 22-symbol vocabulary (19 corpus tokens + pad + bos + unk)."""
from __future__ import annotations

import gzip
import json
from dataclasses import dataclass

CORPUS_TOKENS = ['<eos>', 'AX1', 'CONCAT', 'COPY', 'I', 'REPEAT', 'SEP',
                 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'x', 'y']
PAD = '<pad>'
BOS = '<bos>'
UNK = '<unk>'  # reserved, index 21; unused by the reconstruction
VOCAB = CORPUS_TOKENS + [PAD, BOS, UNK]
TOK2ID = {t: i for i, t in enumerate(VOCAB)}
ID2TOK = {i: t for t, i in TOK2ID.items()}
PAD_ID = TOK2ID[PAD]
BOS_ID = TOK2ID[BOS]
EOS_ID = TOK2ID['<eos>']


def read_rows(path):
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        return [json.loads(line) for line in f if line.strip()]


@dataclass
class Encoded:
    ids: list
    n: int


def encode_row(row):
    src = row['observation']['tokens']
    tgt = row['teacher']['tokens']
    for t in src + tgt:
        assert t in TOK2ID, t
    return Encoded([TOK2ID[t] for t in src], [TOK2ID[t] for t in tgt])


def collate(batch):
    """batch: list of (src_ids, tgt_ids). Returns padded tensors via torch."""
    import torch
    B = len(batch)
    Ts = max(len(s) for s, _ in batch)
    Tt = max(len(t) for _, t in batch)
    src = torch.full((B, Ts), PAD_ID, dtype=torch.long)
    tgt = torch.full((B, Tt), PAD_ID, dtype=torch.long)
    src_valid = torch.zeros((B, Ts), dtype=torch.bool)
    tgt_valid = torch.zeros((B, Tt), dtype=torch.bool)
    for i, (s, t) in enumerate(batch):
        src[i, :len(s)] = torch.tensor(s, dtype=torch.long)
        src_valid[i, :len(s)] = True
        tgt[i, :len(t)] = torch.tensor(t, dtype=torch.long)
        tgt_valid[i, :len(t)] = True
    return src, tgt, src_valid, tgt_valid