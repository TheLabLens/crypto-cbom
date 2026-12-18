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

<p><a href="https://thelablens.github.io/crypto-cbom/">Live Explorer</a> · <a href="#报告卡与评分">报告卡</a> · <a href="#mcp-服务器">MCP</a> · <a href="#快速开始">快速开始</a> · <a href="#可插拔-sql-透镜">SQL 透镜</a> · <a href="#架构与数据流">架构</a> · <a href="#参与贡献">参与贡献</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">
  <img src="assets/preview-flow-light.svg" width="100%" alt="从项目经加密库连到算法原语的三列依赖图">
</picture>

</div>

在[应用依赖星图](https://thelablens.github.io/crypto-cbom/#/zh/applications)中，从 Aave V3 Ethereum 储备资产追踪发行方、价格来源、代码仓库和加密库。已映射项目的报告卡可直接跳转到对应节点。

[Aave V3 应用依赖页面开发指南](pipelines/atlas/README.md) · [Ethereum 四市场研究报告](reports/expansion/aave-ethereum-step3b.zh-CN.md)

## 工作数据集 · 2026-12-18（主网合约扩充）

本轮在 [P2 快照](reports/expansion/atlas-p0-p2-summary.zh-CN.md)基础上，为 49 个项目首次登记主网目标，新增 148 条链上发现。可在[链上部署页](https://thelablens.github.io/crypto-cbom/#/zh/onchain)按网络筛选，或查阅[主网核查记录](reports/expansion/onchain-core-mainnet.zh-CN.md)中的地址、区块和跳过原因。下表统计当前源码构建结果。[线上汇总](https://thelablens.github.io/crypto-cbom/data/summary.json)随部署更新，v3 下载包保留发布时的数据。

| 证据 | 结果 |
| --- | --- |
| 项目 · 仓库 | 280 个项目，分属 10 种机构类型（L1 79、L2 38、Bridge 33、ZK 28、DeFi 44、Wallet 21、Infra 26、CEX 7、托管/MPC 3、Other 1），707 条仓库记录，705 个固定快照 |
| 依赖 | 57,780 条仓库 → 加密库观测（888 个已映射库），60,786 条锁文件依赖边 |
| 源码 | 75,594 条代码发现，其中 46,014 条经 T3 确认，涉及 262 个项目的 626 个仓库 |
| 可达性 | Rust、Go、Solidity 和 JS/TS 共 22,504 条分析记录，其中 16,705 条可达、1,276 条不可达、4,523 条未决 |
| 链上 | 114 个项目登记了 146 个目标（Ethereum 120、BNB Chain 7、Arbitrum One 2、Solana 17），其中 142 个目标有发现，共 514 条 |
| 评分 | 266 个项目有等级（A 14、B 78、C 64、D 67、E 43），另有 14 个项目未评级 |
| 基准集 | 51 个项目，561 条人工复核的正标注和 211 条负标注 |

在基准集上，确认的源码匹配召回率 99.5%、精确率 90.3%。生产依赖分别为 88.6% 和 76.8%。标注是从扫描结果出发复核的，源码召回率可能偏高。[v2 基准报告](reports/bench/v2-release.md) · [标注格式与复核说明](data/bench/README.md)

可从 [Release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v3-2026-12-16) 下载 `crypto_cbom.duckdb`、`crypto_cbom.sqlite`、每个项目的 CycloneDX 1.6 CBOM（`crypto-cbom-cyclonedx-1.6.zip`）和 `SHA256SUMS`，也可以运行 `cbom db download`。[v2 Release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v2-2026-12-08) 仍可下载。映射说明库或代码具备的能力；某条执行路径是否实际调用，仍取决于版本、功能开关和调用路径。

## 谁适合使用？

- **安全研究员**可以核对协议文档里的签名方案，在扫描到的依赖中是否也有实现线索。
- **协议工程团队**可以从一个包追溯到引入它的客户端、依赖清单、版本和提交。
- **抗量子迁移评估者**可以从受 Shor 算法影响的原语出发，找出需要优先复核的项目。
- **生态研究者**可以查看不同链上的哪些协议依赖同一个加密库。
- **交易所、基金会和投资者**可以用通俗的报告卡了解一个项目依赖哪些密码学、卡在哪里，以及随着密码学发展哪些部分可能变脆弱。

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
| L4 | crate 与包可达性（Rust、Go）及入口调用分析（Solidity、JS/TS） | `cbom scan reach` |

规则与映射集中在同一个知识库：[API 规则](data/kb/api_rules.yaml)、[算法常量](data/kb/constants.yaml)、[路径规则](data/kb/paths.yaml)、[链上特征](data/kb/onchain.yaml)和[库映射](data/libs/)。新的长尾库先经过 `cbom kb candidates` 生成候选，在 [kb_decisions.tsv](data/reviewed/kb_decisions.tsv) 中人工复核，再用 `cbom kb promote` 入库。

**构建流程** · YAML / JSONL → Schema 校验 → DuckDB / SQLite → `cbom export site`（分片 JSON）与 `cbom export cyclonedx` → Web 浏览器

<!-- SNAPSHOT_START -->
三列图有 **1,303 个节点、59,322 条边**，其中有 57,780 条依赖观测、1,486 条实现映射、56 条官方声明。展开仓库层后，完整图有 **2,010 个节点、60,029 条边**。
<!-- SNAPSHOT_END -->

## 核心能力

### 证据星图

[在线浏览器](https://thelablens.github.io/crypto-cbom/)用 WebGL 把所有算法族、原语、实现库和项目画成同心环。节点大小代表权重，连线颜色代表证据类型，选中节点会点亮它的关联节点。其他页面包括目录、报告卡、评分、单点依赖、项目 × 原语矩阵、证据流、量子与 AI/数学风险、链上部署、透镜、术语表和入门指南，支持中英双语。首页和[按身份入门](https://thelablens.github.io/crypto-cbom/#/zh/for)页面为新手、交易所、基金会、研究人员、工程师、抗量子迁移评估者、贡献者和 MCP 用户各列出几步操作；[项目对比](https://thelablens.github.io/crypto-cbom/#/zh/compare?ids=binance,okx,coinbase)页最多把四个项目并排比较；项目、量子、库、原语和单点依赖表格都可以导出 CSV。通俗模式（默认）隐藏规则 ID、提交号和包 URL，术语可以悬停查看解释；专业模式显示这些细节。

### 目录：机构类型 × 仓库用途

项目按机构类型分组：L1、L2、Bridge、DeFi、CEX、Wallet、托管/MPC、Infra、ZK、Privacy 和 Other。每个仓库标注一种用途：节点客户端、合约、SDK、钱包、密钥管理、证明系统、密码库、服务或其他。[目录页](https://thelablens.github.io/crypto-cbom/#/zh/directory)用热力图同时展示这两个维度，交易所的开源部分（SDK、MPC 库、储备金证明工具和自有链）不会和 L1 的节点客户端混在一起。`mpc`、`proof_of_reserves`、`hardware_wallet` 等标签，以及 Base → Coinbase、X Layer → OKX 这样的机构关联，把相关项目连在一起。

### 报告卡与评分

每个项目都有一张[报告卡](https://thelablens.github.io/crypto-cbom/#/zh/project/ethereum)，给出 A（最好）到 E 的等级及其含义、下面四个分数，以及一段说明：项目卡在哪里，哪些部分将来可能变脆弱。

分数来自参照故障树（IEC 61025）的失效情景模型。它只问：在 10 年的规划期里，哪些事件会让项目的关键密码学功能失效（例如节点客户端里的签名），失效时损失多大：

| 分数 | 回答的问题 |
| --- | --- |
| Q · 量子 | 量子计算机能运行 Shor 算法时，有多少功能失效？ |
| S · 单点 | 项目在某个功能上只依赖的一个库需要紧急修复时，有多少功能失效？ |
| F · 脆弱 | 某一类密码分析取得进展（配对攻击、格问题求解、针对哈希的代数攻击），或者某个过时算法失效时，有多少功能失效？ |
| C · 覆盖度 | 如果项目里有问题，我们的扫描有多大可能发现？C 只决定置信度，不改变风险。 |

各事件按相互独立的原因合成 0 到 100 的风险分 R，一个维度好不能抵消另一个维度坏，量子这样的共同原因只算一次。每个等级对应一个参考情形：A 没有确认的关键功能暴露，B 只有全行业共同面对的量子风险，C、D、E 在此之外分别相当于 1 个、2 个、4 个及以上标准问题。只有生产证据计入。公开仓库只有 SDK 的项目标为"仅 SDK"，因为机构内部系统不在可见范围内。各种可能性是规划假设，不是预测。所有常量都在 [data/kb/scoring.yaml](data/kb/scoring.yaml) 中，[方法页](https://thelablens.github.io/crypto-cbom/#/zh/method)展示公式、常量、等级分界和当前的等级分布。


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

服务器使用找到的第一个数据库：`--db PATH`、`$CBOM_DB`、当前目录或其上级目录中的 `dist/crypto_cbom.sqlite`，最后是 `~/.cache/crypto-cbom/crypto_cbom.sqlite`。`cbom mcp --download` 会先下载最新发布的数据库。数据库必须是 v3 或更新的版本（schema 3，带评分）；`cbom db download` 会拒绝旧的 v2 Release。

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

crypto-cbom 是一个开源项目，欢迎任何人参与。提交线索不需要了解代码：

| 你有 | 使用 |
| --- | --- |
| 一个应该收录的项目或 GitHub 仓库 | [新项目或仓库](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml) |
| 一个仓库用某个库实现某种密码算法 | [开源依赖线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml) |
| 关于已收录项目的公开安全公告、CVE 或审计发现 | [公开安全线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml) |
| 错误的库映射、仓库用途、项目类型或声明 | [映射更正](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml) |

机器人用 `cbom intake` 检查每份表单，通过 GitHub API 核实仓库，并把线索编译成一份草稿改动。维护者接受后，机器人推送分支，并在 Issue 里留下打开 PR 的链接。完整的审阅流程见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。未公开的漏洞不要写进 Issue，请看 [SECURITY.md](SECURITY.md)。

代码、[SQL 透镜](queries/lenses/)或较大的数据改动（例如[项目记录](data/projects/solana.yaml)、[库与原语映射](data/libs/cargo.yaml)）请直接提 PR，并附上能让审核者复核此次变更的证据。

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
