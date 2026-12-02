"""Deterministic synthetic proof-state groups generated from the rewrite kernel."""
from __future__ import annotations
import random
from peano import action_from_obj, apply_action, candidate_actions, make_teacher_certificate, term_from_obj
from model import VAR_X, VAR_Y, VAR_Z, encode_candidate

ALPHA_TRAIN = ((VAR_X, VAR_Y), (VAR_Y, VAR_X), (VAR_X, VAR_Z), (VAR_Z, VAR_X))
ALPHA_VALIDATION = ((VAR_Y, VAR_Z),)
ALPHA_TEST = ((VAR_Z, VAR_Y),)

def operand_pairs(split: str, seed: int = 0, ood_count: int = 128):
    if split == "train": lo, hi = 0, 8
    elif split == "validation": lo, hi = 9, 12
    elif split == "test": lo, hi = 13, 20
    elif split == "ood":
        rng = random.Random(seed)
        return rng.sample([(a, b) for a in range(21, 65) for b in range(21, 65)], ood_count)
    else: raise ValueError(split)
    return [(a, b) for a in range(lo, hi + 1) for b in range(lo, hi + 1)]

def make_groups(split: str, seed: int = 0, ood_count: int = 128):
    rng = random.Random(seed)
    pairs = operand_pairs(split, seed, ood_count)
    rng.shuffle(pairs)
    alpha_choices = ALPHA_TRAIN if split == "train" else (
        ALPHA_VALIDATION if split == "validation" else ALPHA_TEST)
    groups = []
    for left, right in pairs:
        alpha = rng.choice(alpha_choices)
        cert = make_teacher_certificate(left, right)
        state = term_from_obj(cert["start"])
        for step in cert["steps"]:
            target_action = action_from_obj(step["action"])
            actions = candidate_actions(state)
            groups.append({
                "left": left, "right": right, "alpha": list(alpha),
                "sequences": [encode_candidate(state, a, alpha) for a in actions],
                "target_index": actions.index(target_action),
            })
            state = apply_action(state, target_action)
    return groups
