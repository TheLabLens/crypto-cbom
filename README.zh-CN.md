<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/cobrand-header-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/cobrand-header-light.svg">
    <img alt="GCC × crypto-cbom" src="assets/cobrand-header-light.svg" height="56">
  </picture>
</p>

<div align="center">

<h1>Crypto-cbom</h1>
<p><strong>看见 Web3 底层密码学风险，如何沿着软件供应链传导到身边的链、应用与生态。</strong></p>
<p>面向 Web3 的开源密码学物料清单（CBOM）与风险可视化平台：<br>集成软件供应链分析、项目评级与报告卡、量子计算与 AI 数学风险监测，支持本地 MCP 查询与开放数据共建。</p>

<p>
<a href="https://github.com/TheLabLens/crypto-cbom/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheLabLens/crypto-cbom/validate.yml?label=Validate%20CBOM" alt="Validate CBOM"></a>
<a href="https://github.com/TheLabLens/crypto-cbom/actions/workflows/deploy-pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheLabLens/crypto-cbom/deploy-pages.yml?label=Deploy%20CBOM%20explorer" alt="Deploy CBOM explorer"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/Code-Apache--2.0-172c43" alt="Code: Apache-2.0"></a>
<a href="LICENSE-DATA"><img src="https://img.shields.io/badge/Data-CC%20BY--SA%204.0-087e78" alt="Data: CC BY-SA 4.0"></a>
<a href="https://github.com/TheLabLens/crypto-cbom/stargazers"><img src="https://img.shields.io/github/stars/TheLabLens/crypto-cbom" alt="GitHub stars"></a>
<a href="https://thelablens.github.io/crypto-cbom/#/zh"><img src="https://img.shields.io/badge/Live-Explorer-087e78" alt="Live Explorer"></a>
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

<p><a href="https://thelablens.github.io/crypto-cbom/#/zh">在线体验</a> · <a href="#现阶段的核心功能">核心功能</a> · <a href="#我们的计划">项目计划</a> · <a href="#mcp-服务器">本地 MCP</a> · <a href="#当前数据集与下载">开放数据</a> · <a href="#如何参与">参与共建</a> · <a href="#快速开始">快速开始</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<a href="https://thelablens.github.io/crypto-cbom/#/zh">
  <picture>
    <img src="https://thelablens.github.io/crypto-cbom/previews/home-dark-zh.png" width="100%" alt="打开 Crypto-cbom 首页，查看 WebGL 证据星图、五大板块导航、量子风险与 AI 数学风险卡片">
  </picture>
</a>

</div>

## 项目简介

**Crypto-cbom** 是一个面向 Web3 的开源密码学物料清单（CBOM）与风险可视化平台。我们系统性地梳理了 **280 个 Web3 项目、707 个代码仓库、888 个开源加密库与 135 种密码学原语**之间的依赖关系（还在持续增加），通过交互式图谱，直观展示底层密码学风险如何沿着软件供应链，逐步传导至我们日常使用的链、应用与整个生态。

平台集成了**软件供应链分析、项目评级与风险报告、量子计算与 AI 数学风险监测**等功能，并围绕生态建设者、以太坊社区、交易所、公共物品资助者及普通用户提供专题分析，帮助不同参与者识别共同依赖、理解潜在风险，发现值得提前投入的基础设施与研究方向。

### 我们希望解决什么问题？

当一个底层加密库出现安全隐患，哪些看似独立的项目可能同时受到影响？面对未来的量子计算与 AI 技术发展，哪些基础设施需要提前升级？又有哪些重要但鲜为人知的开源项目，值得整个生态共同支持？

我们希望建立一份**开放、透明、可验证、持续更新的 Web3 密码学基础设施地图**，为生态安全、技术演进与公共物品建设提供数据基础。

## 现阶段的核心功能

本次更新对网站架构、交互体验与分析能力进行了整体升级。在原有交互式图谱、项目评级和前沿风险监测的基础上，新增了五个面向不同群体的核心板块（全站支持中英双语与通俗 / 专业双模式切换）：

