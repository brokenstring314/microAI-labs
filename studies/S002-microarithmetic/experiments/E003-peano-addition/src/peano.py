"""Trusted rewrite kernel for recursive Peano addition."""
from __future__ import annotations
from dataclasses import dataclass
from typing import Iterator, TypeAlias

@dataclass(frozen=True, slots=True)
class Zero: pass

@dataclass(frozen=True, slots=True)
class Var:
    name: str

@dataclass(frozen=True, slots=True)
class Succ:
    inner: "Term"

@dataclass(frozen=True, slots=True)
class Add:
    left: "Term"
    right: "Term"

Term: TypeAlias = Zero | Var | Succ | Add

class InvalidRewrite(ValueError): pass

@dataclass(frozen=True, slots=True)
class Action:
    rule_id: str
    path: tuple[str, ...] = ()

RULE_IDS = ("ADD_ZERO", "ADD_SUCC")

def from_int(value: int) -> Term:
    if value < 0: raise ValueError("Peano naturals are non-negative")
    term: Term = Zero()
    for _ in range(value): term = Succ(term)
    return term

def to_int(term: Term) -> int:
    if isinstance(term, Zero): return 0
    if isinstance(term, Succ): return 1 + to_int(term.inner)
    raise ValueError("term is not a closed Peano numeral")

def term_to_obj(term: Term) -> dict:
    if isinstance(term, Zero): return {"kind": "zero"}
    if isinstance(term, Var): return {"kind": "var", "name": term.name}
    if isinstance(term, Succ): return {"kind": "succ", "inner": term_to_obj(term.inner)}
    if isinstance(term, Add):
        return {"kind": "add", "left": term_to_obj(term.left), "right": term_to_obj(term.right)}
    raise TypeError(type(term))

def term_from_obj(obj: dict) -> Term:
    kind = obj["kind"]
    if kind == "zero": return Zero()
    if kind == "var": return Var(obj["name"])
    if kind == "succ": return Succ(term_from_obj(obj["inner"]))
    if kind == "add": return Add(term_from_obj(obj["left"]), term_from_obj(obj["right"]))
    raise ValueError(f"unknown term kind: {kind!r}")

def iter_paths(term: Term, path: tuple[str, ...] = ()) -> Iterator[tuple[tuple[str, ...], Term]]:
    yield path, term
    if isinstance(term, Succ):
        yield from iter_paths(term.inner, path + ("inner",))
    elif isinstance(term, Add):
        yield from iter_paths(term.left, path + ("left",))
        yield from iter_paths(term.right, path + ("right",))

def candidate_actions(term: Term) -> list[Action]:
    # Deliberately unfiltered: the policy sees invalid rule/path combinations too.
    return [Action(rule, path) for path, _ in iter_paths(term) for rule in RULE_IDS]

def legal_actions(term: Term, path: tuple[str, ...] = ()) -> list[Action]:
    # Trusted pattern matcher used by the teacher and verifier, not as a policy mask.
    out: list[Action] = []
    if isinstance(term, Add):
        if isinstance(term.right, Zero): out.append(Action("ADD_ZERO", path))
        elif isinstance(term.right, Succ): out.append(Action("ADD_SUCC", path))
        out.extend(legal_actions(term.left, path + ("left",)))
        out.extend(legal_actions(term.right, path + ("right",)))
    elif isinstance(term, Succ):
        out.extend(legal_actions(term.inner, path + ("inner",)))
    return out

def _get(term: Term, path: tuple[str, ...]) -> Term:
    cur = term
    for p in path:
        if p == "inner" and isinstance(cur, Succ): cur = cur.inner
        elif p == "left" and isinstance(cur, Add): cur = cur.left
        elif p == "right" and isinstance(cur, Add): cur = cur.right
        else: raise InvalidRewrite(f"invalid path {path!r}")
    return cur

def _replace(term: Term, path: tuple[str, ...], new: Term) -> Term:
    if not path: return new
    head, *tail = path
    rest = tuple(tail)
    if head == "inner" and isinstance(term, Succ): return Succ(_replace(term.inner, rest, new))
    if head == "left" and isinstance(term, Add): return Add(_replace(term.left, rest, new), term.right)
    if head == "right" and isinstance(term, Add): return Add(term.left, _replace(term.right, rest, new))
    raise InvalidRewrite(f"invalid path {path!r}")

def apply_action(term: Term, action: Action) -> Term:
    node = _get(term, action.path)
    if action.rule_id == "ADD_ZERO" and isinstance(node, Add) and isinstance(node.right, Zero):
        replacement = node.left
    elif action.rule_id == "ADD_SUCC" and isinstance(node, Add) and isinstance(node.right, Succ):
        replacement = Succ(Add(node.left, node.right.inner))
    else:
        raise InvalidRewrite(f"{action.rule_id} does not match at {action.path!r}")
    return _replace(term, action.path, replacement)

def action_to_obj(action: Action) -> dict:
    return {"rule_id": action.rule_id, "path": list(action.path)}

def action_from_obj(obj: dict) -> Action:
    return Action(obj["rule_id"], tuple(obj["path"]))

def make_teacher_certificate(left: int, right: int) -> dict:
    if left < 0 or right < 0: raise ValueError("Peano naturals are non-negative")
    state: Term = Add(from_int(left), from_int(right))
    start, steps = state, []
    while True:
        redexes = legal_actions(state)
        if not redexes: break
        if len(redexes) != 1: raise RuntimeError(f"expected one redex, found {len(redexes)}")
        action = redexes[0]
        next_state = apply_action(state, action)
        steps.append({"before": term_to_obj(state), "action": action_to_obj(action), "after": term_to_obj(next_state)})
        state = next_state
    return {"schema_version": 1, "system": "peano-addition-recursive-definitions-v1",
            "start": term_to_obj(start), "steps": steps, "final": term_to_obj(state)}

def replay_certificate(certificate: dict) -> int:
    if certificate.get("schema_version") != 1: raise ValueError("unsupported certificate schema")
    current = term_from_obj(certificate["start"])
    for i, step in enumerate(certificate["steps"]):
        if term_from_obj(step["before"]) != current: raise ValueError(f"step {i}: before mismatch")
        nxt = apply_action(current, action_from_obj(step["action"]))
        if nxt != term_from_obj(step["after"]): raise ValueError(f"step {i}: after mismatch")
        current = nxt
    if current != term_from_obj(certificate["final"]): raise ValueError("final mismatch")
    if legal_actions(current): raise ValueError("certificate stopped before normal form")
    return to_int(current)
