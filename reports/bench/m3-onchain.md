# Benchmark: m3-onchain

Generated 2026-12-07T07:28:43Z. 51 projects, 345 positive labels, 146 negative labels (candidates included).

| Track | Recall | Hits / positives | Precision (reviewed) | False positives | Unreviewed detections |
| --- | ---: | ---: | ---: | ---: | ---: |
| L0 claims | 2.0% | 7 / 345 | 100.0% | 0 | 0 |
| v1 deps (all) | 92.8% | 320 / 345 | 69.0% | 144 | 1644 |
| v1 deps (non-dev) | 91.6% | 316 / 345 | 71.8% | 124 | 1609 |
| v1 deps (production scope) | 90.7% | 313 / 345 | 74.0% | 110 | 1569 |
| T0 paths | 46.7% | 161 / 345 | 100.0% | 0 | 49 |
| on-chain | 12.2% | 42 / 345 | 100.0% | 0 | 6 |
| T2+T3 source (confirmed) | 98.6% | 340 / 345 | 100.0% | 0 | 279 |
| combined: claims + production deps + code | 99.4% | 343 / 345 | 75.7% | 110 | 1643 |

## Labels missed by every track

| Project | Missed algo_ids |
| --- | --- |
| unichain | keccak-256 |
| zcash | merkle-mountain-range |
