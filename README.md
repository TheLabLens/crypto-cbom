<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/cobrand-header-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/cobrand-header-light.svg">
    <img alt="GCC × crypto-cbom" src="assets/cobrand-header-light.svg" height="56">
  </picture>
</p>

<div align="center">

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
<img alt="Projects: 235" src="https://img.shields.io/badge/Projects-235-087e78">
<img alt="Repos: 591" src="https://img.shields.io/badge/Repos-591-087e78">
<img alt="Crypto Libs: 875" src="https://img.shields.io/badge/Crypto%20Libs-875-087e78">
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

## Dataset release · 2026-12-08 (v2)

Version 2 adds code-layer and on-chain evidence to the dependency scan. Every repository was downloaded at its pinned commit and scanned for crypto API calls, algorithm constants and file paths; 20 projects also have their deployed EVM contracts and Solana programs analysed.

| Evidence | Result |
| --- | --- |
| Projects · repositories | 235 core projects, 591 repository records; 571 distinct snapshots downloaded |
| Dependencies | 50,474 repository → crypto library observations (875 mapped libraries) and 47,413 lockfile edges |
| Source code | 61,396 code findings; confirmed (outside comments) source evidence for 218 projects in 522 repositories |
| Reachability | 12,381 Rust and Go findings checked against the crate and import graphs; 1,077 sit in code no entry point reaches |
| On chain | 30 registered targets (21 Ethereum contracts, 9 Solana programs) with 114 findings |
| Benchmark | 51 projects with 561 reviewed positive and 211 reviewed negative labels |

Source scanning finds 634 project–primitive pairs that no production dependency explains, such as vendored C libraries, circuits and Solidity precompile calls. On the benchmark, confirmed source matches reach 99.5% recall at 90.1% precision, compared with 87.0% and 76.5% for production dependencies. Labels were reviewed starting from scanner output, so source recall is probably overstated. [Benchmark report](reports/bench/v2-release.md) · [Label format and review](data/bench/README.md)

Download `crypto_cbom.duckdb`, `crypto_cbom.sqlite` and the per-project CycloneDX 1.6 CBOMs from the [release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v2-2026-12-08). Mappings describe what a library or code path can do; whether a given execution path calls it still depends on versions, features and call paths.

## Who is it for?

- **Security researchers** can check whether a protocol’s documented signature scheme also appears in its scanned dependencies.
- **Protocol engineers** can follow a package back to the manifest, version and commit that brought it into a client.
- **Post-quantum migration teams** can start with a Shor-vulnerable primitive and trace which projects may need review.
- **Ecosystem researchers** can find protocols that depend on the same library across chains.

## Quick start

From the repository root, use Python 3.11+, Make, ripgrep, Node.js 22.12+ and npm. The checked-in evidence is enough to build the database and the site.

```sh
python3 -m venv .venv && . .venv/bin/activate
python -m pip install '.[test]'
make validate build-db
cbom export site

cd web && npm ci && npm run dev
```

To rescan, set `CBOM_CACHE` to a large disk and run `cbom fetch --all`, `cbom scan code --all --tiers t0,t2`, `cbom scan reach --all` and `cbom bench --confirmed-only`.

## How it fits together

```mermaid
flowchart LR
  P[Projects] --> R[Repositories & deployments] --> C["Components: libraries (PURL), source, precompiles"] --> A[Primitives] --> F[Families]
  P -. official claims .-> A
```

| Level | Evidence | Command |
| --- | --- | --- |
| L0 | Official claims from documentation and specifications | recorded in `data/projects/*.yaml` |
| L1/L2 | Manifests and lockfiles at a pinned commit, tagged production, dev, test, docs or build | `python pipelines/scan_deps.py --all --cached` |
| L3 | T0 path rules, T2 source matches and T3 comment-aware confirmation; on-chain bytecode, verified source and Solana syscalls | `cbom scan code`, `cbom scan onchain` |
| L4 | Crate and package reachability from entry points (Rust, Go) | `cbom scan reach` |

Rules and mappings live in one knowledge base: [API rules](data/kb/api_rules.yaml), [constants](data/kb/constants.yaml), [path rules](data/kb/paths.yaml), [on-chain features](data/kb/onchain.yaml) and [library mappings](data/libs/). New long-tail libraries go through `cbom kb candidates`, a human review in [kb_decisions.tsv](data/reviewed/kb_decisions.tsv), and `cbom kb promote`.

**Build path** · YAML / JSONL → schema validation → DuckDB / SQLite → `cbom export site` (sharded JSON) and `cbom export cyclonedx` → web explorer

<!-- SNAPSHOT_START -->
The explorer has **1,245 nodes and 51,948 edges**, including 50,474 dependency observations, 1,449 implementation mappings and 25 official claims. Expanding the repository layer gives **1,836 nodes and 52,539 edges**.
<!-- SNAPSHOT_END -->

## What it does

### Evidence atlas

