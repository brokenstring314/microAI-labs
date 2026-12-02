# E003 design

## 1. What the model receives

Each candidate-scoring sequence contains, in order:

1. The two recursive defining equations, serialized as a token prefix.
2. The current Peano expression tree in prefix notation.
3. One proposed rewrite rule and one tree path.

The candidate list is the Cartesian product of both rule IDs and every tree position. It is deliberately **not** legality-masked. The model must rank candidates; the environment only attempts the selected action after scoring.

## 2. Trusted rewrite kernel

The only rewrite rules are:

- ADD_ZERO: `Add(x, Zero) -> x`
- ADD_SUCC: `Add(x, Succ(y)) -> Succ(Add(x, y))`

The kernel validates the selected path, checks the selected rule's pattern, performs one rewrite, and returns the new term. It does not call Python integer addition to perform a proof. The final normal form is decoded as a Peano numeral only after the certificate has been replayed.

## 3. Teacher traces

The teacher scans the formal term for redexes and emits the unique legal action for ground addition. These traces provide supervised action targets. This is **behavior cloning from a symbolic teacher**, not autonomous theorem discovery. Teacher generation time and verifier calls are excluded from neural inference time and reported separately.

## 4. Model and exact budget

- Embedding: 24 × 16 = 384
- GRU: 3 × 48 × 16 + 3 × 48 × 48 + 2 × 3 × 48 = 9,504
- Linear head: 48 + 1 = 49
- Total: 9,937 trainable parameters

No frozen parameters, external embeddings or learned adapters are used.

## 5. Training recipe

- Seed: 42
- Train operand pairs: all ordered pairs in [0,8] × [0,8]
- 405 proof-state groups in the generated training set
- 100 epochs
- Group batch size: 16 (about 26 optimizer updates per epoch)
- AdamW, learning rate 1e-3, weight decay 0
- Gradient norm clipping: 1.0
- Cross-entropy over the unfiltered candidate actions in each state
- CPU, one thread by default

The run script refuses to reuse an existing output directory. Completed runs are immutable.

## 6. Evaluation

Primary metrics:
- exact arithmetic accuracy
- proof completion rate
- certificate replay/validity rate
- invalid action rate
- action accuracy against the canonical teacher
- mean proof steps
- candidate actions scored
- model forward calls
- wall time and peak memory

OOD evaluation samples 128 deterministic ordered pairs with both operands in [21,64]. Ground-truth integer addition is used only by the evaluator after proof replay.

## 7. Limits and interpretation

A successful run would show that a tiny network learned a policy for this supplied rewrite system. It would not establish human-like mathematical understanding, independent discovery of axioms, induction, or a general theorem prover. Generalization must be checked against lookup, random, untrained and symbolic controls.
