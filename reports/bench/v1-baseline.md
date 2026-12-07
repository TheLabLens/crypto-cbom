# Benchmark: v1-baseline

Generated 2026-12-07T06:44:44Z. 51 projects, 345 positive labels, 146 negative labels (candidates included).

| Track | Recall | Hits / positives | Precision (reviewed) | False positives | Unreviewed detections |
| --- | ---: | ---: | ---: | ---: | ---: |
| L0 claims | 2.0% | 7 / 345 | 100.0% | 0 | 0 |
| v1 deps (all) | 92.8% | 320 / 345 | 69.0% | 144 | 1644 |
| v1 deps (non-dev) | 91.6% | 316 / 345 | 71.8% | 124 | 1609 |
| union of tracks | 92.8% | 320 / 345 | 69.0% | 144 | 1644 |

## Labels missed by every track

| Project | Missed algo_ids |
| --- | --- |
| 1inch | aes, bip32, bip340, bip39, pbkdf2, scrypt |
| aptos | slh-dsa |
| cosmoshub | bip32 |
| ethereum | ecdh-secp256k1, ecies |
| light-protocol | merkle-tree |
| noir | pedersen-hash, poseidon2 |
| polygon-zkevm | plonk |
| railgun | merkle-tree |
| scroll | ecies, sumcheck |
| tornado-cash | groth16, mimc, pedersen-hash |
| unichain | keccak-256 |
| zcash | merkle-mountain-range, pedersen-hash |
| zksync-era | fri, plonk |
