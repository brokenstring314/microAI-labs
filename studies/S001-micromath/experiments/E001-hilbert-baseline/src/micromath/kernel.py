"""Trusted fragment: classical propositional Hilbert calculus, no solver."""
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Node:
    kind: str
    left: int | str | None = None
    right: int | None = None


class Arena:
    def __init__(self):
        self.nodes = []
        self.index = {}
        self.bot = self._intern(Node("bot"))

    def _intern(self, node):
        if node not in self.index:
            self.index[node] = len(self.nodes)
            self.nodes.append(node)
        return self.index[node]

    def check(self, i):
        if type(i) is not int or not 0 <= i < len(self.nodes):
            raise ValueError("invalid formula ID")

    def atom(self, name):
        if not isinstance(name, str) or not name or not name.isidentifier():
            raise ValueError("invalid atom")
        return self._intern(Node("atom", name))

    def imp(self, a, b):
        self.check(a)
        self.check(b)
        return self._intern(Node("imp", a, b))

    def neg(self, a):
        return self.imp(a, self.bot)

    def show(self, i):
        self.check(i)
        n = self.nodes[i]
        if n.kind == "bot":
            return "⊥"
        if n.kind == "atom":
            return n.left
        return f"({self.show(n.left)} → {self.show(n.right)})"

    def sizes(self):
        # Expanded tree size; DAG nodes are stored in topological order.
        sizes = []
        for n in self.nodes:
            sizes.append(1 + sizes[n.left] + sizes[n.right] if n.kind == "imp" else 1)
        return sizes


@dataclass(frozen=True, slots=True)
class Action:
    op: str
    args: tuple[int, ...]


@dataclass(frozen=True, slots=True)
class Proof:
    action: Action
    formula: int


class Kernel:
    ARITY = {"AX1": 2, "AX2": 3, "AX3": 2, "MP": 2}

    def __init__(self, arena):
        self.arena = arena
        self.proofs = []
        self.by_formula = {}

    def conclusion(self, action):
        """Compute conclusion; MP operands are proof IDs, not formula IDs."""
        op, args = action.op, action.args
        if op not in self.ARITY or len(args) != self.ARITY[op]:
            raise ValueError("bad instruction")
        a = self.arena
        I = a.imp
        if op == "MP":
            if any(type(i) is not int or not 0 <= i < len(self.proofs) for i in args):
                raise ValueError("unproven premise")
            p, q = (self.proofs[i].formula for i in args)
            n = a.nodes[q]
            if n.kind != "imp" or n.left != p:
                raise ValueError("MP mismatch")
            return n.right
        for i in args:
            a.check(i)
        if op == "AX1":
            x, y = args
            return I(x, I(y, x))
        if op == "AX2":
            x, y, z = args
            return I(I(x, I(y, z)), I(I(x, y), I(x, z)))
        x, y = args
        return I(I(a.neg(x), a.neg(y)), I(y, x))

    def apply(self, action):
        formula = self.conclusion(action)
        if formula in self.by_formula:
            return self.by_formula[formula], False
        idx = len(self.proofs)
        self.proofs.append(Proof(action, formula))
        self.by_formula[formula] = idx
        return idx, True

    def dependencies(self, pid):
        if type(pid) is not int or not 0 <= pid < len(self.proofs):
            raise ValueError("invalid proof")
        todo, seen = [pid], set()
        while todo:
            i = todo.pop()
            if i in seen:
                continue
            seen.add(i)
            p = self.proofs[i]
            if p.action.op == "MP":
                todo.extend(p.action.args)
        return sorted(seen)

    def export(self):
        return {
            "version": 1,
            "nodes": [[n.kind, n.left, n.right] for n in self.arena.nodes],
            "proofs": [
                {"op": p.action.op, "args": list(p.action.args), "formula": p.formula}
                for p in self.proofs
            ],
        }

    @classmethod
    def replay(cls, data):
        if data["version"] != 1:
            raise ValueError("unknown format")
        a = Arena()
        for i, (kind, left, right) in enumerate(data["nodes"]):
            if kind == "bot" and left is None and right is None:
                j = a.bot
            elif kind == "atom" and right is None:
                j = a.atom(left)
            elif kind == "imp" and type(left) is int and type(right) is int and 0 <= left < i and 0 <= right < i:
                j = a.imp(left, right)
            else:
                raise ValueError("bad node")
            if i != j:
                raise ValueError("noncanonical arena")
        if not data["nodes"]:
            raise ValueError("missing bot")
        k = cls(a)
        for i, proof in enumerate(data["proofs"]):
            size = len(a.nodes)
            pid, new = k.apply(Action(proof["op"], tuple(proof["args"])))
            if not new or pid != i or k.proofs[pid].formula != proof["formula"] or len(a.nodes) != size:
                raise ValueError("invalid proof record")
        return k
