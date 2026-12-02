"""Zero-parameter reference policies. No theorem targets are exposed."""
import random


class RandomPolicy:
    def __init__(self, seed=0):
        self.rng = random.Random(seed)
        self.scored = 0

    def choose(self, env):
        ax, mp = env.choices()
        if not ax and not mp:
            return None
        return self.rng.choice(mp if mp and (not ax or self.rng.random() < 0.5) else ax)


class AgendaPolicy:
    """Deterministic enumeration with priority to MP; not exhaustive BFS."""
    def __init__(self, seed=0):
        self.scored = 0

    def choose(self, env):
        ax, mp = env.choices()
        return (mp or ax or (None,))[0]


class SmallPolicy:
    """Hand-designed size heuristic; same candidate sets, no goal oracle."""
    def __init__(self, seed=0):
        self.scored = 0

    def choose(self, env):
        ax, mp = env.choices()
        choices = mp or ax
        if not choices:
            return None
        sizes = env.arena.sizes()
        k = env.kernel

        def score(action):
            self.scored += 1
            if action.op == "MP":
                f = k.proofs[action.args[1]].formula
                out = env.arena.nodes[f].right
                return (out in k.by_formula, sizes[out])
            s = [sizes[i] for i in action.args]
            return {
                "AX1": lambda: 2 + 2 * s[0] + s[1],
                "AX2": lambda: 6 + 3 * s[0] + 2 * s[1] + 2 * s[2],
                "AX3": lambda: 7 + 2 * s[0] + 2 * s[1],
            }[action.op]()

        return min(choices, key=score)
