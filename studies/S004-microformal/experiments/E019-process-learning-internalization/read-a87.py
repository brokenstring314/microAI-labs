"""Minimal strict JSONL boundary for A8.7 public development.
Host IDs are for joins only. The inference API never opens a teacher file.
Not an access-control sandbox: use the export's inference-only staging directory.
"""
import argparse
import json
from itertools import zip_longest
from pathlib import Path

EXEC = {"task", "system", "program", "action_interface", "step_budget"}
T4 = {"system", "goal", "allowedAtoms", "budget"}
T5 = {
    "equivalent": {"task", "system", "left", "right"},
    "entails": {"task", "system", "left", "right"},
    "equality_entailment": {"task", "system", "left", "right"},
    "schema_match": {"task", "system", "pattern", "term"},
    "rule_conditioned_step": {"task", "system", "ledger", "goal", "candidates"},
}
VIEWS = {"V0": {"endpoint"}, "V1": {"endpoint", "process"},
         "V2": {"endpoint", "process", "axiomPartials"}}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def fields(obj, expected, name):
    require(isinstance(obj, dict) and set(obj) == expected, name + " fields")


def rows(filename):
    seen = set()
    with Path(filename).open(encoding="utf-8") as f:
        for line in f:
            row = json.loads(line)
            rid = row.get("id")
            require(isinstance(rid, str) and rid and rid not in seen, "invalid/duplicate ID")
            seen.add(rid)
            yield row


def observation(row, kind):
    rid = row["id"]
    if kind == "execution":
        o = {k: v for k, v in row.items() if k != "id"}
        fields(o, EXEC, "execution")
        require(o["task"] == "execute_hidden_judgements"
                and o["action_interface"] == "execute_given_AX_MP_program"
                and isinstance(o["program"], list)
                and len(o["program"]) == o["step_budget"] > 0, "execution contract")
        for i, a in enumerate(o["program"]):
            if a.get("op") == "AX":
                fields(a, {"op", "axiom", "subst"}, "AX")
            else:
                fields(a, {"op", "p", "q"}, "MP")
                require(a["op"] == "MP" and all(type(a[k]) is int and 0 <= a[k] < i for k in ("p", "q")), "MP parents")
    else:
        fields(row, {"id", "observation"}, "observation envelope")
        o = row["observation"]
        if kind == "T4":
            fields(o, T4, "T4")
        elif kind == "T5":
            require(o.get("task") in T5, "unknown T5 task")
            fields(o, T5[o["task"]], "T5")
        else:
            raise ValueError("unknown inference kind")
    return rid, o


def training_rows(directory, view):
    """Reads exactly observations.jsonl and the chosen supervision view.
    Yields (host_id, model_input, loss_targets), never private metadata.
    """
    require(view in VIEWS, "unknown supervision view")
    d = Path(directory)
    for a, b in zip_longest(rows(d / "observations.jsonl"), rows(d / (view + ".jsonl"))):
        require(a is not None and b is not None, "observation/label count mismatch")
        rid, o = observation(a, "execution")
        require(rid == b["id"], "observation/label ID mismatch")
        target = {k: v for k, v in b.items() if k != "id"}
        fields(target, VIEWS[view], view)
        fields(target["endpoint"], {"formula"}, "endpoint")
        if "process" in target:
            require(len(target["process"]) == len(o["program"]) - 1, "process count mismatch")
            for i, step in enumerate(target["process"]):
                fields(step, {"line", "formula"}, "process")
                require(step["line"] == i, "process line mismatch")
        if "axiomPartials" in target:
            for step in target["axiomPartials"]:
                fields(step, {"line", "afterBinding", "template"}, "partial")
                require(type(step["line"]) is int and 0 <= step["line"] < len(o["program"])
                        and o["program"][step["line"]]["op"] == "AX", "partial line mismatch")
        yield rid, o, target


def inference_rows(filename, kind):
    """Only opens the explicitly named observation file; no label lookup."""
    for row in rows(filename):
        yield observation(row, kind)


def batches(iterator, size):
    require(size > 0, "batch size must be positive")
    batch = []
    for row in iterator:
        batch.append(row)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="mode", required=True)
    t = sub.add_parser("train")
    t.add_argument("directory")
    t.add_argument("view", choices=VIEWS)
    e = sub.add_parser("eval")
    e.add_argument("filename")
    e.add_argument("kind", choices=["execution", "T4", "T5"])
    for s in (t, e):
        s.add_argument("--batch-size", type=int, default=8)
        s.add_argument("--all", action="store_true", help="validate every batch")
    a = parser.parse_args()
    iterator = training_rows(a.directory, a.view) if a.mode == "train" else inference_rows(a.filename, a.kind)
    count = 0
    for batch in batches(iterator, a.batch_size):
        count += len(batch)
        if not a.all:
            break
    require(count > 0, "no records read")
    print(json.dumps({"mode": a.mode, "records_read": count, "batch_size": a.batch_size,
                      "all": a.all, "status": "reader_pass", "model_input_excludes_host_id": True}))


if __name__ == "__main__":
    main()
