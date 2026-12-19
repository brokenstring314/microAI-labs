"""E019 R052/R053 RelD-style 1M reimplementation (parameter-count fingerprinted).

NOT the historical RelD source: recovered reports give width 160, FF 320, 4 heads,
2+2 layers, full adjacent-pair RoPE base 10000, 1,040,022 trainable parameters;
the historical code/checkpoint/data bytes were not recovered. This file
reconstructs a standard post-LN encoder-decoder whose parameter count matches
1,040,022 (w=160) and 96,982 (w=48) for vocabulary size 22
(19 corpus tokens + <pad> + <bos> + <unk>). See README.md for the fingerprint
arithmetic and its limits.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import torch
import torch.nn as nn
import torch.nn.functional as F


@dataclass(frozen=True)
class RelDConfig:
    vocab_size: int = 22
    width: int = 160
    ff: int = 320
    heads: int = 4
    enc_layers: int = 2
    dec_layers: int = 2
    rope_base: float = 10000.0
    dropout: float = 0.0
    bos_id: int = 20


def rope_angles(seq_len: int, head_dim: int, base: float, device=None):
    """Adjacent-pair RoPE: pairs (2i, 2i+1), theta_i = base^(-2i/head_dim)."""
    half = head_dim // 2
    i = torch.arange(half, dtype=torch.float32, device=device)
    inv_freq = base ** (-2.0 * i / head_dim)
    pos = torch.arange(seq_len, dtype=torch.float32, device=device)
    return pos[:, None] * inv_freq[None, :]  # [T, half]


def apply_rope(x, cos, sin):
    """x: [B, H, T, D]; cos/sin: [T, D/2] broadcast to [1,1,T,D/2]."""
    xe = x[..., 0::2]
    xo = x[..., 1::2]
    c = cos[None, None, :, :]
    s = sin[None, None, :, :]
    oe = xe * c - xo * s
    oo = xe * s + xo * c
    return torch.stack((oe, oo), dim=-1).flatten(-2)


class Attention(nn.Module):
    def __init__(self, cfg: RelDConfig, cross: bool = False):
        super().__init__()
        self.h = cfg.heads
        self.dh = cfg.width // cfg.heads
        self.cross = cross
        self.q_proj = nn.Linear(cfg.width, cfg.width, bias=True)
        self.k_proj = nn.Linear(cfg.width, cfg.width, bias=True)
        self.v_proj = nn.Linear(cfg.width, cfg.width, bias=True)
        self.o_proj = nn.Linear(cfg.width, cfg.width, bias=True)
        self.dropout = cfg.dropout

    def forward(self, q_in, kv_in, attn_mask, cos_q, sin_q, cos_k, sin_k):
        B, Tq, C = q_in.shape
        Tk = kv_in.shape[1]
        q = self.q_proj(q_in).view(B, Tq, self.h, self.dh).transpose(1, 2)
        k = self.k_proj(kv_in).view(B, Tk, self.h, self.dh).transpose(1, 2)
        v = self.v_proj(kv_in).view(B, Tk, self.h, self.dh).transpose(1, 2)
        q = apply_rope(q, cos_q, sin_q)
        k = apply_rope(k, cos_k, sin_k)
        # attn_mask: [B, 1, Tq, Tk] bool, True = allowed
        out = F.scaled_dot_product_attention(q, k, v, attn_mask=attn_mask, dropout_p=0.0)
        out = out.transpose(1, 2).contiguous().view(B, Tq, C)
        return self.o_proj(out)


class FFN(nn.Module):
    def __init__(self, cfg: RelDConfig):
        super().__init__()
        self.fc1 = nn.Linear(cfg.width, cfg.ff, bias=True)
        self.fc2 = nn.Linear(cfg.ff, cfg.width, bias=True)

    def forward(self, x):
        return self.fc2(F.gelu(self.fc1(x)))


class EncoderLayer(nn.Module):
    def __init__(self, cfg: RelDConfig):
        super().__init__()
        self.self_attn = Attention(cfg)
        self.norm1 = nn.LayerNorm(cfg.width)
        self.ff = FFN(cfg)
        self.norm2 = nn.LayerNorm(cfg.width)

    def forward(self, x, mask, cos, sin):
        x = self.norm1(x + self.self_attn(x, x, mask, cos, sin, cos, sin))
        x = self.norm2(x + self.ff(x))
        return x


class DecoderLayer(nn.Module):
    def __init__(self, cfg: RelDConfig):
        super().__init__()
        self.self_attn = Attention(cfg)
        self.norm1 = nn.LayerNorm(cfg.width)
        self.cross_attn = Attention(cfg, cross=True)
        self.norm2 = nn.LayerNorm(cfg.width)
        self.ff = FFN(cfg)
        self.norm3 = nn.LayerNorm(cfg.width)

    def forward(self, x, mem, self_mask, cross_mask, dcos, dsin, ecos, esin):
        x = self.norm1(x + self.self_attn(x, x, self_mask, dcos, dsin, dcos, dsin))
        x = self.norm2(x + self.cross_attn(x, mem, cross_mask, dcos, dsin, ecos, esin))
        x = self.norm3(x + self.ff(x))
        return x


class RelD(nn.Module):
    def __init__(self, cfg: RelDConfig):
        super().__init__()
        self.cfg = cfg
        self.tok_emb = nn.Embedding(cfg.vocab_size, cfg.width)
        self.enc_layers = nn.ModuleList([EncoderLayer(cfg) for _ in range(cfg.enc_layers)])
        self.dec_layers = nn.ModuleList([DecoderLayer(cfg) for _ in range(cfg.dec_layers)])
        # No final LayerNorm in this reconstruction. Among the standard post-LN
        # bias/normalisation placements enumerated here, absence of a final
        # LayerNorm plus an output bias and V=22 is one recipe giving both the
        # 96,982 (w=48) and 1,040,022 (w=160) historical parameter counts; it is
        # not a uniquely identifying fingerprint.
        self.head = nn.Linear(cfg.width, cfg.vocab_size, bias=True)
        self._init_weights()

    def _init_weights(self):
        for m in self.modules():
            if isinstance(m, nn.Linear):
                nn.init.xavier_uniform_(m.weight)
                if m.bias is not None:
                    nn.init.zeros_(m.bias)
            elif isinstance(m, nn.Embedding):
                nn.init.normal_(m.weight, mean=0.0, std=0.02)
            elif isinstance(m, nn.LayerNorm):
                nn.init.ones_(m.weight)
                nn.init.zeros_(m.bias)

    def encode(self, src, src_valid):
        B, Ts = src.shape
        dev = src.device
        x = self.tok_emb(src)
        angles = rope_angles(Ts, self.cfg.width // self.cfg.heads, self.cfg.rope_base, dev)
        cos, sin = angles.cos(), angles.sin()
        # [B,1,1,Ts] key padding mask
        mask = src_valid[:, None, None, :]
        for layer in self.enc_layers:
            x = layer(x, mask, cos, sin)
        return x

    def decode(self, tgt_in, mem, src_valid, tgt_valid=None):
        B, Td = tgt_in.shape
        dev = tgt_in.device
        x = self.tok_emb(tgt_in)
        angles = rope_angles(Td, self.cfg.width // self.cfg.heads, self.cfg.rope_base, dev)
        cos, sin = angles.cos(), angles.sin()
        e_angles = rope_angles(mem.shape[1], self.cfg.width // self.cfg.heads, self.cfg.rope_base, dev)
        e_cos, e_sin = e_angles.cos(), e_angles.sin()
        if tgt_valid is None:
            tgt_valid = torch.ones_like(tgt_in, dtype=torch.bool)
        causal = torch.tril(torch.ones(Td, Td, dtype=torch.bool, device=dev))
        self_mask = causal[None, None, :, :] & tgt_valid[:, None, None, :]
        cross_mask = src_valid[:, None, None, :]
        for layer in self.dec_layers:
            x = layer(x, mem, self_mask, cross_mask, cos, sin, e_cos, e_sin)
        return self.head(x)

    def forward(self, src, tgt, src_valid, tgt_valid=None):
        """Teacher-forced logits aligned to tgt positions.

        Decoder input is [BOS] + tgt[:-1]; no target token is visible at its own
        label position.  Padding positions in tgt should be excluded by the loss
        (ignore_index=PAD) and tgt_valid.
        """
        bos = torch.full((tgt.shape[0], 1), self.cfg.bos_id, dtype=torch.long, device=tgt.device)
        tgt_in = torch.cat([bos, tgt[:, :-1]], dim=1)
        mem = self.encode(src, src_valid)
        return self.decode(tgt_in, mem, src_valid, tgt_valid)


def build(width=160, ff=320, vocab_size=22, seed=42, bos_id=20):
    torch.manual_seed(seed)
    model = RelD(RelDConfig(vocab_size=vocab_size, width=width, ff=ff, bos_id=bos_id))
    return model


def count_parameters(model):
    return sum(p.numel() for p in model.parameters() if p.requires_grad)