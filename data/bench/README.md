# Benchmark labels

Each `<project_id>.yaml` file lists the primitives one benchmark project uses in production code (`present: true`), and the ones reviewers checked and found unused (`present: false`). `cbom bench` scores each evidence track against these labels.

```yaml
- algo_id: ecdsa-p256
  present: true
  status: candidate          # candidate: drafted; confirmed: checked by a reviewer
  usage: [account_signature]
  surface: [wallet, contract]
  also_matches: [ecdsa]      # coarser ids that also count as detecting this label
  evidence:
  - kind: code               # code | doc | spec, each pinned to a commit or a stable URL
    url: https://github.com/<org>/<repo>/blob/<sha>/<path>#L<line>
    note: what the reference shows
```

## How the current labels were drafted

- The positive labels come from domain knowledge of each project. Each one is backed by a source reference found with a regex probe over a shallow snapshot of the commit that v1 scanned. Paths under test, docs, examples, scripts and similar directories were excluded.
- A few labels have no matching source line. They fall back to an official claim or a v1 manifest record, and the evidence note says so.
- The negative labels mark the primitives that v1 reports for contract-only projects only through JavaScript tooling or test dependencies, plus regex matches that refer to something else, such as the KyberSwap DEX rather than the Kyber KEM.
- Every label starts as a `candidate` until a reviewer opens the evidence and sets `status: confirmed`, fixes it, or removes it.

## Review of 2026-12-07

All labels are now `confirmed`. The review:

- Confirmed 343 drafted positives and re-pinned their evidence to the strongest production-scope finding (high-confidence rules first, then on-chain findings), keeping any official documents.
- Flipped 2 positives to `present: false`: Light Protocol's Ed25519 (only a transitive Solana SDK dependency) and Unichain's Keccak-256 (only in comments).
- Read every confirmed source detection that had no label and added 218 positives and 63 negatives. The negatives are name collisions (BIP-39 words such as "frost", "MMR" meaning maintenance margin, poseidon-lite's two-input `poseidon2`), headers of vendored library modules that are not compiled in, experimental crates, and scripts or test helpers that the scope rules missed.
- Confirmed the 146 drafted negatives. None of them has a production-scope code or on-chain finding.

## Known bias

The regex probe is an early version of the code scanner, and the review started from scanner detections. The labels therefore lean towards primitives that are easy to find by name, and the scanner's own recall is likely overstated. Constants-only implementations, vendored code with renamed symbols, and on-chain bytecode are likely under-labelled. Use `cbom bench --confirmed-only` to score only reviewed labels.

## Review workflow

1. Open each evidence link and check that it is production code that really uses the primitive.
2. Set `status: confirmed` when it does. Otherwise set `present: false` and explain in `notes`.
3. Add missing primitives with evidence.
4. Run `make validate build-db` and then `cbom bench`.
