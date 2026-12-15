<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/cobrand-header-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/cobrand-header-light.svg">
    <img alt="GCC × crypto-cbom" src="assets/cobrand-header-light.svg" height="56">
  </picture>
</p>

<div align="center">

<h1>Crypto-cbom</h1>
<p><strong>从一条链使用的密码学原语，追溯到每一份证据。</strong></p>
<p>这份 Web3 密码学物料清单将仓库依赖扫描与协议官方声明汇入同一张图谱。<br>沿一个原语跨生态追踪，再用 SQL 透镜找到值得复核的项目。</p>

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

<p><a href="https://thelablens.github.io/crypto-cbom/">Live Explorer</a> · <a href="#快速开始">快速开始</a> · <a href="#可插拔-sql-透镜">SQL 透镜</a> · <a href="#架构与数据流">架构</a> · <a href="#参与贡献">参与贡献</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">
  <img src="assets/preview-flow-light.svg" width="100%" alt="从项目经加密库连到算法原语的三列依赖图">
</picture>

</div>

## 数据发布 · 2026-12-08（v2）

v2 在依赖扫描之外增加了代码层和链上证据。所有仓库都按固定提交下载并扫描了加密 API 调用、算法常量和文件路径；其中 20 个项目还分析了已部署的 EVM 合约和 Solana 程序。

| 证据 | 结果 |
| --- | --- |
| 项目 · 仓库 | 235 个核心项目，591 条仓库记录；下载了 571 个不同的源码快照 |
| 依赖 | 50,474 条仓库 → 加密库观测（875 个已映射库），47,413 条锁文件依赖边 |
| 源码 | 61,396 条代码发现；218 个项目、522 个仓库有排除注释后确认的源码证据 |
| 可达性 | 12,381 条 Rust 与 Go 发现按 crate 图和导入图检查，其中 1,077 条位于没有入口能到达的代码 |
| 链上 | 30 个登记目标（21 个以太坊合约、9 个 Solana 程序），114 条发现 |
| 基准集 | 51 个项目，561 条人工复核的正标注和 211 条负标注 |

源码扫描找到了 634 个生产依赖无法解释的（项目，原语）组合，例如复制进仓库的 C 库、电路和 Solidity 预编译调用。在基准集上，确认的源码匹配召回率 99.5%、精确率 90.1%；生产依赖分别为 87.0% 和 76.5%。标注是从扫描结果出发复核的，源码召回率可能偏高。[基准报告](reports/bench/v2-release.md) · [标注格式与复核说明](data/bench/README.md)

可从 [Release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v2-2026-12-08) 下载 `crypto_cbom.duckdb`、`crypto_cbom.sqlite` 以及每个项目的 CycloneDX 1.6 CBOM。映射说明库或代码具备的能力；某条执行路径是否实际调用，仍取决于版本、功能开关和调用路径。

## 谁适合使用？

- **安全研究员**可以核对协议文档里的签名方案，在扫描到的依赖中是否也有实现线索。
- **协议工程团队**可以从一个包追溯到引入它的客户端、依赖清单、版本和提交。
- **抗量子迁移评估者**可以从受 Shor 算法影响的原语出发，找出需要优先复核的项目。
- **生态研究者**可以查看不同链上的哪些协议依赖同一个加密库。

## 快速开始

在仓库根目录运行。需要 Python 3.11+、Make、ripgrep、Node.js 22.12+ 和 npm。仓库内的证据足以在本地构建数据库和网站。

```sh
python3 -m venv .venv && . .venv/bin/activate
python -m pip install '.[test]'
make validate build-db
cbom export site

cd web && npm ci && npm run dev
```

需要重新扫描时，把 `CBOM_CACHE` 指向大容量磁盘，依次运行 `cbom fetch --all`、`cbom scan code --all --tiers t0,t2`、`cbom scan reach --all` 和 `cbom bench --confirmed-only`。

## 架构与数据流

```mermaid
flowchart LR
  P[项目] --> R[仓库与链上部署] --> C["组件：依赖库（PURL）、源码、预编译"] --> A[原语] --> F[算法族]
  P -. 官方声明 .-> A
```

