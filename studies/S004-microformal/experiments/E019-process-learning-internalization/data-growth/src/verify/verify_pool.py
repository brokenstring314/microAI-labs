#!/usr/bin/env python3
"""Independent verifier for E019-DG-1 candidate / pool rows.

Written from PROTOCOL.md and SCHEMA.md semantics (Python, separate implementation
from the JavaScript generator). It never repairs or rewrites a row: it only
reports pass/fail and writes a verification report.

Usage:
    py -3 src/verify/verify_pool.py --input <rows.jsonl> --output <report.json>
        [--max-failures-samples N]

Exit codes:
    0  report written (regardless of row verdicts)
    2  CLI / input / output error (no report written)

Python 3.13 standard library only; deterministic output (no clock, no randomness).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

VERIFIER_IMPLEMENTATION = "python"
VERIFIER_VERSION = "verify-1.0.0"
PROTOCOL_ID = "E019-DG-1"

EOS = "<eos>"
PAD = "<pad>"
SEP = "SEP"
I_TOKEN = "I"
X_TOKEN = "x"
Y_TOKEN = "y"

TASKS = ("COPY", "REPEAT", "CONCAT", "AX1")
ALPHABET = tuple("abcdefghij")
TEMPLATE_TOKENS = (I_TOKEN, X_TOKEN, I_TOKEN, Y_TOKEN, X_TOKEN)
SPLIT_TAGS = ("train", "dev", "diag")

CAPS = {
    "max_operand_tokens": 24,
    "max_formula_nodes": 23,  # total nodes == token length == 2*atoms-1; 12 atoms => 23 nodes
    "max_observation_tokens_ax1": 58,
    "max_observation_tokens_single": 27,
    "max_target_tokens": {"COPY": 25, "REPEAT": 49, "CONCAT": 73, "AX1": 75},
}

LENGTH_BANDS = (
    ("S", 1, 5),
    ("M", 6, 10),
    ("L", 11, 16),
    ("XL", 17, 24),
)

# Canonical separators (mirror src/util.mjs TOKEN_SEP / RECORD_SEP).
TOKEN_SEP = "\u001f"
RECORD_SEP = "\u001e"

REQUIRED_ROW_FIELDS = (
    "id",
    "protocol",
    "task",
    "split",
    "split_group",
    "round",
    "strategy_id",
    "cell",
    "observation",
    "teacher",
    "features",
    "provenance",
    "hashes",
)

# Verification report reason vocabulary (fixed order => deterministic report).
REASON_ORDER = (
    "malformed_record",
    "protocol_mismatch",
    "task_mismatch",
    "metadata_mismatch",
    "malformed_layout",
    "unknown_token",
    "reserved_token_misuse",
    "empty_operand",
    "operand_cap",
    "malformed_formula",
    "formula_cap",
    "target_cap",
    "eos_violation",
    "target_mismatch",
    "feature_mismatch",
    "hash_mismatch",
    "duplicate_id",
    "internal_error",
)
REASON_INDEX = {reason: i for i, reason in enumerate(REASON_ORDER)}

ALL_TOKENS = frozenset(TASKS) | frozenset(
    (SEP, X_TOKEN, Y_TOKEN, I_TOKEN, PAD, EOS)
) | frozenset(ALPHABET)
# Tokens that are part of the protocol vocabulary but must not occur inside an
# operand (sequence operands are content tokens only).
RESERVED_OPERAND_TOKENS = frozenset(
    (EOS, PAD, SEP, X_TOKEN, Y_TOKEN, I_TOKEN, "COPY", "REPEAT", "CONCAT", "AX1")
)
MISPLACED_IN_OBSERVATION = frozenset((PAD, EOS))


class VerifierError(Exception):
    """Raised for a CLI/input/output error (exit code 2)."""


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _is_str(value):
    return isinstance(value, str)


def _is_token_list(value):
    return isinstance(value, list) and all(isinstance(tok, str) for tok in value)


def sha256_hex(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def join_tokens(tokens):
    return TOKEN_SEP.join(tokens)


def canonical_json(value):
    """Compact canonical JSON identical to src/util.mjs canonicalJson().

    Only JSON types produced by a JSON parse are accepted; floats are rejected
    because JavaScript number formatting is not trivially reproducible here and
    the schema contains no float-valued fields.
    """
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        raise ValueError("canonical_json: float values are not supported")
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(canonical_json(item) for item in value) + "]"
    if isinstance(value, dict):
        keys = sorted(value.keys())
        for key in keys:
            if not isinstance(key, str):
                raise TypeError("canonical_json: object keys must be strings")
        return (
            "{"
            + ",".join(
                json.dumps(key, ensure_ascii=False) + ":" + canonical_json(value[key])
                for key in keys
            )
            + "}"
        )
    raise TypeError("canonical_json: unsupported value type %r" % type(value).__name__)


def band_of_length(length):
    for name, low, high in LENGTH_BANDS:
        if low <= length <= high:
            return name
    return None


def observation_layout(task, len_x, len_y):
    """Layout of a canonical observation, per PROTOCOL.md section 3."""
    if task in ("COPY", "REPEAT"):
        return {"x_start": 3, "x_len": len_x, "y_start": None, "y_len": None}
    if task == "CONCAT":
        return {
            "x_start": 3,
            "x_len": len_x,
            "y_start": 3 + len_x + 2,
            "y_len": len_y,
        }
    if task == "AX1":
        return {
            "x_start": 8,
            "x_len": len_x,
            "y_start": 8 + len_x + 2,
            "y_len": len_y,
        }
    raise ValueError("unknown task %r" % (task,))


def build_target(task, x_tokens, y_tokens):
    """Expected teacher target token sequence (PROTOCOL.md section 4)."""
    if task == "COPY":
        return list(x_tokens) + [EOS]
    if task == "REPEAT":
        return list(x_tokens) + list(x_tokens) + [EOS]
    if task == "CONCAT":
        return list(x_tokens) + list(y_tokens) + list(x_tokens) + [EOS]
    if task == "AX1":
        return [I_TOKEN] + list(x_tokens) + [I_TOKEN] + list(y_tokens) + list(x_tokens) + [EOS]
    raise ValueError("unknown task %r" % (task,))


# ---------------------------------------------------------------------------
# Formula parsing / classification (PROTOCOL.md section 4: F ::= atom | I F F)
# ---------------------------------------------------------------------------


def parse_formula(tokens):
    """Iterative prefix-formula parser (root may be an atom). Returns metrics or None."""
    stack = []  # open I-nodes waiting for their two children
    pos = 0
    node = None
    while True:
        if node is None:
            if pos >= len(tokens):
                return None
            tok = tokens[pos]
            pos += 1
            if tok in ALPHABET:
                node = (1, 1)
            elif tok == I_TOKEN:
                stack.append({"left": None})
                continue
            else:
                return None
        # absorb the completed node into open frames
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
    """Parse a validated prefix formula into node counts, depth and class flags.

    SCHEMA.md section 1.2, formula content class:
      - chain_right: every I node has an atom as left child and its right child
        is an atom or a chain_right subtree (test before chain_left);
      - chain_left: every I node has an atom as right child and its left child
        is an atom or a chain_left subtree;
      - balanced: every I node has |nodeCount(left) - nodeCount(right)| <= 1;
      - atom when nodeCount == 1.
    The flags are computed bottom-up so they quantify over all I nodes.
    """
    pos = [0]

    def parse_node():
        tok = tokens[pos[0]]
        pos[0] += 1
        if tok in ALPHABET:
            return {
                "nodes": 1,
                "depth": 1,
                "atom": True,
                "chain_right": True,
                "chain_left": True,
                "balanced": True,
            }
        left = parse_node()
        right = parse_node()
        nodes = 1 + left["nodes"] + right["nodes"]
        depth = 1 + max(left["depth"], right["depth"])
        chain_right = left["atom"] and right["chain_right"]
        chain_left = right["atom"] and left["chain_left"]
        balanced = (
            left["balanced"]
            and right["balanced"]
            and abs(left["nodes"] - right["nodes"]) <= 1
        )
        return {
            "nodes": nodes,
            "depth": depth,
            "atom": False,
            "chain_right": chain_right,
            "chain_left": chain_left,
            "balanced": balanced,
        }

    return parse_node()


def formula_class(tokens):
    info = _formula_info(tokens)
    if info["nodes"] == 1:
        return "atom"
    if info["chain_right"]:
        return "chain_right"
    if info["chain_left"]:
        return "chain_left"
    if info["balanced"]:
        return "balanced"
    return "mixed"


def formula_metrics(tokens):
    metrics = parse_formula(tokens)
    if metrics is None:
        raise ValueError("malformed formula")
    return {
        "nodeCount": metrics["nodeCount"],
        "depth": metrics["depth"],
        "class": formula_class(tokens),
        "tokenLength": len(tokens),
    }


# ---------------------------------------------------------------------------
# Content classes / relations / structure / exposures (SCHEMA.md 1.1)
# ---------------------------------------------------------------------------


def sequence_class(tokens):
    """Return {'class': ..., 'period': ...} (mirrors src/protocol.mjs)."""
    length = len(tokens)
    if length == 1:
        return {"class": "uniform", "period": 1}
    if all(tok == tokens[0] for tok in tokens):
        return {"class": "uniform", "period": 1}
    period = None
    for candidate in range(2, length // 2 + 1):
        if all(tokens[i] == tokens[i - candidate] for i in range(candidate, length)):
            period = candidate
            break
    if period is not None:
        return {"class": "periodic", "period": period}
    counts = {}
    for tok in tokens:
        counts[tok] = counts.get(tok, 0) + 1
    has_repeat = any(count >= 2 for count in counts.values())
    return {"class": "repeated" if has_repeat else "primitive", "period": None}


def content_class_of(task, tokens):
    if task == "AX1":
        return formula_class(tokens)
    return sequence_class(tokens)["class"]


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


def structure_class(task, x_tokens, y_tokens):
    if task in ("COPY", "REPEAT"):
        return "-"
    x_shape = "x_compound" if len(x_tokens) >= 2 else "x_atomic"
    y_shape = "y_compound" if len(y_tokens) >= 2 else "y_atomic"
    return x_shape + "|" + y_shape


def exposure_tags(task, x_tokens, y_tokens):
    """Recompute the exposure tag list (order matches src/protocol.mjs)."""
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
    if task in ("CONCAT", "AX1"):
        tags.append("y.length_band:" + band_of_length(len(y_tokens)))
    tags.append("content.x:" + content_class_of(task, x_tokens))
    if task in ("CONCAT", "AX1"):
        tags.append("content.y:" + content_class_of(task, y_tokens))
    if task == "AX1":
        tags.append(
            "structure.x_compound" if len(x_tokens) > 1 else "structure.x_atomic"
        )
        tags.append(
            "structure.y_compound" if len(y_tokens) > 1 else "structure.y_atomic"
        )
    return tags


def compute_features(task, x_tokens, y_tokens):
    len_x = len(x_tokens)
    len_y = len(y_tokens) if task in ("CONCAT", "AX1") else 0
    target = build_target(task, x_tokens, y_tokens)
    x_content = content_class_of(task, x_tokens)
    y_content = content_class_of(task, y_tokens) if task in ("CONCAT", "AX1") else None
    return {
        "len_x": len_x,
        "len_y": len_y,
        "len_out": len(target) - 1,
        "band_x": band_of_length(len_x),
        "band_y": band_of_length(len_y) if task in ("CONCAT", "AX1") else None,
        "content_class_x": x_content,
        "content_class_y": y_content,
        "structure_class": structure_class(task, x_tokens, y_tokens),
        "relation_class": relation_class(x_tokens, y_tokens)
        if task == "CONCAT"
        else None,
        "exposures": exposure_tags(task, x_tokens, y_tokens),
    }


def compute_cell(task, x_tokens, y_tokens):
    """SCHEMA.md 1.2 cell derivation (also fixes the v1 cell-grid convention)."""
    band = band_of_length(len(x_tokens))
    if task in ("COPY", "REPEAT"):
        return task + "/" + band
    if task == "CONCAT":
        return task + "/" + band + "/" + relation_class(x_tokens, y_tokens)
    shape = ("a" if len(x_tokens) == 1 else "c") + "-" + (
        "a" if len(y_tokens) == 1 else "c"
    )
    return task + "/" + band + "/" + shape


def row_key_of(task, observation_tokens, target_tokens):
    """SCHEMA.md 1.3 / 7 and src/util.mjs rowKey(): U+001E between parts."""
    return (
        task
        + RECORD_SEP
        + join_tokens(observation_tokens)
        + RECORD_SEP
        + join_tokens(target_tokens)
    )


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
# Row verification
# ---------------------------------------------------------------------------


def _sorted_reasons(reasons):
    return sorted(reasons, key=lambda reason: REASON_INDEX.get(reason, len(REASON_INDEX)))


def _describe_mismatch(expected, observed, limit=6):
    if isinstance(expected, list) and isinstance(observed, list):
        if len(expected) != len(observed):
            return "length %d != %d" % (len(observed), len(expected))
        for index in range(min(len(expected), len(observed))):
            if expected[index] != observed[index]:
                return "token %d expected %r got %r" % (
                    index,
                    expected[index],
                    observed[index],
                )
        return "token sequences differ"
    return "expected %r got %r" % (expected, observed)


def _parse_observation(task, tokens):
    """Derive X/Y operands from canonical observation token positions.

    Raises ObservationError(reason, detail) when the observation is not a
    canonical layout. Empty operands raise 'empty_operand'.
    """
    if task in ("COPY", "REPEAT"):
        if len(tokens) < 3:
            raise ObservationError("malformed_layout", "truncated observation")
        if tokens[0] != task:
            raise ObservationError(
                "malformed_layout", "observation token 0 %r != task marker %r" % (tokens[0], task)
            )
        if tokens[1] != SEP or tokens[2] != X_TOKEN:
            raise ObservationError(
                "malformed_layout", "expected [task, SEP, x, <X>] layout"
            )
        x_tokens = tokens[3:]
        if not x_tokens:
            raise ObservationError("empty_operand", "X operand is empty")
        return x_tokens, None

    if task == "CONCAT":
        if len(tokens) >= 4 and tokens[0] != task:
            raise ObservationError(
                "malformed_layout", "observation token 0 %r != task marker %r" % (tokens[0], task)
            )
        if len(tokens) < 4 or tokens[1] != SEP or tokens[2] != X_TOKEN:
            raise ObservationError(
                "malformed_layout", "expected [CONCAT, SEP, x, <X>, SEP, y, <Y>]"
            )
        sep_after_x = None
        for index in range(3, len(tokens)):
            if tokens[index] == SEP:
                sep_after_x = index
                break
        if sep_after_x is None:
            raise ObservationError("malformed_layout", "missing SEP before Y")
        if (
            sep_after_x + 1 >= len(tokens)
            or tokens[sep_after_x + 1] != Y_TOKEN
        ):
            raise ObservationError("malformed_layout", "missing leading 'y' for Y")
        x_tokens = tokens[3:sep_after_x]
        y_tokens = tokens[sep_after_x + 2 :]
        if not x_tokens:
            raise ObservationError("empty_operand", "X operand is empty")
        if not y_tokens:
            raise ObservationError("empty_operand", "Y operand is empty")
        return x_tokens, y_tokens

    if task == "AX1":
        if len(tokens) >= 1 and tokens[0] != task:
            raise ObservationError(
                "malformed_layout", "observation token 0 %r != task marker %r" % (tokens[0], task)
            )
        if (
            len(tokens) < 8
            or tuple(tokens[1:6]) != TEMPLATE_TOKENS
            or tokens[6] != SEP
            or tokens[7] != X_TOKEN
        ):
            raise ObservationError(
                "malformed_layout",
                "expected [AX1, I, x, I, y, x, SEP, x, <X>, SEP, y, <Y>]",
            )
        sep_after_x = None
        for index in range(8, len(tokens)):
            if tokens[index] == SEP:
                sep_after_x = index
                break
        if sep_after_x is None:
            raise ObservationError("malformed_layout", "missing SEP before Y")
        if (
            sep_after_x + 1 >= len(tokens)
            or tokens[sep_after_x + 1] != Y_TOKEN
        ):
            raise ObservationError("malformed_layout", "missing leading 'y' for Y")
        x_tokens = tokens[8:sep_after_x]
        y_tokens = tokens[sep_after_x + 2 :]
        if not x_tokens:
            raise ObservationError("empty_operand", "X operand is empty")
        if not y_tokens:
            raise ObservationError("empty_operand", "Y operand is empty")
        return x_tokens, y_tokens

    raise ObservationError("malformed_layout", "unknown task")


class ObservationError(Exception):
    def __init__(self, reason, detail):
        super().__init__(detail)
        self.reason = reason
        self.detail = detail


def _operand_token_domain(task, tokens, add):
    """Report reserved/unknown tokens inside an operand (does not reject tokens)."""
    if task in ("COPY", "REPEAT", "CONCAT"):
        for tok in tokens:
            if tok in ALPHABET:
                continue
            if tok in RESERVED_OPERAND_TOKENS:
                add("reserved_token_misuse", "reserved token %r inside sequence operand" % (tok,))
            else:
                add("unknown_token", "unknown token %r inside sequence operand" % (tok,))
    else:  # AX1 formula
        for tok in tokens:
            if tok in ALPHABET or tok == I_TOKEN:
                continue
            if tok in RESERVED_OPERAND_TOKENS:
                add("reserved_token_misuse", "reserved token %r inside AX1 formula" % (tok,))
            else:
                add("unknown_token", "unknown token %r inside AX1 formula" % (tok,))


def _sequence_operands_valid(task, x_tokens, y_tokens):
    if task in ("COPY", "REPEAT"):
        return len(x_tokens) <= CAPS["max_operand_tokens"] and all(
            tok in ALPHABET for tok in x_tokens
        )
    if task == "CONCAT":
        return (
            len(x_tokens) <= CAPS["max_operand_tokens"]
            and len(y_tokens) <= CAPS["max_operand_tokens"]
            and all(tok in ALPHABET for tok in x_tokens)
            and all(tok in ALPHABET for tok in y_tokens)
        )
    return False


def _formula_operand_valid(tokens):
    if len(tokens) > CAPS["max_operand_tokens"]:
        return False
    metrics = parse_formula(tokens)
    return metrics is not None and metrics["nodeCount"] <= CAPS["max_formula_nodes"]


def verify_record(record):
    """Verify one parsed JSON record. Returns {'reasons': [...], 'details': {...}}."""
    reasons = []
    details = {}

    def add(reason, detail=""):
        if reason not in details:
            details[reason] = detail
        if reason not in reasons:
            reasons.append(reason)

    result = {"reasons": reasons, "details": details}

    if not isinstance(record, dict):
        add("malformed_record", "record is not a JSON object")
        return result

    # ---- required fields and metadata -----------------------------------
    missing = [field for field in REQUIRED_ROW_FIELDS if field not in record]
    if missing:
        add("malformed_record", "missing required fields: " + ", ".join(missing))

    row_id = record.get("id")
    if not _is_str(row_id) or not row_id.strip():
        add("malformed_record", "id must be a non-empty string")

    protocol = record.get("protocol")
    if not _is_str(protocol) or protocol != PROTOCOL_ID:
        add("protocol_mismatch", "protocol is %r, expected %r" % (protocol, PROTOCOL_ID))

    task = record.get("task")
    task_ok = _is_str(task) and task in TASKS
    if not task_ok:
        add("task_mismatch", "task is %r, expected one of %s" % (task, list(TASKS)))

    split = record.get("split")
    if not _is_str(split) or split not in SPLIT_TAGS:
        add("metadata_mismatch", "split is %r, expected one of %s" % (split, list(SPLIT_TAGS)))

    split_group = record.get("split_group")
    if not _is_str(split_group) or not split_group.strip():
        add("metadata_mismatch", "split_group must be a non-empty string")

    round_value = record.get("round")
    if not _is_int(round_value) or round_value < 1:
        add("metadata_mismatch", "round must be an integer >= 1")

    strategy_id = record.get("strategy_id")
    if not _is_str(strategy_id) or not strategy_id.strip():
        add("metadata_mismatch", "strategy_id must be a non-empty string")

    cell = record.get("cell")
    if not _is_str(cell) or not cell.strip():
        add("metadata_mismatch", "cell must be a non-empty string")

    observation = record.get("observation")
    teacher = record.get("teacher")
    features = record.get("features")
    provenance = record.get("provenance")
    hashes = record.get("hashes")
    structural_ok = True
    for name, value in (
        ("observation", observation),
        ("teacher", teacher),
        ("features", features),
        ("provenance", provenance),
        ("hashes", hashes),
    ):
        if not isinstance(value, dict):
            add("malformed_record", "%s must be an object" % (name,))
            structural_ok = False
    if not structural_ok:
        return result

    # ---- observation structure ------------------------------------------
    obs_tokens = None
    marker = observation.get("task_marker")
    if not _is_str(marker):
        add("malformed_record", "observation.task_marker must be a string")
    elif task_ok and marker != task:
        add("task_mismatch", "observation.task_marker %r != task %r" % (marker, task))

    raw_tokens = observation.get("tokens")
    if not _is_token_list(raw_tokens) or not raw_tokens:
        add("malformed_record", "observation.tokens must be a non-empty list of strings")
    else:
        obs_tokens = raw_tokens
        for tok in obs_tokens:
            if tok not in ALL_TOKENS:
                add("unknown_token", "unknown observation token %r" % (tok,))
            elif tok in MISPLACED_IN_OBSERVATION:
                add(
                    "reserved_token_misuse",
                    "special token %r must not appear in the observation" % (tok,),
                )

    layout = observation.get("layout")
    if not isinstance(layout, dict):
        add("malformed_record", "observation.layout must be an object")
        layout = None

    x_tokens = None
    y_tokens = None
    layout_parsed = False
    if task_ok and obs_tokens is not None:
        try:
            x_tokens, y_tokens = _parse_observation(task, obs_tokens)
            layout_parsed = True
        except ObservationError as error:
            add(error.reason, error.detail)

    if layout_parsed and layout is not None:
        expected_layout = observation_layout(task, len(x_tokens), len(y_tokens or []))
        for key in ("x_start", "x_len", "y_start", "y_len"):
            observed = layout.get(key)
            expected = expected_layout[key]
            if task in ("COPY", "REPEAT") and key in ("y_start", "y_len"):
                # missing / null is canonical for one-operand layouts
                if observed is not None:
                    add("malformed_layout", "layout.%s must be null or absent" % (key,))
                continue
            if not strict_equal(observed, expected):
                add(
                    "malformed_layout",
                    "layout.%s expected %r got %r" % (key, expected, observed),
                )

    # ---- operand well-formedness and caps --------------------------------
    operand_valid = False
    if layout_parsed:
        _operand_token_domain(task, x_tokens, add)
        if y_tokens is not None:
            _operand_token_domain(task, y_tokens, add)
        if task in ("COPY", "REPEAT", "CONCAT"):
            for operand_name, operand_tokens in (("X", x_tokens), ("Y", y_tokens)):
                if operand_tokens is None:
                    continue
                if len(operand_tokens) > CAPS["max_operand_tokens"]:
                    add(
                        "operand_cap",
                        "%s operand has %d tokens (cap %d)"
                        % (
                            operand_name,
                            len(operand_tokens),
                            CAPS["max_operand_tokens"],
                        ),
                    )
            operand_valid = _sequence_operands_valid(task, x_tokens, y_tokens)
        else:
            x_metrics = parse_formula(x_tokens)
            y_metrics = parse_formula(y_tokens)
            if x_metrics is None:
                add("malformed_formula", "X is not a well-formed prefix formula")
            if y_metrics is None:
                add("malformed_formula", "Y is not a well-formed prefix formula")
            for operand_name, operand_tokens, metrics in (
                ("X", x_tokens, x_metrics),
                ("Y", y_tokens, y_metrics),
            ):
                if len(operand_tokens) > CAPS["max_operand_tokens"]:
                    add(
                        "operand_cap",
                        "%s formula has %d tokens (cap %d)"
                        % (
                            operand_name,
                            len(operand_tokens),
                            CAPS["max_operand_tokens"],
                        ),
                    )
                if metrics is not None and metrics["nodeCount"] > CAPS["max_formula_nodes"]:
                    add(
                        "formula_cap",
                        "%s formula has %d nodes (cap %d)"
                        % (
                            operand_name,
                            metrics["nodeCount"],
                            CAPS["max_formula_nodes"],
                        ),
                    )
            operand_valid = _formula_operand_valid(x_tokens) and _formula_operand_valid(
                y_tokens
            )

    # ---- teacher / EOS rules ---------------------------------------------
    teacher_tokens = teacher.get("tokens")
    teacher_ok = _is_token_list(teacher_tokens)
    if not teacher_ok:
        add("malformed_record", "teacher.tokens must be a list of strings")
    if teacher.get("eos") is not True:
        add("eos_violation", "teacher.eos must be true")

    if teacher_ok:
        if any(tok == PAD for tok in teacher_tokens):
            add("reserved_token_misuse", "<pad> must not appear in the target")
        eos_positions = [index for index, tok in enumerate(teacher_tokens) if tok == EOS]
        if len(eos_positions) != 1:
            add(
                "eos_violation",
                "target must contain exactly one <eos>, found %d" % (len(eos_positions),),
            )
        elif eos_positions[0] != len(teacher_tokens) - 1:
            add("eos_violation", "<eos> must be the final target token")
        allowed_target_tokens = set(ALPHABET) | {EOS}
        if task_ok and task == "AX1":
            allowed_target_tokens.add(I_TOKEN)
        for tok in teacher_tokens:
            if tok in ALL_TOKENS and tok not in allowed_target_tokens and tok != PAD:
                add(
                    "reserved_token_misuse",
                    "token %r is not allowed in the target for task %r" % (tok, task),
                )
            elif tok not in ALL_TOKENS:
                add("unknown_token", "unknown target token %r" % (tok,))

    # -- expected-target recomputation -------------------------------------
    if layout_parsed and task_ok:
        expected_target = build_target(task, x_tokens, y_tokens or [])
        if not teacher_ok:
            pass
        elif teacher_tokens != expected_target:
            add(
                "target_mismatch",
                _describe_mismatch(expected_target, teacher_tokens),
            )
        cap = CAPS["max_target_tokens"][task]
        if teacher_ok and len(teacher_tokens) > cap:
            add(
                "target_cap",
                "target has %d tokens (task cap %d)" % (len(teacher_tokens), cap),
            )

    # ---- recomputable features -------------------------------------------
    if layout_parsed and task_ok and operand_valid:
        expected_features = compute_features(task, x_tokens, y_tokens or [])
        if teacher_ok:
            # SCHEMA 1.2: len_out = teacher.tokens.length - 1.
            expected_features["len_out"] = len(teacher_tokens) - 1
        for key, expected in expected_features.items():
            observed = features.get(key)
            if key == "exposures":
                if not isinstance(observed, list) or not all(
                    isinstance(tag, str) for tag in observed
                ):
                    add(
                        "feature_mismatch",
                        "features.exposures must be a list of strings",
                    )
                elif set(observed) != set(expected):
                    add(
                        "feature_mismatch",
                        "features.exposures set mismatch: missing=%r extra=%r"
                        % (
                            sorted(set(expected) - set(observed)),
                            sorted(set(observed) - set(expected)),
                        ),
                    )
                continue
            if not strict_equal(observed, expected):
                add(
                    "feature_mismatch",
                    "features.%s expected %r got %r" % (key, expected, observed),
                )
        if teacher_ok:
            observed_key = features.get("row_key")
            expected_key = row_key_of(task, obs_tokens, teacher_tokens)
            if not (_is_str(observed_key) and observed_key == expected_key):
                add("feature_mismatch", "features.row_key mismatch")
        expected_cell = compute_cell(task, x_tokens, y_tokens or [])
        observed_cell = record.get("cell")
        if not (_is_str(observed_cell) and observed_cell == expected_cell):
            add(
                "metadata_mismatch",
                "cell expected %r got %r" % (expected_cell, observed_cell),
            )

    # ---- hashes -----------------------------------------------------------
    hash_expected = {}
    if obs_tokens is not None:
        hash_expected["input_sha256"] = sha256_hex(join_tokens(obs_tokens))
    if teacher_ok:
        hash_expected["target_sha256"] = sha256_hex(join_tokens(teacher_tokens))
    try:
        row_core = {key: value for key, value in record.items() if key != "hashes"}
        hash_expected["row_sha256"] = sha256_hex(canonical_json(row_core))
    except (TypeError, ValueError):
        add(
            "malformed_record",
            "row contains a value that cannot be canonicalized for hashing",
        )
    for name, expected_hash in hash_expected.items():
        observed_hash = hashes.get(name)
        if not _is_str(observed_hash) or observed_hash != expected_hash:
            add("hash_mismatch", "hashes.%s mismatch" % (name,))

    return result


# ---------------------------------------------------------------------------
# File verification / report
# ---------------------------------------------------------------------------


def _read_records(input_path):
    path = Path(input_path)
    try:
        raw = path.read_bytes()
    except OSError as error:
        raise VerifierError("cannot read input file %r: %s" % (input_path, error))
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise VerifierError("input file is not valid UTF-8: %s" % (error,))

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
                    "reasons": ["malformed_record"],
                    "details": {
                        "malformed_record": "invalid JSON on line %d: %s"
                        % (line_number, error.msg)
                    },
                }
            )
            continue
        try:
            verification = verify_record(record)
        except Exception as error:  # never let one bad row kill the run
            verification = {
                "reasons": ["internal_error"],
                "details": {"internal_error": "unexpected %s" % (type(error).__name__,)
                },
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
            }
        )
    return raw, entries


def _report(input_path, raw, entries, max_failures_samples):
    # duplicate id detection across the whole file (all rows sharing an id fail)
    id_counts = {}
    for entry in entries:
        if entry["id"] is not None:
            id_counts[entry["id"]] = id_counts.get(entry["id"], 0) + 1
    for entry in entries:
        if entry["id"] is not None and id_counts[entry["id"]] > 1:
            if "duplicate_id" not in entry["reasons"]:
                entry["reasons"].append("duplicate_id")
            entry["details"].setdefault(
                "duplicate_id",
                "id %r appears %d times in the input file"
                % (entry["id"], id_counts[entry["id"]]),
            )

    passed_entries = [entry for entry in entries if not entry["reasons"]]
    failed_entries = [entry for entry in entries if entry["reasons"]]

    failures_by_reason = {reason: 0 for reason in REASON_ORDER}
    for entry in entries:
        for reason in entry["reasons"]:
            failures_by_reason[reason] = failures_by_reason.get(reason, 0) + 1

    samples = []
    for entry in failed_entries[:max_failures_samples]:
        detail = "; ".join(
            "%s: %s" % (reason, entry["details"].get(reason, ""))
            for reason in entry["reasons"]
        )
        if len(detail) > 400:
            detail = detail[:400] + "..."
        sample = {"id": entry["id"], "reasons": entry["reasons"]}
        if detail:
            sample["detail"] = detail
        samples.append(sample)

    passed_ids = [entry["id"] for entry in passed_entries if entry["id"] is not None]
    return {
        "protocol": PROTOCOL_ID,
        "verifier": {
            "implementation": VERIFIER_IMPLEMENTATION,
            "version": VERIFIER_VERSION,
        },
        "input_file": input_path,
        "input_sha256": hashlib.sha256(raw).hexdigest(),
        "checked": len(entries),
        "passed": len(passed_entries),
        "failed": len(failed_entries),
        "failures_by_reason": failures_by_reason,
        "failure_samples": samples,
        "passed_ids": passed_ids,
        "passed_ids_sha256": sha256_hex("\n".join(passed_ids)),
        "status": "pass" if not failed_entries else "fail",
    }, entries


def verify_file(input_path, max_failures_samples=50):
    raw, entries = _read_records(input_path)
    report, _ = _report(input_path, raw, entries, max_failures_samples)
    return report


def _write_report(report, output_path):
    payload = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    try:
        parent = os.path.dirname(os.path.abspath(output_path))
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(output_path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(payload)
    except OSError as error:
        raise VerifierError("cannot write output report %r: %s" % (output_path, error))


def main(argv=None):
    parser = argparse.ArgumentParser(
        prog="verify_pool.py",
        description="Independent verifier for E019-DG-1 candidate rows.",
    )
    parser.add_argument("--input", required=True, help="input JSONL row file")
    parser.add_argument("--output", required=True, help="output verification report JSON")
    parser.add_argument(
        "--max-failures-samples",
        type=int,
        default=50,
        dest="max_failures_samples",
        help="maximum number of failure samples in the report (default 50)",
    )
    args = parser.parse_args(argv)
    if args.max_failures_samples < 0:
        parser.error("--max-failures-samples must be >= 0")

    if os.path.abspath(args.input) == os.path.abspath(args.output):
        print(
            "verify_pool: error: --output must not be the same path as --input",
            file=sys.stderr,
        )
        return 2

    try:
        report = verify_file(args.input, args.max_failures_samples)
        _write_report(report, args.output)
    except VerifierError as error:
        print("verify_pool: error: %s" % (error,), file=sys.stderr)
        return 2

    print(
        "verify_pool: checked=%d passed=%d failed=%d status=%s"
        % (
            report["checked"],
            report["passed"],
            report["failed"],
            report["status"],
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
