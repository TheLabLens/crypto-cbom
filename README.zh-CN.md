<div align="center">

<img src="assets/logo.svg" width="80" height="80" alt="Crypto-cbom">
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

<p><a href="https://thelablens.github.io/crypto-cbom/">Live Explorer</a> · <a href="#快速开始">快速开始</a> · <a href="#可插拔-sql-透镜">SQL 透镜</a> · <a href="#架构与数据流">架构</a> · <a href="#参与贡献">参与贡献</a> · <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a></p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">
  <img src="assets/preview-flow-light.svg" width="100%" alt="从项目经加密库连到算法原语的三列依赖图">
</picture>

</div>

## 2026-12-07 数据发布

六个公开来源合并后得到 **16,506 个实体**。其中 773 个项目有明确的仓库和官网，已进入 `project_catalog`。正式 CBOM 收录 234 个核心项目及其 587 条仓库记录。[项目池摸底报告](reports/universe/2026-12-06/UNIVERSE_REPORT.md)

| 扫描指标 | 结果 |
| --- | --- |
| 完整解析清单的仓库记录 | 532 / 587（90.63%），含 29 条零命中记录 |
| 其余仓库记录 | 41 条无支持的清单，2 条部分解析，12 条返回 HTTP 404 |
| 仓库 → 已映射加密库 | 50,141 条依赖观测 |
| 包 → 包 | 48,176 条锁文件依赖边观测，涉及 8,395 对不同的父包与子包，另有 128 条直接子模块关系 |