| 层级 | 证据 | 命令 |
| --- | --- | --- |
| L0 | 官方文档和规范中的声明 | 记录在 `data/projects/*.yaml` |
| L1/L2 | 固定提交下的依赖清单与锁文件，标注生产、开发、测试、文档或构建作用范围 | `python pipelines/scan_deps.py --all --cached` |
| L3 | T0 路径规则、T2 源码匹配与排除注释的 T3 确认；链上字节码、已验证源码与 Solana 系统调用 | `cbom scan code`、`cbom scan onchain` |
| L4 | 从入口出发的 crate 与包可达性（Rust、Go） | `cbom scan reach` |

规则与映射集中在同一个知识库：[API 规则](data/kb/api_rules.yaml)、[算法常量](data/kb/constants.yaml)、[路径规则](data/kb/paths.yaml)、[链上特征](data/kb/onchain.yaml)和[库映射](data/libs/)。新的长尾库先经过 `cbom kb candidates` 生成候选，在 [kb_decisions.tsv](data/reviewed/kb_decisions.tsv) 中人工复核，再用 `cbom kb promote` 入库。

**构建流程** · YAML / JSONL → Schema 校验 → DuckDB / SQLite → `cbom export site`（分片 JSON）与 `cbom export cyclonedx` → Web 浏览器

<!-- SNAPSHOT_START -->
三列图有 **1,245 个节点、51,948 条边**，其中有 50,474 条依赖观测、1,449 条实现映射、25 条官方声明。展开仓库层后，完整图有 **1,836 个节点、52,539 条边**。
<!-- SNAPSHOT_END -->

## 核心能力

### 证据星图

