# D001 — MicroAdder V3 online binary-addition stream

The archived V3 trainer generates operand pairs online rather than loading a fixed static corpus. It uses four sampling distributions: uniform, propagate, biased and sticky. Inputs are LSB-first two-channel bit streams; targets are the answer bits generated from integer addition. There are no carry labels and no hidden-state targets.

The original archive and its training scripts are attached to the initial MicroAdder preservation conversation. The model registry records the training recipe and archive checksum.
