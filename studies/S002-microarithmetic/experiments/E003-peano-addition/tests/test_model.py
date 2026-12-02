import unittest
import torch
from model import PeanoPolicy, collate_sequences, encode_candidate, parameter_count
from peano import Add, candidate_actions, from_int

class PeanoPolicyTests(unittest.TestCase):
    def test_exact_parameter_budget(self):
        self.assertEqual(parameter_count(PeanoPolicy()), 9937)
    def test_candidate_scorer_shape(self):
        term = Add(from_int(2), from_int(3))
        actions = candidate_actions(term)
        sequences = [encode_candidate(term, action) for action in actions]
        tokens, lengths = collate_sequences(sequences)
        logits = PeanoPolicy()(tokens, lengths)
        self.assertEqual(tuple(logits.shape), (len(actions),))
        self.assertTrue(torch.isfinite(logits).all().item())

if __name__ == "__main__": unittest.main()
