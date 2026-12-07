<div align="center">

<img src="assets/logo.svg" width="80" height="80" alt="Crypto-cbom">
<h1>Crypto-cbom</h1>
<p><strong>Trace a chain’s cryptography back to the evidence.</strong></p>
<p>Compare scanned dependencies with official protocol claims in a cryptography bill of materials for Web3.<br>Follow a primitive across ecosystems, then use a SQL lens to find the projects worth reviewing.</p>

<p>
<a href="https://github.com/TheLabLens/crypto-cbom/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheLabLens/crypto-cbom/validate.yml?label=Validate%20CBOM" alt="Validate CBOM"></a>
<a href="https://github.com/TheLabLens/crypto-cbom/actions/workflows/deploy-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheLabLens/crypto-cbom/deploy-pages.yml?label=Deploy%20CBOM%20explorer" alt="Deploy CBOM explorer"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/Code-Apache--2.0-172c43" alt="Code: Apache-2.0"></a>
<a href="LICENSE-DATA"><img src="https://img.shields.io/badge/Data-CC%20BY--SA%204.0-087e78" alt="Data: CC BY-SA 4.0"></a>
<a href="https://github.com/TheLabLens/crypto-cbom/stargazers"><img src="https://img.shields.io/github/stars/TheLabLens/crypto-cbom" alt="GitHub stars"></a>
<a href="https://thelablens.github.io/crypto-cbom/"><img src="https://img.shields.io/badge/Live-Explorer-087e78" alt="Live Explorer"></a>
</p>
<p>
<!-- AUTO_PREVIEW_START -->
<img alt="Projects: 234" src="https://img.shields.io/badge/Projects-234-087e78">
<img alt="Repos: 587" src="https://img.shields.io/badge/Repos-587-087e78">
<img alt="Crypto Libs: 777" src="https://img.shields.io/badge/Crypto%20Libs-777-087e78">
<img alt="Primitives: 135" src="https://img.shields.io/badge/Primitives-135-087e78">
<!-- AUTO_PREVIEW_END -->
<img alt="DuckDB" src="https://img.shields.io/badge/DuckDB-263a5e">
<img alt="SQLite" src="https://img.shields.io/badge/SQLite-263a5e">
<img alt="Python" src="https://img.shields.io/badge/Python-263a5e">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-263a5e">
</p>

<p><a href="https://thelablens.github.io/crypto-cbom/">Live Explorer</a> · <a href="#quick-start">Quick Start</a> · <a href="#pluggable-sql-lenses">SQL Lenses</a> · <a href="#how-it-fits-together">Architecture</a> · <a href="#contributing">Contributing</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">
  <img src="assets/preview-flow-light.svg" width="100%" alt="Projects linked to crypto libraries and the primitives they implement">
</picture>

</div>

## Dataset release · 2026-12-07

The six public sources cover **16,506 distinct entities** after deduplication. Of these, 773 projects have an identified repository and website and appear in `project_catalog`. The formal CBOM tracks 234 core projects and 587 repository records. [Universe report](reports/universe/2026-12-06/UNIVERSE_REPORT.md)

| Scan metric | Result |
| --- | --- |
| Repository records with fully parsed manifests | 532 of 587 (90.63%), including 29 with zero mapped hits |
| Remaining records | 41 with no supported manifest, 2 partially parsed, 12 returning HTTP 404 |
| Repository → mapped crypto library | 50,141 dependency observations |
| Package → package | 48,176 lockfile edge observations covering 8,395 distinct parent–child pairs, plus 128 direct submodule links |

Download `crypto_cbom.duckdb` or `crypto_cbom.sqlite` to query core projects, repository lineage and dependency edges. Use `universe.duckdb` for the six-source project pool. The sync manifest records fetch times and checksums for the locally retained raw snapshots. [Database downloads](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-mappings-2026-12-07) · [Sync manifest](reports/universe/2026-12-06/snapshot_manifest.json) · [Review of the previous top 150](data/reviewed/unmapped_top150_2026-12-06.tsv) · [Remaining candidates](reports/unmapped_crypto_libs_2026-12-07.yaml)

