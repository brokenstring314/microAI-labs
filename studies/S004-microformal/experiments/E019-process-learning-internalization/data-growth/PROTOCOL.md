# E019-DG-1 — reconstructed core compatibility protocol

Status: **v1 draft** (2026-12-12), prepared by the AI data researcher before the first growth round.
Scope: the four core synthetic operator tasks used by the E019 B-phase pilots —
COPY, REPEAT, CONCAT, AX1 — and the observation/target interface for the first
65,536-row growth corpus.

This is a **compatibility reconstruction**, not a bit-exact reproduction of the
external D3 corpus. Section 1 states exactly what is evidence-backed, what is
inferred, and what cannot be recovered from Git. The protocol is deliberately
explicit so that the generator, the independent verifier (a separate
implementation written from this document only) and future training code all
share one contract.

## 1. Provenance and reconstruction evidence

The 1,024-row D3 corpus (256 rows each of COPY/REPEAT/CONCAT/AX1) and its
generator (d3.py workspace) are **not present in this repository**. They were
transported as external ZIP attachments in earlier sessions; the public record
pins only the data SHA256 '0c47c94d0aa15d56dcc3f134a5d5b9fa324f8d136c2020ef06f983f0b52afb1e'
(e.g. B0_B_D2_FEEDBACK_ADDRESS_REPORT.md, B0_CE_THREE_HYPOTHESES_REPORT.md,
B0_D_D5_CROSS_ROLE_TRANSFER_REPORT.md). The original row texts, token-ID table,
padding convention and exact length schedules are therefore unavailable.

The following facts are **documented in committed E019 records** and are used as
constraints here:

| # | Evidence | Source |
|---|---|---|
| E1 | Four task families COPY / REPEAT / CONCAT / AX1, 256 rows each in D3. | B0_D5_REPORT.md, B_PHASE_RESEARCH_DECISIONS.md |
| E2 | CONCAT in the D3 dataset means 'XYX'. | B0_D10_F100_DIAGNOSTICS.md |
| E3 | REPEAT targets are 'XX' and a complete X is an existing subtree only at the suffix of 'XX'/'XYX'. | B0_D10_F100_DIAGNOSTICS.md |
| E4 | AX1 target route is: generate I, copy X, generate I, copy Y, copy X (AX1 = 'X -> (Y -> X)'). | B0_D10_F100_DIAGNOSTICS.md, B0_D9_C100_DIAGNOSTICS.md |
| E5 | AX1 input layout: task marker, template 'IxIyx', 'SEP x', X, 'SEP y', Y; canonical first template I is at address 1 and X starts at address 8 (zero-indexed). | B0_CE_COMMON_SHORTCUT_AUDIT.md |
| E6 | Tokens are strings; some tokens are multi-character ('SEP' etc.); teacher-forced traces compare token strings. | B0_CE_THREE_HYPOTHESES_REPORT.md |
| E7 | Content symbols are single letters (examples 'X=Ibd', 'Y=Iab', 'jgaac', 'hice', 'gijhg'); 'I' is the implication/tree operator token. | B0_D10_F100_DIAGNOSTICS.md, B0_D9_C100_DIAGNOSTICS.md |
| E8 | Free-running generation was capped at 80 output tokens. | B0_G_D2_REPORT.md, B0_D10_F100_DIAGNOSTICS.md |
| E9 | Historical length regimes: short X lengths 2–5, long 6–10, very-long 11–20; 'new shape' AX1 panels vary X role while matching control. | B0_D10_F100_DIAGNOSTICS.md, B0_D_D3_POSITION_REPORT.md |
| E10 | AX1 is instantiation of the Hilbert schema AX1 (X->(Y->X)) with uniform substitution; X appears twice with identical content. | E019 DESIGN.md, PROOF_CORPUS_DESIGN.md |

Items **inferred or newly specified by this protocol** (marked '[INFERRED]'
where the historical layout is not directly documented):

- '[INFERRED]' exact single-operand layouts for COPY and REPEAT (SEP + region
  label + operand), derived by analogy with E5;
- '[INFERRED]' exact CONCAT layout (two SEP regions, region labels x/y);
- '[INFERRED]' padding convention, token-ID assignment, batch packing, shuffle;
- '[SPECIFIED]' canonical length bands (S 1–5, M 6–10, L 11–16, XL 17–24) and
  the operand/formula caps in section 5;
- '[SPECIFIED]' split groups, exposure tags and blanking semantics (sections 6–7).

