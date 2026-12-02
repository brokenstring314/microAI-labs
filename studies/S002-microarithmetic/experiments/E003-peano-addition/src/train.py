"""Train PeanoPolicy by ranking unfiltered rewrite candidates."""
from __future__ import annotations
import argparse, json, random, time
from pathlib import Path
import torch
import torch.nn.functional as F
from data import make_groups
from model import PeanoPolicy, collate_sequences, parameter_count

def collate_groups(groups):
    sequences, spans, targets = [], [], []
    for group in groups:
        start = len(sequences)
        sequences.extend(group["sequences"])
        spans.append((start, len(sequences)))
        targets.append(group["target_index"])
    tokens, lengths = collate_sequences(sequences)
    return tokens, lengths, spans, targets

def group_batches(groups, size, rng):
    indices = list(range(len(groups)))
    rng.shuffle(indices)
    for i in range(0, len(indices), size):
        yield [groups[j] for j in indices[i:i + size]]

@torch.no_grad()
def action_accuracy(model, groups, batch_size=16):
    model.eval()
    good = total = 0
    for i in range(0, len(groups), batch_size):
        tokens, lengths, spans, targets = collate_groups(groups[i:i + batch_size])
        logits = model(tokens, lengths)
        for (lo, hi), target in zip(spans, targets):
            good += int(logits[lo:hi].argmax().item() == target)
            total += 1
    return good / max(1, total)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--epochs", type=int, default=100)
    p.add_argument("--batch-groups", type=int, default=16)
    p.add_argument("--learning-rate", type=float, default=1e-3)
    p.add_argument("--out-dir", type=Path, required=True)
    args = p.parse_args()
    if args.out_dir.exists():
        raise FileExistsError(f"run directories are immutable: {args.out_dir}")
    args.out_dir.mkdir(parents=True)
    torch.set_num_threads(1)
    torch.manual_seed(args.seed)
    rng = random.Random(args.seed)
    train = make_groups("train", args.seed)
    valid = make_groups("validation", args.seed + 1)
    model = PeanoPolicy()
    count = parameter_count(model)
    if count != 9937: raise RuntimeError(f"parameter budget drift: {count}")
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate, weight_decay=0.0)
    history, started = [], time.perf_counter()
    for epoch in range(1, args.epochs + 1):
        model.train()
        losses = []
        for batch in group_batches(train, args.batch_groups, rng):
            tokens, lengths, spans, targets = collate_groups(batch)
            logits = model(tokens, lengths)
            group_losses = [
                F.cross_entropy(logits[lo:hi].unsqueeze(0), torch.tensor([target]))
                for (lo, hi), target in zip(spans, targets)
            ]
            loss = torch.stack(group_losses).mean()
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            losses.append(float(loss.item()))
        history.append({
            "epoch": epoch,
            "mean_train_loss": sum(losses) / max(1, len(losses)),
            "validation_action_accuracy": action_accuracy(model, valid),
        })
    elapsed = time.perf_counter() - started
    torch.save(model.state_dict(), args.out_dir / "checkpoint.pt")
    metrics = {
        "status": "completed", "seed": args.seed, "epochs": args.epochs,
        "batch_groups": args.batch_groups, "learning_rate": args.learning_rate,
        "train_groups": len(train), "validation_groups": len(valid),
        "trainable_parameters": count, "wall_time_seconds": elapsed, "history": history,
    }
    (args.out_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))
    (args.out_dir / "config.json").write_text(json.dumps(vars(args), default=str, indent=2))
    print(json.dumps({k: v for k, v in metrics.items() if k != "history"}, indent=2))

if __name__ == "__main__": main()
