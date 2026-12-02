# Model registry

Model IDs and metadata live in `registry/models.yaml` and follow `templates/model/model.yaml`.

Keep model identity separate from experiment identity. A model may be evaluated by multiple experiments; an experiment may compare multiple models. Store small configuration files here when useful. Store large checkpoints outside ordinary Git history (for example, Git LFS or an artifact store) and record the immutable URL plus SHA-256 checksum.

Do not register a zero-parameter symbolic policy as a neural model. Describe it as a baseline in the experiment definition.