**Compatibility statement.** This protocol preserves the documented task
semantics, the documented AX1 token/address layout, the token-alphabet
convention (single-letter content, multi-character special tokens), the
AX1 uniform-substitution semantics, and the documented 80-token generation
cap. It does **not** claim bit-exact D3 compatibility. Any future training run
must use this protocol's own encoding table (or a documented, audited adapter);
it may not silently reuse old D3 checkpoints/embedding IDs. Treating the growth
corpus as a new data condition is a declared experimental choice, not a hidden
substitution for D3.

## 2. Vocabulary

Special tokens (multi-character token strings):

~~~
<pad>   <eos>   SEP
COPY    REPEAT  CONCAT  AX1
x       y        (template placeholders and region labels)
I       (formula operator: implication)
~~~

Content alphabet (single-character tokens): 'a b c d e f g h i j' (10 symbols).

Rules:
- Content tokens never collide with the special tokens (x, y, I are reserved
  and not in the content alphabet).
- 'SEP' separates the template block from the first operand region and separates
  operand regions.
- '<eos>' terminates every target, exactly once, at the end.
- '<pad>' is padding only; it never appears inside observations or targets.
- Token IDs are protocol-local and must be frozen by the consuming code. This
  document does not assign integer IDs; the sequence order of tokens is the
  contract. config/protocol-v1.json lists the canonical token inventory.

## 3. Observation layouts

Notation: '[a, b, ...]' is the token sequence; '<X>' is the token sequence of
operand X. All observations are prefix serialized; there is no padding inside
the record.

Single-operand tasks (COPY, REPEAT):

~~~
[COPY]   SEP  x  <X>                      # indices: task=0, SEP=1, region=2, X starts 3
[REPEAT] SEP  x  <X>
~~~

Two-operand tasks:

~~~
[CONCAT] SEP x <X> SEP y <Y>              # X starts 3, Y starts 3+|X|+2
[AX1] I x I y x SEP x <X> SEP y <Y>       # template at 1..5, SEP=6, region x=7,
                                          # X starts 8 (matches E5), Y starts 8+|X|+2
~~~

The AX1 layout reproduces the documented statement in E5 exactly: first template
'I' at index 1 and X starting at index 8.

## 4. Target definitions

~~~
COPY    : <X> <eos>                                   # echo one copy
REPEAT  : <X> <X> <eos>                                # two copies
CONCAT  : <X> <Y> <X> <eos>
AX1     : I <X> I <Y> <X> <eos>                        # (X -> (Y -> X)); X appears twice
~~~

Semantics:
- COPY/REPEAT/CONCAT operands are **sequence objects**: non-empty strings over
  the content alphabet. REPEAT/CONCAT targets concatenate the same operand
  strings; no symbol substitution is involved.
- AX1 operands are **well-formed prefix formulas** over atoms and binary 'I':
  'F ::= atom | I F F'. The target is the instance of the AX1 schema
  '(X -> (Y -> X))' with uniform substitution: both occurrences of X in the
  target are identical to the input X. This is a genuine instantiation step
  (copying an operand into two different roles), not a plain string duplication.
- Target tokens are copies of input tokens for the operand parts; the two 'I'
  tokens in AX1 targets are operator tokens of the same spelling as the template
  operator. A model can satisfy them by generation or by copying; the protocol
  does not distinguish these routes at the token level (they are the same
  token), and audits must not claim to distinguish them either.

## 5. Length caps

| Quantity | Cap | Rationale |
|---|---:|---|
| sequence operand |X|, |Y| | 24 | covered XL band; keeps all targets <= 80 tokens |
| AX1 formula atoms | 12 | total nodes = token length = 2*atoms-1 <= 23 (each atom and each I token is one node) |
| AX1 formula token length | 23 | = 2*atoms-1 with 12 atoms; also <= the 24 operand token cap |
| observation tokens | 58 (AX1), 53 (CONCAT), 27 (single) | binding arithmetic bounds; src/protocol.mjs CAPS.maxObservationTokens is the loose global cap 58 |
| target tokens | 73 (CONCAT), 49 (REPEAT), 75 (AX1 bound), 25 (COPY) | all <= 80 (E8) |

Length bands (used by cell design, not by the model):

| Band | Length range (per operand token length) |
|---|---|
| S | 1–5 |
| M | 6–10 |
| L | 11–16 |
| XL | 17–24 |

Historical mapping: D3 short ≈ S, 'long' ≈ M, 'very-long' ≈ L/XL.

## 6. Splits

