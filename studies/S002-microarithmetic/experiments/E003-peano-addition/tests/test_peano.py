import unittest
from peano import (Action, Add, InvalidRewrite, Succ, Zero, apply_action, from_int,
                   legal_actions, make_teacher_certificate, replay_certificate, to_int)

class PeanoKernelTests(unittest.TestCase):
    def test_integer_round_trip(self):
        for n in (0, 1, 2, 5, 17, 64): self.assertEqual(to_int(from_int(n)), n)
    def test_add_zero(self):
        self.assertEqual(apply_action(Add(from_int(3), Zero()), Action("ADD_ZERO")), from_int(3))
    def test_add_successor(self):
        term = Add(from_int(2), Succ(from_int(1)))
        self.assertEqual(apply_action(term, Action("ADD_SUCC")), Succ(Add(from_int(2), from_int(1))))
    def test_rewrite_under_successor(self):
        term = Succ(Add(from_int(1), Succ(Zero())))
        self.assertEqual(apply_action(term, Action("ADD_SUCC", ("inner",))),
                         Succ(Succ(Add(from_int(1), Zero()))))
    def test_invalid_rule_rejected(self):
        with self.assertRaises(InvalidRewrite):
            apply_action(Add(from_int(1), Succ(Zero())), Action("ADD_ZERO"))
    def test_certificate_replays(self):
        cert = make_teacher_certificate(2, 3)
        self.assertEqual(len(cert["steps"]), 4)
        self.assertEqual(replay_certificate(cert), 5)
    def test_tampered_certificate_rejected(self):
        cert = make_teacher_certificate(2, 3)
        cert["steps"][0]["after"] = {"kind": "zero"}
        with self.assertRaises(ValueError): replay_certificate(cert)
    def test_ground_addition_has_one_redex(self):
        for a in range(5):
            for b in range(5):
                state = Add(from_int(a), from_int(b))
                while legal_actions(state):
                    actions = legal_actions(state)
                    self.assertEqual(len(actions), 1)
                    state = apply_action(state, actions[0])
                self.assertEqual(to_int(state), a + b)

if __name__ == "__main__": unittest.main()
