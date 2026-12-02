"""Axiom-conditioned GRU candidate scorer; exactly 9,937 trainable parameters."""
from __future__ import annotations
from typing import Sequence
import torch
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence
from peano import Action, Term, Add, Succ, Var, Zero, candidate_actions

PAD, BOS, SEP, ZERO, SUCC, ADD = range(6)
VAR_X, VAR_Y, VAR_Z = 6, 7, 8
RULE_ADD_ZERO, RULE_ADD_SUCC = 9, 10
PATH_ROOT, PATH_LEFT, PATH_RIGHT, PATH_INNER = 11, 12, 13, 14
ARROW, LPAREN, RPAREN, COMMA = 15, 16, 17, 18
AXIOM_START, TERM_START, ACTION_START, END, AXIOM_END = 19, 20, 21, 22, 23
VOCAB_SIZE = 24
RULE_TOKEN = {"ADD_ZERO": RULE_ADD_ZERO, "ADD_SUCC": RULE_ADD_SUCC}
PATH_TOKEN = {"left": PATH_LEFT, "right": PATH_RIGHT, "inner": PATH_INNER}
VAR_TOKEN = {"x": VAR_X, "y": VAR_Y, "z": VAR_Z}

def encode_axioms(alpha: tuple[int, int] = (VAR_X, VAR_Y)) -> list[int]:
    x, y = alpha
    return [AXIOM_START,
            RULE_ADD_ZERO, ADD, LPAREN, x, COMMA, ZERO, RPAREN, ARROW, x, SEP,
            RULE_ADD_SUCC, ADD, LPAREN, x, COMMA, SUCC, LPAREN, y, RPAREN, RPAREN,
            ARROW, SUCC, LPAREN, ADD, LPAREN, x, COMMA, y, RPAREN, RPAREN, AXIOM_END]

def encode_term(term: Term) -> list[int]:
    if isinstance(term, Zero): return [ZERO]
    if isinstance(term, Var): return [VAR_TOKEN[term.name]]
    if isinstance(term, Succ): return [SUCC] + encode_term(term.inner)
    if isinstance(term, Add): return [ADD] + encode_term(term.left) + encode_term(term.right)
    raise TypeError(type(term))

def encode_candidate(term: Term, action: Action, alpha=(VAR_X, VAR_Y)) -> list[int]:
    path = [PATH_ROOT] if not action.path else [PATH_TOKEN[p] for p in action.path]
    return [BOS] + encode_axioms(alpha) + [TERM_START] + encode_term(term) + [
        ACTION_START, RULE_TOKEN[action.rule_id], *path, END]

def collate_sequences(sequences: Sequence[Sequence[int]]):
    if not sequences: raise ValueError("empty sequence batch")
    lengths = torch.tensor([len(s) for s in sequences], dtype=torch.long)
    tokens = torch.full((len(sequences), int(lengths.max())), PAD, dtype=torch.long)
    for i, seq in enumerate(sequences): tokens[i, :len(seq)] = torch.tensor(seq)
    return tokens, lengths

class PeanoPolicy(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = nn.Embedding(VOCAB_SIZE, 16, padding_idx=PAD)
        self.gru = nn.GRU(16, 48, batch_first=True)
        self.score = nn.Linear(48, 1)

    def forward(self, tokens: torch.Tensor, lengths: torch.Tensor) -> torch.Tensor:
        embedded = self.embedding(tokens)
        packed = pack_padded_sequence(embedded, lengths.cpu(), batch_first=True, enforce_sorted=False)
        _, hidden = self.gru(packed)
        return self.score(hidden[-1]).squeeze(-1)

def parameter_count(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters() if p.requires_grad)

@torch.no_grad()
def score_actions(model: PeanoPolicy, term: Term, actions=None, alpha=(VAR_X, VAR_Y)):
    chosen = list(actions) if actions is not None else candidate_actions(term)
    tokens, lengths = collate_sequences([encode_candidate(term, a, alpha) for a in chosen])
    return model(tokens, lengths)