The [explorer](https://thelablens.github.io/crypto-cbom/) draws every family, primitive, library and project as concentric rings in WebGL. Node size follows weight, edges carry the evidence kind, and selecting a node lights up its neighbourhood. Sixteen further pages cover the project × primitive matrix, evidence flow, quantum risk, shared dependencies, on-chain deployments, lenses and the benchmark, in Chinese and English.

### Queryable database

```sql
-- Primitives that Ethereum's code uses but no production dependency explains
SELECT algo_id FROM v_code_detected_algos WHERE project_id = 'ethereum' AND tier = 'T3'
EXCEPT
SELECT algo_id FROM v_project_detected_algos_prod WHERE project_id = 'ethereum';
```

| Core tables | Keys and relationships |
| --- | --- |
| `projects` · `repositories` | `project_id` groups repositories identified by `repo_id`. |
| `crypto_libs` · `lib_algorithm_map` · `algorithms` | Libraries by PURL, mapped to primitives by `algo_id`. |
| `repo_lib_deps` · `dep_chain_edges` | Dependency observations and lockfile edges at a scanned commit, with `scope`. |
| `code_findings` | Path rules, source matches and confirmations with commit, path, line and rule. |
| `reach_findings` | Whether the crate or package of a confirmed finding is reachable. |
| `onchain_targets` · `onchain_findings` | Registered contracts and programs and what their code contains. |
| `project_algo_claims` | Official claims with source URL and quotation. |
| `bench_labels` | Reviewed ground truth for the benchmark. |

### MCP server
`cbom mcp` is a local, read-only [MCP](https://modelcontextprotocol.io) server on stdio, so an AI assistant can look up a project's report card, scores, primitives and libraries. It reads the SQLite database and needs no checkout and no network.

```sh
pip install "git+https://github.com/TheLabLens/crypto-cbom"
cbom db download      # latest release database to ~/.cache/crypto-cbom/crypto_cbom.sqlite, SHA-256 checked
cbom mcp              # or: cbom mcp --db dist/crypto_cbom.sqlite after `make build-db`
```

The server uses the first database it finds: `--db PATH`, `$CBOM_DB`, `dist/crypto_cbom.sqlite` in the working directory or a parent, then `~/.cache/crypto-cbom/crypto_cbom.sqlite`. `cbom mcp --download` fetches the release first. The database must come from this version (schema 3, with scores); until a v3 release is published, build it with `make build-db`.

| Tool | Returns |
| --- | --- |
| `search` | Projects, primitives and libraries matching a name or id |
| `get_project_report` | Grade and its meaning, scope, Q/S/F/C scores, plain-language explanation (`lang`: `en` or `zh`), repositories, primitives by repository purpose, single-library dependencies |
| `get_project_scores` | Every scoring event, coverage gaps, grade anchors and cuts |
| `get_primitive_risk` | Quantum and AI/math status, risk tags, projects by category, most used libraries |
| `get_library` | By `lib_id` (PURL) or `name` + `ecosystem`: mapped primitives, dependents, projects that rely on it alone |
| `list_projects` | Projects filtered by category, purpose, tag, grade or scope |

Client configuration:

- **Claude Desktop**: in `claude_desktop_config.json`, add `"mcpServers": {"crypto-cbom": {"command": "cbom", "args": ["mcp"]}}`.
- **Claude Code**: `claude mcp add crypto-cbom -- cbom mcp`.
- **Cursor**: `.cursor/mcp.json` takes the same `mcpServers` entry as Claude Desktop.

If `cbom` lives in a virtual environment, use its absolute path as `command` (for example `/home/me/.venv/bin/cbom`). On Windows, `"command": "python", "args": ["-m", "cbom", "mcp"]` also works.

### Pluggable SQL lenses

A lens is a SQL file in [queries/lenses/](queries/lenses/) that selects projects, libraries or primitives and explains each match. `cbom export site` runs every lens and the explorer shows it in the atlas and on its own page.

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
- Run `make validate build-db export-graph update-preview && cbom bench --confirmed-only` from the root, then `npm run build` in `web/`. Include updated snapshots with the source changes.

</details>

## Initiated & Supported by

Initiated and supported by GCC.

<a href="https://www.gccofficial.org/" target="_blank" rel="noopener noreferrer">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/gcc-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/gcc-logo-light.svg">
    <img alt="GCC" src="assets/gcc-logo-light.svg" height="30">
  </picture>
</a>

## License

The [Apache-2.0 license](LICENSE) covers the Python CLI, pipelines, frontend source, schemas, SQL queries and engineering scripts and configuration.

The project dataset, analyses and snapshots use [CC BY-SA 4.0](LICENSE-DATA). These include `data/`, database snapshots, exported graph JSON, `reports/` and generated SVG data previews. Upstream materials retain their own terms. See [NOTICE](NOTICE) for paths, source credits and republication restrictions.

**Suggested citation** (supply the version or commit used and identify any changes)

> TheLabLens / Crypto-cbom contributors (2026). Crypto-cbom dataset, version or commit [identifier]. CC BY-SA 4.0. https://github.com/TheLabLens/crypto-cbom

<a href="https://github.com/electric-capital/crypto-ecosystems"><img src="https://raw.githubusercontent.com/electric-capital/open-dev-data/1.2.1/static/electric_capital_logo_transparent.png" width="80" alt="Electric Capital"> Electric Capital Crypto Ecosystems Mapping</a>
