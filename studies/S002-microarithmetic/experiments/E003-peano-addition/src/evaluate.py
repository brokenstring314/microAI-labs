"""Evaluate neural, random and symbolic policies with independent certificate replay."""
from __future__ import annotations
import argparse, json, random, time
from pathlib import Path
import torch
from data import operand_pairs, ALPHA_TEST, ALPHA_TRAIN, ALPHA_VALIDATION
from model import PeanoPolicy, collate_sequences, encode_candidate, parameter_count
from peano import (Add, InvalidRewrite, apply_action, candidate_actions, from_int,
                   legal_actions, term_to_obj, action_to_obj, replay_certificate)

@torch.no_grad()
def run_one(model, policy, left, right, seed=0, alpha=(8, 7)):
    rng = random.Random(seed)
    state = Add(from_int(left), from_int(right))
    start, steps, candidates = state, [], 0
    for _ in range(right + 1):
        actions = candidate_actions(state)
        candidates += len(actions)
        if policy == "symbolic":
            action = legal_actions(state)[0]
        elif policy == "random":
            action = rng.choice(actions)
        else:
            seqs = [encode_candidate(state, a, alpha) for a in actions]
            tokens, lengths = collate_sequences(seqs)
            action = actions[int(model(tokens, lengths).argmax().item())]
        try:
            nxt = apply_action(state, action)
        except InvalidRewrite:
            return {"success": False, "reason": "invalid_action", "steps": len(steps), "candidates": candidates}
        steps.append({"before": term_to_obj(state), "action": action_to_obj(action), "after": term_to_obj(nxt)})
        state = nxt
        if not legal_actions(state): break
    else:
        return {"success": False, "reason": "step_limit", "steps": len(steps), "candidates": candidates}
    cert = {"schema_version": 1, "system": "peano-addition-recursive-definitions-v1",
            "start": term_to_obj(start), "steps": steps, "final": term_to_obj(state)}
    try: value = replay_certificate(cert)
    except (ValueError, InvalidRewrite):
        return {"success": False, "reason": "replay_failed", "steps": len(steps), "candidates": candidates}
    return {"success": True, "value": value, "certificate": cert, "steps": len(steps), "candidates": candidates}

def evaluate_split(model, policy, split, seed):
    pairs = operand_pairs(split, seed)
    alpha = ALPHA_TRAIN[0] if split == "train" else (
        ALPHA_VALIDATION[0] if split == "validation" else ALPHA_TEST[0])
    correct = complete = candidates = steps = 0
    failures = {}
    started = time.perf_counter()
    for i, (a, b) in enumerate(pairs):
        result = run_one(model, policy, a, b, seed + i, alpha)
        complete += int(result["success"])
        candidates += result["candidates"]
        steps += result["steps"]
        if result["success"]:
            correct += int(result["value"] == a + b)
        else:
            failures[result["reason"]] = failures.get(result["reason"], 0) + 1
    return {
        "split": split, "policy": policy, "examples": len(pairs),
        "exact_sum_accuracy": correct / max(1, len(pairs)),
        "verified_completion_rate": complete / max(1, len(pairs)),
        "candidate_actions_scored": candidates,
        "mean_steps": steps / max(1, len(pairs)),
        "wall_time_seconds": time.perf_counter() - started,
        "failures": failures,
    }

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--policy", choices=["neural", "untrained", "random", "symbolic"], default="neural")
    p.add_argument("--checkpoint", type=Path)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    torch.set_num_threads(1)
    torch.manual_seed(args.seed)
    model = PeanoPolicy()
    if args.policy == "neural":
        if args.checkpoint is None: p.error("--checkpoint is required for neural policy")
        model.load_state_dict(torch.load(args.checkpoint, map_location="cpu", weights_only=True))
    model.eval()
    results = {
        "model": "M002" if args.policy in ("neural", "untrained") else args.policy,
        "policy": args.policy, "trainable_parameters": parameter_count(model) if args.policy in ("neural", "untrained") else 0,
        "seed": args.seed,
        "splits": [evaluate_split(model, args.policy, s, args.seed + i)
                   for i, s in enumerate(("train", "validation", "test", "ood"))],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(results, indent=2))
    print(json.dumps(results, indent=2))

if __name__ == "__main__": main()
