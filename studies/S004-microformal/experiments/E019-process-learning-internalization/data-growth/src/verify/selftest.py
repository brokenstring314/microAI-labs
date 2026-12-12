#!/usr/bin/env python3
"""End-to-end selftest for the independent E019-DG-1 verifier.

Builds hand-written fixture rows (literal operand tokens) from PROTOCOL.md /
SCHEMA.md, writes JSONL files and runs verify_pool.py as a subprocess exactly as
the pipeline will. Checks:

  * valid rows: report status pass, all rows accepted, ids/hashes/report fields;
  * adversarial rows: verifier exits 0, writes a report, and reports the expected
    failure reason for every record (wrong target, bad layout, malformed formula,
    extra/missing EOS, out-of-cap length, reserved-token misuse, feature/cell/hash
    mismatch, duplicate id, malformed JSON, protocol/metadata mismatch, ...);
  * duplicate ids fail every row sharing the id;
  * --max-failures-samples caps the sample list but not the counts;
  * mixed valid+invalid file: fail status, valid row still in passed_ids;
  * determinism: two identical runs produce byte-identical reports;
  * verifier never mutates the input file and refuses missing/same-path arguments.

Command: py -3 src/verify/selftest.py
Python 3.13 standard library only; deterministic output.
"""

from __future__ import annotations

import copy
import hashlib
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
VERIFIER = os.path.join(HERE, "verify_pool.py")

PROTOCOL_ID = "E019-DG-1"
EOS = "<eos>"
PAD = "<pad>"
SEP = "SEP"
I_TOKEN = "I"
X_TOKEN = "x"
Y_TOKEN = "y"
ALPHABET = tuple("abcdefghij")
TASKS = ("COPY", "REPEAT", "CONCAT", "AX1")
TEMPLATE_TOKENS = (I_TOKEN, X_TOKEN, I_TOKEN, Y_TOKEN, X_TOKEN)
TOKEN_SEP = "\u001f"
RECORD_SEP = "\u001e"
BANDS = (("S", 1, 5), ("M", 6, 10), ("L", 11, 16), ("XL", 17, 24))

STRATEGY_BY_TASK = {
    "COPY": "DG-S01",
    "REPEAT": "DG-S01",
    "CONCAT": "DG-S02",
    "AX1": "DG-S03",
}

# ---------------------------------------------------------------------------
# Independent metadata recomputation (written from SCHEMA.md 1.2 / 1.3 only;
# deliberately does not import verify_pool.py so the CLI is tested black-box).
# ---------------------------------------------------------------------------


