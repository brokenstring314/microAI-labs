# Laboratory taxonomy

## 1. Design rule

Use a **faceted taxonomy**: every experiment may carry several independent labels. Do not encode all labels in its directory path.

The directory hierarchy answers:
- Which long-lived question? (`S###`)
- Which falsifiable experiment? (`E###`)
- Which exact execution? (`R###`)

Metadata answers domain, task, capability, modality, architecture, training method and scale. This avoids forcing a multimodal, neuro-symbolic, 8K theorem-proving experiment into one arbitrary category.

## 2. Permanent object IDs

| Prefix | Object | Example |
|---|---|---|
| S | Study / research programme | S001 |
| E | Experiment / hypothesis | E003 |
| R | Run / execution | R002 |
| M | Model definition/checkpoint family | M004 |
| D | Dataset/specification | D002 |
| B | Benchmark/evaluation suite | B001 |

IDs are unique within type, permanent and never reused. Slugs may change; IDs do not. Runs are immutable.

## 3. Metadata facets

### Domain — knowledge area
Initial vocabulary: `mathematics`, `computer_science`, `language`, `vision`, `audio`, `video`, `physics`, `cognition`, `general_ai`, `other`. Multiple domains are allowed.

### Task — what is the system asked to do?
Examples: `classification`, `regression`, `generation`, `prediction`, `arithmetic`, `theorem_proving`, `program_synthesis`, `formal_search`, `planning`, `control`, `retrieval`, `translation`, `representation_learning`, `world_modeling`.

### Capability — what general ability is tested?
Examples: `reasoning`, `compositionality`, `compositional_reasoning`, `algorithmic_search`, `abstraction`, `generalization`, `systematic_generalization`, `memory`, `planning`, `learning_to_learn`, `transfer`, `continual_learning`, `self_correction`, `causal_modeling`, `perception`, `tool_use`.

Capability tags describe hypotheses, not achieved properties.

### Modality — form of input/output
Examples: `text`, `image`, `audio`, `video`, `symbolic`, `numeric`, `tabular`, `spatial`, `sensor`, `multimodal`. Record input and output separately when they differ.

### Architecture — computational organization
Examples: `mlp`, `cnn`, `rnn`, `gru`, `lstm`, `transformer`, `ssm`, `gnn`, `neuro_symbolic`, `hybrid`, `cellular_automaton`, `linear`, `decision_tree`, `symbolic_search`, `custom`.

### Training method — how parameters/policies are obtained
Examples: `supervised`, `self_supervised`, `reinforcement_learning`, `distillation`, `evolutionary`, `meta_learning`, `search_based`, `self_play`, `untrained_search`, `hybrid`, `not_applicable`.

### Scale — exact count first, display band second
Bands: `lt_1k`, `1k_10k`, `10k_50k`, `50k_1m`, `1m_100m`, `100m_plus`. Never create directories by parameter band.

## 4. Parameter accounting

Record `trainable_parameters`, `frozen_parameters`, `total_parameters` and, where relevant, `active_parameters` (conditional/MoE models).

The 50K programme ceiling applies to **all trainable neural parameters**, including embeddings, output heads, adapters, normalization and learned positional parameters. Report frozen encoders and external learned components separately. A symbolic engine has zero neural parameters, but its rules, memory, search and runtime must still be reported.

## 5. System composition and resources

Record neural components, symbolic components, external tools, external memory, search budget, compute device, precision, wall time and FLOPs or a named proxy. Parameter count is not total system cost.

## 6. Directory convention

`studies/S001-short-name/experiments/E001-short-hypothesis/`

Runs live at `experiments/E001-.../runs/R001/`.

Do not create task/modality/architecture/parameter directories. These are independent metadata facets.

## 7. Example

~~~yaml
classification:
  domains: [mathematics]
  tasks: [theorem_proving]
  capabilities: [reasoning, compositionality, generalization]
  modalities: [symbolic]
  architectures: [gru]
  training_methods: [reinforcement_learning]
model:
  trainable_parameters: 8192
~~~

A model belongs to the study that owns the research question, not to a `gru/`, `math/` or `8k/` folder.
