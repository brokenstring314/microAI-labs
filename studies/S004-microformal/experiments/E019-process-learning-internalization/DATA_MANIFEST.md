# A8.7 data-role manifest (public closeout)
See the pinned machine-readable [manifest](a87-data-manifest.json), [A7-R reservation](a7r-final-reservation.json), and [selected panel](a87-public-panel.json). The scope, recipes and public reporting roles are fixed; this is not registration of a sealed D object.

| Asset | Count | Role |
|---|---:|---|
| A7-R primary train | 16,000 | Only H1 training candidate; nested prefixes 1K/4K/16K |
| dev | 63 | Public model selection |
| internal test | 99 | Public internal diagnostic |
| fresh public | 90 | Correlated public generalization diagnostic |
| Selected T1–T3/reuse | 124 programs | 118 non-fork diagnostics + 6 B005 fork calibrations |
| T4 | 67 goals (64 positive, 3 negative) | Goal-only public calibration |
| T5 | 162 observations/81 pairs | Public transfer calibration |

The 635-program pool and all excluded/replaced rows are preserved by prior manifests; selected panels overlap and are not additive counts. T2 has 10 selected representatives of 10 conservative components. T3-D uses 24 matched same-goal pairs. All six fork examples are B005 calibration only; H08 has known endpoint-instance training exposure. No public row is an independent confirmation sample. B005/B006 remain calibration/benchmark exposure references; historical ZIPs are audit-only. A3/A4 auxiliary tasks and 64K expansion are excluded from the first H1 training comparison.

V0/V1/V2 are aligned loss-target views of the same observation; only the selected view is read during training. Inference gets observation only, stripped of host ID. The unified exporter writes physically separate inference-only files. The reader is an interface, not an OS security sandbox; the model runner must receive only its input object and not the repository/teacher files. Source and output SHA256 verification is mandatory before use. See [evaluation protocol](EVALUATION_PROTOCOL.md).
