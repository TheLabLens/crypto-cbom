<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/cobrand-header-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/cobrand-header-light.svg">
    <img alt="GCC × crypto-cbom" src="assets/cobrand-header-light.svg" height="56">
  </picture>
</p>

<div align="center">

<h1>Crypto-cbom</h1>
<p><strong>看见 Web3 底层密码学风险，如何一步步传导到你身边的链与生态。</strong></p>
<p>面向 Web3 的开源密码学物料清单（CBOM）与风险可视化平台：<br>从密码学原语与开源加密库出发，追踪跨生态依赖传导、输出项目评级与抗量子 / AI 数学预警，并支持本地 MCP 查询与社区协同共建。</p>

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

<p><a href="https://thelablens.github.io/crypto-cbom/">在线浏览器</a> · <a href="#网站导览">网站导览</a> · <a href="#报告卡与评分">报告卡与评分</a> · <a href="#mcp-服务器">本地 MCP</a> · <a href="#参与贡献">参与贡献</a> · <a href="#快速开始">快速开始</a> · <a href="#架构与数据流">架构</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<a href="https://thelablens.github.io/crypto-cbom/#/zh">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://thelablens.github.io/crypto-cbom/previews/home-dark-zh.png">
    <source media="(prefers-color-scheme: light)" srcset="https://thelablens.github.io/crypto-cbom/previews/home-light-zh.png">
    <img src="https://thelablens.github.io/crypto-cbom/previews/home-light-zh.png" width="100%" alt="打开 Crypto-cbom 首页，查看 WebGL 证据星图、五大板块导航、量子风险与 AI 数学风险卡片">
  </picture>
</a>

</div>

## 网站导览

我们日常接触的公链、L2、跨链桥、DeFi 协议、钱包与交易所，底层究竟用了哪些密码学原语和开源加密库？一旦某个算法或底层依赖出现漏洞或面临新威胁，冲击会如何扩散？

