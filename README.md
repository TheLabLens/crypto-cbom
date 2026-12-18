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
<img alt="Projects: 280" src="https://img.shields.io/badge/Projects-280-087e78">
<img alt="Repos: 707" src="https://img.shields.io/badge/Repos-707-087e78">
<img alt="Crypto Libs: 888" src="https://img.shields.io/badge/Crypto%20Libs-888-087e78">
<img alt="Primitives: 135" src="https://img.shields.io/badge/Primitives-135-087e78">
<!-- AUTO_PREVIEW_END -->
<img alt="DuckDB" src="https://img.shields.io/badge/DuckDB-263a5e">
<img alt="SQLite" src="https://img.shields.io/badge/SQLite-263a5e">
<img alt="Python" src="https://img.shields.io/badge/Python-263a5e">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-263a5e">
</p>

<p><a href="https://thelablens.github.io/crypto-cbom/">Live Explorer</a> · <a href="#report-cards-and-scores">Report Cards</a> · <a href="#mcp-server">MCP</a> · <a href="#quick-start">Quick Start</a> · <a href="#pluggable-sql-lenses">SQL Lenses</a> · <a href="#how-it-fits-together">Architecture</a> · <a href="#contributing">Contributing</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">
  <img src="assets/preview-flow-light.svg" width="100%" alt="Projects linked to crypto libraries and the primitives they implement">
</picture>

</div>

