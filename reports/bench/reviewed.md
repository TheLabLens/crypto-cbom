# Benchmark: reviewed

Generated 2026-12-07T13:27:43Z. 51 projects, 561 positive labels, 211 negative labels (confirmed only).

| Track | Recall | Hits / positives | Precision (reviewed) | False positives | Unreviewed detections |
| --- | ---: | ---: | ---: | ---: | ---: |
| L0 claims | 1.2% | 7 / 561 | 100.0% | 0 | 0 |
| v1 deps (all) | 88.8% | 498 / 561 | 72.9% | 185 | 1425 |
| v1 deps (non-dev) | 87.9% | 493 / 561 | 75.0% | 164 | 1392 |
| v1 deps (production scope) | 87.0% | 488 / 561 | 76.5% | 150 | 1354 |
| T0 paths | 34.2% | 192 / 561 | 100.0% | 0 | 18 |
| on-chain | 8.0% | 45 / 561 | 100.0% | 0 | 3 |
| T2+T3 source (confirmed) | 99.5% | 558 / 561 | 90.1% | 61 | 0 |
| combined: claims + production deps + code | 99.8% | 560 / 561 | 76.4% | 173 | 1363 |

## Labels missed by every track

| Project | Missed algo_ids |
| --- | --- |
| zcash | merkle-mountain-range |
