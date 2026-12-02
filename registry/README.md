# Registries

The YAML files in this directory are the machine-readable indexes for permanent IDs:
- studies.yaml — S### research programmes
- experiments.yaml — E### hypotheses/experimental protocols
- models.yaml — M### model definitions
- datasets.yaml — D### dataset specifications
- benchmarks.yaml — B### evaluation suites

Allocate the next unused ID before creating an object. IDs are never recycled. The registry entry should point to the canonical path; the object's own metadata remains in its local file.