Row-level split tags: 'train' (the 65,536-row main pool), 'dev' (public model
selection panel, target size 512), 'diag' (internal public diagnostic panels,
target ~1,500 rows across matched controls). A sealed final evaluation set is
**out of scope** for this round and does not exist; future sealed sets must be
generated, audited and frozen by an independent protocol/custodian.

Grouping rules:
- All rows that share a canonical structural/content family stay in one split
  group; group ids never cross splits.
- Contrastive/minimal-pair rows and same-content cross-task rows must share one
  group.
- Cross-split isolation is enforced by exact row-key and canonical-content
  collisions (see SCHEMA.md section 6), plus an explicit leakage audit.
- Dev/diag panels are generated from reserved content/streams and are public
  correlated diagnostics, not independent confirmation sets.

## 7. Exposure tags and cross-role blanking

Every row carries the canonical exposure tag set defined in SCHEMA.md section
1.2 (the only vocabulary): role tags ('ax1.x1', 'ax1.x2', 'ax1.y', 'copy.x',
'repeat.x_prefix', 'repeat.x_suffix', 'concat.x_first', 'concat.x_last',
'concat.y'), band tags ('x.length_band:<band>', 'y.length_band:<band>'), AX1
route tags ('ax1.route.generate_I_required', 'ax1.route.copy_I_possible'),
content tags ('content.x:<class>', 'content.y:<class>'), AX1 shape tags
('structure.x_atomic', 'structure.x_compound', 'structure.y_atomic',
'structure.y_compound'). The former 'template.collision' tag is withdrawn: it
fires on every compound AX1 formula and is not discriminating.

The blanking facility (src/eval/blanking.mjs, config/blanking/*.json)
generates **separate, registered training variants** from the same protocol by
zeroing/redistributing specific exposure cells (e.g. no AX1 right-X exposure
outside AX1), while matching row count, per-row lengths and non-blanked
exposure mass. Blanked variants are controlled experimental material; they are
never mixed into the 65,536-row core pool, and each variant gets its own
manifest, audit and registration. Historical D-D5 T0–T4 style configurations
are the intended use case.

## 8. Extension protocol registry (not mixed into the core pool)

The core pool contains only E019-DG-1 rows. New tasks or new supervision forms
must be registered as separate protocols and generated/audited separately:

| Extension id | Content | Status |
|---|---|---|
| 'DGX-AX2' | AX2/AX3 schema instantiation tasks | reserved, not generated |
| 'DGX-MP' | Modus ponens action/state prediction | reserved, not generated |
| 'DGX-ERR' | matched error localization / repair tasks | reserved, not generated |
| 'DGX-LATENT' | process-to-latent step supervision | reserved, not generated |
| 'DGX-LEN-OOD' | beyond-cap length diagnostic panels (COPY/REPEAT 25–32 token operands; CONCAT <= 25; AX1 with output <= 79 tokens) | used for diag panels only |

Adding a core task or changing a core layout requires a new protocol id
('E019-DG-2', ...) and a new corpus manifest; the 65,536 core pool is frozen
against 'E019-DG-1'.

## 9. What the independent verifier checks

The verifier is a **separate implementation** (Python, written from this
document only; see BUILD_CONTRACT.md). For each row it independently:

1. Parses the observation according to section 3 and reconstructs the task and operands.
2. Checks structural well-formedness: non-empty sequence operands over the
   content alphabet; AX1 operands are well-formed prefix formulas; reserved
   tokens appear only where the layout puts them; caps from section 5 hold.
3. Recomputes the expected target per section 4 and compares token-for-token with
   the provided teacher target, including exactly one trailing '<eos>' and no
   padding.
4. Checks the record metadata that can be recomputed (task, lengths, features,
   hashes) and rejects mismatches.
5. Emits a machine-readable verification report; the pipeline may not accept
   candidates without a passing report.

The verifier is not a repair tool: it only rejects. Any symbolic/host solver
used for baselines is accounted for separately and is not evidence that a
neural policy learned the operation.

## 10. Non-claims

- This protocol does not demonstrate learning value; that requires the future
  training experiments defined in E019 DESIGN.md.
- It does not claim token-ID compatibility with the external D3 corpus, and it
  does not claim that historical checkpoints can consume this corpus unmodified.
- It does not claim semantic independence of dev/diag panels from the training
  pool; they are public correlated diagnostics and must be reported as such.
- AI review of this corpus is not evidence that the corpus improves capability;
  review records must distinguish verified measurements from hypotheses about
  learning value.
