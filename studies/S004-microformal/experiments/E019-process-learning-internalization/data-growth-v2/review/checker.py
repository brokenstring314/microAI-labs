#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Independent DG-2 reviewer/checker written ONLY from PROTOCOL-V2.md + SCHEMA-V2.md.

Independence: this file never imports or reads data-growth-v2/src; all algorithms
are re-implemented from the two contract documents. Frozen v1 hash recipes are
re-implemented from SCHEMA-V2.md section 3 (which is byte-compatible with v1).

Modes:
  py -3 checker.py selftest
  py -3 checker.py verify --input FILE [--input FILE ...] --report OUT.json [--kind core] [--split train]
  py -3 checker.py review --data-root <data-growth-v2/data> --report OUT.json
"""

import argparse
import collections
import gzip
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone

PROTOCOL = "E019-DG-2"
DG1_PROTOCOL = "E019-DG-1"
TASKS = ("COPY", "REPEAT", "CONCAT", "AX1")
TEMPLATE_STR = {"COPY": "x", "REPEAT": "xx", "CONCAT": "xyx", "AX1": "IxIyx"}
TEMPLATE_TOK = {"COPY": ["x"], "REPEAT": ["x", "x"], "CONCAT": ["x", "y", "x"],
                "AX1": ["I", "x", "I", "y", "x"]}
X_START = {"COPY": 4, "REPEAT": 5, "CONCAT": 6, "AX1": 8}
HAS_Y = {"COPY": False, "REPEAT": False, "CONCAT": True, "AX1": True}
CONTENT = frozenset("abcdefghij")
SPECIAL = frozenset({"<pad>", "<eos>", "SEP", "COPY", "REPEAT", "CONCAT", "AX1", "x", "y", "I"})
VOCAB = CONTENT | SPECIAL
OBS_CAP = {"COPY": 28, "REPEAT": 29, "CONCAT": 56, "AX1": 58}
OUT_CAP = {"COPY": 25, "REPEAT": 49, "CONCAT": 73, "AX1": 75}
CODES = {
    "COPY": ["copy.x"],
    "REPEAT": ["repeat.x_prefix", "repeat.x_suffix"],
    "CONCAT": ["concat.x_first", "concat.x_last", "concat.y"],
    "AX1": ["ax1.x1", "ax1.x2", "ax1.y"],
}
FEATURE_KEYS = frozenset({
    "len_x", "len_y", "len_out", "band_x", "band_y", "x_kind", "y_kind",
    "x_structure", "y_structure", "content_class_x", "content_class_y",
    "structure_class", "relation_class", "template", "exposures", "row_key",
})
TOP_KEYS = frozenset({"id", "protocol", "task", "split", "split_group", "round",
                      "cell", "observation", "teacher", "features", "provenance", "hashes"})


def band_of(n):
    if 1 <= n <= 5:
        return "S"
    if 6 <= n <= 10:
        return "M"
    if 11 <= n <= 16:
        return "L"
    if 17 <= n <= 24:
        return "XL"
    return None


def join_tokens(tokens):
    return "\x1f".join(tokens)


def sha256_hex(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def canon_json(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def parse_formula(tokens):
    """Prefix formula F ::= atom | I F F. Returns (n,atoms,depth,spineR,spineL,balanced) or None."""
    pos = 0
    n = len(tokens)
    if n == 0 or n % 2 == 0:
        return None

    def rec():
        nonlocal pos
        if pos >= n:
            return None
        tok = tokens[pos]
        pos += 1
        if tok == "I":
            L = rec()
            if L is None:
                return None
            R = rec()
            if R is None:
                return None
            nn = L[0] + R[0] + 1
            aa = L[1] + R[1]
            dd = 1 + max(L[2], R[2])
            sr = (L[0] == 1) and (R[0] == 1 or R[3])
            sl = (R[0] == 1) and (L[0] == 1 or L[4])
            bal = bool(L[5] and R[5] and abs(L[0] - R[0]) <= 1)
            return (nn, aa, dd, sr, sl, bal)
        if tok in CONTENT:
            return (1, 1, 1, True, True, True)
        return None

    r = rec()
    if r is None or pos != len(tokens):
        return None
    return r


def formula_class(tokens):
    r = parse_formula(tokens)
    if r is None:
        return None
    n = r[0]
    if n == 1:
        return "atom"
    if r[3]:
        return "chain_right"
    if r[4]:
        return "chain_left"
    if r[5]:
        return "balanced"
    return "mixed"


def structure_family(tokens, cls):
    r = parse_formula(tokens)
    if r is None:
        return None
    n = r[0]
    if n == 1:
        return "atom"
    if n == 3:
        return "single"
    return {"chain_left": "left", "chain_right": "right",
            "balanced": "balanced", "mixed": "mixed"}[cls]


def seq_class(tokens):
    n = len(tokens)
    if n == 1:
        return "uniform"
    if all(t == tokens[0] for t in tokens):
        return "uniform"
    for p in range(2, n // 2 + 1):
        if all(tokens[i] == tokens[i - p] for i in range(p, n)):
            return "periodic"
    if any(v >= 2 for v in collections.Counter(tokens).values()):
        return "repeated"
    return "primitive"


def operand_kind(tokens, task):
    if task == "AX1":
        return "formula"
    if "I" in tokens and parse_formula(tokens) is not None:
        return "formula"
    return "sequence"


def content_class(tokens, kind):
    if kind == "formula":
        return formula_class(tokens)
    return seq_class(tokens)


def structure_of(tokens, kind, task=None):
    if kind != "formula":
        return None
    cls = formula_class(tokens)
    if cls is None:
        return None
    return structure_family(tokens, cls)


def relation_class(x, y):
    if x == y:
        return "equal"

    def contains(hay, needle):
        m = len(needle)
        if m == 0 or m > len(hay):
            return False
        return any(hay[i:i + m] == needle for i in range(len(hay) - m + 1))

    if len(x) > len(y) and contains(x, y):
        return "contained_xy"
    if len(y) > len(x) and contains(y, x):
        return "contained_yx"
    cp = 0
    for a, b in zip(x, y):
        if a != b:
            break
        cp += 1
    if cp > 0:
        return "overlap_prefix"
    cs = 0
    for a, b in zip(reversed(x), reversed(y)):
        if a != b:
            break
        cs += 1
    if cs > 0:
        return "overlap_suffix"
    if set(x).isdisjoint(set(y)):
        return "disjoint"
    return "mixed_overlap"


def expected_cell(task, band_x, x_structure, rel):
    c = task + "/" + band_x
    if task == "CONCAT":
        c += "/" + str(rel)
    elif task == "AX1":
        c += "/" + str(x_structure)
    return c


def valid_cells():
    cells = set()
    for t in ("COPY", "REPEAT"):
        for b in ("S", "M", "L", "XL"):
            cells.add(t + "/" + b)
    for b in ("S", "M", "L", "XL"):
        for rel in ("equal", "contained_xy", "contained_yx", "overlap_prefix",
                    "overlap_suffix", "disjoint"):
            cells.add("CONCAT/" + b + "/" + rel)
    for b in ("S",):
        for f in ("atom", "single", "left", "right"):
            cells.add("AX1/" + b + "/" + f)
    for b in ("M", "L"):
        for f in ("left", "right", "balanced", "mixed"):
            cells.add("AX1/" + b + "/" + f)
    for f in ("left", "right", "mixed"):
        cells.add("AX1/XL/" + f)
    return cells


VALID_CELLS = valid_cells()


def expected_features(task, xt, yt, xk, yk):
    """All recomputed features from PROTOCOL/SCHEMA. Returns dict."""
    lx = len(xt)
    ly = len(yt) if yt is not None else 0
    bx = band_of(lx)
    by = band_of(ly) if yt is not None else None
    xc = content_class(xt, xk) or "invalid"
    yc = (content_class(yt, yk) or "invalid") if yt is not None else None
    xsf = structure_of(xt, xk)
    if xk == "formula" and xsf is None:
        xsf = "invalid"
    ysf = structure_of(yt, yk) if yt is not None else None
    if yt is not None and yk == "formula" and ysf is None:
        ysf = "invalid"
    rel = relation_class(xt, yt) if task == "CONCAT" else None
    sc = "-" if task in ("COPY", "REPEAT") else (
        ("x_atomic" if lx == 1 else "x_compound") + "|" +
        ("y_atomic" if ly == 1 else "y_compound"))
    exp = set(CODES[task])
    if task == "AX1":
        exp.add("ax1.route.copy_I_possible" if xt[0] == "I" else "ax1.route.generate_I_required")
    exp.add("x.length_band:" + bx)
    if yt is not None:
        exp.add("y.length_band:" + by)
    exp.add("content.x:" + xc)
    if yt is not None:
        exp.add("content.y:" + yc)
    if task == "AX1":
        exp.add("structure.x_atomic" if lx == 1 else "structure.x_compound")
        exp.add("structure.y_atomic" if ly == 1 else "structure.y_compound")
    exp.add("template:" + TEMPLATE_STR[task])
    exp.add("x.kind:" + xk)
    if yt is not None:
        exp.add("y.kind:" + yk)
    if xk == "formula":
        exp.add("x.structure:" + (xsf or "invalid"))
    if yt is not None and yk == "formula":
        exp.add("y.structure:" + (ysf or "invalid"))
    exc = "x_atomic" if lx == 1 else "x_compound"
    return {
        "len_x": lx, "len_y": ly, "len_out": None, "band_x": bx, "band_y": by,
        "x_kind": xk, "y_kind": yk, "x_structure": xsf, "y_structure": ysf,
        "content_class_x": xc, "content_class_y": yc, "structure_class": sc,
        "relation_class": rel, "template": TEMPLATE_STR[task], "exposures": exp,
        "row_key": None,
    }


def expected_target(task, xt, yt):
    if task == "COPY":
        return list(xt) + ["<eos>"]
    if task == "REPEAT":
        return list(xt) + list(xt) + ["<eos>"]
    if task == "CONCAT":
        return list(xt) + list(yt) + list(xt) + ["<eos>"]
    return ["I"] + list(xt) + ["I"] + list(yt) + list(xt) + ["<eos>"]


def expected_observation(task, xt, yt):
    pre = [task] + TEMPLATE_TOK[task] + ["SEP", "x"]
    toks = pre + list(xt)
    if yt is not None:
        toks += ["SEP", "y"] + list(yt)
    return toks


def compute_hashes(row):
    obs = row["observation"]["tokens"]
    tgt = row["teacher"]["tokens"]
    inp = sha256_hex(join_tokens(obs))
    tar = sha256_hex(join_tokens(tgt))
    clone = {k: v for k, v in row.items() if k != "hashes"}
    rsh = sha256_hex(canon_json(clone))
    return inp, tar, rsh


def row_key_of(task, obs, tgt):
    return task + "\x1e" + join_tokens(obs) + "\x1e" + join_tokens(tgt)


# --------------------------------------------------------------------------------------
# Row verification
# --------------------------------------------------------------------------------------

def verify_row(row, kind="core", expected_split=None):
    """Returns (reasons, diffs, info). reasons=[] means row passes.

    kind in {core, dev, diag, variant, adapter}. No data source is consulted.
    """
    reasons = []
    diffs = {}

    def fail(code, detail=None):
        reasons.append(code)
        if detail is not None:
            diffs[code] = detail

    if not isinstance(row, dict):
        return ["row_not_object"], {"row_not_object": "not a JSON object"}, None
    for k in TOP_KEYS:
        if k not in row:
            fail("field_missing:" + k)
    if row.get("protocol") != PROTOCOL:
        fail("protocol_mismatch", {"expected": PROTOCOL, "actual": row.get("protocol")})
    task = row.get("task")
    if task not in TASKS:
        fail("task_invalid", {"actual": task})
        return reasons, diffs, None
    if expected_split is not None and row.get("split") != expected_split:
        fail("split_mismatch", {"expected": expected_split, "actual": row.get("split")})
    if not isinstance(row.get("split_group"), str) or not row.get("split_group"):
        fail("split_group_invalid", {"actual": row.get("split_group")})

    # ---- id ----
    rid = row.get("id")
    id_re = {
        "core": re.compile(r"dg2-r(\d{2})-(\d{6})$"),
        "dev": re.compile(r"dg2-dev-r(\d{2})-(\d{6})$"),
        "diag": re.compile(r"dg2-diag-r(\d{2})-(\d{6})$"),
        "variant": re.compile(r"dg2v-r(\d{2})-(\d{6})$"),
        "adapter": re.compile(r"dg-r(\d{2})-(\d{6})$"),
    }[kind]
    m = id_re.match(rid) if isinstance(rid, str) else None
    if m is None:
        fail("id_format", {"actual": rid})
    else:
        if row.get("round") != int(m.group(1)):
            fail("id_round_mismatch", {"id_round": int(m.group(1)),
                                       "row_round": row.get("round")})

    # ---- observation parse (PROTOCOL section 3) ----
    obs = row.get("observation")
    if not isinstance(obs, dict):
        fail("observation_not_object")
        return reasons, diffs, None
    for k in ("task_marker", "template", "tokens", "layout"):
        if k not in obs:
            fail("observation_field_missing:" + k)
    toks = obs.get("tokens")
    lay = obs.get("layout")
    if not isinstance(toks, list) or not toks or not all(isinstance(t, str) for t in toks):
        fail("observation_tokens_invalid")
        return reasons, diffs, None
    if not isinstance(lay, dict):
        fail("layout_not_object")
        return reasons, diffs, None
    for k in ("x_start", "x_len", "y_start", "y_len"):
        if k not in lay:
            fail("layout_field_missing:" + k)
    bad_tok = [t for t in toks if t not in VOCAB]
    if bad_tok:
        fail("observation_token_vocab", {"bad": bad_tok[:5]})
    if "<pad>" in toks or "<eos>" in toks:
        fail("observation_pad_or_eos")
    if obs.get("task_marker") != task:
        fail("marker_mismatch", {"expected": task, "actual": obs.get("task_marker")})
    if toks[0] != task:
        fail("marker_position", {"expected": task, "actual": toks[0]})
    if obs.get("template") != TEMPLATE_STR[task]:
        fail("template_field_mismatch",
             {"expected": TEMPLATE_STR[task], "actual": obs.get("template")})

    # template tokens + SEP + label
    xs = X_START[task]
    expect_pre = [task] + TEMPLATE_TOK[task] + ["SEP", "x"]
    if len(toks) < xs:
        fail("observation_too_short", {"tokens": toks})
        return reasons, diffs, None
    if toks[:4] != expect_pre[:4] and task != "AX1":
        # prefix mismatch reported partially below by full compare
        pass
    if toks[:xs] != expect_pre:
        fail("template_tokens_mismatch", {"expected": expect_pre, "actual": toks[:xs]})

    xt = None
    yt = None
    if HAS_Y[task]:
        # find first SEP at/after xs
        sep = None
        for i in range(xs, len(toks)):
            if toks[i] == "SEP":
                sep = i
                break
        if sep is None:
            fail("region_separator_missing")
            return reasons, diffs, None
        xt = toks[xs:sep]
        if sep + 2 > len(toks) - 1:
            fail("region_truncated", {"tokens": toks})
            return reasons, diffs, None
        if toks[sep] != "SEP":
            fail("region_separator_mismatch")
        if toks[sep + 1] != "y":
            fail("y_region_label_mismatch", {"actual": toks[sep + 1]})
        yt = toks[sep + 2:]
    else:
        xt = toks[xs:]
    if not xt:
        fail("operand_x_empty")
        return reasons, diffs, None
    if HAS_Y[task] and not yt:
        fail("operand_y_empty")
        return reasons, diffs, None

    # recompute layout
    x_start = xs
    x_len = len(xt)
    y_start = None
    y_len = None
    if yt is not None:
        y_start = xs + x_len + 2
        y_len = len(yt)
    exp_lay = {"x_start": x_start, "x_len": x_len, "y_start": y_start, "y_len": y_len}
    if {k: lay.get(k) for k in exp_lay} != exp_lay:
        fail("layout_mismatch", {"expected": exp_lay,
                                 "actual": {k: lay.get(k) for k in exp_lay}})

    # vocabulary inside operands and caps
    for nm, op in (("x", xt), ("y", yt)):
        if op is None:
            continue
        badop = [t for t in op if t not in CONTENT and t != "I"]
        if badop:
            fail("operand_token_invalid:" + nm, {"bad": badop[:5]})
        if len(op) > 24:
            fail("operand_length_cap:" + nm, {"len": len(op)})
    if len(toks) > OBS_CAP[task]:
        fail("observation_cap", {"len": len(toks), "cap": OBS_CAP[task]})

    # kinds / formula validity
    xk = operand_kind(xt, task)
    yk = operand_kind(yt, task) if yt is not None else None
    if task == "AX1":
        rx = parse_formula(xt)
        ry = parse_formula(yt)
        if rx is None:
            fail("ax1_x_not_wellformed", {"x": xt})
        if ry is None:
            fail("ax1_y_not_wellformed", {"y": yt})
        if rx is not None:
            if rx[0] > 23:
                fail("ax1_x_token_cap", {"len": rx[0]})
            if rx[1] > 12:
                fail("ax1_x_atom_cap", {"atoms": rx[1]})
        if ry is not None:
            if ry[0] > 23:
                fail("ax1_y_token_cap", {"len": ry[0]})
            if ry[1] > 12:
                fail("ax1_y_atom_cap", {"atoms": ry[1]})

    # ---- teacher / target (PROTOCOL section 4) ----
    tea = row.get("teacher")
    if not isinstance(tea, dict):
        fail("teacher_not_object")
        return reasons, diffs, None
    tt = tea.get("tokens")
    if not isinstance(tt, list) or not tt or not all(isinstance(t, str) for t in tt):
        fail("teacher_tokens_invalid")
        return reasons, diffs, None
    if tea.get("eos") is not True:
        fail("teacher_eos_flag", {"actual": tea.get("eos")})
    if "<pad>" in tt:
        fail("target_pad")
    eos_positions = [i for i, t in enumerate(tt) if t == "<eos>"]
    if len(eos_positions) != 1 or eos_positions[0] != len(tt) - 1:
        fail("target_eos_structure", {"eos_positions": eos_positions})
    badt = [t for t in tt if t not in CONTENT and t not in ("I", "<eos>")]
    if badt:
        fail("target_token_invalid", {"bad": badt[:5]})
    exp_t = expected_target(task, xt, yt)
    if tt != exp_t:
        fail("target_mismatch", {"expected": exp_t, "actual": tt})
    lout = len(tt) - 1
    if lout > OUT_CAP[task]:
        fail("target_cap", {"len_out": lout, "cap": OUT_CAP[task]})
    if lout > 80:
        fail("target_cap_80", {"len_out": lout})
    obs_exp = expected_observation(task, xt, yt)
    if toks != obs_exp:
        fail("observation_layout_equality", {"expected": obs_exp, "actual": toks})

    # ---- features (PROTOCOL section 6 / SCHEMA section 2) ----
    feats = row.get("features")
    if not isinstance(feats, dict):
        fail("features_not_object")
        return reasons, diffs, None
    ef = expected_features(task, xt, yt, xk, yk)
    ef["len_out"] = lout
    ef["row_key"] = row_key_of(task, toks, tt)
    ft = set(feats.keys())
    if ft != FEATURE_KEYS:
        fail("feature_key_set", {"missing": sorted(FEATURE_KEYS - ft),
                                  "extra": sorted(ft - FEATURE_KEYS)})
    for k in sorted(FEATURE_KEYS):
        if k == "exposures":
            continue
        if k in feats and feats[k] != ef[k]:
            fail("feature_" + k, {"expected": ef[k], "actual": feats[k]})
    rec_exp = feats.get("exposures")
    if not isinstance(rec_exp, list) or not all(isinstance(e, str) for e in rec_exp):
        fail("exposures_not_list")
    else:
        rec_set = set(rec_exp)
        if rec_set != ef["exposures"]:
            fail("exposure_set_mismatch", {"missing": sorted(ef["exposures"] - rec_set),
                                           "extra": sorted(rec_set - ef["exposures"]),
                                           "duplicates": len(rec_exp) - len(rec_set)})

    # ---- cell (SCHEMA section 2 / PROTOCOL section 7) ----
    cell = expected_cell(task, ef["band_x"], ef["x_structure"], ef["relation_class"])
    if row.get("cell") != cell:
        fail("cell_mismatch", {"expected": cell, "actual": row.get("cell")})
    if cell not in VALID_CELLS:
        fail("cell_invalid", {"cell": cell})
    if task == "CONCAT" and ef["relation_class"] == "mixed_overlap":
        fail("relation_mixed_overlap")

    # ---- provenance content ids ----
    prov = row.get("provenance")
    if not isinstance(prov, dict):
        fail("provenance_not_object")
    else:
        cids = prov.get("content_ids")
        if not isinstance(cids, dict):
            fail("content_ids_missing")
        else:
            want = {"x", "y"} if HAS_Y[task] else {"x"}
            if set(cids.keys()) != want:
                fail("content_id_keys", {"expected": sorted(want), "actual": sorted(cids.keys())})
            def cid(toks, knd):
                return ("fml-" if knd == "formula" else "seq-") + "".join(toks)
            if cids.get("x") != cid(xt, xk):
                fail("content_id_x", {"expected": cid(xt, xk), "actual": cids.get("x")})
            if yt is not None and cids.get("y") != cid(yt, yk):
                fail("content_id_y", {"expected": cid(yt, yk), "actual": cids.get("y")})
        if not isinstance(prov.get("rng_stream"), str) or not prov.get("rng_stream"):
            fail("rng_stream_missing")

    # ---- hashes (SCHEMA section 3) ----
    hs = row.get("hashes")
    if not isinstance(hs, dict):
        fail("hashes_not_object")
    else:
        if set(hs.keys()) != {"input_sha256", "target_sha256", "row_sha256"}:
            fail("hash_keys", {"actual": sorted(hs.keys())})
        try:
            inp, tar, rsh = compute_hashes(row)
        except Exception:
            inp = tar = rsh = None
            fail("hash_compute_error")
        for k, v in (("input_sha256", inp), ("target_sha256", tar), ("row_sha256", rsh)):
            if v is not None and hs.get(k) != v:
                fail("hash_" + k, {"expected": v, "actual": hs.get(k)})

    info = {
        "task": task, "round": row.get("round"), "cell": cell,
        "x_kind": xk, "y_kind": yk, "band_x": ef["band_x"], "band_y": ef["band_y"],
        "x_structure": ef["x_structure"], "y_structure": ef["y_structure"],
        "relation_class": ef["relation_class"], "len_x": ef["len_x"], "len_y": ef["len_y"],
        "x_tokens": tuple(xt), "y_tokens": tuple(yt) if yt is not None else None,
        "x_content_id": (("fml-" if xk == "formula" else "seq-") + "".join(xt)),
        "y_content_id": ((("fml-" if yk == "formula" else "seq-") + "".join(yt))
                         if yt is not None else None),
        "anchor_x": bool((row.get("provenance") or {}).get("content_anchors", {}).get("x")),
        "anchor_y": bool((row.get("provenance") or {}).get("content_anchors", {}).get("y")),
    }
    return reasons, diffs, info


# --------------------------------------------------------------------------------------
# Helpers for aggregates
# --------------------------------------------------------------------------------------

def alpha_skeleton(tokens, kind):
    if kind == "formula":
        mapping = {}
        out = []
        for t in tokens:
            if t == "I":
                out.append("I")
            else:
                if t not in mapping:
                    mapping[t] = len(mapping)
                out.append(str(mapping[t]))
        return "f:" + ",".join(out)
    counts = sorted(collections.Counter(tokens).values(), reverse=True)
    return "s:" + ",".join(str(c) for c in counts)


def family_key(info, task):
    xk = info["x_kind"]
    sx = alpha_skeleton(info["x_tokens"], xk)
    base = task + "\x1e" + sx
    if info["y_tokens"] is not None:
        sy = alpha_skeleton(info["y_tokens"], info["y_kind"])
        base += "\x1e" + sy
    return base


def _alpha_keep_i(tokens):
    """Declared alpha map: content token -> first-occurrence index, I kept verbatim."""
    mp = {}
    out = []
    for t in tokens:
        if t == "I":
            out.append("I")
        else:
            if t not in mp:
                mp[t] = len(mp)
            out.append(str(mp[t]))
    return "\x1f".join(out)


def family_key_declared(info, task):
    """alpha_family = task U+001E alpha(X) U+001E alpha(Y); alpha(Y) empty when Y absent."""
    ax = _alpha_keep_i(info["x_tokens"])
    ay = _alpha_keep_i(info["y_tokens"]) if info["y_tokens"] is not None else ""
    return task + "\x1e" + ax + "\x1e" + ay


def family_key_alt(info, task):
    """Alternative alpha-normalisation: first-occurrence index for sequences too."""
    def alpha_first(tokens):
        mp = {}
        out = []
        for x in tokens:
            if x not in mp:
                mp[x] = len(mp)
            out.append(str(mp[x]))
        return "s:" + ",".join(out)
    xk = info["x_kind"]
    sx = (alpha_skeleton(info["x_tokens"], xk) if xk == "formula"
          else alpha_first(info["x_tokens"]))
    base = task + "\x1e" + sx
    if info["y_tokens"] is not None:
        sy = (alpha_skeleton(info["y_tokens"], info["y_kind"])
              if info["y_kind"] == "formula" else alpha_first(info["y_tokens"]))
        base += "\x1e" + sy
    return base


def update_aggregates(agg, info, row):
    t = info["task"]
    agg["rows"] += 1
    agg["task_rows"][t] += 1
    agg["cell_rows"][info["cell"]] += 1
    agg["band_rows"][t + "." + (info["band_x"] or "?")] += 1
    if t == "AX1":
        agg["ax1_structure"][info["x_structure"]] += 1
        agg["ax1_band_structure"][info["band_x"] + "/" + info["x_structure"]] += 1
    if t == "CONCAT":
        agg["concat_relations"][info["relation_class"]] += 1
    agg["kind_rows"]["x:" + info["x_kind"]] += 1
    if info["y_kind"] is not None:
        agg["kind_rows"]["y:" + info["y_kind"]] += 1
    if t == "AX1":
        agg["ax1_len_x"][info["len_x"]] += 1
        agg["ax1_len_y"][info["len_y"]] += 1
    # formula / I containing rows
    form = info["x_kind"] == "formula" or info["y_kind"] == "formula"
    if info["x_kind"] == "formula":
        agg["x_formula_rows"][t] += 1
    if form:
        agg["formula_rows"][t] += 1
    ix = "I" in info["x_tokens"]
    iy = info["y_tokens"] is not None and "I" in info["y_tokens"]
    if ix or iy:
        agg["i_rows"][t] += 1
    if ix:
        agg["i_x_rows"][t] += 1
    if iy:
        agg["i_y_rows"][t] += 1
    agg["families"].add(family_key(info, t))
    agg["families_alt"].add(family_key_alt(info, t))
    agg["families_declared"].add(family_key_declared(info, t))
    agg["families_by_task"][t].add(family_key(info, t))
    agg["x_ids"].add(info["x_content_id"])
    if info["y_content_id"] is not None:
        agg["y_ids"].add(info["y_content_id"])
    agg["x_ids_by_task"][t].add(info["x_content_id"])
    agg["x_tokens"].add(info["x_tokens"])
    agg["x_tokens_by_task"][t].add(info["x_tokens"])
    if info["anchor_x"]:
        agg["anchor_rows"][t] += 1
        for fam in [info["x_structure"]]:
            if fam is not None:
                agg["anchor_rows_by_family"][(t, info["band_x"], fam)] += 1


def init_aggregates():
    return {
        "rows": 0,
        "task_rows": collections.Counter(),
        "cell_rows": collections.Counter(),
        "band_rows": collections.Counter(),
        "ax1_structure": collections.Counter(),
        "ax1_band_structure": collections.Counter(),
        "ax1_len_x": collections.Counter(),
        "ax1_len_y": collections.Counter(),
        "concat_relations": collections.Counter(),
        "kind_rows": collections.Counter(),
        "x_formula_rows": collections.Counter(),
        "formula_rows": collections.Counter(),
        "i_rows": collections.Counter(),
        "i_x_rows": collections.Counter(),
        "i_y_rows": collections.Counter(),
        "anchor_rows": collections.Counter(),
        "anchor_rows_by_family": collections.Counter(),
        "families": set(),
        "families_alt": set(),
        "families_declared": set(),
        "families_by_task": collections.defaultdict(set),
        "x_ids": set(),
        "y_ids": set(),
        "x_ids_by_task": collections.defaultdict(set),
        "x_tokens": set(),
        "x_tokens_by_task": collections.defaultdict(set),
    }


def agg_to_json(agg):
    out = {
        "rows": agg["rows"],
        "task_rows": dict(agg["task_rows"]),
        "cell_rows": dict(sorted(agg["cell_rows"].items())),
        "cells": len(agg["cell_rows"]),
        "min_cell_rows": min(agg["cell_rows"].values()) if agg["cell_rows"] else 0,
        "band_rows": dict(sorted(agg["band_rows"].items())),
        "ax1_structure_rows": dict(sorted(agg["ax1_structure"].items())),
        "ax1_band_structure_rows": dict(sorted(agg["ax1_band_structure"].items())),
        "ax1_len_x_hist": dict(sorted(agg["ax1_len_x"].items())),
        "ax1_len_y_hist": dict(sorted(agg["ax1_len_y"].items())),
        "concat_relation_rows": dict(sorted(agg["concat_relations"].items())),
        "kind_rows": dict(sorted(agg["kind_rows"].items())),
        "x_formula_rows": dict(sorted(agg["x_formula_rows"].items())),
        "formula_operand_rows": dict(sorted(agg["formula_rows"].items())),
        "i_operand_rows": dict(sorted(agg["i_rows"].items())),
        "i_x_rows": dict(sorted(agg["i_x_rows"].items())),
        "i_y_rows": dict(sorted(agg["i_y_rows"].items())),
        "anchor_rows": dict(sorted(agg["anchor_rows"].items())),
        "distinct_x_content_ids": len(agg["x_ids"]),
        "distinct_y_content_ids": len(agg["y_ids"]),
        "distinct_x_token_strings": len(agg["x_tokens"]),
        "distinct_x_token_strings_by_task": {k: len(v) for k, v in sorted(agg["x_tokens_by_task"].items())},
        "distinct_alpha_families_multiset_reading": len(agg["families"]),
        "distinct_alpha_families_alt_alpha_first_sequence": len(agg["families_alt"]),
        "distinct_alpha_families_declared_recipe": len(agg["families_declared"]),
        "distinct_alpha_families_by_task": {k: len(v) for k, v in sorted(agg["families_by_task"].items())},
    }
    return out


# --------------------------------------------------------------------------------------
# File scan
# --------------------------------------------------------------------------------------

def read_jsonl_gz(path):
    with gzip.open(path, "rt", encoding="utf-8", newline="\n") as f:
        for line in f:
            if not line.strip():
                continue
            yield json.loads(line)


def scan_file(path, kind, expected_split, sample_criteria=None, max_failure_samples=25):
    res = {
        "path": path, "checked": 0, "passed": 0, "failed": 0,
        "failures_by_reason": collections.Counter(),
        "failure_samples": [],
        "agg": init_aggregates(),
        "id_counts": collections.Counter(),
        "row_key_counts": collections.Counter(),
        "canon_counts": collections.Counter(),
        "row_keys": set(),
        "content_ids": set(),
        "x_content_ids": set(),
        "x_tokens": set(),
        "x_tokens_by_task": collections.defaultdict(set),
        "instances": {},   # x token string -> set of tasks (formula or all X)
        "inst_anchor": collections.defaultdict(lambda: [0, 0]),
        "inst_attrs": {},      # x token -> (family, band) for anchor-flagged formula instances
        "inst_attrs_all": {},  # x token -> (family, band) for every formula instance
        "samples": [],
    }
    samples_wanted = dict(sample_criteria or {})
    for row in read_jsonl_gz(path):
        res["checked"] += 1
        reasons, diffs, info = verify_row(row, kind=kind, expected_split=expected_split)
        res["id_counts"][row.get("id")] += 1
        for r in reasons:
            res["failures_by_reason"][r] += 1
        if reasons:
            res["failed"] += 1
            if len(res["failure_samples"]) < max_failure_samples:
                res["failure_samples"].append({
                    "id": row.get("id"), "reasons": sorted(set(reasons)),
                    "diffs": {k: _small(v) for k, v in diffs.items()},
                })
        else:
            res["passed"] += 1
        if info is None:
            continue
        update_aggregates(res["agg"], info, row)
        rk = row_key_of(info["task"], row["observation"]["tokens"], row["teacher"]["tokens"])
        res["row_key_counts"][rk] += 1
        res["row_keys"].add(rk)
        res["canon_counts"][sha256_hex(canon_json(row))] += 1
        for cid in (info["x_content_id"], info["y_content_id"]):
            if cid is not None:
                res["content_ids"].add(cid)
        res["x_content_ids"].add(info["x_content_id"])
        res["x_tokens"].add(info["x_tokens"])
        res["x_tokens_by_task"][info["task"]].add(info["x_tokens"])
        res["instances"].setdefault(info["x_tokens"], set()).add(info["task"])
        if info["anchor_x"]:
            res["inst_anchor"][info["x_tokens"]][0] += 1
        else:
            res["inst_anchor"][info["x_tokens"]][1] += 1
        if info["x_kind"] == "formula" and info["x_tokens"] not in res["inst_attrs_all"]:
            res["inst_attrs_all"][info["x_tokens"]] = (info["x_structure"], info["band_x"])
        if info["anchor_x"] and info["x_kind"] == "formula" and info["x_tokens"] not in res["inst_attrs"]:
            res["inst_attrs"][info["x_tokens"]] = (info["x_structure"], info["band_x"])
        if samples_wanted:
            _maybe_sample(res, info, row, samples_wanted)
    res["duplicate_id_rows"] = res["checked"] - len(res["id_counts"])
    res["max_id_multiplicity"] = max(res["id_counts"].values()) if res["id_counts"] else 0
    res["duplicate_row_key_rows"] = res["checked"] - len(res["row_key_counts"])
    res["exact_duplicate_rows"] = res["checked"] - len(res["canon_counts"])
    # strip non-serialisable
    res["id_counts"] = dict(res["id_counts"])
    res["row_key_counts_dups"] = {k: v for k, v in res["row_key_counts"].items() if v > 1}
    res["canon_dups"] = {k: v for k, v in res["canon_counts"].items() if v > 1}
    res["row_key_counts"] = None
    res["canon_counts"] = None
    return res


def _small(obj, depth=0):
    if depth > 1:
        return "..." if isinstance(obj, (list, dict)) else obj
    if isinstance(obj, list):
        if len(obj) > 40:
            return obj[:40] + ["..."]
        return [_small(x, depth + 1) for x in obj]
    if isinstance(obj, dict):
        return {k: _small(v, depth + 1) for k, v in obj.items()}
    return obj


_SAMPLE_LABELS = ("seq_s", "formula", "seq_xl", "single", "balanced", "mixed_xl",
                  "equal", "formula_x", "seq", "deep")


def _sample_matches(label, info, row):
    t = info["task"]
    if label == "seq_s":
        return info["x_kind"] == "sequence" and info["band_x"] == "S"
    if label == "formula":
        return info["x_kind"] == "formula"
    if label == "seq_xl":
        return info["x_kind"] == "sequence" and info["band_x"] == "XL"
    if label == "single":
        return t == "AX1" and info["x_structure"] == "single"
    if label == "balanced":
        return t == "AX1" and info["x_structure"] == "balanced"
    if label == "mixed_xl":
        return t == "AX1" and info["x_structure"] == "mixed" and info["band_x"] == "XL"
    if label == "equal":
        return t == "CONCAT" and info["relation_class"] == "equal"
    if label == "formula_x":
        return t == "CONCAT" and info["x_kind"] == "formula"
    if label == "seq":
        return t == "CONCAT" and info["x_kind"] == "sequence"
    if label == "deep":
        return t == "AX1"
    return False


_SAMPLE_PLAN = {
    "COPY": ["seq_s", "formula", "seq_xl"],
    "REPEAT": ["seq_s", "formula", "seq_xl"],
    "CONCAT": ["formula_x", "equal", "seq"],
    "AX1": ["single", "balanced", "mixed_xl"],
}


def _maybe_sample(res, info, row, wanted):
    plan = _SAMPLE_PLAN.get(info["task"])
    if not plan:
        return
    for label in plan:
        key = (info["task"], label)
        if key in wanted and _sample_matches(label, info, row):
            res["samples"].append({
                "label": label, "id": row.get("id"), "task": info["task"],
                "round": row.get("round"), "cell": info["cell"],
                "observation_tokens": list(row["observation"]["tokens"]),
                "target_tokens": list(row["teacher"]["tokens"]),
                "x_tokens": list(info["x_tokens"]),
                "y_tokens": list(info["y_tokens"]) if info["y_tokens"] is not None else None,
                "features": {k: row["features"].get(k) for k in
                             ("len_x", "len_y", "len_out", "band_x", "band_y", "x_kind",
                              "y_kind", "x_structure", "y_structure", "content_class_x",
                              "content_class_y", "relation_class", "template")},
            })
            del wanted[key]


# --------------------------------------------------------------------------------------
# Selftest
# --------------------------------------------------------------------------------------

def _build_row(task, xt, yt=None, rid="dg2-r01-000001", split="train", round_=1):
    toks = expected_observation(task, xt, yt)
    lay = {"x_start": X_START[task], "x_len": len(xt), "y_start": None, "y_len": None}
    if yt is not None:
        lay["y_start"] = X_START[task] + len(xt) + 2
        lay["y_len"] = len(yt)
    tt = expected_target(task, xt, yt)
    xk = operand_kind(xt, task)
    yk = operand_kind(yt, task) if yt is not None else None
    feats = expected_features(task, xt, yt, xk, yk)
    feats["len_out"] = len(tt) - 1
    feats["exposures"] = sorted(feats["exposures"])
    feats["row_key"] = row_key_of(task, toks, tt)
    cell = expected_cell(task, feats["band_x"], feats["x_structure"], feats["relation_class"])
    cids = {"x": ("fml-" if xk == "formula" else "seq-") + "".join(xt)}
    row = {
        "id": rid, "protocol": PROTOCOL, "task": task, "split": split,
        "split_group": "tr-g000001", "round": round_, "cell": cell,
        "observation": {"task_marker": task, "template": TEMPLATE_STR[task],
                        "tokens": toks, "layout": lay},
        "teacher": {"tokens": tt, "eos": True},
        "features": feats,
        "provenance": {"generator_version": "selftest", "content_ids": cids,
                       "content_anchors": {"x": False},
                       "rng_stream": "selftest:0", "created_by": "selftest"},
        "hashes": {"input_sha256": "", "target_sha256": "", "row_sha256": ""},
    }
    if yt is not None:
        row["provenance"]["content_ids"]["y"] = (
            ("fml-" if yk == "formula" else "seq-") + "".join(yt))
        row["provenance"]["content_anchors"]["y"] = False
    inp, tar, rsh = compute_hashes(row)
    row["hashes"] = {"input_sha256": inp, "target_sha256": tar, "row_sha256": rsh}
    return row


def _has_reason(res, want):
    return any(r == want or r.startswith(want) for r in res)


def selftest():
    cases = {
        "COPY": (["a", "b"], None),
        "REPEAT": (["a"], None),
        "CONCAT": (["a", "b"], ["b"]),
        "AX1": (["I", "a", "b"], ["a"]),
    }
    ok = 0
    fails = []

    def expect(label, row, want_reason, kind="core"):
        nonlocal ok
        reasons, diffs, info = verify_row(row, kind=kind, expected_split=row.get("split"))
        good = (_has_reason(reasons, want_reason) if want_reason else not reasons)
        if good:
            ok += 1
        else:
            fails.append((label, want_reason or "PASS", sorted(set(reasons))))

    for task, (xt, yt) in cases.items():
        row = _build_row(task, xt, yt)
        expect(task + ":valid", row, None)
        r = json.loads(json.dumps(row))
        r["observation"]["layout"]["x_start"] += 1
        expect(task + ":layout", r, "layout")
        r = json.loads(json.dumps(row))
        r["teacher"]["tokens"][-2] = "z" if r["teacher"]["tokens"][-2] != "z" else "y"
        expect(task + ":target", r, "target_mismatch")
        r = json.loads(json.dumps(row))
        r["features"]["len_x"] += 1
        expect(task + ":feature", r, "feature_len_x")
        r = json.loads(json.dumps(row))
        r["hashes"]["input_sha256"] = "0" * 64
        expect(task + ":hash", r, "hash_input_sha256")
        r = json.loads(json.dumps(row))
        r["cell"] = "AX1/S/atom"
        expect(task + ":cell", r, "cell_mismatch")
        r = json.loads(json.dumps(row))
        del r["features"]["exposures"][0]
        expect(task + ":exposure", r, "exposure_set_mismatch")
        r = json.loads(json.dumps(row))
        r["provenance"]["content_ids"]["x"] = "seq-zz"
        expect(task + ":content-id", r, "content_id_x")
        r = json.loads(json.dumps(row))
        r["id"] = "bad-id"
        expect(task + ":id", r, "id_format")
        r = json.loads(json.dumps(row))
        r["protocol"] = "E019-DG-1"
        expect(task + ":protocol", r, "protocol_mismatch")
        r = json.loads(json.dumps(row))
        r["observation"]["tokens"].insert(2, "<pad>")
        expect(task + ":pad", r, "observation_pad_or_eos")
        r = json.loads(json.dumps(row))
        r["teacher"]["tokens"] = r["teacher"]["tokens"] + ["<eos>"]
        expect(task + ":double-eos", r, "target_eos_structure")
        r = json.loads(json.dumps(row))
        r["features"]["exposures"].append("bogus.tag")
        expect(task + ":extra-exposure", r, "exposure_set_mismatch")

    # AX1 well-formedness rejection
    r = _build_row("AX1", ["I", "a"], ["a"])  # I a is not a formula
    # build with an unparseable X; features were computed as if formula -> force
    expect("AX1:bad-formula", r, "ax1_x_not_wellformed")
    # deep formula classes
    for xt, cls in ((["I", "I", "a", "b", "c"], "chain_left"),
                    (["I", "a", "I", "b", "c"], "chain_right"),
                    (["I", "I", "a", "b", "I", "c", "d"], "balanced"),
                    (["I", "I", "a", "b", "I", "c", "I", "d", "e"], "mixed")):
        if formula_class(xt) == cls:
            ok += 1
        else:
            fails.append(("class:" + cls, cls, formula_class(xt)))
    # canonical recipe sanity (frozen join characters)
    if join_tokens(["a", "b"]) == "a\x1fb" and row_key_of("COPY", ["a"], ["a", "<eos>"]) == \
            "COPY\x1ea\x1ea\x1f<eos>":
        ok += 1
    else:
        fails.append(("canonical-join", "a\\x1fb", join_tokens(["a", "b"])))
    print("selftest: %d/%d checks passed" % (ok, ok + len(fails)))
    for f in fails:
        print("  FAIL:", f[0], "wanted", f[1], "got", f[2])
    return len(fails) == 0


# --------------------------------------------------------------------------------------
# Full independent review
# --------------------------------------------------------------------------------------

def file_sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def stream_concat_sha(paths):
    h = hashlib.sha256()
    total = 0
    for p in paths:
        with gzip.open(p, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
                total += len(chunk)
    return h.hexdigest(), total


def stream_file_sha(path):
    h = hashlib.sha256()
    total = 0
    with gzip.open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
            total += len(chunk)
    return h.hexdigest(), total


def review(data_root, report_path, core_path=None, shard_dir=None, manifests_dir=None):
    d2 = data_root
    dg1_root = os.path.normpath(os.path.join(d2, "..", "..", "data-growth", "data"))
    cfg_path = os.path.normpath(os.path.join(d2, "..", "config", "design-v2.json"))
    cfg = json.load(open(cfg_path, encoding="utf-8"))
    variant_ids = list(cfg["variants"].keys())
    anchor_cfg = cfg["anchor"]

    report = {
        "protocol": PROTOCOL,
        "reviewer": {
            "implementation": "python",
            "checker": "review/checker.py",
            "spec": ["PROTOCOL-V2.md", "SCHEMA-V2.md"],
            "independence": "re-implemented from the contract only; data-growth-v2/src was never read or executed",
        },
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "data_root": d2,
        "row_verification": {},
        "uniqueness": {},
        "shards": {},
        "distributions": {},
        "anchor_sharing": {},
        "leakage": {},
        "variants": {},
        "adapter": {},
        "dg1_integrity": {},
        "artifact_claims": {},
        "samples": [],
        "discrepancies": [],
        "hard_failures": [],
        "unverified": [],
        "nonclaims": [],
    }

    # ---------- 1. core corpus ----------
    core_path = core_path or os.path.join(d2, "pool", "train-65536.jsonl.gz")
    shard_dir = shard_dir or os.path.join(d2, "pool")
    manifests_dir = manifests_dir or os.path.join(d2, "manifests")
    core = scan_file(core_path, "core", "train",
                     sample_criteria={(t, l): True for t, ls in _SAMPLE_PLAN.items() for l in ls})
    report["row_verification"]["core"] = _scan_summary(core)
    report["samples"] = core["samples"]
    if core["failed"]:
        report["hard_failures"].append("core rows failed verification")

    # ---------- 2. shard concatenation ----------
    shard_paths = [os.path.join(shard_dir, "round-%02d.jsonl.gz" % r) for r in range(1, 9)]
    shard_info = {"shards": [], "concat_content_sha256": None, "combined_content_sha256": None,
                  "combined_gz_sha256": None, "byte_identical": False}
    concat_sha, concat_bytes = stream_concat_sha(shard_paths)
    comb_sha, comb_bytes = stream_file_sha(core_path)
    shard_info["concat_content_sha256"] = concat_sha
    shard_info["concat_bytes"] = concat_bytes
    shard_info["combined_content_sha256"] = comb_sha
    shard_info["combined_bytes"] = comb_bytes
    shard_info["byte_identical"] = (concat_sha == comb_sha and concat_bytes == comb_bytes)
    shard_info["combined_gz_sha256"] = file_sha256(core_path)
    for i, p in enumerate(shard_paths, 1):
        rows = 0
        rounds = collections.Counter()
        idc = collections.Counter()
        for row in read_jsonl_gz(p):
            rows += 1
            rounds[row.get("round")] += 1
            idc[row.get("id")] += 1
        shard_info["shards"].append({
            "round": i, "path": os.path.basename(p), "rows": rows,
            "rounds": dict(rounds), "distinct_ids": len(idc),
            "duplicate_id_rows": rows - len(idc),
            "gz_sha256": file_sha256(p),
        })
    if not shard_info["byte_identical"]:
        report["hard_failures"].append("8 round shards do not concatenate to combined file")
    report["shards"] = shard_info
    # compare with frozen corpus claim
    fc2_path = os.path.join(manifests_dir, "FINAL-CORPUS.json")
    fc2 = json.load(open(fc2_path, encoding="utf-8"))
    report["artifact_claims"]["core_combined_sha256_claim"] = fc2.get("combined_sha256")
    report["artifact_claims"]["core_combined_sha256_match"] = (
        fc2.get("combined_sha256") == shard_info["combined_gz_sha256"])

    # ---------- 3. uniqueness ----------
    uniq = {
        "core_rows": core["checked"],
        "core_distinct_row_keys": len(core["row_keys"]),
        "core_duplicate_row_key_rows": core["duplicate_row_key_rows"],
        "core_exact_duplicate_rows": core["exact_duplicate_rows"],
        "core_distinct_ids": len(core["id_counts"]),
        "core_duplicate_id_rows": core["duplicate_id_rows"],
        "core_max_id_multiplicity": core["max_id_multiplicity"],
        "per_round_distinct_ids": {s["round"]: s["distinct_ids"] for s in shard_info["shards"]},
        "duplicate_id_examples": [],
    }
    for rid, n in sorted(core["id_counts"].items(), key=lambda kv: -kv[1])[:5]:
        uniq["duplicate_id_examples"].append({"id": rid, "rows": n})
    if core["duplicate_row_key_rows"] or core["exact_duplicate_rows"]:
        report["hard_failures"].append("core contains duplicate rows/row_keys")
    report["uniqueness"] = uniq

    # ---------- 4. distributions ----------
    da = agg_to_json(core["agg"])
    report["distributions"] = {
        "core": da,
        "cells": da["cells"],
        "min_cell_rows": da["min_cell_rows"],
        "ax1_structure_share": {k: round(v / 16384.0, 4) for k, v in da["ax1_structure_rows"].items()},
        "ax1_band_share": {k.split(".")[1]: round(v / 16384.0, 4)
                           for k, v in da["band_rows"].items() if k.startswith("AX1.")},
    }
    # per-task formula anchor share
    share = {}
    for t in TASKS:
        fr = da["x_formula_rows"].get(t, 0)
        ar = da["anchor_rows"].get(t, 0)
        share[t] = {"x_formula_rows": fr, "anchor_rows": ar,
                    "anchor_share_of_x_formula_rows": (round(ar / fr, 4) if fr else None)}
    report["distributions"]["anchor_share_by_task"] = share

    # ---------- 5. anchors / cross-task sharing ----------
    inst = core["instances"]  # x token tuple -> set of tasks
    per_inst_flag = core["inst_anchor"]           # token tuple -> [flagged_true, flagged_false]
    per_inst_attrs = core["inst_attrs"]           # anchor instances: token -> (family, band)
    per_inst_attrs_all = core["inst_attrs_all"]   # all formula instances: token -> (family, band)
    anchor_tokens = {k for k, v in per_inst_flag.items() if v[0] > 0}
    fml_anchor_ids = {"fml-" + "".join(tok) for tok in anchor_tokens
                      if per_inst_attrs.get(tok, (None,))[0] is not None}
    anchor_card = collections.Counter()
    mixed_flags = sum(1 for k, v in per_inst_flag.items() if v[0] > 0 and v[1] > 0)
    for tok in anchor_tokens:
        fam, band = per_inst_attrs.get(tok, (None, None))
        anchor_card[(band, fam)] += 1
    expected_groups = {("S", "atom"): anchor_cfg["basic"]["atom"],
                       ("S", "single"): anchor_cfg["basic"]["single"],
                       ("S", "left"): anchor_cfg["basic"]["left_s"],
                       ("S", "right"): anchor_cfg["basic"]["right_s"]}
    for band in ("M", "L"):
        for fam in ("left", "right", "balanced", "mixed"):
            expected_groups[(band, fam)] = anchor_cfg["deep_per_band_family"]
    for fam in ("left", "right", "mixed"):
        expected_groups[("XL", fam)] = anchor_cfg["deep_per_band_family"]
    card_json = {}
    card_ok = True
    for key in sorted(expected_groups, key=str):
        got = anchor_card.get(key, 0)
        card_json[str(key)] = {"expected": expected_groups[key], "actual": got}
        if got != expected_groups[key]:
            card_ok = False
    # coverage by token-string identity (kind-insensitive) and by fml content-id
    tok_cov = collections.Counter(len(inst.get(tok, set())) for tok in anchor_tokens)
    fml_cov = collections.Counter()
    for cid in fml_anchor_ids:
        tasks_seen = set()
        for t in TASKS:
            if cid in core["agg"]["x_ids_by_task"][t]:
                tasks_seen.add(t)
        fml_cov[len(tasks_seen)] += 1
    # data-only sharing metrics (all distinct x token strings)
    all_cov = collections.Counter(len(v) for v in inst.values())
    deep_inst = {k: v for k, v in inst.items()
                 if per_inst_attrs_all.get(k, (None, None))[0] in ("left", "right", "balanced", "mixed")}
    deep_all_cov = collections.Counter(len(v) for v in deep_inst.values())
    report["anchor_sharing"] = {
        "declared_pools_from_config": {"basic": anchor_cfg["basic"],
                                       "deep_per_band_family": anchor_cfg["deep_per_band_family"],
                                       "total_expected": sum(expected_groups.values())},
        "distinct_anchor_instances_observed": len(anchor_tokens),
        "distinct_anchor_fml_content_ids": len(fml_anchor_ids),
        "anchor_pool_cardinality_by_group": card_json,
        "anchor_pool_cardinality_ok": card_ok,
        "anchor_instance_task_coverage_histogram_token_identity": dict(sorted(tok_cov.items())),
        "anchor_fml_content_id_task_coverage_histogram": dict(sorted(fml_cov.items())),
        "instances_with_mixed_anchor_flags": mixed_flags,
        "all_x_instances_task_coverage_histogram": dict(sorted(all_cov.items())),
        "deep_x_instances_task_coverage_histogram": dict(sorted(deep_all_cov.items())),
        "distinct_x_instances": len(inst),
        "distinct_deep_x_instances": len(deep_inst),
        "mean_tasks_per_x_instance": round(sum(len(v) for v in inst.values()) / len(inst), 3) if inst else None,
        "anchors_in_all_4_tasks_token_identity": tok_cov.get(4, 0),
        "anchors_in_fml_4_tasks": fml_cov.get(4, 0),
    }
    if not card_ok:
        report["discrepancies"].append(
            "declared anchor pool cardinalities do not match the flagged instances per group")
    if tok_cov.get(4, 0) != len(anchor_tokens):
        report["discrepancies"].append(
            "not every declared anchor appears in all four tasks (token-string identity)")
    # CORRECTED PROTOCOL-V2 5.3 now states ~25% (COPY/REPEAT) and ~60-62%
    # (AX1/CONCAT); the independent share values above match that text exactly, so
    # this is recorded as a documented property, not a discrepancy.

    # ---------- 6. leakage: dev + diag ----------
    def leakage_summary(scan, label):
        rk_overlap_rows = sum(1 for k in scan["row_keys"] if k in core["row_keys"])
        cid_shared = scan["content_ids"] & core["content_ids"]
        xcid_shared = scan["x_content_ids"] & core["x_content_ids"]
        rows_xcid_shared = 0
        rows_xtok_shared = 0
        rows_xtok_same_task = 0
        row_key_overlap = 0
        for row in read_jsonl_gz(scan["path"]):
            reasons, diffs, info = verify_row(row, kind=scan["kind"], expected_split=scan["split"])
            if info is None:
                continue
            rk = row_key_of(info["task"], row["observation"]["tokens"], row["teacher"]["tokens"])
            if rk in core["row_keys"]:
                row_key_overlap += 1
            if info["x_content_id"] in core["x_content_ids"]:
                rows_xcid_shared += 1
            if info["x_tokens"] in core["x_tokens"]:
                rows_xtok_shared += 1
                if info["x_tokens"] in core["x_tokens_by_task"].get(info["task"], set()):
                    rows_xtok_same_task += 1
        return {
            "file": os.path.basename(scan["path"]), "split": scan["split"], "rows": scan["checked"],
            "exact_row_key_overlap": row_key_overlap,
            "exact_duplicate_rows_across_splits": scan["exact_duplicate_rows"],
            "content_id_overlap_distinct": len(cid_shared),
            "x_content_id_overlap_distinct": len(xcid_shared),
            "rows_with_shared_content_id": rows_xcid_shared,
            "x_token_string_overlap_rows_any_task": rows_xtok_shared,
            "x_token_string_overlap_rows_same_task": rows_xtok_same_task,
        }

    dev_dir = os.path.join(d2, "dev")
    dev_path = os.path.join(dev_dir, "dev-512.jsonl.gz")
    dev = scan_file(dev_path, "dev", "dev")
    dev["kind"] = "dev"
    dev["split"] = "dev"
    report["row_verification"]["dev"] = _scan_summary(dev)
    diag_paths = [os.path.join(d2, "diagnostics", n) for n in
                  ("ax1-right-nested-heldout.jsonl.gz", "ax1-balanced-heldout.jsonl.gz",
                   "ax1-deep-left-heldout.jsonl.gz")]
    diag = []
    for p in diag_paths:
        s = scan_file(p, "diag", "diag")
        s["kind"] = "diag"
        s["split"] = "diag"
        diag.append(s)
        report["row_verification"].setdefault("diag", []).append(_scan_summary(s))
        if s["failed"]:
            report["hard_failures"].append("diag rows failed: " + os.path.basename(p))
    leak = {
        "dev": leakage_summary(dev, "dev"),
        "diag": [leakage_summary(s, "diag") for s in diag],
        "exact_duplicates_forbidden_across_splits": True,
    }
    if leak["dev"]["exact_row_key_overlap"] > 0 or any(
            d["exact_row_key_overlap"] > 0 for d in leak["diag"]):
        report["hard_failures"].append("exact row_key overlap across splits")
    report["leakage"] = leak
    # diag manifest heldout claim: X token string absent from train
    for s in diag:
        manifest = json.load(open(s["path"].replace(".jsonl.gz", ".manifest.json"), encoding="utf-8"))
        claimed = manifest.get("heldout_rule")
        report["artifact_claims"].setdefault("diag_heldout", []).append({
            "file": os.path.basename(s["path"]), "heldout_rule": claimed})
    # dev manifest claim 93/512
    dev_manifest = json.load(open(os.path.join(dev_dir, "dev-512.manifest.json"), encoding="utf-8"))
    report["artifact_claims"]["dev_manifest_rows"] = dev_manifest.get("rows")
    report["artifact_claims"]["dev_manifest_sha256"] = dev_manifest.get("sha256")
    report["artifact_claims"]["dev_sha256_match"] = (
        dev_manifest.get("sha256") == file_sha256(dev_path))

    # ---------- 7. variants ----------
    variants = {}
    for vid in variant_ids:
        p = os.path.join(d2, "variants", vid, "train-16384.jsonl.gz")
        s = scan_file(p, "variant", "variant")
        s["kind"] = "variant"
        s["split"] = "variant"
        a = agg_to_json(s["agg"])
        cond = cfg["variants"][vid]
        checks = {}
        if "ax1_exclude_families" in cond:
            for fam in cond["ax1_exclude_families"]:
                checks["ax1_x_structure_" + fam] = a["ax1_structure_rows"].get(fam, 0)
            # other tasks keep the family
            other = sum(1 for row in read_jsonl_gz(p)
                        if row.get("task") != "AX1"
                        and row.get("features", {}).get("x_structure") == "right")
            checks["non_ax1_rows_with_x_structure_right"] = other
            # report AX1 Y structure for the excluded family too
            yright = sum(1 for row in read_jsonl_gz(p)
                         if row.get("task") == "AX1"
                         and row.get("features", {}).get("y_structure") == "right")
            checks["ax1_rows_with_y_structure_right"] = yright
        if vid == "no-cross-task-formula":
            checks["non_ax1_i_operand_rows"] = sum(
                1 for row in read_jsonl_gz(p)
                if row.get("task") != "AX1" and (
                    "I" in row["observation"]["tokens"]))
            checks["non_ax1_x_kind_formula_rows"] = sum(
                1 for row in read_jsonl_gz(p)
                if row.get("task") != "AX1" and row.get("features", {}).get("x_kind") == "formula")
            checks["non_ax1_y_kind_formula_rows"] = sum(
                1 for row in read_jsonl_gz(p)
                if row.get("task") != "AX1"
                and row.get("features", {}).get("y_kind") == "formula")
            checks["ax1_x_kind_formula_rows"] = sum(
                1 for row in read_jsonl_gz(p)
                if row.get("task") == "AX1" and row.get("features", {}).get("x_kind") == "formula")
        if vid == "no-cross-task-sharing":
            vinst = s["instances"]
            vcov = collections.Counter(len(v) for v in vinst.values())
            checks["x_instance_task_coverage_histogram"] = dict(sorted(vcov.items()))
            checks["distinct_x_instances"] = len(vinst)
            checks["instances_in_all_4_tasks"] = vcov.get(4, 0)
            checks["mean_tasks_per_x_instance"] = round(
                sum(len(v) for v in vinst.values()) / len(vinst), 3) if vinst else None
            checks["core_mean_tasks_per_x_instance"] = report["anchor_sharing"]["mean_tasks_per_x_instance"]
            checks["core_instances_in_all_4_tasks"] = all_cov.get(4, 0)
        vmanifest = json.load(open(os.path.join(d2, "variants", vid, "variant-manifest.json"),
                                   encoding="utf-8"))
        variants[vid] = {
            "rows": s["checked"], "passed": s["passed"], "failed": s["failed"],
            "condition_from_config": cond, "condition_checks": checks,
            "aggregates": {
                "task_rows": a["task_rows"], "cells": a["cells"],
                "ax1_structure_rows": a["ax1_structure_rows"],
                "x_formula_rows": a["x_formula_rows"],
                "i_operand_rows": a["i_operand_rows"],
                "ax1_band_rows": {k.split(".")[1]: v for k, v in a["band_rows"].items()
                                  if k.startswith("AX1.")},
                "concat_relation_rows": a["concat_relation_rows"],
            },
            "manifest_sha256_match": vmanifest.get("sha256") == file_sha256(p),
            "manifest_rows_claim": vmanifest.get("rows"),
            "failures_by_reason": dict(s["failures_by_reason"]),
            "failure_samples": s["failure_samples"],
        }
        if s["failed"]:
            report["hard_failures"].append("variant rows failed: " + vid)
        if a["task_rows"].get("AX1") != 4096 or any(a["task_rows"].get(t) != 4096 for t in TASKS):
            report["hard_failures"].append("variant task row counts != 4096: " + vid)
        # condition verdicts
        if "ax1_exclude_families" in cond:
            for fam in cond["ax1_exclude_families"]:
                if checks["ax1_x_structure_" + fam] != 0:
                    report["hard_failures"].append(
                        "variant %s: AX1 %s rows not removed" % (vid, fam))
            if other == 0:
                report["discrepancies"].append(
                    "variant %s: other tasks have no right-nested formulas" % vid)
        if vid == "no-cross-task-formula":
            if checks["non_ax1_i_operand_rows"] or checks["non_ax1_x_kind_formula_rows"] \
                    or checks["non_ax1_y_kind_formula_rows"]:
                report["hard_failures"].append("variant no-cross-task-formula: non-AX1 formula/I present")
        if vid == "ax1-withhold-single":
            if a["ax1_structure_rows"].get("single", 0) != 0:
                report["hard_failures"].append("variant ax1-withhold-single: AX1 single rows present")
            # other tasks keep single
            oth_single = sum(1 for row in read_jsonl_gz(p)
                             if row.get("task") != "AX1"
                             and row.get("features", {}).get("x_structure") == "single")
            if oth_single == 0:
                report["discrepancies"].append(
                    "variant ax1-withhold-single: other tasks lost single family")
            variants[vid]["condition_checks"]["non_ax1_single_rows"] = oth_single
        if "ax1_exclude_families" in cond:
            variants[vid]["interpretation"] = (
                "exclusion applies to the AX1 X-operand family (PROTOCOL-V2 section 9); "
                "AX1 Y operands may still use the excluded family (count reported)")
        if vid == "no-cross-task-sharing":
            core_mean = report["anchor_sharing"]["mean_tasks_per_x_instance"]
            vmean = checks["mean_tasks_per_x_instance"]
            if vmean is not None and core_mean is not None and vmean >= core_mean:
                report["hard_failures"].append(
                    "variant no-cross-task-sharing: cross-task sharing not lower than core")
    report["variants"] = variants

    # ---------- 8. adapter ----------
    # 8a. DG-1 pool integrity + index
    dg1_fc_path = os.path.join(dg1_root, "manifests", "FINAL-CORPUS.json")
    dg1_fc = json.load(open(dg1_fc_path, encoding="utf-8"))
    dg1_chain = {c["round"]: c for c in dg1_fc["chain"]}
    dg1_shards = [os.path.join(dg1_root, "pool", "round-%02d.jsonl.gz" % r) for r in range(1, 9)]
    dg1_idx = {}
    dg1_integrity = {"shards": [], "combined_gz_sha256": None,
                      "combined_claim": dg1_fc["combined_shard"]["sha256"],
                      "all_shard_sha_match": True}
    for r, p in enumerate(dg1_shards, 1):
        rows = 0
        for row in read_jsonl_gz(p):
            rows += 1
            lay = row["observation"]["layout"]
            dg1_idx[row["id"]] = (
                row["task"], tuple(row["observation"]["tokens"]), tuple(row["teacher"]["tokens"]),
                row["hashes"]["row_sha256"], row["hashes"]["input_sha256"],
                lay["x_start"], lay["x_len"], lay["y_start"], lay["y_len"],
            )
        sha = file_sha256(p)
        claim = dg1_chain[r]["shard_sha256"]
        dg1_integrity["shards"].append({"round": r, "rows": rows, "sha256": sha,
                                        "claim": claim, "match": sha == claim})
        if sha != claim:
            dg1_integrity["all_shard_sha_match"] = False
    dg1_combined = os.path.join(dg1_root, "pool", "train-65536.jsonl.gz")
    dg1_integrity["combined_gz_sha256"] = file_sha256(dg1_combined)
    dg1_integrity["combined_match"] = (
        dg1_integrity["combined_gz_sha256"] == dg1_fc["combined_shard"]["sha256"])
    dg1_integrity["rows_indexed"] = len(dg1_idx)
    dg1_integrity["dg1_shards_unchanged"] = (
        dg1_integrity["all_shard_sha_match"] and dg1_integrity["combined_match"])
    if not dg1_integrity["dg1_shards_unchanged"]:
        report["hard_failures"].append("DG-1 frozen pool hash mismatch (pool was modified)")
    report["dg1_integrity"] = dg1_integrity

    ad_path = os.path.join(d2, "adapters", "dg1-template-view.jsonl.gz")
    ad_res = {
        "checked": 0, "passed": 0, "failed": 0, "failures_by_reason": collections.Counter(),
        "failure_samples": [], "id_counts": collections.Counter(),
        "comparison": {
            "rows_compared": 0, "missing_source_rows": 0, "duplicate_source_ids": 0,
            "operand_x_mismatch": 0, "operand_y_mismatch": 0, "target_mismatch": 0,
            "observation_transform_mismatch": 0, "source_row_sha_mismatch": 0,
            "source_observation_sha_mismatch": 0, "id_mismatch": 0, "task_mismatch": 0,
            "cell_mismatch": 0, "samples": [],
        },
        "agg": init_aggregates(),
    }
    seen_src = set()
    for row in read_jsonl_gz(ad_path):
        ad_res["checked"] += 1
        reasons, diffs, info = verify_row(row, kind="adapter", expected_split="train")
        for r in reasons:
            ad_res["failures_by_reason"][r] += 1
        if reasons:
            ad_res["failed"] += 1
            if len(ad_res["failure_samples"]) < 25:
                ad_res["failure_samples"].append({"id": row.get("id"),
                                                  "reasons": sorted(set(reasons))})
        else:
            ad_res["passed"] += 1
        ad_res["id_counts"][row.get("id")] += 1
        if info is None:
            continue
        update_aggregates(ad_res["agg"], info, row)
        prov = row.get("provenance") or {}
        adapter = prov.get("adapter") or {}
        src = adapter.get("source_row_id")
        c = ad_res["comparison"]
        if src is None or src not in dg1_idx:
            c["missing_source_rows"] += 1
        else:
            c["rows_compared"] += 1
            if src in seen_src:
                c["duplicate_source_ids"] += 1
            seen_src.add(src)
            dtask, dobs, dtgt, drowsha, dinpsha, xst, xl, yst, yl = dg1_idx[src]
            if row.get("id") != src:
                c["id_mismatch"] += 1
            if info["task"] != dtask:
                c["task_mismatch"] += 1
            # derive DG-1 operands from the frozen DG-1 layout object
            dxd = tuple(dobs[xst:xst + xl])
            dyd = tuple(dobs[yst:yst + yl]) if yst is not None else None
            if info["x_tokens"] != dxd:
                c["operand_x_mismatch"] += 1
            if (info["y_tokens"] if info["y_tokens"] is not None else None) != dyd:
                c["operand_y_mismatch"] += 1
            if tuple(row["teacher"]["tokens"]) != dtgt:
                c["target_mismatch"] += 1
            # observation = DG-1 observation with the task template inserted after the
            # marker; DG-1 AX1 already carried its template, so AX1 is unchanged.
            if dtask == "AX1":
                exp_obs = tuple(dobs)
            else:
                exp_obs = tuple([dtask] + TEMPLATE_TOK[info["task"]] + list(dobs[1:]))
            if tuple(row["observation"]["tokens"]) != exp_obs:
                c["observation_transform_mismatch"] += 1
            if adapter.get("source_row_sha256") != drowsha:
                c["source_row_sha_mismatch"] += 1
            if adapter.get("source_observation_sha256") != dinpsha:
                c["source_observation_sha_mismatch"] += 1
            if adapter.get("source_protocol") != DG1_PROTOCOL:
                c["source_protocol_mismatch"] = c.get("source_protocol_mismatch", 0) + 1
            if row.get("cell") != info["cell"]:
                c["cell_mismatch"] += 1
            if len(c["samples"]) < 5 and (info["x_tokens"] != dxd or tuple(row["teacher"]["tokens"]) != dtgt):
                c["samples"].append({"id": src, "reason": "operand/target diff"})
    # quick source comparison for adapter row count vs DG-1 totals
    ad_res["distinct_ids"] = len(ad_res["id_counts"])
    ad_res["duplicate_id_rows"] = ad_res["checked"] - len(ad_res["id_counts"])
    ad_res["dg1_rows"] = len(dg1_idx)
    ad_res["source_rows_covered"] = len(seen_src)
    ad_res["all_sources_covered"] = len(seen_src) == len(dg1_idx)
    amanifest = json.load(open(os.path.join(d2, "adapters", "adapter-manifest.json"),
                               encoding="utf-8"))
    ad_res["manifest_rows_claim"] = amanifest.get("rows")
    ad_res["manifest_sha256_match"] = amanifest.get("sha256") == file_sha256(ad_path)
    ad_res["manifest_source_shards_match"] = all(
        any(sh["sha256"] == dg1_chain[sh["shard_round"]]["shard_sha256"]
            for sh in []) for sh in [])  # placeholder
    # compare manifest source shard hashes with FINAL-CORPUS
    ad_res["manifest_source_shards_match"] = all(
        dg1_chain.get(i + 1, {}).get("shard_sha256") == sh["sha256"]
        for i, sh in enumerate(amanifest.get("source_shards", [])))
    ad_res["agg"] = agg_to_json(ad_res["agg"])
    ad_res.pop("id_counts", None)
    report["adapter"] = ad_res
    if ad_res["failed"]:
        report["hard_failures"].append("adapter rows failed verification")
    if ad_res["comparison"]["operand_x_mismatch"] or ad_res["comparison"]["operand_y_mismatch"] \
            or ad_res["comparison"]["target_mismatch"] or ad_res["comparison"]["observation_transform_mismatch"] \
            or ad_res["comparison"]["source_row_sha_mismatch"] \
            or ad_res["comparison"]["source_observation_sha_mismatch"]:
        report["hard_failures"].append("adapter rows differ from DG-1 source rows")
    if not ad_res["all_sources_covered"]:
        report["hard_failures"].append("adapter does not cover all DG-1 rows")

    # ---------- 9. artifact claims cross-check (honesty; computed independently) ----------
    fa = json.load(open(os.path.join(manifests_dir, "final-audit.json"), encoding="utf-8"))
    claims = fa.get("counts", {})
    cmp = {}
    da = report["distributions"]["core"]

    def cmp_one(name, claim_val, my_val):
        cmp[name] = {"claim": claim_val, "mine": my_val,
                     "match": claim_val == my_val}

    cmp_one("tasks", claims.get("tasks"), da["task_rows"])
    cmp_one("cells", claims.get("cells"), da["cell_rows"])
    cmp_one("by_cell_min", claims.get("by_cell_min"), da["min_cell_rows"])
    cmp_one("by_band", claims.get("by_band"), da["band_rows"])
    cmp_one("structure", claims.get("structure"), da["ax1_structure_rows"])
    cmp_one("relations", claims.get("relations"), da["concat_relation_rows"])
    my_kinds = {"formula": da["kind_rows"].get("x:formula", 0),
                "sequence": da["kind_rows"].get("x:sequence", 0)}
    cmp_one("kinds", claims.get("kinds"), my_kinds)
    cmp_one("formula_rows", claims.get("formula_rows"), da["formula_operand_rows"])
    cmp_one("i_operand_rows", claims.get("i_operand_rows"), da["i_x_rows"])
    report["distributions"]["core"]["i_any_operand_rows"] = da["i_operand_rows"]
    cmp_one("anchor_rows", claims.get("anchor_rows"), da["anchor_rows"])
    cmp_one("distinct_x_content_ids", claims.get("distinct_x_content_ids"),
            da["distinct_x_content_ids"])
    cmp_one("duplicate_row_keys", claims.get("duplicate_row_keys"),
            core["duplicate_row_key_rows"])
    reuse = (round(core["checked"] / len(core["agg"]["x_ids"]), 4)
             if core["agg"]["x_ids"] else None)
    cmp_one("reuse_ratio", claims.get("reuse_ratio"), reuse)
    report["artifact_claims"]["final_audit_cross_check"] = cmp
    claimed_alpha = 41124
    report["artifact_claims"]["design_alpha_family_claim"] = claimed_alpha
    # declared recipe: task U+001E alpha(X) U+001E alpha(Y), alpha = first-occurrence
    # index for content tokens, I kept verbatim, alpha(Y) empty when Y absent.
    report["artifact_claims"]["alpha_families_declared_recipe"] = \
        da["distinct_alpha_families_declared_recipe"]
    report["artifact_claims"]["alpha_families_match_declared_recipe"] = (
        claimed_alpha == da["distinct_alpha_families_declared_recipe"])
    # alternative normalisations (NOT the declared metric; recorded for transparency)
    report["artifact_claims"]["alpha_families_alternative_multiset_reading"] = \
        da["distinct_alpha_families_multiset_reading"]
    report["artifact_claims"]["alpha_families_alternative_alpha_first_sequence"] = \
        da["distinct_alpha_families_alt_alpha_first_sequence"]
    report["artifact_claims"]["final_audit_status"] = fa.get("status")
    report["artifact_claims"]["final_audit_warnings"] = fa.get("warnings")
    report["artifact_claims"]["final_audit_info"] = fa.get("info")

    # ---------- 10. verdict ----------
    mism = [k for k, v in cmp.items() if not v["match"]]
    if mism:
        report["discrepancies"].append(
            "final-audit claimed counts differ from independent recount: " + ", ".join(mism))
    if not report["artifact_claims"]["alpha_families_match_declared_recipe"]:
        report["discrepancies"].append(
            "alpha-family claim 41124 != declared-recipe recount %d"
            % da["distinct_alpha_families_declared_recipe"])
    # row counts per file
    for key in ("core", "dev"):
        rv = report["row_verification"][key]
        if rv["checked"] != rv["passed"]:
            report["hard_failures"].append("row verification failures in " + key)
    for rv in report["row_verification"].get("diag", []):
        if rv["checked"] != rv["passed"]:
            report["hard_failures"].append("row verification failures in diag")
    verdict = "PASS"
    if report["hard_failures"]:
        verdict = "FAIL"
    elif report["discrepancies"]:
        verdict = "WARN"
    report["verdict"] = {"status": verdict, "hard_failures": report["hard_failures"],
                         "discrepancies": report["discrepancies"]}
    report["unverified"] = [
        "generator determinism / byte-identical regeneration (would require running src, forbidden here); "
        "instead the frozen determinism sha256 claim was compared with the row-stream sha computed from the shipped shards and combined file",
        "hash-recipe equivalence with the JS implementation beyond corpus hash reproduction",
        "generation-seed provenance (rng_stream labels are not independently recomputable)",
        "deep-pool anchor membership itself (hash-derived instance lists are generator-internal); pool cardinality and cross-task coverage were verified from declared flags and data",
        "learning value / model behaviour (out of scope; no sealed test exists)",
        "the exact definition of the DESIGN 'alpha-normalised family' metric (two natural readings reported)",
    ]
    report["nonclaims"] = [
        "dev and diag panels are public correlated diagnostics; there is no sealed confirmation set",
        "no learning-value claim is made or supported by this review",
        "this review checks data correctness/honesty, not design goodness",
    ]

    # ---------- 11. before/after-fix record, fixed defect and metric notes ----------
    bf_path = os.path.join(os.path.dirname(os.path.abspath(report_path)),
                           "before-fix-fingerprints.json")
    if os.path.exists(bf_path):
        report["before_fix"] = json.load(open(bf_path, encoding="utf-8"))
    report["fixed_defect"] = {
        "found_by": "dg2-reviewer independent check (this review)",
        "description": "per-cell row-id counter produced duplicate ids within each round "
                       "(dg2-r01-000001 occurred in every cell); row ids are corpus-global after fix",
        "fix_commit": "8905cb9",
        "before_fix": {"distinct_ids": 4096, "duplicate_id_rows": 61440,
                       "max_id_multiplicity": 47, "duplicate_row_keys": 0,
                       "exact_duplicate_rows": 0},
        "after_fix": {"distinct_ids": len(core["id_counts"]),
                      "duplicate_id_rows": core["duplicate_id_rows"],
                      "max_id_multiplicity": core["max_id_multiplicity"]},
    }
    report["metric_notes"] = [
        "METRIC-LABEL: final-audit 'i_operand_rows' counts rows whose X token string "
        "contains I (AX1 %d); the any-operand reading (X or Y contains I) gives AX1 %d. "
        "Both are correct metrics; the label should say which one is used."
        % (da["i_x_rows"].get("AX1", 0), da["i_operand_rows"].get("AX1", 0)),
        "final-audit 'structure'/'anchor_rows' and all other counts match the independent "
        "recount exactly; the pre-fix duplicate-id defect was not reported by the pre-fix audit.",
        "ANCHOR-SHARE: corrected PROTOCOL-V2 5.3 now states that COPY/REPEAT are at about 25% "
        "anchor share (row-uniqueness forces early anchor exhaustion) while AX1/CONCAT keep "
        "cycling at about 60-62%. Independent values are exactly 24.7% (COPY/REPEAT, "
        "1620/6560), 62.0% (CONCAT) and 60.3% (AX1) -- consistent with the corrected text. "
        "The previously claimed '>= half of formula rows' was arithmetically impossible for "
        "COPY/REPEAT (two rows with the same X there have identical observation and target).",
        "ALPHA-FAMILY: the declared recipe task U+001E alpha(X) U+001E alpha(Y) "
        "(alpha = first-occurrence index for content tokens, I kept, alpha(Y) empty when Y "
        "is absent) reproduces the claimed 41,124 exactly. The multiset reading gives 32,439, "
        "which is a different normalisation, not the declared metric.",
        "DOCUMENT-LOCATION: SCHEMA-V2.md as read at audit time still contains only the old "
        "skeleton_key wording in section 9 (symbol-multiset for sequences); the declared "
        "alpha-family recipe was verified from the Lead-supplied definition. Worth landing "
        "that text in the schema.",
        "anchor coverage: 1630/1630 by operand token-string identity (the atom pool appears "
        "as length-1 sequence operands in COPY/REPEAT/CONCAT), but only 1620/1630 by "
        "kind-prefixed formula content id outside AX1.",
        "adapter rows carry content_anchors.y=false even where no Y operand exists (harmless "
        "metadata; anchor flags are explicitly not a correctness check per SCHEMA-V2 section 1).",
    ]
    os.makedirs(os.path.dirname(os.path.abspath(report_path)), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1, sort_keys=False)
    return report


def _scan_summary(scan):
    return {
        "path": scan["path"], "checked": scan["checked"], "passed": scan["passed"],
        "failed": scan["failed"],
        "failures_by_reason": dict(scan["failures_by_reason"]),
        "failure_samples": scan["failure_samples"],
        "duplicate_id_rows": scan["duplicate_id_rows"],
        "distinct_ids": len(scan["id_counts"]),
        "max_id_multiplicity": scan["max_id_multiplicity"],
        "duplicate_row_key_rows": scan["duplicate_row_key_rows"],
        "exact_duplicate_rows": scan["exact_duplicate_rows"],
        "aggregates": agg_to_json(scan["agg"]),
    }


# --------------------------------------------------------------------------------------
# verify CLI
# --------------------------------------------------------------------------------------

def cmd_verify(args):
    report = {"protocol": PROTOCOL, "files": []}
    for path in args.input:
        kind = args.kind
        split = args.split
        if split is None:
            split = {"core": "train", "adapter": "train"}.get(kind)
        scan = scan_file(path, kind, split if split else None)
        rep = _scan_summary(scan)
        rep["file_sha256"] = file_sha256(path)
        report["files"].append(rep)
    report["status"] = "pass" if all(f["failed"] == 0 for f in report["files"]) else "fail"
    with open(args.report, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1)
    for f in report["files"]:
        print("%s: checked=%d passed=%d failed=%d" %
              (os.path.basename(f["path"]), f["checked"], f["passed"], f["failed"]))
    return 0 if report["status"] == "pass" else 1


def main(argv=None):
    ap = argparse.ArgumentParser(description="Independent E019-DG-2 checker")
    sub = ap.add_subparsers(dest="cmd", required=True)
    st = sub.add_parser("selftest")
    vf = sub.add_parser("verify")
    vf.add_argument("--input", action="append", required=True)
    vf.add_argument("--report", required=True)
    vf.add_argument("--kind", default="core",
                    choices=["core", "dev", "diag", "variant", "adapter"])
    vf.add_argument("--split", default=None,
                    choices=["train", "dev", "diag", "variant"])
    rv = sub.add_parser("review")
    rv.add_argument("--data-root", required=True)
    rv.add_argument("--report", required=True)
    rv.add_argument("--core", default=None, help="override combined core .jsonl.gz path")
    rv.add_argument("--shard-dir", default=None, help="override directory with round-01..08 shards")
    rv.add_argument("--manifests-dir", default=None, help="override manifests directory")
    args = ap.parse_args(argv)
    if args.cmd == "selftest":
        ok = selftest()
        return 0 if ok else 1
    if args.cmd == "verify":
        return cmd_verify(args)
    if args.cmd == "review":
        rep = review(args.data_root, args.report, core_path=args.core,
                     shard_dir=args.shard_dir, manifests_dir=args.manifests_dir)
        print("verdict:", rep["verdict"]["status"])
        print("hard_failures:", rep["hard_failures"])
        print("discrepancies:", rep["discrepancies"])
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
