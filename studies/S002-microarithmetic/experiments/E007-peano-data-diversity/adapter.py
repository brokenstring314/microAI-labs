"""D005 -> exact R004 pilot interface. No positive labels enter model.group."""
import importlib.util
import json
from pathlib import Path

PILOT = (Path(__file__).resolve().parent.parent /
         "E003-peano-addition/runs/R006/E003_R004/pilot.py")

def load_pilot():
    spec = importlib.util.spec_from_file_location("r004_pilot", PILOT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def term(t):
    code = {"Z": 3, "S": 4, "A": 5}[t[0]]
    assert len(t) == {3: 1, 4: 2, 5: 3}[code]
    return (code, *(term(x) for x in t[1:]))

def action(t, a):
    path = []
    for child in a["path"]:
        assert 0 <= child < len(t)-1
        path.append(14 if t[0] == 4 else 12 + child)
        t = t[child+1]
    assert a["direction"] == "forward"
    return ({"ADD_ZERO": 9, "ADD_SUCC": 10}[a["rule"]], tuple(path))

def read_jsonl(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)

def load_groups(path, split, pilot):
    for row in read_jsonl(path):
        if row["split"] != split:
            continue
        t, alpha = term(row["term"]), tuple(row["alpha"])
        cs = pilot.candidates(t)
        gold = set(pilot.teacher(t))
        positives = tuple(i for i, a in enumerate(cs) if a in gold)
        teacher = row["teacher_index"]
        if (len(cs) != row["candidate_count"] or
            list(positives) != row["positive_indices"] or
            teacher not in positives):
            raise ValueError("label mismatch " + row["id"])
        yield (t, alpha, cs), teacher, positives

def audit_rollouts(path, pilot):
    count = steps = 0
    for row in read_jsonl(path):
        c = row["certificate"]
        start = term(c["start"])
        t = start
        trace = []
        for s in c["steps"]:
            assert term(s["before"]) == t
            a = action(t, s["action"])
            t = pilot.step(t, a)
            assert t == term(s["after"])
            trace.append(a)
        assert t == term(c["goal"])
        assert pilot.replay(start, trace) == row["goal_value"]
        count += 1
        steps += len(trace)
    return count, steps

def loss_one(logits, teacher, positives, mode):
    import torch
    if mode == "single":
        return -logits.log_softmax(0)[teacher]
    if mode == "multi":
        # Negative log probability mass assigned to all legal actions.
        return torch.logsumexp(logits, 0) - torch.logsumexp(logits[list(positives)], 0)
    raise ValueError(mode)

if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("data_dir", type=Path)
    args = p.parse_args()
    pilot = load_pilot()
    model = pilot.Model()
    assert sum(x.numel() for x in model.parameters()) == 9937
    counts = {}
    for split in ("train", "validation", "test"):
        groups = list(load_groups(args.data_dir / "local.jsonl", split, pilot))
        counts[split] = len(groups)
    n, steps = audit_rollouts(args.data_dir / "rollout.jsonl", pilot)
    assert counts == {"train": 405, "validation": 100, "test": 100}
    assert (n, steps) == (48, 366)
    print(json.dumps({"status": "pass", "groups": counts, "rollouts": n, "steps": steps}))
