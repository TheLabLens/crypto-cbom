<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/cobrand-header-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/cobrand-header-light.svg">
    <img alt="GCC × crypto-cbom" src="assets/cobrand-header-light.svg" height="56">
  </picture>
</p>

<div align="center">

<h1>Crypto-cbom</h1>
<p><strong>See how low-level cryptographic risks propagate across Web3 chains and everyday ecosystems.</strong></p>
<p>An open-source Cryptographic Bill of Materials (CBOM) and visual risk explorer for Web3:<br>trace cryptographic primitives and libraries through real-world dependencies, review ecosystem grades with post-quantum and AI/math warnings, query locally via MCP, and collaborate on open data.</p>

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

<p><a href="https://thelablens.github.io/crypto-cbom/">Live Explorer</a> · <a href="#explorer-guide">Explorer Guide</a> · <a href="#report-cards-and-scores">Report Cards</a> · <a href="#mcp-server">MCP</a> · <a href="#contributing">Contributing</a> · <a href="#quick-start">Quick Start</a> · <a href="#how-it-fits-together">Architecture</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<a href="https://thelablens.github.io/crypto-cbom/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://thelablens.github.io/crypto-cbom/previews/home-dark-en.png">
    <source media="(prefers-color-scheme: light)" srcset="https://thelablens.github.io/crypto-cbom/previews/home-light-en.png">
    <img src="https://thelablens.github.io/crypto-cbom/previews/home-light-en.png" width="100%" alt="Open the Crypto-cbom explorer with its WebGL evidence atlas, five audience guides, and quantum and AI math risk cards">
  </picture>
</a>

</div>

## Explorer guide

Which cryptographic primitives and open-source libraries sit underneath the chains, wallets, bridges, DeFi protocols, and exchanges people use every day—and how far does an upstream weakness travel?

