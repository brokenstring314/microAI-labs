# Dataset registry

Dataset IDs and metadata live in `registry/datasets.yaml` and follow `templates/dataset/dataset.yaml`.

Record provenance, version, license, generation code, preprocessing, split definitions and checksums. Synthetic datasets still need a generator version, seed and explicit split policy. Never commit private or restricted data; keep manifests and reproducible generation code instead.