下载 `crypto_cbom.duckdb` 或 `crypto_cbom.sqlite` 可查询正式项目、仓库血缘和依赖边。下载 `universe.duckdb` 可查询六源项目池。各源原始快照保存在本地，同步清单记录拉取时间和校验值。[数据库下载](https://github.com/TheLabLens/crypto-cbom/releases/tag/cbom-mappings-2026-12-07) · [同步清单](reports/universe/2026-12-06/snapshot_manifest.json) · [上轮 Top 150 的逐项审核](data/reviewed/unmapped_top150_2026-12-06.tsv) · [本轮剩余候选库](reports/unmapped_crypto_libs_2026-12-07.yaml)

上轮 150 个候选中，105 个已映射到原语，45 个已记录排除理由。本轮识别到 524 个被至少 3 个核心项目依赖的加密库，全部有映射。映射记录了具体版本或模块提供的算法能力。判断某个项目实际使用了哪个算法，还需核对依赖版本、启用的功能和调用路径。

## 谁适合使用？

- **安全研究员**可以核对协议文档里的签名方案，在扫描到的依赖中是否也有实现线索。
- **协议工程团队**可以从一个包追溯到引入它的客户端、依赖清单、版本和提交。
- **抗量子迁移评估者**可以从受 Shor 算法影响的原语出发，找出需要优先复核的项目。
- **生态研究者**可以查看不同链上的哪些协议依赖同一个加密库。

## 快速开始

在仓库根目录运行以下命令。需要 Python 3.11+、Make、Node.js 22.12+ 和 npm。仓库自带的数据足以在本地建图。

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install .
make validate build-db export-graph

cd web
npm ci
npm run dev
```

打开 Vite 输出的地址即可浏览图谱。在 `web/` 中依次运行 `npm run build` 和 `npm run preview` 可预览生产构建。

## 架构与数据流


```mermaid
flowchart LR
  P[Projects] --> R[Repositories] --> L["Crypto Libraries (PURL)"] --> A[Primitives]
  P -. official claims .-> A
```

**构建流程** · YAML / JSONL → Schema 校验 → DuckDB / SQLite → 静态 JSON 与 Web 浏览器

前端把仓库收进项目卡片。图谱按证据记录计边，因此预览中的一条连线可能对应多条记录。[前端图谱](web/public/data/graph.json) · [四层图谱](dist/graph.json)

从本次发布的数据库重新导出图谱，可得到以下规模。

<!-- SNAPSHOT_START -->
三列图有 **1,146 个节点、51,429 条边**，其中有 50,141 条依赖观测、1,269 条实现映射、19 条官方声明。展开仓库层后，完整图有 **1,733 个节点、52,016 条边**。
<!-- SNAPSHOT_END -->

## 核心能力

### 双轨证据交叉验证

Ethereum 的官方资料记载了验证者使用 BLS 签名。可以把这条声明与客户端清单中发现的库逐项比对。依赖记录表明库具备相应能力，判断特定运行路径是否实际调用该原语，还需核对源码。[Ethereum 条目](data/projects/ethereum.yaml) · [交叉验证报告](reports/claim_vs_detected.md)

```sql
SELECT algo_id, status
FROM v_claim_vs_detected
WHERE project_id = 'ethereum'
ORDER BY algo_id;
```

| 证据来源 | 可核查内容 |
| --- | --- |
| 代码扫描 | 仓库提交、清单路径、包版本及库映射到的原语 |
| 官方声明 | 来源链接、使用场景及已收录的原文引述 |

### 可插拔 SQL 透镜

每个透镜用 SQL 选出起始节点，并给出命中原因。导出器沿上下游关系展开，把需要高亮的节点和连线写入[透镜快照](web/public/data/lenses.json)。

| 内置透镜 | 筛选条件 | 命中节点（去重） |
| --- | --- | ---: |
| [AI 数学难题前沿关注](queries/lenses/ai_math_watch.sql) | 数学假设或标签涉及格、配对、代数友好哈希等方向 | 20 |
| [声明与代码差异](queries/lenses/claim_vs_code_gap.sql) | 只有一条证据轨支持的项目与原语组合 | 339 |
| [Shor 量子风险](queries/lenses/quantum_shor.sql) | 标记为 `vulnerable_shor` 的原语 | 46 |
| [单点依赖库](queries/lenses/single_point_libs.sql) | 至少五个不同项目共同依赖的库 | 407 |

在 `queries/lenses/` 下新增文件，例如 `hash_family.sql`，并指定唯一的透镜 ID。运行 `make export-graph` 后刷新页面，新透镜即会自动出现。静态部署还需重新构建前端。

```sql
-- lens_id: hash_family
-- title: Hash primitives
-- description: Trace projects and packages connected to hash primitives.
-- theme: info
SELECT 'algorithm' AS node_type, algo_id AS node_id, family AS reason
FROM algorithms
WHERE family = 'Hash-based';
```

### 交互式三列浏览器

搜索 `Ed25519` 等原语，即可查看跨越三列的关联节点。点选任意卡片，再选择**单点聚焦**，便可只看该节点的上下游。

```text
项目  ── 依赖 ──▶  加密库  ── 实现 ──▶  算法原语
```

| 起点 | 可追溯的信息 |
| --- | --- |
| 项目 | 登记的仓库、扫描到的依赖，以及文档声明的原语 |
| 原语 | 实现它的库，以及通过依赖或声明与它关联的项目 |

### Git 优先与本地数据库

在 Git 中审核源记录变更，再用 DuckDB 或 SQLite 查询同一份证据。例如，可用 SQLite 按状态统计两条证据轨的覆盖情况。[完整表结构与视图](schema/schema.sql)

```sh
sqlite3 dist/crypto_cbom.sqlite 'SELECT status, COUNT(*) FROM v_claim_vs_detected GROUP BY status;'
```

| 核心表 | 连接键与关系 |
| --- | --- |
| `projects` · `repositories` | 用 `project_id` 归集仓库，每个仓库由 `repo_id` 标识。 |
| `crypto_libs` · `algorithms` | `lib_id` 采用包标识符 PURL（Package URL），`algo_id` 标识原语。 |
| `repo_lib_deps` | 将指定提交上的仓库依赖关联到 `package_purl`。 |
| `lib_algorithm_map` | 将库映射到算法，可细化到模块或功能。 |
| `project_algo_claims` | 将项目关联到算法，并保留支持该声明的文档证据。 |
| `project_catalog` | 有官网和明确仓库的项目底账，`in_formal_cbom` 标记正式收录状态。 |
| `scan_snapshots` | 按仓库记录扫描状态，包括部分解析、无支持清单和获取失败。 |
| `repo_relations` | 通过来源证据追溯仓库的 fork 血缘。 |
| `dep_chain_edges` | 以仓库、提交和清单路径定位父包 → 子包的依赖证据。 |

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
- 在根目录运行 `make validate build-db export-graph update-preview`，然后在 `web/` 中运行 `npm run build`。将更新后的快照与源数据一起提交。

</details>

## 许可协议

代码与工程脚本采用 [Apache-2.0](LICENSE)，包括 Python CLI、流水线、前端源码、模式定义、SQL 查询及构建配置。

项目数据集、分析产物与快照采用 [CC BY-SA 4.0](LICENSE-DATA)，包括 `data/`、数据库快照、导出的 JSON 图谱、`reports/` 和生成的 SVG 数据预览图。上游材料保留各自条款。具体路径、来源署名和再发布限制见 [NOTICE](NOTICE)。

**推荐引用格式**（请填写实际使用的版本或提交号，并注明所作改动）

> TheLabLens / Crypto-cbom contributors（2026）。Crypto-cbom 数据集，版本或提交号 [填写]。CC BY-SA 4.0。https://github.com/TheLabLens/crypto-cbom

<a href="https://github.com/electric-capital/crypto-ecosystems"><img src="https://raw.githubusercontent.com/electric-capital/open-dev-data/1.2.1/static/electric_capital_logo_transparent.png" width="80" alt="Electric Capital"> Electric Capital Crypto Ecosystems Mapping</a>