**Crypto-cbom** brings repository dependency scans, source and on-chain findings, and official protocol claims into a single traceable graph. Open the [Live Explorer](https://thelablens.github.io/crypto-cbom/) (bilingual EN/ZH, with plain and expert modes) using the entry points below:

| What you want to see | Start here | Highlights |
| --- | --- | --- |
| Ecosystem risk overview | [Risk Board](https://thelablens.github.io/crypto-cbom/#/en/board) | Scan risk posture across categories, filter by threat, and inspect linked project diagnostics |
| How risk propagates to apps | [Applications](https://thelablens.github.io/crypto-cbom/#/en/applications) · [Evidence Atlas](https://thelablens.github.io/crypto-cbom/#/en/atlas) | Trace Aave V3 reserves or any primitive across libraries, repositories, and projects |
| Grades & project checkups | [Scores](https://thelablens.github.io/crypto-cbom/#/en/scores) · [Compare](https://thelablens.github.io/crypto-cbom/#/en/compare?ids=binance,okx,coinbase) | Read plain-language A–E report cards and compare up to four projects side by side |
| Emerging cryptographic warnings | [Quantum](https://thelablens.github.io/crypto-cbom/#/en/quantum) · [AI / Math](https://thelablens.github.io/crypto-cbom/#/en/ai-math) | Spot primitives and projects exposed to Shor's algorithm or AI-assisted cryptanalysis |
| Role-based walkthroughs | [Paths](https://thelablens.github.io/crypto-cbom/#/en/for) · [Directory](https://thelablens.github.io/crypto-cbom/#/en/directory) | Short guided steps by audience and an institution type × repository purpose heatmap |
| Open data & collaboration | [Data](https://thelablens.github.io/crypto-cbom/#/en/data) · [Contribute](https://thelablens.github.io/crypto-cbom/#/en/contribute) | Export CSV / database snapshots or submit new projects, dependencies, and leads |

## Who is it for?

- **Users & ecosystem researchers**: See which primitives and cryptographic libraries power everyday chains, wallets, and DeFi apps—and where multiple ecosystems share the same single point of failure.
- **Exchanges, foundations & investors**: Read plain-language report cards explaining what cryptography a project depends on, where it is stuck, and what may become fragile.
- **Post-quantum & frontier-risk assessors**: Start from primitives exposed to Shor's algorithm or AI/math advances and identify projects that need review first.
- **Security researchers & protocol engineers**: Cross-check official protocol claims against scanned dependencies, source code, and on-chain deployments—or query the evidence directly through the local MCP server.

## What it does

### Cryptographic risk board

The [Risk Board](https://thelablens.github.io/crypto-cbom/#/en/board) brings ecosystem posture into one view: slice projects by institution type or grade, filter by high/low risk, post-quantum (PQC), AI/math threats, or SDK-only coverage, and open linked project diagnostics side by side.

### Risk propagation: evidence atlas & applications

- **[Evidence Atlas](https://thelablens.github.io/crypto-cbom/#/en/atlas)**: Draws every algorithm family, primitive, library, and project as concentric rings in WebGL. Node size follows weight, edge color encodes evidence type, and selecting any node lights up its upstream and downstream chain. Cross-check with [Single Points](https://thelablens.github.io/crypto-cbom/#/en/single-points), the [Project × Primitive Matrix](https://thelablens.github.io/crypto-cbom/#/en/matrix), [Evidence Flow](https://thelablens.github.io/crypto-cbom/#/en/flow), and [On-chain Deployments](https://thelablens.github.io/crypto-cbom/#/en/onchain).
- **[Applications](https://thelablens.github.io/crypto-cbom/#/en/applications)**: Starts from real-world DeFi applications (currently Aave V3 Ethereum markets) and traces reserves through issuers, price feeds, repositories, and cryptographic libraries, linking directly to each mapped project's report card. See the [development guide](pipelines/atlas/README.md) and [Ethereum market study (Chinese)](reports/expansion/aave-ethereum-step3b.zh-CN.md).

The explorer defaults to **plain mode** (hiding rule IDs, commit hashes, and package URLs while explaining terms on hover) and switches to **expert mode** on demand. Project, quantum, library, primitive, and single-point tables all export to CSV.

### Report cards and scores

Every project has a [report card](https://thelablens.github.io/crypto-cbom/#/en/project/ethereum) with a grade from **A (best) to E**, what the grade means, four dimension scores, and a plain-language explanation of where the project is stuck and what may become fragile.

The scores come from a failure-scenario model in the style of a fault tree (IEC 61025). It asks which events in a 10-year planning horizon could break a project's key cryptographic functions (such as signing in a node client) and how much each failure would cost:

| Score | Question |
| --- | --- |
| Q · quantum | How much breaks if a quantum computer can run Shor's algorithm? |
| S · single points | How much breaks if a library the project relies on alone for a function needs an emergency fix? |
| F · fragility | How much breaks if a class of cryptanalysis advances (pairing attacks, lattice solvers, algebraic attacks on hashes) or a legacy algorithm fails? |
| C · coverage | How likely would our scans have found a problem? C sets confidence and does not change the risk score. |

Events combine as independent causes into a risk score R from 0 to 100: a strong score on one axis never offsets a weak one, and a common cause such as quantum counts once. Each grade maps to a reference case: A has no confirmed exposure of a key function, B has only the quantum risk shared across the industry, and C, D, and E add one, two, or four or more standard problems on top. Only production evidence counts; projects whose public repositories are only SDKs are marked "SDK only". All constants live in [data/kb/scoring.yaml](data/kb/scoring.yaml), and the [method page](https://thelablens.github.io/crypto-cbom/#/en/method) documents formulas, cuts, and current distribution.

### Post-quantum and AI/math risk warnings

To surface forward-looking cryptographic threats, the platform currently highlights two classes of warnings:

- **[Quantum risk](https://thelablens.github.io/crypto-cbom/#/en/quantum)**: Tracks ecosystem exposure to Shor- and Grover-affected primitives (such as ECDSA, Ed25519, BLS, and RSA) alongside projects adopting post-quantum (PQC) implementations or dependencies.
- **[AI & math risk](https://thelablens.github.io/crypto-cbom/#/en/ai-math)**: Flags primitives and algorithm families (pairings, lattices, algebraic hashes, and ZK-adjacent constructions) that merit closer monitoring as AI-assisted mathematics and cryptanalysis advance.

### Directory: institution type × repository purpose

Projects are grouped into 11 institution types (L1, L2, Bridge, DeFi, CEX, Wallet, Custody/MPC, Infra, ZK, Privacy, Other), and each repository carries a purpose (node client, contracts, SDK, wallet, key management, proof system, crypto library, service, or other). The [directory](https://thelablens.github.io/crypto-cbom/#/en/directory) renders both axes as a heatmap so an exchange's open-source SDKs and MPC libraries sit apart from an L1 node client, while tags (`mpc`, `proof_of_reserves`, `hardware_wallet`) and affiliations (Base → Coinbase, X Layer → OKX) connect related projects.

### MCP server

`cbom mcp` is a local, read-only stdio [MCP](https://modelcontextprotocol.io) server so an AI assistant can query project report cards, scores, primitive risks, and library dependencies directly. It reads only the local SQLite database and requires no repository checkout or network access.

```sh
pip install "git+https://github.com/TheLabLens/crypto-cbom"
cbom db download      # download the latest release database to ~/.cache/crypto-cbom/crypto_cbom.sqlite (SHA-256 checked)
cbom mcp              # or: cbom mcp --db dist/crypto_cbom.sqlite after `make build-db`
```

The server resolves the first database it finds: `--db PATH` → `$CBOM_DB` → `dist/crypto_cbom.sqlite` in the working directory or a parent → `~/.cache/crypto-cbom/crypto_cbom.sqlite`. Running `cbom mcp --download` fetches the latest v3+ release database (schema 3, with scores) automatically.

| Tool | Returns |
| --- | --- |
| `search` | Projects, primitives, and libraries matching a name or ID |
| `get_project_report` | Grade and meaning, scope, Q/S/F/C scores, plain-language explanation (`lang`: `en` or `zh`), repositories, primitives by repository purpose, single-library dependencies |
| `get_project_scores` | Every scoring event, coverage gaps, grade anchors, and cuts |
| `get_primitive_risk` | Quantum and AI/math status, risk tags, project counts by category, most used libraries |
| `get_library` | By `lib_id` (PURL) or `name` + `ecosystem`: mapped primitives, dependents, and projects relying on it alone |
| `list_projects` | Projects filtered by category, purpose, tag, grade, or scope |

Client configuration:

- **Claude Desktop**: add `"mcpServers": {"crypto-cbom": {"command": "cbom", "args": ["mcp"]}}` to `claude_desktop_config.json`.
- **Claude Code**: `claude mcp add crypto-cbom -- cbom mcp`.
- **Cursor**: use the same `mcpServers` entry in `.cursor/mcp.json`.

If `cbom` lives in a virtual environment, pass its absolute path as `command` (e.g. `/home/me/.venv/bin/cbom`). On Windows, `"command": "python", "args": ["-m", "cbom", "mcp"]` also works.

## Current dataset

The working dataset (`2026-12-18`, mainnet expansion) covers **280 Web3 projects**, **707 repositories**, **888 mapped cryptographic libraries**, **135 primitives**, **146 on-chain targets**, and **266 graded projects** (14 A / 78 B / 64 C / 67 D / 43 E).

Download `crypto_cbom.duckdb`, `crypto_cbom.sqlite`, per-project CycloneDX 1.6 CBOMs (`crypto-cbom-cyclonedx-1.6.zip`), and `SHA256SUMS` from the [v3.1 release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v3.1-2026-12-28), or run `cbom db download` (the [v2 release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v2-2026-12-08) remains available). [Published counts](https://thelablens.github.io/crypto-cbom/data/summary.json) update on every deployment.

<details>
<summary>Detailed dataset counts, mainnet expansion log, and benchmark metrics</summary>

Since the [P2 snapshot](reports/expansion/atlas-p0-p2-summary.zh-CN.md), 49 projects gained their first registered mainnet target, adding 148 on-chain findings. Filter [on-chain deployments](https://thelablens.github.io/crypto-cbom/#/en/onchain) by network or check the [mainnet review log (Chinese)](reports/expansion/onchain-core-mainnet.zh-CN.md) for addresses, blocks, and exclusions.

| Evidence | Result |
| --- | --- |
| Projects · repositories | 280 projects in 10 institution types (82 L1, 38 L2, 34 Bridge, 20 ZK, 8 Privacy, 42 DeFi, 20 Wallet, 26 Infra, 7 CEX, 3 Custody/MPC), 707 repository records and 705 pinned snapshots |
| Dependencies | 57,780 repository → crypto library observations (888 mapped libraries) and 60,786 lockfile edges |
| Source code | 75,594 code findings, including 46,014 T3 confirmations across 626 repositories in 262 projects |
| Reachability | 22,504 Rust, Go, Solidity and JS/TS results (16,705 reachable, 1,276 unreachable and 4,523 unresolved) |
| On chain | 114 projects with 146 registered targets (120 Ethereum, 7 BNB Chain, 2 Arbitrum One, 17 Solana). 142 targets yielded 514 findings |
| Scores | 266 graded projects (14 A, 78 B, 64 C, 67 D, 43 E) and 14 ungraded projects |
| Benchmark | 51 projects with 561 reviewed positive and 211 reviewed negative labels |

On the benchmark, confirmed source matches reach 99.5% recall at 90.3% precision, compared with 88.6% and 76.8% for production dependencies (labels were reviewed starting from scanner output, so source recall is likely overstated). See the [v2 benchmark report](reports/bench/v2-release.md) and [label format notes](data/bench/README.md). Mappings describe what a library or code path can do; whether a given execution path invokes it depends on versions, feature flags, and call paths.

</details>

## Contributing

Crypto-cbom is built for open data submission and community collaboration. You do not need to know the codebase to submit a lead—start from the web [Contribute page](https://thelablens.github.io/crypto-cbom/#/en/contribute) or one of the forms below:

| You have | Use |
| --- | --- |
| A project or GitHub repository that should be catalogued | [New project or repository](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml) |
| A repository that uses a library for a cryptographic algorithm | [Open-source dependency lead](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml) |
| A public advisory, CVE, or audit finding about a catalogued project | [Public security lead](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml) |
| A wrong library mapping, repository purpose, project category, or claim | [Mapping correction](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml) |

A bot validates each form with `cbom intake`, verifies repositories via the GitHub API, and compiles the lead into a draft change. Once accepted by a maintainer, the bot pushes a branch and comments with a link to open the pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full review workflow. Never post undisclosed vulnerabilities in an Issue—see [SECURITY.md](SECURITY.md).

For code changes, a [SQL lens](queries/lenses/), or larger data updates (such as a [project record](data/projects/solana.yaml) or [library mapping](data/libs/cargo.yaml)), open a pull request with the evidence needed to reproduce the change.

<details>
<summary>Data conventions and pull request checks</summary>

- Give projects, repositories, and claims stable IDs. Include the source URL and usage context for claims, and the manifest path and commit for scans.
- Identify libraries by versionless PURL. Register new primitives in the [algorithm catalog](data/algorithms.yaml) and note the module or feature when a mapping depends on it.
- Run `make validate build-db export-graph update-preview && cbom bench --confirmed-only` from the root, then `npm run build` in `web/`. Include updated snapshots alongside source changes.

</details>

## Quick start

From the repository root, use Python 3.11+, Make, ripgrep, Node.js 22.12+, and npm. The checked-in evidence is enough to build the database and site locally:

```sh
python3 -m venv .venv && . .venv/bin/activate
python -m pip install '.[test]'
make validate build-db
cbom export site

cd web && npm ci && npm run dev
```

Each Pages deployment refreshes the four README images. To reproduce them locally after exporting the site data and installing dependencies, run `npx playwright install --only-shell chromium` once in `web/`, then `npm run build && npm run capture:readme`. The PNGs appear in `web/dist/previews/`.

To rescan, point `CBOM_CACHE` to a large disk and run `cbom fetch --all`, `cbom scan code --all --tiers t0,t2`, `cbom scan reach --all`, and `cbom bench --confirmed-only`.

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

Rules and mappings live in one knowledge base: [API rules](data/kb/api_rules.yaml), [constants](data/kb/constants.yaml), [path rules](data/kb/paths.yaml), [on-chain features](data/kb/onchain.yaml), and [library mappings](data/libs/). New long-tail libraries go through `cbom kb candidates`, human review in [kb_decisions.tsv](data/reviewed/kb_decisions.tsv), and `cbom kb promote`.

**Build path** · YAML / JSONL → schema validation → DuckDB / SQLite → `cbom export site` (sharded JSON) and `cbom export cyclonedx` → web explorer

<!-- SNAPSHOT_START -->
The explorer has **1,303 nodes and 59,322 edges**, including 57,780 dependency observations, 1,486 implementation mappings and 56 official claims. Expanding the repository layer gives **2,010 nodes and 60,029 edges**.
<!-- SNAPSHOT_END -->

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

### Pluggable SQL lenses

A lens is a SQL file in [queries/lenses/](queries/lenses/) that selects projects, libraries, or primitives and explains each match. `cbom export site` runs every lens and surfaces the results in the atlas and on the [Lenses page](https://thelablens.github.io/crypto-cbom/#/en/lenses).

### Repository layout

| Location | Contents |
| --- | --- |
| [data/](data/) | Versioned catalogs, claims and scan observations |
| [schema/](schema/) · [pipelines/](pipelines/) | Data contracts, validation, database builds and exports |
| [queries/](queries/) · [reports/](reports/) | SQL analyses, lens definitions and evidence comparisons |
| [dist/](dist/) · [web/](web/) | Four-layer graph, local databases and the static explorer |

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