**Crypto-cbom** 将仓库依赖扫描、源码与链上证据、协议官方声明汇入同一张可追溯图谱。打开[在线浏览器](https://thelablens.github.io/crypto-cbom/)（支持中英双语、通俗 / 专业双模式），你可以按以下入口快速浏览：

| 你想了解 | 推荐入口 | 说明 |
| --- | --- | --- |
| 全局风险总览 | [密码学风险看板](https://thelablens.github.io/crypto-cbom/#/zh/board) | 一屏纵览生态风险分布、按威胁维度筛选并联动项目诊断 |
| 风险如何传导到日常应用 | [应用依赖星图](https://thelablens.github.io/crypto-cbom/#/zh/applications) · [证据星图](https://thelablens.github.io/crypto-cbom/#/zh/atlas) | 从 Aave V3 等真实应用或任意原语出发，沿依赖链追溯底层库与代码 |
| 生态评级与单项目体检 | [项目评分](https://thelablens.github.io/crypto-cbom/#/zh/scores) · [项目对比](https://thelablens.github.io/crypto-cbom/#/zh/compare?ids=binance,okx,coinbase) | 查看 A–E 评级与通俗报告卡，最多并排对比 4 个项目 |
| 前沿密码学预警 | [量子风险](https://thelablens.github.io/crypto-cbom/#/zh/quantum) · [AI / 数学风险](https://thelablens.github.io/crypto-cbom/#/zh/ai-math) | 识别受 Shor 算法或 AI 辅助密码分析影响的算法与项目 |
| 按角色快速上手 | [按身份入门](https://thelablens.github.io/crypto-cbom/#/zh/for) · [目录热力图](https://thelablens.github.io/crypto-cbom/#/zh/directory) | 为新手、交易所、基金会、研究者和工程师提供分步路径 |
| 获取数据与协同共建 | [数据开放](https://thelablens.github.io/crypto-cbom/#/zh/data) · [参与贡献](https://thelablens.github.io/crypto-cbom/#/zh/contribute) | 导出 CSV / 数据库快照，或提交新项目、依赖与安全线索 |

## 谁适合使用？

- **普通用户与生态研究者**：直观查看日常使用的链、钱包和 DeFi 应用依赖了哪些密码学与加密库，以及不同生态是否共享同一单点依赖。
- **交易所、基金会与投资者**：通过通俗报告卡快速看懂一个项目依赖什么密码学、薄弱环节在哪里，以及未来哪些部分可能变脆弱。
- **抗量子迁移与前沿风险评估者**：从受 Shor 算法或 AI 数学进展影响的原语出发，定位需要优先复核的项目与仓库。
- **安全研究员与协议工程师**：核对协议官方声明与实际依赖/源码证据是否一致，追溯某个加密库对应的清单、版本、提交与链上部署，或通过本地 MCP 直接接入 AI 工作流。

## 核心能力

### 密码学风险看板

[风险看板](https://thelablens.github.io/crypto-cbom/#/zh/board)把全生态的密码学安全态势汇总到同一视图中：可以按机构类型或评级查看分布，一键切换高风险、低风险、后量子（PQC）、AI 数学威胁或仅 SDK 项目，并在侧栏直接查看关联项目的诊断摘要与薄弱环节。

### 风险传导可视化：证据星图与应用依赖星图

- **[证据星图](https://thelablens.github.io/crypto-cbom/#/zh/atlas)**：用 WebGL 将算法族、原语、实现库和项目绘制为同心环。节点大小代表权重，连线颜色区分证据来源，点击任意节点即可点亮其上下游依赖链，配合[单点依赖](https://thelablens.github.io/crypto-cbom/#/zh/single-points)、[项目 × 原语矩阵](https://thelablens.github.io/crypto-cbom/#/zh/matrix)、[证据流](https://thelablens.github.io/crypto-cbom/#/zh/flow)与[链上部署](https://thelablens.github.io/crypto-cbom/#/zh/onchain)多维度交叉验证。
- **[应用依赖星图](https://thelablens.github.io/crypto-cbom/#/zh/applications)**：以真实 DeFi 应用为起点（当前包含 Aave V3 Ethereum 市场），将储备资产、发行方、价格预言机、代码仓库与底层加密库串联成完整传导链，并与对应项目的报告卡直接互通。详见[开发指南](pipelines/atlas/README.md)与[研究报告](reports/expansion/aave-ethereum-step3b.zh-CN.md)。

浏览器默认采用**通俗模式**（隐藏规则 ID、提交号和包 URL，术语悬停即看解释），也可随时切换**专业模式**查看完整工程证据；项目、量子、库、原语和单点依赖表格均支持一键导出 CSV。

### 报告卡与评分

每个项目都有一张[报告卡](https://thelablens.github.io/crypto-cbom/#/zh/project/ethereum)，给出 **A（最好）到 E** 的等级及其含义、四个维度分数，以及一段通俗解释：项目卡在哪里，哪些部分将来可能变脆弱。

评分基于参照故障树（IEC 61025）的失效情景模型，衡量 10 年规划期内哪些事件会导致项目关键密码学功能（如节点客户端签名）失效及损失大小：

| 分数 | 回答的问题 |
| --- | --- |
| Q · 量子 | 量子计算机能运行 Shor 算法时，有多少关键功能失效？ |
| S · 单点 | 项目在某项功能上唯一依赖的加密库需要紧急修复时，有多少功能失效？ |
| F · 脆弱 | 某一类密码分析取得进展（配对攻击、格问题求解、针对哈希的代数攻击）或过时算法失效时，有多少功能失效？ |
| C · 覆盖度 | 如果项目存在问题，扫描有多大概率能发现？C 只决定置信度，不改变风险分。 |

各事件按相互独立的原因合成 0–100 的风险分 R：好维度不抵消坏维度，量子等共同原因只计一次。各等级对应明确参考情形：A 无确认的关键功能暴露，B 仅面对全行业共有的量子风险，C、D、E 分别叠加 1 个、2 个、4 个及以上标准问题。仅计入生产证据；公开仓库只有 SDK 的项目标为“仅 SDK”。所有权重常量公开在 [data/kb/scoring.yaml](data/kb/scoring.yaml)，完整公式与分布见[方法页](https://thelablens.github.io/crypto-cbom/#/zh/method)。

### 抗量子与 AI 数学风险预警

面对中长期密码学演进，平台目前重点围绕两类前沿风险给出明确标记与预警：

- **[抗量子风险（Quantum）](https://thelablens.github.io/crypto-cbom/#/zh/quantum)**：标出受 Shor / Grover 算法影响的原语（如 ECDSA、Ed25519、BLS、RSA 等）在各生态中的暴露面，并追踪已出现后量子（PQC）相关实现或依赖的项目。
- **[AI 与数学风险（AI / Math）](https://thelablens.github.io/crypto-cbom/#/zh/ai-math)**：聚焦随着 AI 辅助数学推理与密码分析推进，可能面临结构性脆弱性的算法族（如配对、格问题、新型代数哈希与 ZK 相关原语），提示需要持续跟踪与复核的项目范围。

### 目录：机构类型 × 仓库用途

项目按 11 种机构类型归类（L1、L2、Bridge、DeFi、CEX、Wallet、托管/MPC、Infra、ZK、Privacy、Other），每个仓库按用途细分（节点客户端、合约、SDK、钱包、密钥管理、证明系统、密码库、服务等）。[目录页](https://thelablens.github.io/crypto-cbom/#/zh/directory)以热力图呈现两个维度，避免将交易所开源 SDK/MPC 工具与 L1 节点客户端混为一谈，并通过 `mpc`、`proof_of_reserves`、`hardware_wallet` 等标签及 Base → Coinbase、X Layer → OKX 等机构关联串联相关项目。

### MCP 服务器

`cbom mcp` 是一个本地、只读的 stdio [MCP](https://modelcontextprotocol.io) 服务器，让 AI 助手能够直接查询项目报告卡、评分、原语风险与加密库依赖。它只读取本地 SQLite 数据库，无需检出完整仓库，也无需联网。

```sh
pip install "git+https://github.com/TheLabLens/crypto-cbom"
cbom db download      # 下载最新发布的数据库到 ~/.cache/crypto-cbom/crypto_cbom.sqlite，并校验 SHA-256
cbom mcp              # 或者在 `make build-db` 之后运行 cbom mcp --db dist/crypto_cbom.sqlite
```

数据库按以下顺序自动发现：`--db PATH` → `$CBOM_DB` → 当前目录或上级目录中的 `dist/crypto_cbom.sqlite` → `~/.cache/crypto-cbom/crypto_cbom.sqlite`。也可使用 `cbom mcp --download` 自动拉取最新发布的 v3+ 数据库（含评分，schema 3）。

| 工具 | 返回内容 |
| --- | --- |
| `search` | 按名称或 ID 匹配的项目、原语和库 |
| `get_project_report` | 等级及含义、评估范围、Q/S/F/C 评分、通俗解释（`lang` 支持 `en` / `zh`）、仓库、按用途分组的原语与单点库依赖 |
| `get_project_scores` | 全部评分事件、覆盖缺口、等级参考点与分界 |
| `get_primitive_risk` | 量子与 AI/数学状态、风险标签、按类别统计的项目数、最常用库 |
| `get_library` | 按 `lib_id`（PURL）或 `name` + `ecosystem` 查询映射原语、依赖方及单一依赖项目 |
| `list_projects` | 按类别、用途、标签、等级或范围筛选项目 |

常见客户端配置：

- **Claude Desktop**：在 `claude_desktop_config.json` 中加入 `"mcpServers": {"crypto-cbom": {"command": "cbom", "args": ["mcp"]}}`。
- **Claude Code**：运行 `claude mcp add crypto-cbom -- cbom mcp`。
- **Cursor**：在 `.cursor/mcp.json` 中使用与 Claude Desktop 相同的配置。

若 `cbom` 安装在虚拟环境中，`command` 请填写绝对路径（如 `/home/me/.venv/bin/cbom`）；Windows 下也可用 `"command": "python", "args": ["-m", "cbom", "mcp"]`。

## 当前数据集规模

当前工作数据集（`2026-12-18`，含主网合约扩充）已覆盖 **280 个 Web3 项目**、**707 个代码仓库**、**888 个已映射加密库**、**135 种密码学原语**、**146 个链上部署目标**，以及 **266 个已评级项目**（A 14 / B 78 / C 64 / D 67 / E 43）。

可从 [v3.1 Release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v3.1-2026-12-28) 下载 `crypto_cbom.duckdb`、`crypto_cbom.sqlite`、每项目的 CycloneDX 1.6 CBOM（`crypto-cbom-cyclonedx-1.6.zip`）与 `SHA256SUMS`，或直接运行 `cbom db download`（[v2 Release](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-v2-2026-12-08) 仍保留下载）。[线上汇总](https://thelablens.github.io/crypto-cbom/data/summary.json)随每次部署实时更新。

<details>
<summary>查看详细数据集统计、主网扩充记录与基准集评测</summary>

本轮在 [P2 快照](reports/expansion/atlas-p0-p2-summary.zh-CN.md)基础上，为 49 个项目首次登记主网目标，新增 148 条链上发现。可在[链上部署页](https://thelablens.github.io/crypto-cbom/#/zh/onchain)按网络筛选，或查阅[主网核查记录](reports/expansion/onchain-core-mainnet.zh-CN.md)中的地址、区块与跳过原因。

| 证据 | 结果 |
| --- | --- |
| 项目 · 仓库 | 280 个项目，分属 10 种机构类型（L1 82、L2 38、Bridge 34、ZK 20、Privacy 8、DeFi 42、Wallet 20、Infra 26、CEX 7、托管/MPC 3），707 条仓库记录，705 个固定快照 |
| 依赖 | 57,780 条仓库 → 加密库观测（888 个已映射库），60,786 条锁文件依赖边 |
| 源码 | 75,594 条代码发现，其中 46,014 条经 T3 确认，涉及 262 个项目的 626 个仓库 |
| 可达性 | Rust、Go、Solidity 和 JS/TS 共 22,504 条分析记录，其中 16,705 条可达、1,276 条不可达、4,523 条未决 |
| 链上 | 114 个项目登记了 146 个目标（Ethereum 120、BNB Chain 7、Arbitrum One 2、Solana 17），其中 142 个目标有发现，共 514 条 |
| 评分 | 266 个项目有等级（A 14、B 78、C 64、D 67、E 43），另有 14 个项目未评级 |
| 基准集 | 51 个项目，561 条人工复核的正标注和 211 条负标注 |

在基准集上，确认的源码匹配召回率 99.5%、精确率 90.3%；生产依赖分别为 88.6% 和 76.8%（标注从扫描结果出发复核，源码召回率可能偏高）。详见 [v2 基准报告](reports/bench/v2-release.md)与[标注格式说明](data/bench/README.md)。映射反映库或代码具备的能力，实际调用仍取决于版本、功能开关与执行路径。

</details>

## 参与贡献

Crypto-cbom 支持开放的数据上传与社区协同工作。提交线索无需熟悉代码，可以直接通过网站[参与贡献页](https://thelablens.github.io/crypto-cbom/#/zh/contribute)或下方表单发起：

| 你想提交 | 表单入口 |
| --- | --- |
| 应该收录的新项目或 GitHub 仓库 | [新项目或仓库](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-project.yml) |
| 某个仓库使用特定库实现某种密码算法 | [开源依赖线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-dependency.yml) |
| 已收录项目的公开安全公告、CVE 或审计发现 | [公开安全线索](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-security.yml) |
| 错误的库映射、仓库用途、项目类型或官方声明 | [映射更正](https://github.com/TheLabLens/crypto-cbom/issues/new?template=intake-mapping.yml) |

提交后，机器人会用 `cbom intake` 自动校验表单、通过 GitHub API 核实仓库并生成草稿改动；维护者确认后，机器人会自动推送分支并在 Issue 中给出 PR 链接。完整协作流程见 [CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。未公开的漏洞请勿写入 Issue，请遵循 [SECURITY.md](SECURITY.md)。

代码改动、[SQL 透镜](queries/lenses/)或较大数据更新（如[项目记录](data/projects/solana.yaml)、[库与原语映射](data/libs/cargo.yaml)）欢迎直接提交 PR，并附上可复核证据。

<details>
<summary>数据约定与 PR 检查清单</summary>

- 为项目、仓库与声明分配稳定 ID。声明需附来源链接与使用场景，扫描记录需附清单路径与提交号。
- 使用不含版本号的 PURL 标识库。新原语先登记到[算法字典](data/algorithms.yaml)，依赖特定模块或功能时请注明。
- 在根目录运行 `make validate build-db export-graph update-preview && cbom bench --confirmed-only`，然后在 `web/` 中运行 `npm run build`，将更新后的快照与源数据一并提交。

</details>

## 快速开始

在仓库根目录运行，需 Python 3.11+、Make、ripgrep、Node.js 22.12+ 和 npm。仓库内自带的证据已足以在本地构建完整数据库与网站：

```sh
python3 -m venv .venv && . .venv/bin/activate
python -m pip install '.[test]'
make validate build-db
cbom export site

cd web && npm ci && npm run dev
```

每次部署 Pages 都会自动刷新四张 README 预览图。若要在本地生成，导出网站数据并安装依赖后，在 `web/` 下首次运行 `npx playwright install --only-shell chromium`，再执行 `npm run build && npm run capture:readme`。PNG 文件会生成在 `web/dist/previews/`。

需要全量重新扫描时，将 `CBOM_CACHE` 指向大容量磁盘，依次运行 `cbom fetch --all`、`cbom scan code --all --tiers t0,t2`、`cbom scan reach --all` 和 `cbom bench --confirmed-only`。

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

规则与映射集中在统一知识库：[API 规则](data/kb/api_rules.yaml)、[算法常量](data/kb/constants.yaml)、[路径规则](data/kb/paths.yaml)、[链上特征](data/kb/onchain.yaml)与[库映射](data/libs/)。新发现的长尾库经 `cbom kb candidates` 生成候选，在 [kb_decisions.tsv](data/reviewed/kb_decisions.tsv) 中人工复核后，通过 `cbom kb promote` 入库。

**构建流程** · YAML / JSONL → Schema 校验 → DuckDB / SQLite → `cbom export site`（分片 JSON）与 `cbom export cyclonedx` → Web 浏览器

<!-- SNAPSHOT_START -->
三列图有 **1,303 个节点、59,322 条边**，其中有 57,780 条依赖观测、1,486 条实现映射、56 条官方声明。展开仓库层后，完整图有 **2,010 个节点、60,029 条边**。
<!-- SNAPSHOT_END -->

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

### 可插拔 SQL 透镜

透镜是 [queries/lenses/](queries/lenses/) 下的 SQL 文件，用于筛选项目、库或原语并给出命中原因。`cbom export site` 会自动运行所有透镜，并在浏览器的星图与[透镜页](https://thelablens.github.io/crypto-cbom/#/zh/lenses)中展示结果。

### 仓库布局

| 位置 | 内容 |
| --- | --- |
| [data/](data/) | 纳入版本控制的目录、声明与扫描记录 |
| [schema/](schema/) · [pipelines/](pipelines/) | 数据结构、校验、建库与导出 |
| [queries/](queries/) · [reports/](reports/) | SQL 分析、透镜定义及证据对照报告 |
| [dist/](dist/) · [web/](web/) | 四层图谱、本地数据库与静态浏览器 |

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