1. **[生态建设者｜软件供应链分析](https://thelablens.github.io/crypto-cbom/#/zh/builders?tab=chains)**  
   不止于单一评分，而是聚焦软件供应链关联：追踪加密库的完整依赖路径、漏洞影响范围与单点依赖（已识别 **75 个被 162 个项目单独依赖的关键库**），揭示跨项目、跨生态的连环风险，为开发选型与开源维护提供直接依据。
2. **[以太坊生态｜从研究到实践](https://thelablens.github.io/crypto-cbom/#/zh/ethereum)**  
   系统梳理 Vitalik 自 2022 年以来 **26 篇文章中的 24 条密码学关注点**，逐条引用原文并与 **143 个以太坊生态项目**的实际代码证据对照，直观呈现前沿路线图讨论与工程落地现状之间的联系与落差。
3. **[交易所与托管｜密码学透明度](https://thelablens.github.io/crypto-cbom/#/zh/cex)**  
   基于 **10 家主流机构的 47 个公开仓库**（API SDK、MPC 门限签名、储备证明与钱包组件），拆解其签名方案、密钥管理、储备证明权衡与抗量子迁移准备度。
4. **[公共物品资助｜发现未来的投入方向](https://thelablens.github.io/crypto-cbom/#/zh/funders)**  
   围绕算法迁移、基础研究与工程建设，梳理 **10 个潜在投入方向**，帮助资助者发现值得提前布局的公共基础设施。
5. **[研究与洞察｜让密码学安全更容易理解](https://thelablens.github.io/crypto-cbom/#/zh/articles)**  
   将数据分析中发现的现象转化为可阅读、可追溯的文章，让更多人参与密码学安全讨论。

### 通用分析底座

- **交互式图谱与看板**：[证据星图](https://thelablens.github.io/crypto-cbom/#/zh/atlas)（WebGL 同心环追溯上下游）、[应用依赖星图](https://thelablens.github.io/crypto-cbom/#/zh/applications)（如 Aave V3 跨层传导）与[风险看板](https://thelablens.github.io/crypto-cbom/#/zh/board)。
- **A–E 报告卡与评分模型**：每个项目均提供[报告卡](https://thelablens.github.io/crypto-cbom/#/zh/project/ethereum)与[横向对比](https://thelablens.github.io/crypto-cbom/#/zh/compare?ids=binance,okx,coinbase)，基于参照故障树（IEC 61025）从 **Q（量子）、S（单点）、F（脆弱性）与 C（覆盖度）** 四个维度独立评估（好维度不抵消坏维度）。所有常数公开在 [data/kb/scoring.yaml](data/kb/scoring.yaml)，完整公式见[方法页](https://thelablens.github.io/crypto-cbom/#/zh/method)。
- **前沿风险监测**：[量子风险](https://thelablens.github.io/crypto-cbom/#/zh/quantum)（Shor / Grover 暴露面与 PQC 进展）与 [AI / 数学风险](https://thelablens.github.io/crypto-cbom/#/zh/ai-math)（配对、格问题、代数哈希与 ZK 相关原语）。

## 我们的计划

**第一阶段｜基础建设（已完成）**
- 建立密码学资产数据库与自动化扫描分析流程。
- 实现交互式依赖图谱、风险评级、项目报告卡及前沿风险监测。
- 开放数据下载、本地 MCP 接口与社区贡献机制。

**第二阶段｜应用场景拓展（已完成）**
- 完成五大专题板块及网站整体交互升级。
- 初步实现跨生态供应链分析与公共物品资助方向探索。
- 建立基于真实数据的研究与洞察栏目。

**第三阶段｜持续研究与生态共建（下一步）**
- **数据层**：扩大生态覆盖范围，持续完善数据更新、证据核验与风险评估方法。
- **研究层**：深化抗量子迁移、密码学供应链与前沿技术风险研究，定期发布专题报告。
- **生态层**：推动与高校、研究机构、基金会及开发者社区的合作，探索从发现问题到支持研究、工程建设与公共物品资助的协作机制。

## 如何参与

- **[在线体验](https://thelablens.github.io/crypto-cbom/#/zh)**：探索你正在使用的项目及其底层密码学依赖。
- **[开放数据与 MCP](https://thelablens.github.io/crypto-cbom/#/zh/data)**：下载数据开展独立研究，或接入自己的 AI 工作流。
- **[参与共建](https://thelablens.github.io/crypto-cbom/#/zh/contribute)**：补充项目、提交依赖线索、纠正数据与提供反馈。
- **[GitHub](https://github.com/TheLabLens/crypto-cbom)**：参与开源开发与后续研究。

提交数据线索无需熟悉代码，可直接通过下方表单发起（机器人自动通过 `cbom intake` 校验并协助生成 PR；未公开漏洞请遵循 [SECURITY.md](SECURITY.md)）：

| 你想提交 | 表单入口 |
| --- | --- |
| 应该收录的新项目或 GitHub 仓库 | [新项目或仓库](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml) |
| 某个仓库使用特定库实现某种密码算法 | [开源依赖线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml) |
| 已收录项目的公开安全公告、CVE 或审计发现 | [公开安全线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml) |
| 错误的库映射、仓库用途、项目类型或官方声明 | [映射更正](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml) |

<details>
<summary>协作流程与 PR 检查清单</summary>

完整流程见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。代码改动、[SQL 透镜](queries/lenses/)或较大数据更新（如[项目记录](data/projects/solana.yaml)、[库映射](data/libs/cargo.yaml)）请附可复核证据，并满足：
- 为项目、仓库与声明分配稳定 ID；使用不含版本号的 PURL 标识库；新原语先登记到[算法字典](data/algorithms.yaml)。
- 在根目录运行 `make validate build-db export-graph update-preview && cbom bench --confirmed-only`，在 `web/` 运行 `npm run build`，将更新后的快照一并提交。

</details>

## MCP 服务器

`cbom mcp` 是本地只读 stdio [MCP](https://modelcontextprotocol.io) 服务器，让 AI 助手直接查询项目报告卡、评分、原语风险与加密库依赖，仅读取本地 SQLite，无需检出完整仓库或联网：

```sh
pip install "git+https://github.com/TheLabLens/crypto-cbom"
cbom db download      # 下载最新数据库到 ~/.cache/crypto-cbom/crypto_cbom.sqlite（校验 SHA-256）
cbom mcp              # 或在 `make build-db` 后运行 cbom mcp --db dist/crypto_cbom.sqlite
```

常见客户端配置：**Claude Code** 运行 `claude mcp add crypto-cbom -- cbom mcp`；**Claude Desktop / Cursor** 在配置中加入 `"mcpServers": {"crypto-cbom": {"command": "cbom", "args": ["mcp"]}}`（虚拟环境请填写绝对路径；支持 `cbom mcp --download` 自动拉取）。

<details>
<summary>查看 MCP 可用工具列表（6 个）</summary>

| 工具 | 返回内容 |
| --- | --- |
| `search` | 按名称或 ID 匹配的项目、原语和库 |
| `get_project_report` | 等级及含义、评估范围、Q/S/F/C 评分、通俗解释（`en`/`zh`）、仓库、原语与单点库依赖 |
| `get_project_scores` | 全部评分事件、覆盖缺口、等级参考点与分界 |
| `get_primitive_risk` | 量子与 AI/数学状态、风险标签、按类别统计的项目数、最常用库 |
| `get_library` | 按 `lib_id`（PURL）或 `name` + `ecosystem` 查询映射原语、依赖方及单一依赖项目 |
| `list_projects` | 按类别、用途、标签、等级或范围筛选项目 |

</details>

## 当前数据集与下载

当前数据集（`2026-12-18`，含主网合约扩充）覆盖 **280 个项目**、**707 个仓库**、**888 个加密库**、**135 种原语**、**146 个主网链上目标**与 **266 个已评级项目**（A 14 / B 78 / C 64 / D 67 / E 43）。

可从 [v3.1 Release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v3.1-2026-12-28) 下载 `crypto_cbom.duckdb`、`crypto_cbom.sqlite`、每项目的 CycloneDX 1.6 CBOM（`crypto-cbom-cyclonedx-1.6.zip`）与 `SHA256SUMS`，或运行 `cbom db download`。[线上汇总](https://thelablens.github.io/crypto-cbom/data/summary.json)随每次部署自动更新。

<details>
<summary>查看详细数据集统计、主网扩充记录与基准集评测</summary>

本轮在 [P2 快照](reports/expansion/atlas-p0-p2-summary.zh-CN.md)基础上，为 49 个项目首次登记主网目标，新增 148 条链上发现（详见[链上部署页](https://thelablens.github.io/crypto-cbom/#/zh/onchain)与[主网核查记录](reports/expansion/onchain-core-mainnet.zh-CN.md)）。

| 证据 | 结果 |
| --- | --- |
| 项目 · 仓库 | 280 个项目（L1 82、L2 38、Bridge 34、ZK 20、Privacy 8、DeFi 42、Wallet 20、Infra 26、CEX 7、托管/MPC 3），707 条仓库记录，705 个固定快照 |
| 依赖 | 57,780 条仓库 → 加密库观测（888 个已映射库），60,786 条锁文件依赖边 |
| 源码 | 75,594 条代码发现，其中 46,014 条经 T3 确认，涉及 262 个项目的 626 个仓库 |
| 可达性 | Rust、Go、Solidity 和 JS/TS 共 22,504 条记录（16,705 可达、1,276 不可达、4,523 未决） |
| 链上 | 114 个项目登记了 146 个目标（Ethereum 120、BNB Chain 7、Arbitrum One 2、Solana 17），142 个目标产出 514 条发现 |
| 评分 | 266 个已评级项目（A 14、B 78、C 64、D 67、E 43），14 个未评级 |
| 基准集 | 51 个项目，561 条正标注和 211 条负标注；确认源码召回率 99.5% / 精确率 90.3%，生产依赖 88.6% / 76.8%（详见 [v2 基准报告](reports/bench/v2-release.md)） |

</details>

## 快速开始

在仓库根目录运行（需 Python 3.11+、Make、ripgrep、Node.js 22.12+ 和 npm），仓库内自带的证据即可在本地构建完整数据库与网站：

```sh
python3 -m venv .venv && . .venv/bin/activate
python -m pip install '.[test]'
make validate build-db
cbom export site

cd web && npm ci && npm run dev
```

中英文 README 均固定展示暗色首页。每次部署 Pages 都会自动刷新四张预览图。若要在本地生成，导出网站数据并安装依赖后，在 `web/` 下首次运行 `npx playwright install --only-shell chromium`，再执行 `npm run build && npm run capture:readme`。PNG 文件会生成在 `web/dist/previews/`。

<!-- SNAPSHOT_START -->
三列图有 **1,303 个节点、59,322 条边**，其中有 57,780 条依赖观测、1,486 条实现映射、56 条官方声明。展开仓库层后，完整图有 **2,010 个节点、60,029 条边**。
<!-- SNAPSHOT_END -->

<details>
<summary>架构、证据层级（L0–L4）、核心数据库表与仓库布局</summary>

```mermaid
flowchart LR
  P[项目] --> R[仓库与链上部署] --> C["组件：依赖库（PURL）、源码、预编译"] --> A[原语] --> F[算法族]
  P -. 官方声明 .-> A
```

- **证据层级**：L0 官方声明（`data/projects/*.yaml`）· L1/L2 清单与锁文件（`pipelines/scan_deps.py`）· L3 源码 T0/T2/T3 与链上扫描（`cbom scan code` / `onchain`）· L4 包与入口可达性（`cbom scan reach`）。
- **构建流程**：YAML / JSONL → Schema 校验 → DuckDB / SQLite → `cbom export site`（分片 JSON）与 `cbom export cyclonedx` → Web 浏览器。
- **知识库与 SQL 透镜**：规则集中在 [data/kb/](data/kb/) 与 [data/libs/](data/libs/)；自定义分析透镜位于 [queries/lenses/](queries/lenses/)，导出后自动呈现在[透镜页](https://thelablens.github.io/crypto-cbom/#/zh/lenses)。
- **核心数据库表**：`projects`、`repositories`、`crypto_libs`、`lib_algorithm_map`、`algorithms`、`repo_lib_deps`、`dep_chain_edges`、`code_findings`、`reach_findings`、`onchain_targets`、`onchain_findings`、`project_algo_claims`、`bench_labels`。
- **仓库布局**：[data/](data/)（目录、声明与观测）· [schema/](schema/) & [pipelines/](pipelines/)（校验、建库与导出）· [queries/](queries/) & [reports/](reports/)（SQL 分析与报告）· [dist/](dist/) & [web/](web/)（本地库与前端）。

</details>

---

**我们希望，让 Crypto-cbom 成为整个 Web3 生态共享的密码学公共基础设施，让风险可见、让研究有据、让重要的基础工作获得持续支持。**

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

代码与工程脚本采用 [Apache-2.0](LICENSE)；项目数据集、分析产物与快照采用 [CC BY-SA 4.0](LICENSE-DATA)（含 `data/`、数据库快照、导出 JSON、`reports/` 与生成预览图，上游材料保留各自条款，详见 [NOTICE](NOTICE)）。

**推荐引用格式**（请填写实际使用的版本或提交号，并注明所作改动）：

> TheLabLens / Crypto-cbom contributors（2026）。Crypto-cbom 数据集，版本或提交号 [填写]。CC BY-SA 4.0。https://github.com/TheLabLens/crypto-cbom

<a href="https://github.com/electric-capital/crypto-ecosystems"><img src="https://raw.githubusercontent.com/electric-capital/open-dev-data/1.2.1/static/electric_capital_logo_transparent.png" width="80" alt="Electric Capital"> Electric Capital Crypto Ecosystems Mapping</a>
