#!/usr/bin/env python3
"""End-to-end selftest for the independent E019-DG-2 verifier.

Builds hand-written fixture rows (literal operand tokens) from PROTOCOL-V2.md /
SCHEMA-V2.md, writes JSONL / JSONL.GZ files and runs verify_pool_v2.py as a
subprocess exactly as the pipeline will.

Covered:
  * valid rows for all four tasks incl. template-restored layouts, formula
    operands in COPY/REPEAT/CONCAT, all six AX1 structure families, all six
    CONCAT relation classes, sequence kinds and I-containing non-parsing
    sequence operands;
  * adversarial mutations: wrong target, missing/extra EOS, eos flag false,
    wrong template token/field, wrong layout offsets, malformed AX1 formula,
    oversized operands, bad operand tokens, wrong features/cell/exposures,
    tampered hashes/row_key/content id, wrong protocol, missing field,
    task-marker mismatch, invalid mixed_overlap CONCAT;
  * report semantics (fields, counts, passed ids sha, status/exit codes),
    determinism, gzip input, --max-failures cap, --stats output, CLI errors.

Command: py -3 src/verify/selftest_v2.py
Python 3.13 standard library only; deterministic output.
"""

from __future__ import annotations

import copy
import gzip
import hashlib
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
VERIFIER = os.path.join(HERE, "verify_pool_v2.py")

PROTOCOL_ID = "E019-DG-2"
EOS = "<eos>"
PAD = "<pad>"
SEP = "SEP"
I_TOKEN = "I"
X_TOKEN = "x"
Y_TOKEN = "y"
ALPHABET = tuple("abcdefghij")
TASKS = ("COPY", "REPEAT", "CONCAT", "AX1")
TEMPLATE_TOKENS = {
    "COPY": (X_TOKEN,),
    "REPEAT": (X_TOKEN, X_TOKEN),
    "CONCAT": (X_TOKEN, Y_TOKEN, X_TOKEN),
    "AX1": (I_TOKEN, X_TOKEN, I_TOKEN, Y_TOKEN, X_TOKEN),
}
TEMPLATE_STRINGS = {"COPY": "x", "REPEAT": "xx", "CONCAT": "xyx", "AX1": "IxIyx"}
BANDS = (("S", 1, 5), ("M", 6, 10), ("L", 11, 16), ("XL", 17, 24))
TOKEN_SEP = "\u001f"
RECORD_SEP = "\u001e"
MAX_OPERAND_TOKENS = 24
MAX_FORMULA_ATOMS = 12
MAX_FORMULA_TOKENS = 23


def task_uses_y(task):
    return task in ("CONCAT", "AX1")


# ---------------------------------------------------------------------------
# Independent metadata recomputation (SCHEMA-V2 section 2; no verifier import)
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


def parse_formula(tokens):
    """Returns (nodeCount, depth) or None; iterative parser."""
    stack = []
    pos = 0
    node = None
    while True:
        if node is None:
            if pos >= len(tokens):
                return None
            token = tokens[pos]
            pos += 1
            if token in ALPHABET:
                node = (1, 1)
            elif token == I_TOKEN:
                stack.append({"left": None})
                continue
            else:
                return None
        while stack:
            frame = stack[-1]
            if frame["left"] is None:
                frame["left"] = node
                node = None
                break
            stack.pop()
            node = (1 + frame["left"][0] + node[0], 1 + max(frame["left"][1], node[1]))
        else:
            if pos != len(tokens):
                return None
            return node


def formula_class(tokens):
    pos = [0]

    def parse_node():
        token = tokens[pos[0]]
        pos[0] += 1
        if token in ALPHABET:
            return {"nodes": 1, "atom": True, "sr": True, "sl": True, "bal": True}
        left = parse_node()
        right = parse_node()
        return {
            "nodes": 1 + left["nodes"] + right["nodes"],
            "atom": False,
            "sr": left["atom"] and right["sr"],
            "sl": right["atom"] and left["sl"],
            "bal": left["bal"] and right["bal"] and abs(left["nodes"] - right["nodes"]) <= 1,
        }

    info = parse_node()
    if info["nodes"] == 1:
        return "atom"
    if info["sr"]:
        return "chain_right"
    if info["sl"]:
        return "chain_left"
    if info["bal"]:
        return "balanced"
    return "mixed"