def sha256_hex(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def join_tokens(tokens):
    return TOKEN_SEP.join(tokens)


def canonical_json(value):
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(canonical_json(item) for item in value) + "]"
    if isinstance(value, dict):
        return (
            "{"
            + ",".join(
                json.dumps(key, ensure_ascii=False) + ":" + canonical_json(value[key])
                for key in sorted(value.keys())
            )
            + "}"
        )
    raise TypeError("unsupported canonical JSON value")


def band_of(length):
    for name, low, high in BANDS:
        if low <= length <= high:
            return name
    return None


def sequence_class(tokens):
    length = len(tokens)
    if length == 1:
        return "uniform"
    if all(tok == tokens[0] for tok in tokens):
        return "uniform"
    for period in range(2, length // 2 + 1):
        if all(tokens[i] == tokens[i - period] for i in range(period, length)):
            return "periodic"
    counts = {}
    for tok in tokens:
        counts[tok] = counts.get(tok, 0) + 1
    return "repeated" if any(count >= 2 for count in counts.values()) else "primitive"


def formula_class(tokens):
    pos = [0]

    def parse_node():
        tok = tokens[pos[0]]
        pos[0] += 1
        if tok in ALPHABET:
            return {
                "nodes": 1,
                "atom": True,
                "chain_right": True,
                "chain_left": True,
                "balanced": True,
            }
        left = parse_node()
        right = parse_node()
        return {
            "nodes": 1 + left["nodes"] + right["nodes"],
            "atom": False,
            "chain_right": left["atom"] and right["chain_right"],
            "chain_left": right["atom"] and left["chain_left"],
            "balanced": (
                left["balanced"]
                and right["balanced"]
                and abs(left["nodes"] - right["nodes"]) <= 1
            ),
        }

    info = parse_node()
    if info["nodes"] == 1:
        return "atom"
    if info["chain_right"]:
        return "chain_right"
    if info["chain_left"]:
        return "chain_left"
    if info["balanced"]:
        return "balanced"
    return "mixed"


def relation_class(x_tokens, y_tokens):
    x = "".join(x_tokens)
    y = "".join(y_tokens)
    if x == y:
        return "equal"
    if len(x) > len(y) and y in x:
        return "contained_xy"
    if len(y) > len(x) and x in y:
        return "contained_yx"
    prefix = 0
    while prefix < min(len(x), len(y)) and x[prefix] == y[prefix]:
        prefix += 1
    suffix = 0
    while (
        suffix < min(len(x), len(y))
        and x[len(x) - 1 - suffix] == y[len(y) - 1 - suffix]
    ):
        suffix += 1
    if prefix > 0:
        return "overlap_prefix"
    if suffix > 0:
        return "overlap_suffix"
    x_set = set(x_tokens)
    return "mixed_overlap" if any(tok in x_set for tok in y_tokens) else "disjoint"


def content_class_of(task, tokens):
    return formula_class(tokens) if task == "AX1" else sequence_class(tokens)


def structure_class(task, x_tokens, y_tokens):
    if task in ("COPY", "REPEAT"):
        return "-"
    return ("x_compound" if len(x_tokens) >= 2 else "x_atomic") + "|" + (
        "y_compound" if len(y_tokens) >= 2 else "y_atomic"
    )


def exposure_tags(task, x_tokens, y_tokens):
    tags = []
    if task == "COPY":
        tags.append("copy.x")
    if task == "REPEAT":
        tags.append("repeat.x_prefix")
        tags.append("repeat.x_suffix")
    if task == "CONCAT":
        tags.append("concat.x_first")
        tags.append("concat.x_last")
        tags.append("concat.y")
    if task == "AX1":
        tags.append("ax1.x1")
        tags.append("ax1.x2")
        tags.append("ax1.y")
        tags.append(
            "ax1.route.copy_I_possible"
            if x_tokens[0] == I_TOKEN
            else "ax1.route.generate_I_required"
        )
    tags.append("x.length_band:" + band_of(len(x_tokens)))
    if task in ("CONCAT", "AX1"):
        tags.append("y.length_band:" + band_of(len(y_tokens)))
    tags.append("content.x:" + content_class_of(task, x_tokens))
    if task in ("CONCAT", "AX1"):
        tags.append("content.y:" + content_class_of(task, y_tokens))
    if task == "AX1":
        tags.append("structure.x_compound" if len(x_tokens) > 1 else "structure.x_atomic")
        tags.append("structure.y_compound" if len(y_tokens) > 1 else "structure.y_atomic")
    return tags


def build_observation(task, x_tokens, y_tokens):
    if task in ("COPY", "REPEAT"):
        return [task, SEP, X_TOKEN] + list(x_tokens)
    if task == "CONCAT":
        return [task, SEP, X_TOKEN] + list(x_tokens) + [SEP, Y_TOKEN] + list(y_tokens)
    if task == "AX1":
        return (
            [task]
            + list(TEMPLATE_TOKENS)
            + [SEP, X_TOKEN]
            + list(x_tokens)
            + [SEP, Y_TOKEN]
            + list(y_tokens)
        )
    raise ValueError("unknown task")


def build_target(task, x_tokens, y_tokens):
    if task == "COPY":
        return list(x_tokens) + [EOS]
    if task == "REPEAT":
        return list(x_tokens) + list(x_tokens) + [EOS]
    if task == "CONCAT":
        return list(x_tokens) + list(y_tokens) + list(x_tokens) + [EOS]
    if task == "AX1":
        return (
            [I_TOKEN]
            + list(x_tokens)
            + [I_TOKEN]
            + list(y_tokens)
            + list(x_tokens)
            + [EOS]
        )
    raise ValueError("unknown task")


def observation_layout(task, len_x, len_y):
    if task in ("COPY", "REPEAT"):
        return {"x_start": 3, "x_len": len_x, "y_start": None, "y_len": None}
    if task == "CONCAT":
        return {"x_start": 3, "x_len": len_x, "y_start": 3 + len_x + 2, "y_len": len_y}
    if task == "AX1":
        return {"x_start": 8, "x_len": len_x, "y_start": 8 + len_x + 2, "y_len": len_y}
    raise ValueError("unknown task")


def compute_cell(task, x_tokens, y_tokens):
    band = band_of(len(x_tokens))
    if task in ("COPY", "REPEAT"):
        return task + "/" + band
    if task == "CONCAT":
        return task + "/" + band + "/" + relation_class(x_tokens, y_tokens)
    shape = ("a" if len(x_tokens) == 1 else "c") + "-" + (
        "a" if len(y_tokens) == 1 else "c"
    )
    return task + "/" + band + "/" + shape


def compute_features(task, x_tokens, y_tokens, teacher_tokens):
    return {
        "len_x": len(x_tokens),
        "len_y": len(y_tokens) if task in ("CONCAT", "AX1") else 0,
        "len_out": len(teacher_tokens) - 1,
        "band_x": band_of(len(x_tokens)),
        "band_y": band_of(len(y_tokens)) if task in ("CONCAT", "AX1") else None,
        "content_class_x": content_class_of(task, x_tokens),
        "content_class_y": content_class_of(task, y_tokens)
        if task in ("CONCAT", "AX1")
        else None,
        "structure_class": structure_class(task, x_tokens, y_tokens),
        "relation_class": relation_class(x_tokens, y_tokens)
        if task == "CONCAT"
        else None,
        "exposures": exposure_tags(task, x_tokens, y_tokens),
        "row_key": row_key_of(task, build_observation(task, x_tokens, y_tokens), teacher_tokens),
    }


def row_key_of(task, observation_tokens, teacher_tokens):
    return (
        task
        + RECORD_SEP
        + join_tokens(observation_tokens)
        + RECORD_SEP
        + join_tokens(teacher_tokens)
    )


def compute_hashes(row):
    return {
        "input_sha256": sha256_hex(join_tokens(row["observation"]["tokens"])),
        "target_sha256": sha256_hex(join_tokens(row["teacher"]["tokens"])),
        "row_sha256": sha256_hex(
            canonical_json({key: value for key, value in row.items() if key != "hashes"})
        ),
    }


def make_row(
    row_id,
    task,
    x_tokens,
    y_tokens=None,
    *,
    valid_features=True,
    layout_override=None,
    teacher_tokens=None,
    eos=True,
    features_override=None,
    cell=None,
    split="train",
    split_group=None,
    round_value=1,
    strategy_id=None,
    protocol=PROTOCOL_ID,
    hashes_bad_key=None,
):
    y_tokens = list(y_tokens or [])
    observation_tokens = build_observation(task, x_tokens, y_tokens)
    layout = (
        layout_override
        if layout_override is not None
        else observation_layout(task, len(x_tokens), len(y_tokens))
    )
    teacher = teacher_tokens if teacher_tokens is not None else build_target(task, x_tokens, y_tokens)
    row = {
        "id": row_id,
        "protocol": protocol,
        "task": task,
        "split": split,
        "split_group": split_group
        or ("tr-g000001" if split == "train" else split[:2] + "-g000001"),
        "round": round_value,
        "strategy_id": strategy_id or STRATEGY_BY_TASK[task],
        "cell": cell
        if cell is not None
        else (compute_cell(task, x_tokens, y_tokens) if valid_features else task + "/cap"),
        "observation": {
            "task_marker": task,
            "tokens": observation_tokens,
            "layout": layout,
        },
        "teacher": {"tokens": teacher, "eos": eos},
        "features": (
            features_override
            if features_override is not None
            else (
                compute_features(task, x_tokens, y_tokens, teacher)
                if valid_features
                else {}
            )
        ),
        "provenance": {
            "generator_version": "dg-gen-1.0.0",
            "content_ids": {"x": "selftest-x", "y": "selftest-y"},
            "rng_stream": "gen:selftest:" + row_id,
            "created_by": "verifier-selftest",
        },
    }
    row["hashes"] = compute_hashes(row)
    if hashes_bad_key is not None:
        row["hashes"][hashes_bad_key] = "0" * 64
    return row


def refresh_row(row):
    """Recompute row_key/len_out and hashes after a token-level mutation."""
    row["features"]["row_key"] = row_key_of(
        row["task"], row["observation"]["tokens"], row["teacher"]["tokens"]
    )
    row["features"]["len_out"] = len(row["teacher"]["tokens"]) - 1
    row["hashes"] = compute_hashes(row)


def refresh_hashes(row):
    row["hashes"] = compute_hashes(row)


def jsonl_text(rows):
    return "".join(
        json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in rows
    )


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


def valid_rows():
    rows = []

    def add(row_id, task, x_tokens, y_tokens=None, **kwargs):
        rows.append(make_row(row_id, task, x_tokens, y_tokens, **kwargs))

    # COPY: single-operand layout, band + class coverage
    add("dg-sv-0001", "COPY", ["a"])  # len 1, S, uniform
    add("dg-sv-0002", "COPY", ["a", "b"])  # S, primitive
    add(
        "dg-sv-0003",
        "COPY",
        list("abcdefghijabcdefghijabcd"),  # len 24, XL, periodic (p=10)
    )
    # REPEAT: two copies of X
    add("dg-sv-0004", "REPEAT", ["a", "b", "c", "d"])
    add("dg-sv-0005", "REPEAT", ["a", "b", "c", "a", "b", "c"])  # len 6, M, periodic
    add(
        "dg-sv-0006",
        "REPEAT",
        list("abcdefghijabcdefghijabcd"),  # len 24 -> target 49 tokens (cap boundary)
    )
    # CONCAT: two-operand layout, all relation classes
    add("dg-sv-0007", "CONCAT", ["a", "b"], ["a", "b"])  # equal
    add("dg-sv-0008", "CONCAT", ["a", "b", "c", "d"], ["b", "c"])  # contained_xy
    add("dg-sv-0009", "CONCAT", ["b", "c"], ["a", "b", "c", "d"])  # contained_yx
    add("dg-sv-0010", "CONCAT", ["a", "b", "c"], ["a", "b", "d"])  # overlap_prefix
    add("dg-sv-0011", "CONCAT", ["a", "b", "c"], ["d", "b", "c"])  # overlap_suffix
    add("dg-sv-0012", "CONCAT", ["a", "b"], ["c", "d"])  # disjoint
    add(
        "dg-sv-0013",
        "CONCAT",
        ["a", "b", "a", "b"],
        list("cdefghijcdefghijcdefghij"),  # Y len 24 -> y_band XL
    )
    # AX1: template layout, atomic/compound shapes, formula classes
    add("dg-sv-0014", "AX1", ["a"], ["b"])  # a-a, both atoms
    add("dg-sv-0015", "AX1", ["a"], ["I", "b", "c"])  # a-c, Y chain_right
    add("dg-sv-0016", "AX1", ["I", "a", "b"], ["c"])  # c-a, X chain_right
    add(
        "dg-sv-0017",
        "AX1",
        ["I", "I", "a", "b", "c"],
        ["I", "a", "I", "b", "c"],
    )  # c-c, X chain_left
    add(
        "dg-sv-0018",
        "AX1",
        ["I", "I", "a", "b", "I", "c", "d"],
        ["I", "a", "b"],
        split="dev",
        round_value=2,
    )  # c-c, balanced X, band M
    # 12-atom AX1 formula (23 tokens == 23 total nodes == 2*atoms-1): the
    # canonical formula node/token-length cap boundary MUST PASS.
    right_chain_12_atoms = [tok for _ in range(11) for tok in (I_TOKEN, "a")] + ["b"]
    add("dg-sv-0019", "AX1", right_chain_12_atoms, ["c"])
    return rows


def adversarial_cases():
    cases = []

    def case(case_id, row, expected_reasons):
        cases.append({"id": case_id, "row": row, "reasons": set(expected_reasons)})

    # wrong target content (same length) -> target_mismatch
    row = make_row("dg-adv-0001", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["b", "a", EOS]
    refresh_row(row)
    case("dg-adv-0001", row, {"target_mismatch"})

    # bad layout offset -> malformed_layout
    row = make_row("dg-adv-0002", "COPY", ["a", "b"])
    row["observation"]["layout"]["x_start"] = 4
    refresh_hashes(row)
    case("dg-adv-0002", row, {"malformed_layout"})

    # malformed AX1 formula -> malformed_formula
    row = make_row(
        "dg-adv-0003",
        "AX1",
        ["I", "I", "a"],
        ["c"],
        valid_features=False,
        features_override={},
        cell="AX1/S/c-c",
    )
    case("dg-adv-0003", row, {"malformed_formula"})

    # extra trailing EOS -> eos_violation (+ target_mismatch)
    row = make_row("dg-adv-0004", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["a", "b", EOS, EOS]
    refresh_row(row)
    case("dg-adv-0004", row, {"eos_violation", "target_mismatch"})

    # missing EOS -> eos_violation (+ target_mismatch)
    row = make_row("dg-adv-0005", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["a", "b"]
    refresh_row(row)
    case("dg-adv-0005", row, {"eos_violation", "target_mismatch"})

    # eos flag false with correct target -> eos_violation
    row = make_row("dg-adv-0006", "COPY", ["a", "b"])
    row["teacher"]["eos"] = False
    refresh_hashes(row)
    case("dg-adv-0006", row, {"eos_violation"})

    # out-of-cap sequence operand (25 > 24) -> operand_cap (+ derived target_cap)
    row = make_row(
        "dg-adv-0007",
        "COPY",
        list("abcdefghijabcdefghijabcde"),
        valid_features=False,
        features_override={},
        cell="COPY/XL",
    )
    case("dg-adv-0007", row, {"operand_cap", "target_cap"})

    # reserved token inside a sequence operand -> reserved_token_misuse
    row = make_row(
        "dg-adv-0008",
        "COPY",
        ["a", X_TOKEN],
        valid_features=False,
        features_override={},
        cell="COPY/S",
    )
    case("dg-adv-0008", row, {"reserved_token_misuse"})

    # feature mismatch (len_x)
    row = make_row("dg-adv-0009", "COPY", ["a", "b"])
    row["features"]["len_x"] = 3
    refresh_hashes(row)
    case("dg-adv-0009", row, {"feature_mismatch"})

    # feature mismatch (exposure tag set)
    row = make_row("dg-adv-0010", "COPY", ["a", "b"])
    row["features"]["exposures"] = ["copy.x", "x.length_band:M", "content.x:primitive"]
    refresh_hashes(row)
    case("dg-adv-0010", row, {"feature_mismatch"})

    # cell mismatch
    row = make_row("dg-adv-0011", "COPY", ["a", "b"])
    row["cell"] = "COPY/M"
    refresh_hashes(row)
    case("dg-adv-0011", row, {"metadata_mismatch"})

    # corrupted input hash
    row = make_row("dg-adv-0012", "COPY", ["a", "b"], hashes_bad_key="input_sha256")
    case("dg-adv-0012", row, {"hash_mismatch"})

    # corrupted row hash
    row = make_row("dg-adv-0013", "COPY", ["a", "b"], hashes_bad_key="row_sha256")
    case("dg-adv-0013", row, {"hash_mismatch"})

    # duplicate id: two otherwise valid rows sharing one id
    row = make_row("dg-adv-0014", "COPY", ["a", "b"])
    case("dg-adv-0014", copy.deepcopy(row), {"duplicate_id"})
    case("dg-adv-0014", copy.deepcopy(row), {"duplicate_id"})

    # invalid JSON record (not JSON at all) -> malformed_record, id null
    cases.append({"id": None, "raw": "{not valid json", "reasons": {"malformed_record"}})

    # protocol mismatch
    row = make_row("dg-adv-0016", "COPY", ["a", "b"], protocol="E019-DG-2")
    refresh_hashes(row)
    case("dg-adv-0016", row, {"protocol_mismatch"})

    # invalid split tag
    row = make_row("dg-adv-0017", "COPY", ["a", "b"], split="sealed")
    refresh_hashes(row)
    case("dg-adv-0017", row, {"metadata_mismatch"})

    # task marker disagrees with task field
    row = make_row("dg-adv-0018", "COPY", ["a", "b"])
    row["observation"]["task_marker"] = "REPEAT"
    refresh_hashes(row)
    case("dg-adv-0018", row, {"task_mismatch"})

    # observation token 0 disagrees with the declared task marker
    row = make_row("dg-adv-0025", "COPY", ["a", "b"])
    row["observation"]["tokens"][0] = "REPEAT"
    refresh_hashes(row)
    case("dg-adv-0025", row, {"malformed_layout"})

    # unknown token in operand and target
    row = make_row(
        "dg-adv-0019",
        "COPY",
        ["a", "z"],
        valid_features=False,
        features_override={},
        cell="COPY/S",
    )
    case("dg-adv-0019", row, {"unknown_token"})

    # AX1 formula node/token cap: right chain with 13 nodes (25 tokens)
    chain = []
    for _ in range(12):
        chain.extend([I_TOKEN, "a"])
    chain.append("b")
    row = make_row(
        "dg-adv-0020",
        "AX1",
        chain,
        ["c"],
        valid_features=False,
        features_override={},
        cell="AX1/XL/c-c",
    )
    case("dg-adv-0020", row, {"operand_cap", "formula_cap"})

    # empty operand
    row = make_row(
        "dg-adv-0021",
        "COPY",
        [],
        valid_features=False,
        features_override={},
        cell="COPY/S",
    )
    case("dg-adv-0021", row, {"empty_operand"})

    # <pad> inside target
    row = make_row("dg-adv-0022", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["a", "b", PAD, EOS]
    refresh_row(row)
    case("dg-adv-0022", row, {"reserved_token_misuse", "target_mismatch"})

    # missing required field
    row = make_row("dg-adv-0023", "COPY", ["a", "b"])
    del row["provenance"]
    refresh_hashes(row)
    case("dg-adv-0023", row, {"malformed_record"})

    # malformed observation token order (SEP missing)
    row = make_row("dg-adv-0024", "COPY", ["a", "b"])
    row["observation"]["tokens"][1] = X_TOKEN
    refresh_hashes(row)
    case("dg-adv-0024", row, {"malformed_layout"})

    # 13-atom AX1 formula boundary partner of dg-sv-0019: 25 tokens == 25 total
    # nodes > 23 -> formula_cap (25 > 24 operand tokens -> operand_cap too).
    right_chain_13_atoms = [tok for _ in range(12) for tok in (I_TOKEN, "a")] + ["b"]
    row = make_row(
        "dg-adv-0026",
        "AX1",
        right_chain_13_atoms,
        ["c"],
        valid_features=False,
        features_override={},
        cell="AX1/XL/c-a",
    )
    case("dg-adv-0026", row, {"operand_cap", "formula_cap"})

    return cases


# ---------------------------------------------------------------------------
# Test harness
# ---------------------------------------------------------------------------


class Harness:
    def __init__(self):
        self.checks = 0
        self.failures = []

    def check(self, condition, message):
        self.checks += 1
        if condition:
            print("[ok] " + message)
        else:
            print("[FAIL] " + message)
            self.failures.append(message)

    def check_equal(self, observed, expected, message):
        self.check(observed == expected, "%s (observed=%r expected=%r)" % (message, observed, expected))


def run_verifier(*arguments):
    return subprocess.run(
        [sys.executable, VERIFIER, *arguments],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


def read_report(path):
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def write_file(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def file_sha(path):
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def main():
    harness = Harness()

    with tempfile.TemporaryDirectory(prefix="e019-verify-selftest-") as workdir:
        valid_path = os.path.join(workdir, "valid.jsonl")
        valid_report_path = os.path.join(workdir, "valid.report.json")
        adv_path = os.path.join(workdir, "adversarial.jsonl")
        adv_report_path = os.path.join(workdir, "adversarial.report.json")

        rows = valid_rows()
        write_file(valid_path, jsonl_text(rows))
        valid_input_sha = file_sha(valid_path)

        result = run_verifier(
            "--input", valid_path, "--output", valid_report_path
        )
        harness.check_equal(result.returncode, 0, "valid file: verifier exit code 0")
        harness.check(os.path.isfile(valid_report_path), "valid file: report written")
        report = read_report(valid_report_path)

        harness.check_equal(report["protocol"], PROTOCOL_ID, "report protocol")
        harness.check_equal(
            report["verifier"],
            {"implementation": "python", "version": "verify-1.0.0"},
            "report verifier identity",
        )
        harness.check(
            report["input_file"] == valid_path, "report input_file equals --input argument"
        )
        harness.check_equal(report["input_sha256"], valid_input_sha, "report input_sha256")
        harness.check_equal(report["status"], "pass", "valid file: report status pass")
        harness.check_equal(report["checked"], len(rows), "valid file: checked count")
        harness.check_equal(report["passed"], len(rows), "valid file: passed count")
        harness.check_equal(report["failed"], 0, "valid file: failed count 0")
        harness.check_equal(report["failure_samples"], [], "valid file: no failure samples")
        harness.check_equal(
            all(count == 0 for count in report["failures_by_reason"].values()),
            True,
            "valid file: failures_by_reason all zero",
        )
        harness.check_equal(
            report["passed_ids"], [row["id"] for row in rows], "valid file: passed_ids in input order"
        )
        harness.check_equal(
            report["passed_ids_sha256"],
            sha256_hex("\n".join(row["id"] for row in rows)),
            "valid file: passed_ids_sha256",
        )
        harness.check_equal(file_sha(valid_path), valid_input_sha, "valid file: input not modified")
        harness.check(
            "status=pass" in result.stdout, "valid file: stdout summary reports status=pass"
        )

        # determinism: same input path twice -> byte-identical report and stdout
        repeat_report_path = os.path.join(workdir, "valid.report.repeat.json")
        repeat = run_verifier("--input", valid_path, "--output", repeat_report_path)
        harness.check_equal(repeat.returncode, 0, "valid file rerun: exit code 0")
        with open(valid_report_path, "rb") as handle:
            first_bytes = handle.read()
        with open(repeat_report_path, "rb") as handle:
            second_bytes = handle.read()
        harness.check(
            first_bytes == second_bytes, "valid file: byte-identical reports across runs"
        )
        harness.check(result.stdout == repeat.stdout, "valid file: identical stdout across runs")

        # ---- adversarial fixtures -------------------------------------
        cases = adversarial_cases()
        lines = []
        for case in cases:
            if "raw" in case:
                lines.append(case["raw"])
            else:
                lines.append(json.dumps(case["row"], ensure_ascii=False, separators=(",", ":")))
        write_file(adv_path, "\n".join(lines) + "\n")
        adv_input_sha = file_sha(adv_path)

        result = run_verifier(
            "--input", adv_path, "--output", adv_report_path, "--max-failures-samples", "100"
        )
        harness.check_equal(result.returncode, 0, "adversarial file: verifier exits 0 (report written)")
        harness.check(os.path.isfile(adv_report_path), "adversarial file: report written")
        adv_report = read_report(adv_report_path)
        harness.check_equal(adv_report["checked"], len(cases), "adversarial file: checked count")
        harness.check_equal(adv_report["failed"], len(cases), "adversarial file: every record fails")
        harness.check_equal(adv_report["passed"], 0, "adversarial file: passed count 0")
        harness.check_equal(adv_report["passed_ids"], [], "adversarial file: passed_ids empty")
        harness.check_equal(adv_report["status"], "fail", "adversarial file: status fail")
        harness.check_equal(adv_report["input_sha256"], adv_input_sha, "adversarial file: input_sha256")
        harness.check_equal(file_sha(adv_path), adv_input_sha, "adversarial file: input not modified")
        harness.check_equal(
            len(adv_report["failure_samples"]),
            len(cases),
            "adversarial file: failure samples include every failed record",
        )

        if len(adv_report["failure_samples"]) == len(cases):
            for index, case in enumerate(cases):
                sample = adv_report["failure_samples"][index]
                observed = set(sample["reasons"])
                harness.check_equal(sample["id"], case["id"], "adversarial[%d]: sample id" % (index,))
                if observed == case["reasons"]:
                    print(
                        "[ok] adversarial[%d]: reasons %s"
                        % (index, sorted(observed))
                    )
                    harness.checks += 1
                else:
                    print(
                        "[FAIL] adversarial[%d]: reasons expected %s got %r detail=%r"
                        % (
                            index,
                            sorted(case["reasons"]),
                            sorted(observed),
                            sample.get("detail", ""),
                        )
                    )
                    harness.failures.append("adversarial[%d] reasons" % (index,))
                    harness.checks += 1
        else:
            harness.check(False, "adversarial file: cannot verify per-record reasons without samples")

        # failure counts reflect every row, not just the samples
        harness.check_equal(
            adv_report["failures_by_reason"]["malformed_record"], 2,
            "adversarial file: malformed_record count (invalid JSON + missing field)",
        )
        harness.check_equal(
            adv_report["failures_by_reason"]["duplicate_id"], 2,
            "adversarial file: duplicate_id count (both rows sharing the id)",
        )
        harness.check_equal(
            adv_report["failures_by_reason"]["target_mismatch"], 4,
            "adversarial file: target_mismatch count",
        )
        harness.check_equal(
            adv_report["failures_by_reason"]["formula_cap"], 2,
            "adversarial file: formula_cap count (25-token 13-atom formulas rejected)",
        )

        # adversarial determinism
        adv_repeat_path = os.path.join(workdir, "adversarial.report.repeat.json")
        repeat = run_verifier(
            "--input", adv_path, "--output", adv_repeat_path, "--max-failures-samples", "100"
        )
        harness.check_equal(repeat.returncode, 0, "adversarial rerun: exit code 0")
        with open(adv_report_path, "rb") as handle:
            adv_first = handle.read()
        with open(adv_repeat_path, "rb") as handle:
            adv_second = handle.read()
        harness.check(
            adv_first == adv_second, "adversarial file: byte-identical reports across runs"
        )

        # sample cap: counts unchanged, samples limited
        cap_report_path = os.path.join(workdir, "cap.report.json")
        result = run_verifier(
            "--input", adv_path, "--output", cap_report_path, "--max-failures-samples", "5"
        )
        harness.check_equal(result.returncode, 0, "sample-cap run: exit code 0")
        cap_report = read_report(cap_report_path)
        harness.check_equal(len(cap_report["failure_samples"]), 5, "sample-cap: 5 failure samples")
        harness.check_equal(cap_report["failed"], len(cases), "sample-cap: failed count unchanged")
        zero_report_path = os.path.join(workdir, "cap0.report.json")
        result = run_verifier(
            "--input", adv_path, "--output", zero_report_path, "--max-failures-samples", "0"
        )
        harness.check_equal(result.returncode, 0, "sample-cap 0: exit code 0")
        harness.check_equal(
            read_report(zero_report_path)["failure_samples"], [], "sample-cap 0: empty sample list"
        )

        # mixed file: valid row accepted, invalid row rejected
        mixed_path = os.path.join(workdir, "mixed.jsonl")
        mixed_report_path = os.path.join(workdir, "mixed.report.json")
        mixed_rows = [make_row("dg-mix-0001", "COPY", ["a", "b"]), copy.deepcopy(adversarial_cases()[0]["row"])]
        write_file(mixed_path, jsonl_text(mixed_rows))
        result = run_verifier("--input", mixed_path, "--output", mixed_report_path)
        harness.check_equal(result.returncode, 0, "mixed file: exit code 0")
        mixed_report = read_report(mixed_report_path)
        harness.check_equal(mixed_report["status"], "fail", "mixed file: status fail")
        harness.check_equal(mixed_report["passed"], 1, "mixed file: one passed row")
        harness.check_equal(mixed_report["failed"], 1, "mixed file: one failed row")
        harness.check_equal(
            mixed_report["passed_ids"], ["dg-mix-0001"], "mixed file: valid row in passed_ids"
        )

        # CLI error handling
        missing_path = os.path.join(workdir, "does-not-exist.jsonl")
        missing_report_path = os.path.join(workdir, "missing.report.json")
        result = run_verifier("--input", missing_path, "--output", missing_report_path)
        harness.check_equal(result.returncode, 2, "missing input: exit code 2")
        harness.check(not os.path.isfile(missing_report_path), "missing input: no report written")
        harness.check(
            result.stderr.startswith("verify_pool: error:"), "missing input: stderr error message"
        )

        result = run_verifier("--input", valid_path, "--output", valid_path)
        harness.check_equal(result.returncode, 2, "input==output guard: exit code 2")
        harness.check_equal(file_sha(valid_path), valid_input_sha, "input==output guard: input untouched")

        # exit code for empty file: report written, zero checked
        empty_path = os.path.join(workdir, "empty.jsonl")
        empty_report_path = os.path.join(workdir, "empty.report.json")
        write_file(empty_path, "\n\n")
        result = run_verifier("--input", empty_path, "--output", empty_report_path)
        harness.check_equal(result.returncode, 0, "empty file: exit code 0")
        empty_report = read_report(empty_report_path)
        harness.check_equal(empty_report["checked"], 0, "empty file: checked count 0")

    if harness.failures:
        print("\nSELFTEST FAILED: %d/%d checks failed" % (len(harness.failures), harness.checks))
        for failure in harness.failures:
            print("  - " + failure)
        return 1
    print(
        "\nSELFTEST OK: %d checks passed; verifier bytes deterministic; valid rows=%d adversarial records=%d"
        % (harness.checks, len(valid_rows()), len(adversarial_cases()))
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
