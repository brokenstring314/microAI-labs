"""Bounded exploration environment. Policies never receive benchmark goals."""
from itertools import product
from dataclasses import dataclass, asdict

from .kernel import Arena, Kernel, Action


@dataclass
class Metrics:
    steps: int = 0
    ax_candidates: int = 0
    mp_candidates: int = 0
    mp_index_checks: int = 0
    duplicates: int = 0
    choice_entries: int = 0
    ax_steps: int = 0
    mp_steps: int = 0


class Environment:
    def __init__(self, atoms=("p", "q"), max_steps=500):
        self.arena = Arena()
        a = self.arena
        base = [a.atom(s) for s in atoms] + [a.bot]
        # Fixed pool is a declared search restriction, not a logical axiom.
        self.pool = tuple(base + [a.imp(x, y) for x, y in product(base, repeat=2)])
        self.kernel = Kernel(a)
        self.max_steps = max_steps
        self.metrics = Metrics()
        self.available = []
        self.waiting = {}
        self.mp = []
        for op, n in [("AX1", 2), ("AX2", 3), ("AX3", 2)]:
            self.available.extend(Action(op, args) for args in product(self.pool, repeat=n))
        self.metrics.ax_candidates = len(self.available)
        self.used = set()

    def choices(self):
        """Fixed shared interface. Candidate enumeration is not O(1)."""
        self.metrics.choice_entries += len(self.available) + len(self.mp)
        return tuple(self.available), tuple(self.mp)

    def step(self, action):
        if self.metrics.steps >= self.max_steps:
            raise ValueError("budget exhausted")
        if action in self.used:
            raise ValueError("action already executed")
        seq = self.mp if action.op == "MP" else self.available
        if action not in seq:
            raise ValueError("action outside candidate pool")
        seq.remove(action)
        self.used.add(action)
        self.metrics.steps += 1
        if action.op == "MP":
            self.metrics.mp_steps += 1
        else:
            self.metrics.ax_steps += 1
        k = self.kernel
        pid, new = k.apply(action)
        if not new:
            self.metrics.duplicates += 1
            return pid, False
        f = k.proofs[pid].formula
        n = self.arena.nodes[f]
        for q in self.waiting.get(f, ()):
            self.metrics.mp_index_checks += 1
            self._offer(pid, q)
        if n.kind == "imp":
            self.metrics.mp_index_checks += 1
            self.waiting.setdefault(n.left, []).append(pid)
            if n.left in k.by_formula:
                self._offer(k.by_formula[n.left], pid)
        return pid, True

    def _offer(self, p, q):
        action = Action("MP", (p, q))
        if action not in self.used and action not in self.mp:
            self.mp.append(action)
            self.metrics.mp_candidates += 1

    def summary(self):
        return {
            **asdict(self.metrics),
            "theorems": len(self.kernel.proofs),
            "derived": sum(p.action.op == "MP" for p in self.kernel.proofs),
            "dag_nodes": len(self.arena.nodes),
            "remaining_axioms": len(self.available),
            "remaining_mp": len(self.mp),
        }
