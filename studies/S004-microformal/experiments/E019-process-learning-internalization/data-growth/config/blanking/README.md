# Blanking configurations (cross-role / cross-exposure variants)

These configs define **separate controlled training variants** generated from the
same E019-DG-1 protocol, for future controlled experiments on exposure and
transfer. They are never mixed into the 65,536-row core pool. Each variant gets
its own row file, manifest and audit.

Semantics (implemented by src/eval/blanking.mjs):

- held_out_tags: exposure tags that may not appear in the variant. For every
  removed row, the engine substitutes a matched row from substitute_cells /
  substitute_strategies so that total count, task share and length-band counts
  stay as close as possible (within the declared tolerance). Substitution must
  be deterministic and audited (collision-free against the variant's own rows).
- match_on: dimensions preserved exactly during substitution
  (task, band_x, len_x per row where possible; list is config-declared).
- substitute_cells: allowed cell ids for replacement rows (may use '*' wildcards).
- substitute_tags_forbidden: tags the replacement rows must NOT carry.
- The variant is logged with removed rows, added rows, tag deltas and a
  conformity audit (held_out_tag_count must be zero, counts match).

Config schema example:

    {
      "config_id": "BLANK-CONCAT-EQUAL",
      "protocol": "E019-DG-1",
      "description": "...",
      "held_out_tags": ["concat.equal"],
      "match_on": ["task", "band_x"],
      "substitute_cells": ["CONCAT/*/overlap_prefix", "CONCAT/*/overlap_suffix", "CONCAT/*/disjoint"],
      "substitute_tags_forbidden": ["concat.equal"],
      "size": 8192,
      "tolerance": {"task_count_max_abs_deviation": 0, "band_count_max_abs_deviation": 0}
    }

Note: row tags are derived from features/exposures; a row may satisfy several
tags. The audit distinguishes "tag was present" from "tag was exercised"; blanking
removes whole rows, and records what exposure mass was removed.