Of the previous 150 candidates, 105 received primitive mappings and 45 have documented exclusions. All 524 identified crypto packages observed in at least three core projects have a primitive mapping. Mappings describe capabilities documented for a package version or module. Confirming use in a project requires checking the installed version, enabled features and call path.

## Who is it for?

- **Security researchers** can check whether a protocol’s documented signature scheme also appears in its scanned dependencies.
- **Protocol engineers** can follow a package back to the manifest, version and commit that brought it into a client.
- **Post-quantum migration teams** can start with a Shor-vulnerable primitive and trace which projects may need review.
- **Ecosystem researchers** can find protocols that depend on the same library across chains.

## Quick start

From the repository root, use Python 3.11+, Make, Node.js 22.12+ and npm. The checked-in data is enough to build the graph locally.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install .
make validate build-db export-graph

cd web
npm ci
npm run dev
```

Open the address Vite prints. To preview a production build, run `npm run build` and then `npm run preview` in `web/`.

## How it fits together


```mermaid
flowchart LR
  P[Projects] --> R[Repositories] --> L["Crypto Libraries (PURL)"] --> A[Primitives]
  P -. official claims .-> A
```

**Build path** · YAML / JSONL → Schema validation → DuckDB / SQLite → Static JSON & Web Explorer

The explorer folds repositories into project cards. Each observation keeps its own edge, so one connection in the preview can represent several records. [Explorer graph](web/public/data/graph.json) · [Four-layer graph](dist/graph.json)

Exporting the graph from this release database gives the following counts.

<!-- SNAPSHOT_START -->
The explorer has **1,146 nodes and 51,429 edges**, including 50,141 dependency observations, 1,269 implementation mappings and 19 official claims. Expanding the repository layer gives **1,733 nodes and 52,016 edges**.
<!-- SNAPSHOT_END -->

## What it does

### Dual-evidence pipeline

Ethereum documents BLS signatures for validators. Compare that claim with libraries found in its clients’ manifests. A package match establishes a capability; confirming use on a particular runtime path requires inspecting the code. [Ethereum record](data/projects/ethereum.yaml) · [Evidence comparison report](reports/claim_vs_detected.md)

```sql
SELECT algo_id, status
FROM v_claim_vs_detected
WHERE project_id = 'ethereum'
ORDER BY algo_id;
```

| Evidence | What you can inspect |
| --- | --- |
| Code scan | Repository commit, manifest path, package version and mapped primitive |
| Official claim | Source URL, usage context and a quotation where available |

### Pluggable SQL lenses

A lens selects seed nodes and explains each match. The exporter follows their upstream and downstream connections and writes the highlights to the [lens snapshot](web/public/data/lenses.json).

| Built-in lens | What it selects | Distinct seed nodes |
| --- | --- | ---: |
| [AI math watch](queries/lenses/ai_math_watch.sql) | Mathematical assumptions or tags for lattices, pairings and algebraic hashes | 20 |
| [Claim vs. code gap](queries/lenses/claim_vs_code_gap.sql) | Project–primitive pairs supported by only one evidence track | 339 |
| [Shor exposure](queries/lenses/quantum_shor.sql) | Primitives tagged `vulnerable_shor` | 46 |
| [Shared library dependencies](queries/lenses/single_point_libs.sql) | Libraries observed in at least five distinct projects | 407 |

Add a file such as `queries/lenses/hash_family.sql` with a unique lens ID. Run `make export-graph` and refresh the explorer to see the new lens automatically. Rebuild the frontend for static deployment.

```sql
-- lens_id: hash_family
-- title: Hash primitives
-- description: Trace projects and packages connected to hash primitives.
-- theme: info
SELECT 'algorithm' AS node_type, algo_id AS node_id, family AS reason
FROM algorithms
WHERE family = 'Hash-based';
```

### Interactive 3-column explorer

Search for a primitive such as `Ed25519` to see its lineage across all three columns. Select a card and choose **单点聚焦** (focus) to keep its connected nodes in view.

```text
Projects  ── uses ──▶  Crypto libraries  ── implement ──▶  Primitives
```

| Start from | Follow the evidence |
| --- | --- |
| Project | Inspect its repositories, dependencies and documented primitives. |
| Primitive | Trace implementing libraries and the projects connected to it. |

### Git-first & queryable database

Review changes to source records in Git, then query the same evidence locally in DuckDB or SQLite. For example, open the SQLite build to compare evidence coverage by status. [Full schema and views](schema/schema.sql)

```sh
sqlite3 dist/crypto_cbom.sqlite 'SELECT status, COUNT(*) FROM v_claim_vs_detected GROUP BY status;'
```

| Core tables | Keys and relationships |
| --- | --- |
| `projects` · `repositories` | `project_id` groups repositories identified by `repo_id`. |
| `crypto_libs` · `algorithms` | `lib_id` identifies a package by PURL (Package URL). `algo_id` identifies a primitive. |
| `repo_lib_deps` | Joins a repository to a `package_purl` at a scanned commit. |
| `lib_algorithm_map` | Maps a library to an algorithm, optionally by module or feature. |
| `project_algo_claims` | Links a project to an algorithm and the document supporting the claim. |
| `project_catalog` | Projects with a website and repository, with formal membership in `in_formal_cbom`. |
| `scan_snapshots` | Per-repository scan outcomes, including partial scans, missing manifests and fetch failures. |
| `repo_relations` | Repository fork lineage with links to source evidence. |
| `dep_chain_edges` | Parent and child package PURLs traced to a repository, commit and manifest path. |

## Repository layout

| Location | Contents |
| --- | --- |
| [data/](data/) | Versioned catalogs, claims and scan observations |
| [schema/](schema/) · [pipelines/](pipelines/) | Data contracts, validation, database builds and exports |
| [queries/](queries/) · [reports/](reports/) | SQL analyses, lens definitions and evidence comparisons |
| [dist/](dist/) · [web/](web/) | Four-layer graph, local databases and the static explorer |

## Contributing

Start with a [project record](data/projects/solana.yaml), a [library mapping](data/libs/cargo.yaml) or a [SQL lens](queries/lenses/). Include the evidence a reviewer needs to reproduce your change.

<details>
<summary>Data conventions and pull request checks</summary>

- Give projects, repositories and claims stable IDs. Include the source URL and usage context for claims, and the manifest path and commit for scans.
- Identify libraries by versionless PURL. Register new primitives in the [algorithm catalog](data/algorithms.yaml) and name the module or feature when a mapping depends on it.
- Run `make validate build-db export-graph update-preview` from the root, then `npm run build` in `web/`. Include updated snapshots with the source changes.

</details>

## License

The [Apache-2.0 license](LICENSE) covers the Python CLI, pipelines, frontend source, schemas, SQL queries and engineering scripts and configuration.

The project dataset, analyses and snapshots use [CC BY-SA 4.0](LICENSE-DATA). These include `data/`, database snapshots, exported graph JSON, `reports/` and generated SVG data previews. Upstream materials retain their own terms. See [NOTICE](NOTICE) for paths, source credits and republication restrictions.

**Suggested citation** (supply the version or commit used and identify any changes)

> TheLabLens / Crypto-cbom contributors (2026). Crypto-cbom dataset, version or commit [identifier]. CC BY-SA 4.0. https://github.com/TheLabLens/crypto-cbom

<a href="https://github.com/electric-capital/crypto-ecosystems"><img src="https://raw.githubusercontent.com/electric-capital/open-dev-data/1.2.1/static/electric_capital_logo_transparent.png" width="80" alt="Electric Capital"> Electric Capital Crypto Ecosystems Mapping</a>
