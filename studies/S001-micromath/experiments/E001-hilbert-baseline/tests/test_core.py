import copy
import unittest
from itertools import product

from micromath.kernel import Arena, Kernel, Action
from micromath.env import Environment
from micromath.policies import RandomPolicy, AgendaPolicy, SmallPolicy
from micromath.benchmark import evaluate


class TestKernel(unittest.TestCase):
    def test_identity(self):
        arena = Arena()
        p = arena.atom("p")
        pp = arena.imp(p, p)
        kernel = Kernel(arena)
        x, _ = kernel.apply(Action("AX1", (p, p)))
        y, _ = kernel.apply(Action("AX1", (p, pp)))
        z, _ = kernel.apply(Action("AX2", (p, pp, p)))
        w, _ = kernel.apply(Action("MP", (y, z)))
        out, _ = kernel.apply(Action("MP", (x, w)))
        self.assertEqual(kernel.proofs[out].formula, pp)
        self.assertEqual(len(kernel.dependencies(out)), 5)
        self.assertEqual(Kernel.replay(kernel.export()).export(), kernel.export())

        bad = copy.deepcopy(kernel.export())
        bad["proofs"][-1]["formula"] = arena.bot
        with self.assertRaises(ValueError):
            Kernel.replay(bad)
        with self.assertRaises(ValueError):
            kernel.apply(Action("MP", (x, y)))
        with self.assertRaises(ValueError):
            kernel.apply(Action("MP", (999, z)))

    def test_axiom_semantics(self):
        arena = Arena()
        p, q, r = [arena.atom(x) for x in "pqr"]
        kernel = Kernel(arena)
        for op, args in [("AX1", (p, q)), ("AX2", (p, q, r)), ("AX3", (p, q))]:
            kernel.apply(Action(op, args))
        # Truth table is a test oracle only; it is never exposed to search policies.
        for values in product([False, True], repeat=3):
            assignment = dict(zip("pqr", values))
            evaluated = []
            for node in arena.nodes:
                evaluated.append(
                    False if node.kind == "bot"
                    else assignment[node.left] if node.kind == "atom"
                    else not evaluated[node.left] or evaluated[node.right]
                )
            self.assertTrue(all(evaluated[p.formula] for p in kernel.proofs))

    def test_env(self):
        for policy_type in (RandomPolicy, AgendaPolicy, SmallPolicy):
            env = Environment(max_steps=60)
            policy = policy_type(7)
            for _ in range(60):
                env.step(policy.choose(env))
            self.assertEqual(env.metrics.steps, 60)
            self.assertEqual(Kernel.replay(env.kernel.export()).export(), env.kernel.export())
            snapshot = env.kernel.export()
            evaluate(env.kernel)
            self.assertEqual(snapshot, env.kernel.export())
            with self.assertRaises(ValueError):
                env.step(policy.choose(env))

    def test_seed(self):
        def run():
            env = Environment(max_steps=50)
            policy = RandomPolicy(42)
            for _ in range(50):
                env.step(policy.choose(env))
            return env.kernel.export()
        self.assertEqual(run(), run())


if __name__ == "__main__":
    unittest.main()