[在线浏览器](https://thelablens.github.io/crypto-cbom/)用 WebGL 把所有算法族、原语、实现库和项目画成同心环。节点大小代表权重，连线颜色代表证据类型，选中节点会点亮它的关联节点。另有十六个页面覆盖项目 × 原语矩阵、证据流、量子风险、共享依赖、链上部署、透镜和基准评测，支持中英双语。

### 可查询的数据库

```sql
-- Ethereum 代码中用到、但没有生产依赖能解释的原语
SELECT algo_id FROM v_code_detected_algos WHERE project_id = 'ethereum' AND tier = 'T3'
EXCEPT
SELECT algo_id FROM v_project_detected_algos_prod WHERE project_id = 'ethereum';
```

| 核心表 | 连接键与关系 |
| --- | --- |
| `projects` · `repositories` | 用 `project_id` 归集仓库，每个仓库由 `repo_id` 标识。 |
| `crypto_libs` · `lib_algorithm_map` · `algorithms` | 以 PURL 标识的库，通过 `algo_id` 映射到原语。 |
| `repo_lib_deps` · `dep_chain_edges` | 固定提交下的依赖观测与锁文件依赖边，带 `scope`。 |
| `code_findings` | 路径规则、源码匹配与确认，带提交、路径、行号和规则。 |
| `reach_findings` | 确认发现所在的 crate 或包是否可达。 |
| `onchain_targets` · `onchain_findings` | 登记的合约与程序，以及其代码中包含的能力。 |
| `project_algo_claims` | 官方声明，带来源链接与原文。 |
| `bench_labels` | 基准集的人工复核标注。 |

### MCP 服务器
`cbom mcp` 是一个本地、只读的 stdio [MCP](https://modelcontextprotocol.io) 服务器，AI 助手可以用它查询项目报告卡、评分、原语和库。它只读取 SQLite 数据库，不需要检出仓库，也不访问网络。

```sh
pip install "git+https://github.com/TheLabLens/crypto-cbom"
cbom db download      # 下载最新发布的数据库到 ~/.cache/crypto-cbom/crypto_cbom.sqlite，并校验 SHA-256
cbom mcp              # 或者在 `make build-db` 之后运行 cbom mcp --db dist/crypto_cbom.sqlite
```

服务器使用找到的第一个数据库：`--db PATH`、`$CBOM_DB`、当前目录或其上级目录中的 `dist/crypto_cbom.sqlite`，最后是 `~/.cache/crypto-cbom/crypto_cbom.sqlite`。`cbom mcp --download` 会先下载最新发布的数据库。数据库必须是当前版本（schema 3，带评分）；v3 发布之前，请用 `make build-db` 自行构建。

| 工具 | 返回内容 |
| --- | --- |
| `search` | 按名称或 ID 匹配的项目、原语和库 |
| `get_project_report` | 等级及其含义、评估范围、Q/S/F/C 评分、通俗解释（`lang` 取 `en` 或 `zh`）、仓库、按仓库用途分组的原语、单一库依赖 |
| `get_project_scores` | 全部评分事件、覆盖缺口、等级参考点和分界 |
| `get_primitive_risk` | 量子与 AI/数学状态、风险标签、按类别统计的项目数、最常用的库 |
| `get_library` | 按 `lib_id`（PURL）或 `name` + `ecosystem` 查询：映射的原语、依赖方、只依赖它的项目 |
| `list_projects` | 按类别、用途、标签、等级或范围筛选项目 |

客户端配置：

- **Claude Desktop**：在 `claude_desktop_config.json` 中加入 `"mcpServers": {"crypto-cbom": {"command": "cbom", "args": ["mcp"]}}`。
- **Claude Code**：`claude mcp add crypto-cbom -- cbom mcp`。
- **Cursor**：`.cursor/mcp.json` 的写法与 Claude Desktop 相同。

如果 `cbom` 装在虚拟环境里，`command` 要写它的绝对路径（例如 `/home/me/.venv/bin/cbom`）。Windows 上也可以写 `"command": "python", "args": ["-m", "cbom", "mcp"]`。

### 可插拔 SQL 透镜

透镜是 [queries/lenses/](queries/lenses/) 下的 SQL 文件，用来选出项目、库或原语并说明命中原因。`cbom export site` 会运行所有透镜，浏览器在星图和单独页面中展示结果。

## 仓库布局

| 位置 | 内容 |
| --- | --- |
| [data/](data/) | 纳入版本控制的目录、声明与扫描记录 |
| [schema/](schema/) · [pipelines/](pipelines/) | 数据结构、校验、建库与导出 |
| [queries/](queries/) · [reports/](reports/) | SQL 分析、透镜定义及证据对照报告 |
| [dist/](dist/) · [web/](web/) | 四层图谱、本地数据库与静态浏览器 |

## 参与贡献

可以从一条[项目记录](data/projects/solana.yaml)、一条[库与原语映射](data/libs/cargo.yaml)或一个 [SQL 透镜](queries/lenses/)入手。请附上能让审核者复核此次变更的证据。

<details>
<summary>数据约定与 PR 检查</summary>

- 为项目、仓库与声明分配稳定的 ID。声明应附来源链接和使用场景，扫描记录应附清单路径和提交。
- 使用不含版本号的 PURL 标识库。新原语先登记到[算法字典](data/algorithms.yaml)，映射依赖特定模块或功能时请注明。
- 在根目录运行 `make validate build-db export-graph update-preview && cbom bench --confirmed-only`，然后在 `web/` 中运行 `npm run build`。将更新后的快照与源数据一起提交。

</details>

## 发起与支持

本项目由 GCC 发起并支持。

<a href="https://www.gccofficial.org/" target="_blank" rel="noopener noreferrer">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/gcc-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/gcc-logo-light.svg">
    <img alt="GCC" src="assets/gcc-logo-light.svg" height="30">
  </picture>
</a>

## 许可协议

代码与工程脚本采用 [Apache-2.0](LICENSE)，包括 Python CLI、流水线、前端源码、模式定义、SQL 查询及构建配置。

项目数据集、分析产物与快照采用 [CC BY-SA 4.0](LICENSE-DATA)，包括 `data/`、数据库快照、导出的 JSON 图谱、`reports/` 和生成的 SVG 数据预览图。上游材料保留各自条款。具体路径、来源署名和再发布限制见 [NOTICE](NOTICE)。

**推荐引用格式**（请填写实际使用的版本或提交号，并注明所作改动）

> TheLabLens / Crypto-cbom contributors（2026）。Crypto-cbom 数据集，版本或提交号 [填写]。CC BY-SA 4.0。https://github.com/TheLabLens/crypto-cbom

<a href="https://github.com/electric-capital/crypto-ecosystems"><img src="https://raw.githubusercontent.com/electric-capital/open-dev-data/1.2.1/static/electric_capital_logo_transparent.png" width="80" alt="Electric Capital"> Electric Capital Crypto Ecosystems Mapping</a>
