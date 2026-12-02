"""Evaluation-only named goals. They are not inserted into the search pool."""
from .kernel import Arena


def targets(a):
    p, q = a.atom("p"), a.atom("q")
    I, N = a.imp, a.neg
    return {
        "identity_p": I(p, p),
        "identity_q": I(q, q),
        "double_neg_intro": I(p, N(N(p))),
        "double_neg_elim": I(N(N(p)), p),
        "explosion": I(a.bot, p),
        "contraposition": I(I(p, q), I(N(q), N(p))),
        "swap": I(I(p, I(q, p)), I(q, I(p, p))),
    }


def evaluate(kernel):
    # Compare structures without mutating the search arena.
    a = Arena()
    t = targets(a)

    def structural(arena, i, memo):
        if i not in memo:
            n = arena.nodes[i]
            memo[i] = (
                n.kind,
                structural(arena, n.left, memo),
                structural(arena, n.right, memo),
            ) if n.kind == "imp" else (n.kind, n.left)
        return memo[i]

    memo = {}
    found = {structural(kernel.arena, f, memo): p for f, p in kernel.by_formula.items()}
    return {
        name: (len(kernel.dependencies(found[key])) if key in found else None)
        for name, formula in t.items()
        for key in [structural(a, formula, {})]
    }