def sequence_class(tokens):
    length = len(tokens)
    if length == 1:
        return "uniform"
    if all(token == tokens[0] for token in tokens):
        return "uniform"
    for period in range(2, length // 2 + 1):
        if all(tokens[i] == tokens[i - period] for i in range(period, length)):
            return "periodic"
    counts = {}
    for token in tokens:
        counts[token] = counts.get(token, 0) + 1
    return "repeated" if any(count >= 2 for count in counts.values()) else "primitive"


def operand_kind(task, tokens):
    if task == "AX1":
        return "formula"
    if I_TOKEN in tokens and parse_formula(tokens) is not None:
        return "formula"
    return "sequence"


def structure_family(tokens):
    info = parse_formula(tokens)
    if info is None:
        raise ValueError("malformed formula")
    if info[0] == 1:
        return "atom"
    if info[0] == 3:
        return "single"
    klass = formula_class(tokens)
    if klass == "chain_left":
        return "left"
    if klass == "chain_right":
        return "right"
    if klass == "balanced":
        return "balanced"
    return "mixed"


def content_class(task, kind, tokens):
    return formula_class(tokens) if kind == "formula" else sequence_class(tokens)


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
    x_values = set(x_tokens)
    return "mixed_overlap" if any(token in x_values for token in y_tokens) else "disjoint"


def structure_class(task, x_tokens, y_tokens):
    if task in ("COPY", "REPEAT"):
        return "-"
    return ("x_compound" if len(x_tokens) >= 2 else "x_atomic") + "|" + (
        "y_compound" if len(y_tokens) >= 2 else "y_atomic"
    )


def exposure_tags(task, x_tokens, y_tokens, x_kind, x_structure, y_kind, y_structure):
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
    if task_uses_y(task):
        tags.append("y.length_band:" + band_of(len(y_tokens)))
    tags.append("content.x:" + content_class(task, x_kind, x_tokens))
    if task_uses_y(task):
        tags.append("content.y:" + content_class(task, y_kind, y_tokens))
    if task == "AX1":
        tags.append("structure.x_compound" if len(x_tokens) > 1 else "structure.x_atomic")
        tags.append("structure.y_compound" if len(y_tokens) > 1 else "structure.y_atomic")
    tags.append("template:" + TEMPLATE_STRINGS[task])
    tags.append("x.kind:" + x_kind)
    if task_uses_y(task):
        tags.append("y.kind:" + y_kind)
    if x_kind == "formula":
        tags.append("x.structure:" + x_structure)
    if task_uses_y(task) and y_kind == "formula":
        tags.append("y.structure:" + y_structure)
    return tags


def x_start_of(task):
    return {"COPY": 4, "REPEAT": 5, "CONCAT": 6, "AX1": 8}[task]


def build_observation(task, x_tokens, y_tokens):
    observation = [task] + list(TEMPLATE_TOKENS[task]) + [SEP, X_TOKEN] + list(x_tokens)
    if task_uses_y(task):
        observation += [SEP, Y_TOKEN] + list(y_tokens)
    return observation


def build_layout(task, len_x, len_y):
    x_start = x_start_of(task)
    if task in ("COPY", "REPEAT"):
        return {"x_start": x_start, "x_len": len_x, "y_start": None, "y_len": None}
    return {
        "x_start": x_start,
        "x_len": len_x,
        "y_start": x_start + len_x + 2,
        "y_len": len_y,
    }


def build_target(task, x_tokens, y_tokens):
    if task == "COPY":
        return list(x_tokens) + [EOS]
    if task == "REPEAT":
        return list(x_tokens) + list(x_tokens) + [EOS]
    if task == "CONCAT":
        return list(x_tokens) + list(y_tokens) + list(x_tokens) + [EOS]
    if task == "AX1":
        return (
            [I_TOKEN] + list(x_tokens) + [I_TOKEN] + list(y_tokens) + list(x_tokens) + [EOS]
        )
    raise ValueError("unknown task")


def content_id_of(kind, tokens):
    return ("fml-" if kind == "formula" else "seq-") + "".join(tokens)


def compute_cell(task, band_x, relation, x_structure):
    if task in ("COPY", "REPEAT"):
        return task + "/" + band_x
    if task == "CONCAT":
        return task + "/" + band_x + "/" + relation
    return task + "/" + band_x + "/" + x_structure


def compute_features(task, x_tokens, y_tokens, teacher_tokens):
    x_kind = operand_kind(task, x_tokens)
    y_kind = operand_kind(task, y_tokens) if task_uses_y(task) else None
    x_structure = structure_family(x_tokens) if x_kind == "formula" else None
    y_structure = (
        structure_family(y_tokens) if task_uses_y(task) and y_kind == "formula" else None
    )
    band_x = band_of(len(x_tokens))
    band_y = band_of(len(y_tokens)) if task_uses_y(task) else None
    relation = relation_class(x_tokens, y_tokens) if task == "CONCAT" else None
    return {
        "len_x": len(x_tokens),
        "len_y": len(y_tokens) if task_uses_y(task) else 0,
        "len_out": len(teacher_tokens) - 1,
        "band_x": band_x,
        "band_y": band_y,
        "x_kind": x_kind,
        "y_kind": y_kind,
        "x_structure": x_structure,
        "y_structure": y_structure,
        "content_class_x": content_class(task, x_kind, x_tokens),
        "content_class_y": content_class(task, y_kind, y_tokens)
        if task_uses_y(task) and y_kind is not None
        else None,
        "structure_class": structure_class(task, x_tokens, y_tokens),
        "relation_class": relation,
        "exposures": exposure_tags(
            task, x_tokens, y_tokens, x_kind, x_structure, y_kind, y_structure
        ),
        "row_key": row_key_of(
            task, build_observation(task, x_tokens, y_tokens), teacher_tokens
        ),
        "template": TEMPLATE_STRINGS[task],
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
    features_override=None,
    teacher_tokens=None,
    eos=True,
    layout_override=None,
    cell=None,
    split="train",
    split_group=None,
    round_value=1,
    protocol=PROTOCOL_ID,
    template_field=None,
    hashes_bad_key=None,
    content_ids_override=None,
):
    y_tokens = list(y_tokens or [])
    observation_tokens = build_observation(task, x_tokens, y_tokens)
    layout = (
        layout_override
        if layout_override is not None
        else build_layout(task, len(x_tokens), len(y_tokens))
    )
    teacher = (
        teacher_tokens if teacher_tokens is not None else build_target(task, x_tokens, y_tokens)
    )
    x_kind = operand_kind(task, x_tokens) if x_tokens else None
    y_kind = operand_kind(task, y_tokens) if y_tokens and task_uses_y(task) else None
    content_ids = (
        content_ids_override
        if content_ids_override is not None
        else {
            "x": content_id_of(x_kind, x_tokens) if x_kind is not None else "unknown",
            **(
                {"y": content_id_of(y_kind, y_tokens)}
                if task_uses_y(task) and y_kind is not None
                else {}
            ),
        }
    )
    features = (
        features_override
        if features_override is not None
        else (
            compute_features(task, x_tokens, y_tokens, teacher)
            if valid_features
            else {}
        )
    )
    computed_cell = (
        compute_cell(
            task,
            band_of(len(x_tokens)),
            relation_class(x_tokens, y_tokens) if task == "CONCAT" and y_tokens else None,
            structure_family(x_tokens)
            if task == "AX1" and parse_formula(x_tokens) is not None
            else None,
        )
        if valid_features
        else task + "/caps"
    )
    row = {
        "id": row_id,
        "protocol": protocol,
        "task": task,
        "split": split,
        "split_group": split_group
        or ("tr-g000001" if split == "train" else split[:2] + "-g000001"),
        "round": round_value,
        "cell": cell if cell is not None else computed_cell,
        "observation": {
            "task_marker": task,
            "template": TEMPLATE_STRINGS[task] if template_field is None else template_field,
            "tokens": observation_tokens,
            "layout": layout,
        },
        "teacher": {"tokens": teacher, "eos": eos},
        "features": features,
        "provenance": {
            "generator_version": "dg2-gen-1.0.0",
            "content_ids": content_ids,
            "content_anchors": {"x": True, "y": False},
            "rng_stream": "gen2:selftest:" + row_id,
            "created_by": "verifier-selftest",
        },
    }
    row["hashes"] = compute_hashes(row)
    if hashes_bad_key is not None:
        row["hashes"][hashes_bad_key] = "0" * 64
    return row


def refresh_hashes(row):
    row["hashes"] = compute_hashes(row)


def refresh_row(row):
    """Recompute row_key/len_out and hashes after a token-level mutation."""
    if isinstance(row.get("features"), dict) and row["features"]:
        row["features"]["row_key"] = row_key_of(
            row["task"], row["observation"]["tokens"], row["teacher"]["tokens"]
        )
        row["features"]["len_out"] = len(row["teacher"]["tokens"]) - 1
    refresh_hashes(row)


def jsonl_text(rows):
    return "".join(
        json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in rows
    )


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


def valid_rows():
    rows = []

    def add(row_id, task, x, y=None, **kwargs):
        rows.append(make_row(row_id, task, x, y, **kwargs))

    # COPY: sequence operand (primitive) and formula operand (cross-task material)
    add("dg2-sv-0001", "COPY", ["a", "b"])
    add("dg2-sv-0002", "COPY", ["I", "I", "a", "b", "c"])  # chain_left, kind formula
    # COPY: I-containing token string that does NOT parse -> kind sequence
    add("dg2-sv-0003", "COPY", ["I", "a"])
    # REPEAT: periodic sequence and single formula (double copy of the same string)
    add("dg2-sv-0004", "REPEAT", ["a", "b", "c", "a", "b", "c"])
    add("dg2-sv-0005", "REPEAT", ["I", "a", "b"])  # 3-token formula, family single
    # CONCAT: all six relation classes (sequence and formula operands)
    add("dg2-sv-0006", "CONCAT", ["a", "b"], ["c", "d"])  # disjoint
    add("dg2-sv-0007", "CONCAT", ["I", "a", "b"], ["I", "a", "b"])  # equal, formulas
    add("dg2-sv-0008", "CONCAT", ["a", "b", "c", "d"], ["b", "c"])  # contained_xy
    add("dg2-sv-0009", "CONCAT", ["b", "c"], ["a", "b", "c", "d"])  # contained_yx
    add("dg2-sv-0010", "CONCAT", ["a", "b", "c"], ["a", "b", "d"])  # overlap_prefix
    add("dg2-sv-0011", "CONCAT", ["a", "b", "c"], ["d", "b", "c"])  # overlap_suffix
    add("dg2-sv-0012", "CONCAT", ["I", "a", "b"], ["c", "d"])  # formula + sequence
    add(
        "dg2-sv-0013",
        "CONCAT",
        list("abcdefghijabcdefghij"),
        list("abcdefghij"),
    )  # XL/M contained_xy
    # AX1: all six structure families
    add("dg2-sv-0014", "AX1", ["a"], ["b"])  # S/atom
    add("dg2-sv-0015", "AX1", ["I", "a", "b"], ["I", "c", "d"])  # S/single
    add("dg2-sv-0016", "AX1", ["I", "I", "a", "b", "c"], ["d"])  # S/left
    add("dg2-sv-0017", "AX1", ["I", "a", "I", "b", "c"], ["d"])  # S/right
    add(
        "dg2-sv-0018",
        "AX1",
        ["I", "I", "a", "b", "I", "c", "d"],
        ["e"],
    )  # M/balanced
    add(
        "dg2-sv-0019",
        "AX1",
        ["I", "I", "I", "a", "b", "c", "I", "a", "b"],
        ["d"],
    )  # M/mixed
    right_chain_9 = [token for _ in range(8) for token in (I_TOKEN, "a")] + ["b"]
    add(
        "dg2-sv-0020",
        "AX1",
        right_chain_9,
        ["c"],
    )  # XL/right (17 tokens)
    add("dg2-sv-0021", "COPY", ["a"], split="dev", round_value=2)  # dev split metadata
    return rows


def adversarial_cases():
    cases = []

    def case(case_id, row, expected_reasons):
        cases.append({"id": case_id, "row": row, "reasons": set(expected_reasons)})

    def base_valid(row_id, task, x, y=None):
        return make_row(row_id, task, x, y)

    # wrong target content (same length)
    row = base_valid("dg2-adv-0001", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["b", "a", EOS]
    refresh_row(row)
    case("dg2-adv-0001", row, {"target_mismatch"})

    # missing EOS
    row = base_valid("dg2-adv-0002", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["a", "b"]
    refresh_row(row)
    case("dg2-adv-0002", row, {"eos_error", "target_mismatch"})

    # extra EOS
    row = base_valid("dg2-adv-0003", "COPY", ["a", "b"])
    row["teacher"]["tokens"] = ["a", "b", EOS, EOS]
    refresh_row(row)
    case("dg2-adv-0003", row, {"eos_error", "target_mismatch"})

    # eos flag false with a correct target
    row = base_valid("dg2-adv-0004", "COPY", ["a", "b"])
    row["teacher"]["eos"] = False
    refresh_hashes(row)
    case("dg2-adv-0004", row, {"eos_error"})

    # wrong template token (COPY template must be exactly ["x"])
    row = base_valid("dg2-adv-0005", "COPY", ["a", "b"])
    row["observation"]["tokens"][1] = Y_TOKEN
    refresh_hashes(row)
    case("dg2-adv-0005", row, {"bad_template"})

    # wrong observation.template field
    row = base_valid("dg2-adv-0006", "COPY", ["a", "b"])
    row["observation"]["template"] = "xx"
    refresh_hashes(row)
    case("dg2-adv-0006", row, {"bad_template"})

    # wrong layout x_start
    row = base_valid("dg2-adv-0007", "COPY", ["a", "b"])
    row["observation"]["layout"]["x_start"] = 5
    refresh_hashes(row)
    case("dg2-adv-0007", row, {"layout_mismatch"})

    # wrong AX1 layout y_start
    row = base_valid("dg2-adv-0008", "AX1", ["I", "a", "b"], ["c"])
    row["observation"]["layout"]["y_start"] += 1
    refresh_hashes(row)
    case("dg2-adv-0008", row, {"layout_mismatch"})

    # malformed AX1 X formula
    row = make_row(
        "dg2-adv-0009",
        "AX1",
        ["I", "I", "a"],
        ["c"],
        valid_features=False,
        features_override={},
        cell="AX1/S/c-a",
    )
    case("dg2-adv-0009", row, {"malformed_ax1_formula"})

    # malformed AX1 Y formula
    row = make_row(
        "dg2-adv-0010",
        "AX1",
        ["I", "a", "b"],
        ["I", "c"],
        valid_features=False,
        features_override={},
        cell="AX1/S/single",
    )
    case("dg2-adv-0010", row, {"malformed_ax1_formula"})

    # oversized sequence operand (25 > 24)
    row = make_row(
        "dg2-adv-0011",
        "COPY",
        list("abcdefghijabcdefghijabcde"),
        valid_features=False,
        features_override={},
        cell="COPY/XL",
    )
    case("dg2-adv-0011", row, {"operand_cap_violation"})

    # AX1 13-atom formula (25 tokens > 23) -> cap violation
    right_chain_13 = [token for _ in range(12) for token in (I_TOKEN, "a")] + ["b"]
    row = make_row(
        "dg2-adv-0012",
        "AX1",
        right_chain_13,
        ["c"],
        valid_features=False,
        features_override={},
        cell="AX1/XL/c-a",
    )
    case("dg2-adv-0012", row, {"operand_cap_violation"})

    # bad operand token (SEP inside a COPY operand)
    row = make_row(
        "dg2-adv-0013",
        "COPY",
        ["a", SEP],
        valid_features=False,
        features_override={},
        cell="COPY/S",
    )
    case("dg2-adv-0013", row, {"bad_operand_token"})

    # wrong feature: len_x
    row = base_valid("dg2-adv-0014", "COPY", ["a", "b"])
    row["features"]["len_x"] = 3
    refresh_hashes(row)
    case("dg2-adv-0014", row, {"feature_mismatch"})

    # wrong feature: x_kind
    row = base_valid("dg2-adv-0015", "COPY", ["a", "b"])
    row["features"]["x_kind"] = "formula"
    refresh_hashes(row)
    case("dg2-adv-0015", row, {"feature_mismatch"})

    # wrong feature: AX1 x_structure
    row = base_valid("dg2-adv-0016", "AX1", ["I", "I", "a", "b", "c"], ["d"])
    row["features"]["x_structure"] = "right"
    refresh_hashes(row)
    case("dg2-adv-0016", row, {"feature_mismatch"})

    # wrong feature: content_class
    row = base_valid("dg2-adv-0017", "COPY", ["a", "b"])
    row["features"]["content_class_x"] = "periodic"
    refresh_hashes(row)
    case("dg2-adv-0017", row, {"feature_mismatch"})

    # wrong feature: template string
    row = base_valid("dg2-adv-0018", "COPY", ["a", "b"])
    row["features"]["template"] = "xx"
    refresh_hashes(row)
    case("dg2-adv-0018", row, {"feature_mismatch"})

    # wrong cell
    row = base_valid("dg2-adv-0019", "COPY", ["a", "b"])
    row["cell"] = "COPY/M"
    refresh_hashes(row)
    case("dg2-adv-0019", row, {"cell_mismatch"})

    # wrong exposure (missing tag)
    row = base_valid("dg2-adv-0020", "COPY", ["a", "b"])
    row["features"]["exposures"] = [
        tag for tag in row["features"]["exposures"] if tag != "copy.x"
    ]
    refresh_hashes(row)
    case("dg2-adv-0020", row, {"exposure_mismatch"})

    # wrong exposure (extra tag)
    row = base_valid("dg2-adv-0021", "REPEAT", ["a", "b"])
    row["features"]["exposures"] = row["features"]["exposures"] + ["template:xyx"]
    refresh_hashes(row)
    case("dg2-adv-0021", row, {"exposure_mismatch"})

    # tampered input hash
    row = make_row("dg2-adv-0022", "COPY", ["a", "b"], hashes_bad_key="input_sha256")
    case("dg2-adv-0022", row, {"hash_mismatch"})

    # tampered target hash
    row = make_row("dg2-adv-0023", "COPY", ["a", "b"], hashes_bad_key="target_sha256")
    case("dg2-adv-0023", row, {"hash_mismatch"})

    # tampered row hash
    row = make_row("dg2-adv-0024", "COPY", ["a", "b"], hashes_bad_key="row_sha256")
    case("dg2-adv-0024", row, {"hash_mismatch"})

    # tampered row_key
    row = base_valid("dg2-adv-0025", "COPY", ["a", "b"])
    row["features"]["row_key"] = "not-a-row-key"
    refresh_hashes(row)
    case("dg2-adv-0025", row, {"row_key_mismatch"})

    # tampered content id
    row = base_valid("dg2-adv-0026", "COPY", ["a", "b"])
    row["provenance"]["content_ids"]["x"] = "seq-zz"
    refresh_hashes(row)
    case("dg2-adv-0026", row, {"content_id_mismatch"})

    # missing content id
    row = base_valid("dg2-adv-0027", "COPY", ["a", "b"])
    del row["provenance"]["content_ids"]["x"]
    refresh_hashes(row)
    case("dg2-adv-0027", row, {"missing_field"})

    # wrong protocol
    row = base_valid("dg2-adv-0028", "COPY", ["a", "b"])
    row["protocol"] = "E019-DG-1"
    refresh_hashes(row)
    case("dg2-adv-0028", row, {"protocol_mismatch"})

    # missing required field
    row = base_valid("dg2-adv-0029", "COPY", ["a", "b"])
    del row["provenance"]
    refresh_hashes(row)
    case("dg2-adv-0029", row, {"missing_field"})

    # wrong observation.task_marker
    row = base_valid("dg2-adv-0030", "COPY", ["a", "b"])
    row["observation"]["task_marker"] = "REPEAT"
    refresh_hashes(row)
    case("dg2-adv-0030", row, {"bad_task_marker"})

    # wrong observation token 0
    row = base_valid("dg2-adv-0031", "COPY", ["a", "b"])
    row["observation"]["tokens"][0] = "REPEAT"
    refresh_hashes(row)
    case("dg2-adv-0031", row, {"bad_task_marker"})

    # CONCAT mixed_overlap (forbidden relation -> invalid cell)
    row = make_row("dg2-adv-0032", "CONCAT", ["a", "b"], ["b", "a"])
    case("dg2-adv-0032", row, {"cell_mismatch"})

    return cases


# ---------------------------------------------------------------------------
# Harness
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
        self.check(
            observed == expected,
            "%s (observed=%r expected=%r)" % (message, observed, expected),
        )


def run_verifier(*arguments):
    return subprocess.run(
        [sys.executable, VERIFIER, *arguments],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


def read_json(path):
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def write_text(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def file_sha(path):
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def main():
    harness = Harness()

    with tempfile.TemporaryDirectory(prefix="e019-v2-verify-selftest-") as workdir:
        valid_path = os.path.join(workdir, "valid.jsonl")
        valid_report_path = os.path.join(workdir, "valid.report.json")
        adv_path = os.path.join(workdir, "adversarial.jsonl")
        adv_report_path = os.path.join(workdir, "adversarial.report.json")

        rows = valid_rows()
        write_text(valid_path, jsonl_text(rows))
        valid_input_sha = file_sha(valid_path)

        result = run_verifier("--input", valid_path, "--report", valid_report_path)
        harness.check_equal(result.returncode, 0, "valid file: verifier exit code 0")
        harness.check(os.path.isfile(valid_report_path), "valid file: report written")
        report = read_json(valid_report_path)

        harness.check_equal(report["protocol"], PROTOCOL_ID, "report protocol")
        harness.check_equal(
            report["verifier"],
            {
                "implementation": "python",
                "version": "verify2-1.0.0",
                "spec": ["PROTOCOL-V2.md", "SCHEMA-V2.md"],
            },
            "report verifier identity",
        )
        harness.check(
            report["input_file"] == valid_path, "report input_file equals --input argument"
        )
        harness.check_equal(report["input_sha256"], valid_input_sha, "report input_sha256")
        harness.check_equal(report["status"], "pass", "valid file: status pass")
        harness.check_equal(report["checked"], len(rows), "valid file: checked count")
        harness.check_equal(report["passed"], len(rows), "valid file: passed count")
        harness.check_equal(report["failed"], 0, "valid file: failed count 0")
        harness.check_equal(report["failures_by_reason"], {}, "valid file: failures_by_reason empty")
        harness.check_equal(report["failure_samples"], [], "valid file: no failure samples")
        harness.check_equal(report["warnings"], [], "valid file: warnings empty")
        harness.check_equal(
            report["passed_ids"], [row["id"] for row in rows], "valid file: passed_ids in order"
        )
        harness.check_equal(
            report["passed_ids_sha256"],
            sha256_hex("".join(row["id"] + "\n" for row in rows)),
            "valid file: passed_ids_sha256",
        )
        harness.check_equal(file_sha(valid_path), valid_input_sha, "valid file: input not modified")
        harness.check("status=pass" in result.stdout, "valid file: stdout status=pass")

        # determinism of reports on identical input/args
        repeat_report_path = os.path.join(workdir, "valid.report.repeat.json")
        repeat = run_verifier("--input", valid_path, "--report", repeat_report_path)
        harness.check_equal(repeat.returncode, 0, "valid rerun: exit code 0")
        with open(valid_report_path, "rb") as handle:
            first = handle.read()
        with open(repeat_report_path, "rb") as handle:
            second = handle.read()
        harness.check(first == second, "valid file: byte-identical reports across runs")
        harness.check(result.stdout == repeat.stdout, "valid file: identical stdout across runs")

        # gzip input support
        gz_path = os.path.join(workdir, "valid.jsonl.gz")
        gz_report_path = os.path.join(workdir, "gz.report.json")
        with open(gz_path, "wb") as handle:
            handle.write(gzip.compress(jsonl_text(rows).encode("utf-8"), mtime=0))
        gz_sha = file_sha(gz_path)
        result = run_verifier("--input", gz_path, "--report", gz_report_path)
        harness.check_equal(result.returncode, 0, "gzip input: exit code 0")
        gz_report = read_json(gz_report_path)
        harness.check_equal(gz_report["status"], "pass", "gzip input: status pass")
        harness.check_equal(gz_report["checked"], len(rows), "gzip input: checked count")
        harness.check_equal(gz_report["input_sha256"], gz_sha, "gzip input: raw compressed sha256")

        # stats output
        stats_path = os.path.join(workdir, "valid.stats.json")
        result = run_verifier(
            "--input", valid_path, "--report", valid_report_path, "--stats", stats_path
        )
        harness.check_equal(result.returncode, 0, "stats run: exit code 0")
        stats = read_json(stats_path)
        harness.check_equal(stats["rows"], len(rows), "stats: rows")
        harness.check_equal(
            sum(stats["task_counts"].values()), len(rows), "stats: task_counts sum"
        )
        harness.check_equal(
            sorted(stats["task_counts"].keys()), sorted(TASKS), "stats: all four tasks counted"
        )
        harness.check_equal(
            sum(stats["template_counts"].values()), len(rows), "stats: template_counts sum"
        )
        harness.check(stats["distinct_x_content_ids"] > 0, "stats: distinct x content ids")
        harness.check(
            stats["i_operand_rows"]["COPY"] > 0, "stats: I-containing COPY operand rows counted"
        )
        harness.check_equal(
            sorted(stats["relation_counts"].keys()),
            sorted(
                {
                    "disjoint",
                    "equal",
                    "contained_xy",
                    "contained_yx",
                    "overlap_prefix",
                    "overlap_suffix",
                }
            ),
            "stats: all six CONCAT relations counted",
        )
        harness.check_equal(
            sorted(stats["ax1_structure_matrix"].keys()),
            sorted({"atom", "single", "left", "right", "balanced", "mixed"}),
            "stats: AX1 structure families counted",
        )
        hit_ratio = stats["x_content_id_rows"] / stats["distinct_x_content_ids"]
        harness.check_equal(stats["x_content_id_rows"], len(rows), "stats: x content-id rows")
        harness.check(
            stats["distinct_x_content_ids"] < len(rows),
            "stats: deliberate X content-id reuse detected across rows",
        )
        harness.check(hit_ratio > 1.0, "stats: reuse ratio > 1")
        harness.check(
            stats["x_content_id_max_reuse"] >= 2, "stats: max reuse >= 2"
        )

        # adversarial fixtures
        cases = adversarial_cases()
        write_text(adv_path, jsonl_text([case["row"] for case in cases]))
        adv_sha = file_sha(adv_path)
        result = run_verifier(
            "--input", adv_path, "--report", adv_report_path, "--max-failures", "200"
        )
        harness.check_equal(result.returncode, 2, "adversarial file: exit code 2 (status fail)")
        harness.check(os.path.isfile(adv_report_path), "adversarial file: report still written")
        adv_report = read_json(adv_report_path)
        harness.check_equal(adv_report["checked"], len(cases), "adversarial: checked count")
        harness.check_equal(adv_report["failed"], len(cases), "adversarial: every record fails")
        harness.check_equal(adv_report["passed"], 0, "adversarial: passed count 0")
        harness.check_equal(adv_report["passed_ids"], [], "adversarial: passed_ids empty")
        harness.check_equal(adv_report["status"], "fail", "adversarial: status fail")
        harness.check_equal(adv_report["input_sha256"], adv_sha, "adversarial: input_sha256")
        harness.check_equal(file_sha(adv_path), adv_sha, "adversarial: input not modified")
        harness.check_equal(
            len(adv_report["failure_samples"]),
            len(cases),
            "adversarial: samples include every failed record",
        )
        if len(adv_report["failure_samples"]) == len(cases):
            for index, case in enumerate(cases):
                sample = adv_report["failure_samples"][index]
                harness.check_equal(
                    sample["id"], case["id"], "adversarial[%d]: sample id" % (index,)
                )
                observed = set(sample["reasons"])
                if observed == case["reasons"]:
                    print("[ok] adversarial[%d]: reasons %s" % (index, sorted(observed)))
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

        harness.check_equal(
            adv_report["failures_by_reason"].get("eos_error"), 3,
            "adversarial: eos_error count",
        )
        harness.check_equal(
            adv_report["failures_by_reason"].get("hash_mismatch"), 3,
            "adversarial: hash_mismatch count",
        )
        harness.check_equal(
            adv_report["failures_by_reason"].get("malformed_ax1_formula"), 2,
            "adversarial: malformed_ax1_formula count",
        )
        harness.check_equal(
            adv_report["failures_by_reason"].get("bad_template"), 2,
            "adversarial: bad_template count",
        )
        harness.check_equal(
            adv_report["failures_by_reason"].get("layout_mismatch"), 2,
            "adversarial: layout_mismatch count",
        )
        harness.check_equal(
            adv_report["failures_by_reason"].get("operand_cap_violation"), 2,
            "adversarial: operand_cap_violation count",
        )

        # adversarial determinism
        adv_repeat_path = os.path.join(workdir, "adversarial.report.repeat.json")
        repeat = run_verifier(
            "--input", adv_path, "--report", adv_repeat_path, "--max-failures", "200"
        )
        harness.check_equal(repeat.returncode, 2, "adversarial rerun: exit code 2")
        with open(adv_report_path, "rb") as handle:
            adv_first = handle.read()
        with open(adv_repeat_path, "rb") as handle:
            adv_second = handle.read()
        harness.check(adv_first == adv_second, "adversarial: byte-identical reports across runs")

        # --max-failures caps samples but not counts
        cap_report_path = os.path.join(workdir, "cap.report.json")
        result = run_verifier(
            "--input", adv_path, "--report", cap_report_path, "--max-failures", "3"
        )
        harness.check_equal(result.returncode, 2, "max-failures run: exit code 2")
        cap_report = read_json(cap_report_path)
        harness.check_equal(len(cap_report["failure_samples"]), 3, "max-failures: 3 samples")
        harness.check_equal(cap_report["failed"], len(cases), "max-failures: failed count unchanged")

        # CLI errors
        missing_path = os.path.join(workdir, "does-not-exist.jsonl")
        missing_report = os.path.join(workdir, "missing.report.json")
        result = run_verifier("--input", missing_path, "--report", missing_report)
        harness.check_equal(result.returncode, 2, "missing input: exit code 2")
        harness.check(not os.path.isfile(missing_report), "missing input: no report written")
        harness.check(
            result.stderr.startswith("verify_pool_v2: error:"),
            "missing input: stderr error message",
        )

        result = run_verifier("--input", valid_path, "--report", valid_path)
        harness.check_equal(result.returncode, 2, "report==input guard: exit code 2")
        harness.check_equal(
            file_sha(valid_path), valid_input_sha, "report==input guard: input untouched"
        )

        # empty file: report written, zero checked, pass
        empty_path = os.path.join(workdir, "empty.jsonl")
        empty_report_path = os.path.join(workdir, "empty.report.json")
        write_text(empty_path, "\n\n")
        result = run_verifier("--input", empty_path, "--report", empty_report_path)
        harness.check_equal(result.returncode, 0, "empty file: exit code 0")
        empty_report = read_json(empty_report_path)
        harness.check_equal(empty_report["checked"], 0, "empty file: checked count 0")

    if harness.failures:
        print("\nSELFTEST FAILED: %d/%d checks failed" % (len(harness.failures), harness.checks))
        for failure in harness.failures:
            print("  - " + failure)
        return 1
    print(
        "\nPASS %d/%d: DG-2 verifier selftest (valid rows=%d adversarial records=%d)"
        % (harness.checks, harness.checks, len(valid_rows()), len(adversarial_cases()))
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
