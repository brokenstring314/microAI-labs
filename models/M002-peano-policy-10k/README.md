# M002 — PeanoPolicy-10K

Planned 9,937-parameter GRU candidate scorer for S002/E003. It receives the two recursive addition definitions, a current Peano term and one proposed rewrite action. It scores every rule/path pair without a legality mask.

Training is planned as teacher-trace behavior cloning. The symbolic teacher and trusted verifier are external components and must be accounted for separately. No checkpoint exists yet.
