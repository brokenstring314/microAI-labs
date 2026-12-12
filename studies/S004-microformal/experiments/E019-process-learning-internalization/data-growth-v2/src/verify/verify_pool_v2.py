#!/usr/bin/env python3
"""Independent verifier for E019-DG-2 candidate / pool rows.

Written from PROTOCOL-V2.md and SCHEMA-V2.md only (Python, separate
implementation from the JavaScript DG-2 generator). It never repairs or rewrites
a row: it only reports pass/fail and writes a verification report.

Usage:
    py -3 verify_pool_v2.py --input <rows.jsonl|rows.jsonl.gz> --report <report.json>
        [--max-failures 200] [--stats <stats.json>]

Exit codes:
    0  report written AND report status == "pass"
    2  report written with status != "pass" (one or more rows failed), or a
       CLI / input / output error (in the error case no report is written)

Python 3.13 standard library only; deterministic output (no clock, no randomness).
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import sys
from pathlib import Path

VERIFIER_IMPLEMENTATION = "python"
VERIFIER_VERSION = "verify2-1.0.0"
SPEC_DOCUMENTS = ("PROTOCOL-V2.md", "SCHEMA-V2.md")
PROTOCOL_ID = "E019-DG-2"

EOS = "<eos>"
PAD = "<pad>"
SEP = "SEP"
I_TOKEN = "I"
X_TOKEN = "x"
Y_TOKEN = "y"

TASKS = ("COPY", "REPEAT", "CONCAT", "AX1")
ALPHABET = tuple("abcdefghij")
TEMPLATES = {"COPY": "x", "REPEAT": "xx", "CONCAT": "xyx", "AX1": "IxIyx"}
TEMPLATE_TOKENS = {
    "COPY": (X_TOKEN,),
    "REPEAT": (X_TOKEN, X_TOKEN),
    "CONCAT": (X_TOKEN, Y_TOKEN, X_TOKEN),
    "AX1": (I_TOKEN, X_TOKEN, I_TOKEN, Y_TOKEN, X_TOKEN),
}
CONCAT_X_START = 6  # structural reading of PROTOCOL-V2 section 3 (see MODULE.md)
AX1_X_START = 8
SINGLE_X_START = 4  # COPY; REPEAT = 5
REPEAT_X_START = 5

CAPS = {
    "max_operand_tokens": 24,
    "max_formula_atoms": 12,
    "max_formula_token_length": 23,
}

LENGTH_BANDS = (
    ("S", 1, 5),
    ("M", 6, 10),
    ("L", 11, 16),
    ("XL", 17, 24),
)

TOKEN_SEP = "\u001f"
RECORD_SEP = "\u001e"

ALL_TOKENS = (
    frozenset(TASKS)
    | frozenset((SEP, X_TOKEN, Y_TOKEN, I_TOKEN, PAD, EOS))
    | frozenset(ALPHABET)
)

REQUIRED_ROW_FIELDS = (
    "id",
    "protocol",
    "task",
    "split",
    "split_group",
    "round",
    "cell",
    "observation",
    "teacher",
    "features",
    "provenance",
    "hashes",
)

# Fixed DG-2 failure-reason vocabulary (report order is this order).
REASON_ORDER = (
    "parse_error",
    "bad_task_marker",
    "bad_template",
    "layout_mismatch",
    "bad_operand_token",
    "operand_cap_violation",
    "malformed_ax1_formula",
    "target_mismatch",
    "eos_error",
    "feature_mismatch",
    "cell_mismatch",
    "exposure_mismatch",
    "hash_mismatch",
    "row_key_mismatch",
    "content_id_mismatch",
    "protocol_mismatch",
    "missing_field",
)
REASON_INDEX = {reason: index for index, reason in enumerate(REASON_ORDER)}

# Feature keys recomputed by the verifier (SCHEMA-V2 section 2).
FEATURE_KEYS = (
    "len_x",
    "len_y",
    "len_out",
    "band_x",
    "band_y",
    "x_kind",
    "y_kind",
    "x_structure",
    "y_structure",
    "content_class_x",
    "content_class_y",
    "structure_class",
    "relation_class",
    "exposures",
    "row_key",
    "template",
)


class VerifierError(Exception):
    """CLI / input / output error (reported with exit code 2, no report)."""


# ---------------------------------------------------------------------------
# Generic helpers
# ---------------------------------------------------------------------------


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _is_str(value):
    return isinstance(value, str)


def _is_token_list(value):
    return isinstance(value, list) and all(isinstance(token, str) for token in value)


def sha256_hex(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def join_tokens(tokens):
    return TOKEN_SEP.join(tokens)


def canonical_json(value):
    """Compact canonical JSON (object keys sorted at every level, no whitespace).

    Mirrors the frozen DG-1/DG-2 recipe. Floats are not supported: the v2 schema
    contains no float-valued fields (the generator must not emit float metadata).
    """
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
        keys = sorted(value.keys())
        return (
            "{"
            + ",".join(
                json.dumps(key, ensure_ascii=False) + ":" + canonical_json(value[key])
                for key in keys
            )
            + "}"
        )
    raise TypeError("unsupported canonical JSON value type: " + type(value).__name__)


def band_of_length(length):
    for name, low, high in LENGTH_BANDS:
        if low <= length <= high:
            return name
    return None


def strict_equal(observed, expected):
    """Type-aware equality for recomputed feature values."""
    if expected is None:
        return observed is None
    if isinstance(expected, bool):
        return isinstance(observed, bool) and observed == expected
    if _is_int(expected):
        return _is_int(observed) and observed == expected
    if isinstance(expected, str):
        return isinstance(observed, str) and observed == expected
    if isinstance(expected, list):
        return (
            isinstance(observed, list)
            and len(observed) == len(expected)
            and all(isinstance(item, str) for item in observed)
            and all(item == exp for item, exp in zip(observed, expected))
        )
    return observed == expected


# ---------------------------------------------------------------------------
# Formula parsing / classification (SCHEMA-V2 section 2, DG-1 canonical rules)
# ---------------------------------------------------------------------------


def parse_formula(tokens):
    """Prefix formula parser F ::= atom | I F F; returns {nodeCount, depth} or None."""
    stack = []  # open I-nodes waiting for their two children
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
            node = (
                1 + frame["left"][0] + node[0],
                1 + max(frame["left"][1], node[1]),
            )
        else:
            if pos != len(tokens):
                return None
            return {"nodeCount": node[0], "depth": node[1]}


def _formula_info(tokens):
    """Bottom-up flags required by the DG-2/DG-1 formula class rule."""
    pos = [0]

    def parse_node():
        token = tokens[pos[0]]
        pos[0] += 1
        if token in ALPHABET:
            return {
                "nodes": 1,
                "atom": True,
                "spine_right": True,
                "spine_left": True,
                "balanced": True,
            }
        left = parse_node()
        right = parse_node()
        return {
            "nodes": 1 + left["nodes"] + right["nodes"],
            "atom": False,
            "spine_right": left["atom"] and right["spine_right"],
            "spine_left": right["atom"] and left["spine_left"],
            "balanced": (
                left["balanced"]
                and right["balanced"]
                and abs(left["nodes"] - right["nodes"]) <= 1
            ),
        }

    return parse_node()


def formula_class(tokens):
    """atom > chain_right > chain_left > balanced > mixed (SCHEMA-V2 section 2)."""
    info = _formula_info(tokens)
    if info["nodes"] == 1:
        return "atom"
    if info["spine_right"]:
        return "chain_right"
    if info["spine_left"]:
        return "chain_left"
    if info["balanced"]:
        return "balanced"
    return "mixed"


def sequence_class(tokens):
    """DG-1 sequence class: uniform / periodic / repeated / primitive."""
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
    """SCHEMA-V2 section 2 kind rule. Returns 'formula' or 'sequence'."""
    if task == "AX1":
        return "formula"
    if I_TOKEN in tokens and parse_formula(tokens) is not None:
        return "formula"
    return "sequence"


def structure_family(tokens):
    """PROTOCOL-V2 section 5.2 structure family for a well-formed formula."""
    info = parse_formula(tokens)
    if info is None:
        raise ValueError("structure family requested for a malformed formula")
    if info["nodeCount"] == 1:
        return "atom"
    if info["nodeCount"] == 3:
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
    if kind == "formula":
        return formula_class(tokens)
    return sequence_class(tokens)


def structure_class(task, x_tokens, y_tokens):
    if task in ("COPY", "REPEAT"):
        return "-"
    x_shape = "x_compound" if len(x_tokens) >= 2 else "x_atomic"
    y_shape = "y_compound" if len(y_tokens) >= 2 else "y_atomic"
    return x_shape + "|" + y_shape


def relation_class(x_tokens, y_tokens):
    """DG-1 CONCAT relation precedence (SCHEMA-V2 section 2)."""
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


# ---------------------------------------------------------------------------
# Layout, features, exposures, cell
# ---------------------------------------------------------------------------


class ObservationError(Exception):
    def __init__(self, reason, detail):
        super().__init__(detail)
        self.reason = reason
        self.detail = detail


def parse_observation(task, tokens):
    """Extract X/Y operands from the exact DG-2 observation layout."""
    template_tokens = TEMPLATE_TOKENS[task]
    template_len = len(template_tokens)
    if len(tokens) < 1 + template_len + 2:
        raise ObservationError(
            "layout_mismatch",
            "observation too short for task template %r" % (TEMPLATES[task],),
        )
    if tokens[0] != task:
        raise ObservationError(
            "bad_task_marker",
            "observation token 0 is %r, expected task marker %r" % (tokens[0], task),
        )
    if tuple(tokens[1 : 1 + template_len]) != template_tokens:
        raise ObservationError(
            "bad_template",
            "template tokens %r, expected %r"
            % (tokens[1 : 1 + template_len], list(template_tokens)),
        )
    sep_index = 1 + template_len
    if tokens[sep_index] != SEP:
        raise ObservationError(
            "layout_mismatch",
            "expected SEP at index %d, found %r" % (sep_index, tokens[sep_index]),
        )
    if tokens[sep_index + 1] != X_TOKEN:
        raise ObservationError(
            "layout_mismatch",
            "expected region label %r at index %d, found %r"
            % (X_TOKEN, sep_index + 1, tokens[sep_index + 1]),
        )
    x_start = sep_index + 2
    if task in ("COPY", "REPEAT"):
        return tokens[x_start:], None
    next_sep = None
    for index in range(x_start, len(tokens)):
        if tokens[index] == SEP:
            next_sep = index
            break
    if next_sep is None:
        raise ObservationError("layout_mismatch", "missing SEP before the Y region")
    if next_sep + 1 >= len(tokens) or tokens[next_sep + 1] != Y_TOKEN:
        raise ObservationError(
            "layout_mismatch",
            "missing Y region label %r after SEP at index %d" % (Y_TOKEN, next_sep),
        )
    return tokens[x_start:next_sep], tokens[next_sep + 2 :]


def expected_x_start(task, len_x):
    if task in ("COPY", "REPEAT"):
        return 4 if task == "COPY" else 5
    if task == "CONCAT":
        return CONCAT_X_START
    return AX1_X_START


def expected_layout(task, len_x, len_y):
    x_start = expected_x_start(task, len_x)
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
            [I_TOKEN]
            + list(x_tokens)
            + [I_TOKEN]
            + list(y_tokens)
            + list(x_tokens)
            + [EOS]
        )
    raise ValueError("unknown task")


def task_uses_y(task):
    return task in ("CONCAT", "AX1")


def exposure_tags(task, template, x_tokens, y_tokens, x_kind, y_kind, x_structure, y_structure):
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
        if x_tokens[0] == I_TOKEN:
            tags.append("ax1.route.copy_I_possible")
        else:
            tags.append("ax1.route.generate_I_required")
    tags.append("x.length_band:" + band_of_length(len(x_tokens)))
    if task_uses_y(task):
        tags.append("y.length_band:" + band_of_length(len(y_tokens)))
    tags.append("content.x:" + content_class(task, x_kind, x_tokens))
    if task_uses_y(task):
        tags.append("content.y:" + content_class(task, y_kind, y_tokens))
    if task == "AX1":
        tags.append("structure.x_compound" if len(x_tokens) > 1 else "structure.x_atomic")
        tags.append("structure.y_compound" if len(y_tokens) > 1 else "structure.y_atomic")
    tags.append("template:" + template)
    tags.append("x.kind:" + x_kind)
    if task_uses_y(task):
        tags.append("y.kind:" + y_kind)
    if x_kind == "formula":
        tags.append("x.structure:" + x_structure)
    if task_uses_y(task) and y_kind == "formula":
        tags.append("y.structure:" + y_structure)
    return tags


def compute_cell(task, band_x, relation, x_structure):
    if task in ("COPY", "REPEAT"):
        return task + "/" + band_x
    if task == "CONCAT":
        return task + "/" + band_x + "/" + relation
    return task + "/" + band_x + "/" + x_structure


def content_id_of(kind, tokens):
    prefix = "fml-" if kind == "formula" else "seq-"
    return prefix + "".join(tokens)


def row_key_of(task, observation_tokens, teacher_tokens):
    return (
        task
        + RECORD_SEP
        + join_tokens(observation_tokens)
        + RECORD_SEP
        + join_tokens(teacher_tokens)
    )


# ---------------------------------------------------------------------------
# Row verification
# ---------------------------------------------------------------------------


def _sorted_reasons(reasons):
    return sorted(reasons, key=lambda reason: REASON_INDEX.get(reason, len(REASON_INDEX)))


def _describe_sequence_mismatch(expected, observed, limit=8):
    if not isinstance(observed, list):
        return "target is not a token list"
    if len(expected) != len(observed):
        return "length %d != %d" % (len(observed), len(expected))
    for index in range(min(len(expected), len(observed))):
        if expected[index] != observed[index]:
            return "token %d expected %r got %r" % (index, expected[index], observed[index])
    return "token sequences differ"


def verify_record(record):
    """Verify one parsed JSON record.

    Returns {"reasons": [...], "details": {...}, "info": {...}|None}; info carries
    recomputed operand/feature data used only for optional --stats output.
    """
    reasons = []
    details = {}

    def add(reason, detail=""):
        if reason not in details:
            details[reason] = detail
        if reason not in reasons:
            reasons.append(reason)

    result = {"reasons": reasons, "details": details, "info": None}

    if not isinstance(record, dict):
        add("parse_error", "record is not a JSON object")
        return result

    # ---- required fields / row metadata --------------------------------
    missing = [field for field in REQUIRED_ROW_FIELDS if field not in record]
    if missing:
        add("missing_field", "missing required fields: " + ", ".join(missing))

    protocol = record.get("protocol")
    if not _is_str(protocol):
        add("missing_field", "protocol must be a string")
    elif protocol != PROTOCOL_ID:
        add("protocol_mismatch", "protocol is %r, expected %r" % (protocol, PROTOCOL_ID))

    row_id = record.get("id")
    if not _is_str(row_id) or not row_id.strip():
        add("missing_field", "id must be a non-empty string")

    task = record.get("task")
    task_ok = _is_str(task) and task in TASKS
    if not task_ok:
        add("bad_task_marker", "task field is %r, expected one of %s" % (task, list(TASKS)))

    for field in ("split", "split_group"):
        if not _is_str(record.get(field)) or not record.get(field, "").strip():
            add("missing_field", "%s must be a non-empty string" % (field,))
    if not _is_int(record.get("round")) or record.get("round") < 1:
        add("missing_field", "round must be an integer >= 1")
    if not _is_str(record.get("cell")) or not record.get("cell").strip():
        add("missing_field", "cell must be a non-empty string")

    observation = record.get("observation")
    teacher = record.get("teacher")
    features = record.get("features")
    provenance = record.get("provenance")
    hashes = record.get("hashes")
    structure_ok = True
    for name, value in (
        ("observation", observation),
        ("teacher", teacher),
        ("features", features),
        ("provenance", provenance),
        ("hashes", hashes),
    ):
        if not isinstance(value, dict):
            add("missing_field", "%s must be an object" % (name,))
            structure_ok = False
    if not structure_ok:
        return result

    # ---- observation / layout -----------------------------------------
    observation_tokens = None
    raw_tokens = observation.get("tokens")
    if not _is_token_list(raw_tokens) or not raw_tokens:
        add("missing_field", "observation.tokens must be a non-empty list of strings")
    else:
        observation_tokens = raw_tokens

    marker = observation.get("task_marker")
    observation_template = observation.get("template")
    if not _is_str(marker):
        add("missing_field", "observation.task_marker must be a string")
    elif task_ok and marker != task:
        add("bad_task_marker", "observation.task_marker %r != task %r" % (marker, task))
    if not _is_str(observation_template):
        add("missing_field", "observation.template must be a string")
    elif task_ok and observation_template != TEMPLATES[task]:
        add(
            "bad_template",
            "observation.template is %r, expected %r"
            % (observation_template, TEMPLATES[task]),
        )

    layout = observation.get("layout")
    if not isinstance(layout, dict):
        add("missing_field", "observation.layout must be an object")
        layout = None

    if observation_tokens is not None:
        for token in observation_tokens:
            if token not in ALL_TOKENS:
                add("bad_operand_token", "unknown observation token %r" % (token,))
            elif token in (PAD, EOS):
                add("eos_error", "special token %r must not appear in the observation" % (token,))

    x_tokens = None
    y_tokens = None
    layout_parsed = False
    if task_ok and observation_tokens is not None:
        try:
            x_tokens, y_tokens = parse_observation(task, observation_tokens)
            layout_parsed = True
        except ObservationError as error:
            add(error.reason, error.detail)

    len_x = len(x_tokens) if x_tokens is not None else None
    len_y = len(y_tokens) if y_tokens is not None else None

    if layout_parsed and layout is not None and len_x is not None:
        expected = expected_layout(task, len_x, len_y or 0)
        if task in ("COPY", "REPEAT"):
            for key in ("x_start", "x_len"):
                observed = layout.get(key)
                if not strict_equal(observed, expected[key]):
                    add(
                        "layout_mismatch",
                        "layout.%s expected %r got %r" % (key, expected[key], observed),
                    )
            for key in ("y_start", "y_len"):
                observed = layout.get(key)
                if observed is not None:
                    add(
                        "layout_mismatch",
                        "layout.%s must be null or absent for one-operand tasks" % (key,),
                    )
        else:
            for key in ("x_start", "x_len", "y_start", "y_len"):
                observed = layout.get(key)
                if not strict_equal(observed, expected[key]):
                    add(
                        "layout_mismatch",
                        "layout.%s expected %r got %r" % (key, expected[key], observed),
                    )

    # ---- operand domain, kind and caps --------------------------------
    operand_valid = False
    x_kind = None
    y_kind = None
    x_structure = None
    y_structure = None
    x_content_class = None
    y_content_class = None
    relation = None
    band_x = None
    band_y = None

    if layout_parsed:
        if not x_tokens:
            add("bad_operand_token", "X operand is empty")
        if task_uses_y(task) and not y_tokens:
            add("bad_operand_token", "Y operand is empty")

        x_valid = bool(x_tokens)
        y_valid = bool(y_tokens) if task_uses_y(task) else True

        # token domain + caps for each operand
        for operand_name, operand_tokens, operand_required in (
            ("X", x_tokens, True),
            ("Y", y_tokens, task_uses_y(task)),
        ):
            if not operand_required:
                continue
            if not operand_tokens:
                continue
            if len(operand_tokens) > CAPS["max_operand_tokens"]:
                add(
                    "operand_cap_violation",
                    "%s operand has %d tokens (cap %d)"
                    % (operand_name, len(operand_tokens), CAPS["max_operand_tokens"]),
                )
            if task == "AX1":
                if parse_formula(operand_tokens) is None:
                    add(
                        "malformed_ax1_formula",
                        "%s is not a well-formed AX1 prefix formula" % (operand_name,),
                    )
                else:
                    metrics = parse_formula(operand_tokens)
                    if (
                        metrics["nodeCount"] > CAPS["max_formula_token_length"]
                        or _formula_atom_count(operand_tokens) > CAPS["max_formula_atoms"]
                    ):
                        add(
                            "operand_cap_violation",
                            "%s formula has %d atoms / %d tokens (caps %d atoms / %d tokens)"
                            % (
                                operand_name,
                                _formula_atom_count(operand_tokens),
                                len(operand_tokens),
                                CAPS["max_formula_atoms"],
                                CAPS["max_formula_token_length"],
                            ),
                        )
            else:
                for token in operand_tokens:
                    if token not in ALPHABET and token != I_TOKEN:
                        add(
                            "bad_operand_token",
                            "%s operand contains token %r (allowed: content a-j or I)"
                            % (operand_name, token),
                        )

        x_domain_ok = bool(x_tokens) and all(
            token in ALPHABET or token == I_TOKEN for token in x_tokens
        )
        y_domain_ok = (
            (not task_uses_y(task))
            or (
                bool(y_tokens)
                and all(token in ALPHABET or token == I_TOKEN for token in y_tokens)
            )
        )

        if task == "AX1":
            x_formula_ok = bool(x_tokens) and parse_formula(x_tokens) is not None
            y_formula_ok = parse_formula(y_tokens) is not None if task_uses_y(task) else True
            caps_ok = True
            if x_formula_ok:
                x_atoms = _formula_atom_count(x_tokens)
                caps_ok = (
                    caps_ok
                    and len(x_tokens) <= CAPS["max_formula_token_length"]
                    and x_atoms <= CAPS["max_formula_atoms"]
                )
            if task_uses_y(task) and y_formula_ok:
                y_atoms = _formula_atom_count(y_tokens)
                caps_ok = (
                    caps_ok
                    and len(y_tokens) <= CAPS["max_formula_token_length"]
                    and y_atoms <= CAPS["max_formula_atoms"]
                )
            operand_valid = (
                x_formula_ok
                and y_formula_ok
                and caps_ok
                and len(x_tokens) <= CAPS["max_operand_tokens"]
                and (len(y_tokens) <= CAPS["max_operand_tokens"] if task_uses_y(task) else True)
            )
        else:
            operand_valid = (
                x_domain_ok
                and y_domain_ok
                and len(x_tokens) <= CAPS["max_operand_tokens"]
                and (len(y_tokens) <= CAPS["max_operand_tokens"] if task_uses_y(task) else True)
            )

        if operand_valid:
            x_kind = operand_kind(task, x_tokens)
            y_kind = operand_kind(task, y_tokens) if task_uses_y(task) else None
            band_x = band_of_length(len(x_tokens))
            band_y = band_of_length(len(y_tokens)) if task_uses_y(task) else None
            x_content_class = content_class(task, x_kind, x_tokens)
            y_content_class = content_class(task, y_kind, y_tokens) if task_uses_y(task) else None
            if x_kind == "formula":
                x_structure = structure_family(x_tokens)
            if task_uses_y(task) and y_kind == "formula":
                y_structure = structure_family(y_tokens)
            if task == "CONCAT":
                relation = relation_class(x_tokens, y_tokens)

    # ---- teacher / EOS rules -------------------------------------------
    teacher_tokens = teacher.get("tokens")
    teacher_ok = _is_token_list(teacher_tokens)
    if not teacher_ok:
        add("missing_field", "teacher.tokens must be a list of strings")
    if teacher.get("eos") is not True:
        add("eos_error", "teacher.eos must be true")
    if teacher_ok:
        if any(token == PAD for token in teacher_tokens):
            add("eos_error", "<pad> must not appear in the target")
        eos_positions = [index for index, token in enumerate(teacher_tokens) if token == EOS]
        if len(eos_positions) != 1:
            add(
                "eos_error",
                "target must contain exactly one <eos>, found %d" % (len(eos_positions),),
            )
        elif eos_positions[0] != len(teacher_tokens) - 1:
            add("eos_error", "<eos> must be the final target token")

    # ---- expected target ------------------------------------------------
    if layout_parsed and task_ok and x_tokens is not None:
        expected_target = build_target(task, x_tokens, y_tokens or [])
        if teacher_ok and teacher_tokens != expected_target:
            add("target_mismatch", _describe_sequence_mismatch(expected_target, teacher_tokens))

    # ---- recomputable features / cell / exposures / row_key -------------
    if (
        layout_parsed
        and task_ok
        and operand_valid
        and x_kind is not None
        and teacher_ok
    ):
        expected_features = {
            "len_x": len_x,
            "len_y": len_y or 0,
            "len_out": len(teacher_tokens) - 1,
            "band_x": band_x,
            "band_y": band_y,
            "x_kind": x_kind,
            "y_kind": y_kind,
            "x_structure": x_structure,
            "y_structure": y_structure,
            "content_class_x": x_content_class,
            "content_class_y": y_content_class,
            "structure_class": structure_class(task, x_tokens, y_tokens or []),
            "relation_class": relation if task == "CONCAT" else None,
            "template": TEMPLATES[task],
        }
        for key in FEATURE_KEYS:
            if key in ("exposures", "row_key"):
                continue
            observed = features.get(key)
            if not strict_equal(observed, expected_features[key]):
                add(
                    "feature_mismatch",
                    "features.%s expected %r got %r"
                    % (key, expected_features[key], observed),
                )

        expected_exposures = exposure_tags(
            task,
            TEMPLATES[task],
            x_tokens,
            y_tokens or [],
            x_kind,
            y_kind,
            x_structure,
            y_structure,
        )
        observed_exposures = features.get("exposures")
        if not isinstance(observed_exposures, list) or not all(
            isinstance(tag, str) for tag in observed_exposures
        ):
            add("exposure_mismatch", "features.exposures must be a list of strings")
        elif set(observed_exposures) != set(expected_exposures):
            add(
                "exposure_mismatch",
                "exposures set mismatch: missing=%r extra=%r"
                % (
                    sorted(set(expected_exposures) - set(observed_exposures)),
                    sorted(set(observed_exposures) - set(expected_exposures)),
                ),
            )

        observed_row_key = features.get("row_key")
        expected_row_key = row_key_of(task, observation_tokens, teacher_tokens)
        if not (_is_str(observed_row_key) and observed_row_key == expected_row_key):
            add("row_key_mismatch", "features.row_key mismatch")

        # cell
        if task == "CONCAT":
            if relation == "mixed_overlap":
                add(
                    "cell_mismatch",
                    "CONCAT relation mixed_overlap is not a valid DG-2 cell",
                )
            else:
                expected_cell = compute_cell(task, band_x, relation, None)
                observed_cell = record.get("cell")
                if not (_is_str(observed_cell) and observed_cell == expected_cell):
                    add(
                        "cell_mismatch",
                        "cell expected %r got %r" % (expected_cell, observed_cell),
                    )
        elif task == "AX1":
            expected_cell = compute_cell(task, band_x, None, x_structure)
            observed_cell = record.get("cell")
            if not (_is_str(observed_cell) and observed_cell == expected_cell):
                add(
                    "cell_mismatch",
                    "cell expected %r got %r" % (expected_cell, observed_cell),
                )
        else:
            expected_cell = compute_cell(task, band_x, None, None)
            observed_cell = record.get("cell")
            if not (_is_str(observed_cell) and observed_cell == expected_cell):
                add(
                    "cell_mismatch",
                    "cell expected %r got %r" % (expected_cell, observed_cell),
                )

    # ---- content ids -----------------------------------------------------
    if layout_parsed and task_ok and operand_valid and x_kind is not None:
        content_ids = provenance.get("content_ids")
        if not isinstance(content_ids, dict):
            add("missing_field", "provenance.content_ids must be an object")
        else:
            expected_content_ids = {"x": content_id_of(x_kind, x_tokens)}
            if task_uses_y(task) and y_kind is not None:
                expected_content_ids["y"] = content_id_of(y_kind, y_tokens)
            for operand_name, expected_id in expected_content_ids.items():
                observed_id = content_ids.get(operand_name)
                if observed_id is None:
                    add(
                        "missing_field",
                        "provenance.content_ids.%s is missing" % (operand_name,),
                    )
                elif not _is_str(observed_id) or observed_id != expected_id:
                    add(
                        "content_id_mismatch",
                        "provenance.content_ids.%s expected %r got %r"
                        % (operand_name, expected_id, observed_id),
                    )

    # ---- hashes ----------------------------------------------------------
    hash_expected = {}
    if observation_tokens is not None:
        hash_expected["input_sha256"] = sha256_hex(join_tokens(observation_tokens))
    if teacher_ok:
        hash_expected["target_sha256"] = sha256_hex(join_tokens(teacher_tokens))
    try:
        row_core = {key: value for key, value in record.items() if key != "hashes"}
        hash_expected["row_sha256"] = sha256_hex(canonical_json(row_core))
    except (TypeError, ValueError):
        add("parse_error", "row contains a value that cannot be canonicalized for hashing")
    for name, expected_hash in hash_expected.items():
        observed_hash = hashes.get(name)
        if not _is_str(observed_hash) or observed_hash != expected_hash:
            add("hash_mismatch", "hashes.%s mismatch" % (name,))

    # ---- stats info (never used for the row verdict) ---------------------
    if layout_parsed and task_ok and x_tokens is not None:
        result["info"] = {
            "task": task,
            "split": record.get("split") if _is_str(record.get("split")) else None,
            "cell": record.get("cell") if _is_str(record.get("cell")) else None,
            "template": TEMPLATES[task],
            "len_x": len_x,
            "len_y": len_y or 0,
            "band_x": band_x,
            "band_y": band_y,
            "x_kind": x_kind,
            "y_kind": y_kind,
            "x_structure": x_structure,
            "y_structure": y_structure,
            "relation": relation if task == "CONCAT" else None,
            "x_has_I": bool(x_tokens) and I_TOKEN in x_tokens,
            "y_has_I": bool(y_tokens) and y_tokens is not None and I_TOKEN in y_tokens,
            "x_content_id": content_id_of(x_kind, x_tokens) if x_kind is not None else None,
        }

    return result


def _formula_atom_count(tokens):
    atoms = 0
    for token in tokens:
        if token in ALPHABET:
            atoms += 1
    return atoms


# ---------------------------------------------------------------------------
# Input loading / report / stats
# ---------------------------------------------------------------------------


def _read_rows(input_path):
    path = Path(input_path)
    try:
        raw = path.read_bytes()
    except OSError as error:
        raise VerifierError("cannot read input file %r: %s" % (input_path, error))

    payload = raw
    looks_gzip = raw[:2] == b"\x1f\x8b" or input_path.lower().endswith(".gz")
    if looks_gzip:
        try:
            payload = gzip.decompress(raw)
        except OSError as error:
            raise VerifierError("cannot decompress gzip input %r: %s" % (input_path, error))
    try:
        text = payload.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise VerifierError("input is not valid UTF-8: %s" % (error,))

    entries = []
    for line_number, line in enumerate(text.splitlines(), start=1):
        if line.strip() == "":
            continue
        record_index = len(entries)
        try:
            record = json.loads(line)
        except json.JSONDecodeError as error:
            entries.append(
                {
                    "record_index": record_index,
                    "id": None,
                    "reasons": ["parse_error"],
                    "details": {
                        "parse_error": "invalid JSON on line %d: %s"
                        % (line_number, error.msg)
                    },
                    "info": None,
                }
            )
            continue
        try:
            verification = verify_record(record)
        except Exception as error:  # one bad row must never kill the run
            verification = {
                "reasons": ["parse_error"],
                "details": {"parse_error": "unexpected verifier exception %s" % (type(error).__name__,)},
                "info": None,
            }
        row_id = record.get("id") if isinstance(record, dict) else None
        if not _is_str(row_id) or not row_id.strip():
            row_id = None
        entries.append(
            {
                "record_index": record_index,
                "id": row_id,
                "reasons": _sorted_reasons(verification["reasons"]),
                "details": verification["details"],
                "info": verification.get("info"),
            }
        )
    return raw, len(entries), entries


def _build_report(input_path, raw, checked, entries, max_failures):
    passed_entries = [entry for entry in entries if not entry["reasons"]]
    failed_entries = [entry for entry in entries if entry["reasons"]]

    failures_by_reason = {}
    for reason in REASON_ORDER:
        count = sum(1 for entry in entries if reason in entry["reasons"])
        if count:
            failures_by_reason[reason] = count

    samples = []
    for entry in failed_entries[: max(max_failures, 0)]:
        detail = "; ".join(
            "%s: %s" % (reason, entry["details"].get(reason, ""))
            for reason in entry["reasons"]
        )
        if len(detail) > 500:
            detail = detail[:500] + "..."
        sample = {"id": entry["id"], "reasons": entry["reasons"]}
        if detail:
            sample["detail"] = detail
        samples.append(sample)

    passed_ids = [entry["id"] for entry in passed_entries if entry["id"] is not None]
    passed_ids_sha256 = sha256_hex("".join(row_id + "\n" for row_id in passed_ids))
    rows_in_file = checked
    status = "pass" if (not failed_entries and checked == rows_in_file) else "fail"
    return {
        "protocol": PROTOCOL_ID,
        "verifier": {
            "implementation": VERIFIER_IMPLEMENTATION,
            "version": VERIFIER_VERSION,
            "spec": list(SPEC_DOCUMENTS),
        },
        "input_file": input_path,
        "input_sha256": hashlib.sha256(raw).hexdigest(),
        "checked": checked,
        "passed": len(passed_entries),
        "failed": len(failed_entries),
        "failures_by_reason": failures_by_reason,
        "failure_samples": samples,
        "passed_ids": passed_ids,
        "passed_ids_sha256": passed_ids_sha256,
        "warnings": [],
        "status": status,
    }, entries


def _increment(mapping, key):
    mapping[key] = mapping.get(key, 0) + 1


def build_stats(input_path, checked, entries):
    """Derived observations only; never used for row verdicts."""
    task_counts = {}
    split_counts = {}
    template_counts = {}
    cell_counts = {}
    kind_counts = {"x": {}, "y": {}}
    i_operand_rows = {"COPY": 0, "REPEAT": 0, "CONCAT": 0, "AX1": 0}
    ax1_structure_matrix = {
        family: {} for family in ("atom", "single", "left", "right", "balanced", "mixed")
    }
    relation_counts = {}
    band_matrix = {"x": {}, "y": {}}
    x_content_ids = {}

    infos = 0
    for entry in entries:
        record = None
        info = entry.get("info")
        if info is None:
            continue
        infos += 1
        task = info["task"]
        _increment(task_counts, task)
        _increment(template_counts, info["template"])
        if info.get("split") is not None:
            _increment(split_counts, info["split"])
        if info.get("cell") is not None:
            _increment(cell_counts, info["cell"])
        if info.get("x_kind") is not None:
            _increment(kind_counts["x"], info["x_kind"])
        if info.get("y_kind") is not None:
            _increment(kind_counts["y"], info["y_kind"])
        if info.get("x_kind") is not None:
            if task in i_operand_rows and (info.get("x_has_I") or info.get("y_has_I")):
                i_operand_rows[task] += 1
        if task == "AX1" and info.get("x_structure") is not None:
            family = info["x_structure"]
            band = info.get("band_x")
            if band is not None:
                ax1_structure_matrix.setdefault(family, {})
                _increment(ax1_structure_matrix[family], band)
        if info.get("relation") is not None:
            _increment(relation_counts, info["relation"])
        if info.get("band_x") is not None:
            band_matrix["x"].setdefault(task, {})
            _increment(band_matrix["x"][task], info["band_x"])
        if info.get("band_y") is not None:
            band_matrix["y"].setdefault(task, {})
            _increment(band_matrix["y"][task], info["band_y"])
        content_id = info.get("x_content_id")
        if content_id is not None:
            x_content_ids[content_id] = x_content_ids.get(content_id, 0) + 1

    distinct = len(x_content_ids)
    rows_with_ids = sum(x_content_ids.values())
    reuse_ratio = round(rows_with_ids / distinct, 4) if distinct else 0.0
    max_reuse = max(x_content_ids.values()) if x_content_ids else 0
    reused_top = [
        {"content_id": content_id, "rows": rows}
        for content_id, rows in sorted(x_content_ids.items(), key=lambda item: (-item[1], item[0]))[:20]
    ]

    def _sorted_nested(mapping):
        return {
            key: {inner: mapping[key][inner] for inner in sorted(mapping[key])}
            for key in sorted(mapping)
        }

    return {
        "protocol": PROTOCOL_ID,
        "input_file": input_path,
        "rows": checked,
        "rows_with_recomputed_operands": infos,
        "task_counts": {key: task_counts[key] for key in sorted(task_counts)},
        "split_counts": {key: split_counts[key] for key in sorted(split_counts)},
        "template_counts": {key: template_counts[key] for key in sorted(template_counts)},
        "cell_counts": {key: cell_counts[key] for key in sorted(cell_counts)},
        "kind_counts": {
            "x": {key: kind_counts["x"][key] for key in sorted(kind_counts["x"])},
            "y": {key: kind_counts["y"][key] for key in sorted(kind_counts["y"])},
        },
        "i_operand_rows": i_operand_rows,
        "ax1_structure_matrix": _sorted_nested(ax1_structure_matrix),
        "relation_counts": {key: relation_counts[key] for key in sorted(relation_counts)},
        "band_matrix": _sorted_nested(band_matrix),
        "distinct_x_content_ids": distinct,
        "x_content_id_rows": rows_with_ids,
        "x_content_id_reuse_ratio": reuse_ratio,
        "x_content_id_max_reuse": max_reuse,
        "x_content_id_top_reused": reused_top,
        "warnings": [],
    }


def _write_json(path, value, what):
    payload = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    try:
        parent = os.path.dirname(os.path.abspath(path))
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(payload)
    except OSError as error:
        raise VerifierError("cannot write %s %r: %s" % (what, path, error))


def verify_file(input_path, max_failures):
    raw, checked, entries = _read_rows(input_path)
    report, entries = _build_report(input_path, raw, checked, entries, max_failures)
    return report, entries


def main(argv=None):
    parser = argparse.ArgumentParser(
        prog="verify_pool_v2.py",
        description="Independent verifier for E019-DG-2 candidate rows.",
    )
    parser.add_argument("--input", required=True, help="input JSONL or JSONL.GZ row file")
    parser.add_argument("--report", required=True, help="output verification report JSON")
    parser.add_argument(
        "--max-failures",
        type=int,
        default=200,
        dest="max_failures",
        help="maximum number of failure samples in the report (default 200)",
    )
    parser.add_argument("--stats", default=None, help="optional derived-observation stats JSON")
    args = parser.parse_args(argv)
    if args.max_failures < 0:
        parser.error("--max-failures must be >= 0")

    input_abs = os.path.abspath(args.input)
    report_abs = os.path.abspath(args.report)
    if input_abs == report_abs:
        print("verify_pool_v2: error: --report must not be the same path as --input", file=sys.stderr)
        return 2
    if args.stats is not None and os.path.abspath(args.stats) == input_abs:
        print("verify_pool_v2: error: --stats must not be the same path as --input", file=sys.stderr)
        return 2

    try:
        report, entries = verify_file(args.input, args.max_failures)
        _write_json(args.report, report, "report")
        if args.stats is not None:
            stats = build_stats(args.input, report["checked"], entries)
            _write_json(args.stats, stats, "stats")
    except VerifierError as error:
        print("verify_pool_v2: error: %s" % (error,), file=sys.stderr)
        return 2

    print(
        "verify_pool_v2: checked=%d passed=%d failed=%d status=%s"
        % (report["checked"], report["passed"], report["failed"], report["status"])
    )
    return 0 if report["status"] == "pass" else 2


if __name__ == "__main__":
    sys.exit(main())