Open [Applications](https://thelablens.github.io/crypto-cbom/#/en/applications) to trace Aave V3 Ethereum reserves to issuers, price feeds, repositories and cryptographic libraries. Project report cards link directly to mapped nodes.

[Aave V3 application explorer and development guide](pipelines/atlas/README.md) · [Ethereum market study (Chinese)](reports/expansion/aave-ethereum-step3b.zh-CN.md)

## Working dataset · 2026-12-18 (mainnet expansion)

Since the [P2 snapshot](reports/expansion/atlas-p0-p2-summary.zh-CN.md), 49 projects gained their first registered mainnet target, adding 148 findings. Filter [on-chain deployments](https://thelablens.github.io/crypto-cbom/#/en/onchain) by network or check the [mainnet review log (Chinese)](reports/expansion/onchain-core-mainnet.zh-CN.md) for addresses, blocks and exclusions. The table reflects the current source build. [Published counts](https://thelablens.github.io/crypto-cbom/data/summary.json) follow deployments. The v3 downloads retain the earlier release data.

| Evidence | Result |
| --- | --- |
| Projects · repositories | 280 projects in 10 institution types (79 L1, 38 L2, 33 Bridge, 28 ZK, 44 DeFi, 21 Wallet, 26 Infra, 7 CEX, 3 Custody/MPC, 1 Other), 707 repository records and 705 pinned snapshots |
| Dependencies | 57,780 repository → crypto library observations (888 mapped libraries) and 60,786 lockfile edges |
| Source code | 75,594 code findings, including 46,014 T3 confirmations across 626 repositories in 262 projects |
| Reachability | 22,504 Rust, Go, Solidity and JS/TS results (16,705 reachable, 1,276 unreachable and 4,523 unresolved) |
| On chain | 114 projects with 146 registered targets (120 Ethereum, 7 BNB Chain, 2 Arbitrum One, 17 Solana). 142 targets yielded 514 findings |
| Scores | 266 graded projects (14 A, 78 B, 64 C, 67 D, 43 E) and 14 ungraded projects |
| Benchmark | 51 projects with 561 reviewed positive and 211 reviewed negative labels |

On the benchmark, confirmed source matches reach 99.5% recall at 90.3% precision, compared with 88.6% and 76.8% for production dependencies. Labels were reviewed starting from scanner output, so source recall is probably overstated. [v2 benchmark report](reports/bench/v2-release.md) · [Label format and review](data/bench/README.md)

Download `crypto_cbom.duckdb`, `crypto_cbom.sqlite`, the per-project CycloneDX 1.6 CBOMs (`crypto-cbom-cyclonedx-1.6.zip`) and `SHA256SUMS` from the [release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v3-2026-12-16), or run `cbom db download`. The [v2 release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v2-2026-12-08) is still available. Mappings describe what a library or code path can do; whether a given execution path calls it still depends on versions, features and call paths.

## Who is it for?

- **Security researchers** can check whether a protocol’s documented signature scheme also appears in its scanned dependencies.
- **Protocol engineers** can follow a package back to the manifest, version and commit that brought it into a client.
- **Post-quantum migration teams** can start with a Shor-vulnerable primitive and trace which projects may need review.
- **Ecosystem researchers** can find protocols that depend on the same library across chains.
- **Exchanges, foundations and investors** can read a project's report card in plain language: which cryptography it relies on, where it is stuck, and what may become fragile as cryptography develops.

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
| L4 | Crate and package reachability (Rust, Go) and entry-point calls (Solidity, JS/TS) | `cbom scan reach` |

Rules and mappings live in one knowledge base: [API rules](data/kb/api_rules.yaml), [constants](data/kb/constants.yaml), [path rules](data/kb/paths.yaml), [on-chain features](data/kb/onchain.yaml) and [library mappings](data/libs/). New long-tail libraries go through `cbom kb candidates`, a human review in [kb_decisions.tsv](data/reviewed/kb_decisions.tsv), and `cbom kb promote`.

**Build path** · YAML / JSONL → schema validation → DuckDB / SQLite → `cbom export site` (sharded JSON) and `cbom export cyclonedx` → web explorer

<!-- SNAPSHOT_START -->
The explorer has **1,303 nodes and 59,322 edges**, including 57,780 dependency observations, 1,486 implementation mappings and 56 official claims. Expanding the repository layer gives **2,010 nodes and 60,029 edges**.
<!-- SNAPSHOT_END -->

## What it does

### Evidence atlas

The [explorer](https://thelablens.github.io/crypto-cbom/) draws every family, primitive, library and project as concentric rings in WebGL. Node size follows weight, edges carry the evidence kind, and selecting a node lights up its neighbourhood. Further pages cover the directory, report cards, scores, single points of failure, the project × primitive matrix, evidence flow, quantum and AI/math risk, on-chain deployments, lenses, a glossary and a beginner's guide, in Chinese and English. The home page and the [paths](https://thelablens.github.io/crypto-cbom/#/en/for) page give each kind of visitor (newcomers, exchanges, foundations, researchers, engineers, post-quantum assessors, contributors and MCP users) a short list of steps, a [compare](https://thelablens.github.io/crypto-cbom/#/en/compare?ids=binance,okx,coinbase) view puts up to four projects side by side, and the project, quantum, library, primitive and single-point tables export to CSV. A plain mode (the default) hides rule ids, commits and package URLs and explains terms on hover; the expert mode shows them.

### Directory: institution type × repository purpose

Projects are grouped by institution type: L1, L2, Bridge, DeFi, CEX, Wallet, Custody/MPC, Infra, ZK, Privacy and Other. Each repository has a purpose: node client, contracts, SDK, wallet, key management, proof system, crypto library, service or other. The [directory](https://thelablens.github.io/crypto-cbom/#/en/directory) shows both axes as a heatmap, so the open-source parts of an exchange (its SDKs, MPC libraries, proof-of-reserves tools and chains) sit apart from an L1 node client. Tags such as `mpc`, `proof_of_reserves` or `hardware_wallet` and affiliations such as Base → Coinbase or X Layer → OKX link related projects.

### Report cards and scores

Every project has a [report card](https://thelablens.github.io/crypto-cbom/#/en/project/ethereum) with a grade from A (best) to E, what the grade means, the four scores below and an explanation of where the project is stuck and what may become fragile.

The scores come from a failure-scenario model in the style of a fault tree (IEC 61025). It asks which events in a 10-year planning horizon could break a project's key cryptographic functions, such as signing in a node client, and how much each failure would cost:

| Score | Question |
| --- | --- |
| Q · quantum | How much breaks if a quantum computer can run Shor's algorithm? |
| S · single points | How much breaks if a library the project relies on alone for a function needs an emergency fix? |
| F · fragility | How much breaks if a class of cryptanalysis advances (pairing attacks, lattice solvers, algebraic attacks on hashes) or a legacy algorithm fails? |
| C · coverage | How likely would our scans have found a problem? C sets the confidence and does not change the risk. |

Events combine as independent causes into a risk R from 0 to 100, so a good score on one axis never offsets a bad one, and a common cause such as quantum counts once. Each grade is a reference case: A has no confirmed exposure of a key function, B has only the quantum risk that the whole industry shares, and C, D and E add one, two, or four or more standard problems on top. Only production evidence counts. Projects whose public repositories are only SDKs are marked "SDK only", because the institution's internal systems are out of view. The likelihoods are planning assumptions, not predictions. Every constant lives in [data/kb/scoring.yaml](data/kb/scoring.yaml), and the [method page](https://thelablens.github.io/crypto-cbom/#/en/method) shows the formulas, the constants, the grade cuts and the current distribution.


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

The server uses the first database it finds: `--db PATH`, `$CBOM_DB`, `dist/crypto_cbom.sqlite` in the working directory or a parent, then `~/.cache/crypto-cbom/crypto_cbom.sqlite`. `cbom mcp --download` fetches the release first. The database must come from version 3 or later (schema 3, with scores); `cbom db download` refuses the older v2 release.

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

crypto-cbom is an open project and contributions are welcome. You do not need to know the code base to send a lead:

| You have | Use |
| --- | --- |
| A project or GitHub repository that should be catalogued | [New project or repository](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml) |
| A repository that uses a library for a cryptographic algorithm | [Open-source dependency lead](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml) |
| A public advisory, CVE or audit finding about a catalogued project | [Public security lead](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml) |
| A wrong library mapping, repository purpose, project category or claim | [Mapping correction](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml) |

A bot checks each form with `cbom intake`, verifies repositories with the GitHub API and compiles the lead into a draft change. After a maintainer accepts it, the bot pushes a branch and comments a link that opens the pull request. [CONTRIBUTING.md](CONTRIBUTING.md) describes the review in full. Undisclosed vulnerabilities never go into an Issue: see [SECURITY.md](SECURITY.md).

For code, a [SQL lens](queries/lenses/) or a larger data change such as a [project record](data/projects/solana.yaml) or a [library mapping](data/libs/cargo.yaml), open a pull request with the evidence a reviewer needs to reproduce your change.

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
