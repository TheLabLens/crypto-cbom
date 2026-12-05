# Crypto-cbom

**An open-source Cryptography Bill of Materials (CBOM) and dependency graph for blockchain and Web3 ecosystems.**

Crypto-cbom 是面向区块链与 Web3 生态的开放密码学物料清单（Cryptographic Bill of Materials，CBOM）。它把项目的官方算法声明、仓库在特定提交上的依赖清单，以及加密库实现的算法原语连接起来。读者可以从一个项目追溯到具体证据，也可以从一个算法反查相关项目。

项目采用 Git-first 工作流。贡献者通过 Git 审核 YAML 目录、扫描记录和 SQL 定义。构建脚本据此生成 DuckDB、SQLite 和供三列交互图读取的静态 JSON。

<!-- AUTO_PREVIEW_START -->
## 依赖流向预览

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">
  <img alt="Crypto-cbom Dependency Flow Preview" src="assets/preview-flow-light.svg" width="100%">
</picture>

按不同相邻节点数选取核心节点。同一对节点的同类证据在图中合并为一条线，表中按原始证据记录计数。

### 当前数据规模

| 指标 | 数量 | 计数口径 |
| --- | ---: | --- |
| 项目 | 100 | 正式收录的项目 |
| 仓库 | 101 | 各项目登记的仓库 |
| 加密库 | 404 | 独立 PURL |
| 密码学原语 | 93 | 算法字典条目 |
| 前端图谱节点 | 597 | 项目、加密库和原语 |
| 前端图谱总边数 | 4,555 | 4,084 条依赖观测、452 条实现映射、19 条官方声明 |
| 四层图谱总边数 | 4,656 | 含项目到仓库的归属边 |
| SQL 透镜 | 4 | 下列计数按节点 ID 去重，依次为项目数 / 原语数 |
| AI 数学难题前沿关注 | 0 / 1 | SQL 直接命中，沿图展开后为 38 / 1 |
| 声明与代码差异 | 88 / 91 | SQL 直接命中，沿图展开后为 88 / 91 |
| Shor 量子风险 | 0 / 35 | SQL 直接命中，沿图展开后为 88 / 35 |
| 单点依赖库 | 0 / 0 | SQL 直接命中，沿图展开后为 88 / 58 |
<!-- AUTO_PREVIEW_END -->

边按证据记录计数，同一对节点可以有多条边。[前端图谱](web/public/data/graph.json) · [透镜快照](web/public/data/lenses.json) · [四层图谱](dist/graph.json)

## 数据模型与证据

```mermaid
flowchart LR
  P["projects"] -->|"1:N"| R["repositories"]
  R -->|"repo_lib_deps · 清单扫描"| L["crypto_libs"]
  L -->|"lib_algorithm_map · 实现映射"| A["algorithms"]
  P -.->|"project_algo_claims · 文档声明"| A
```

| 层级 | 维护位置 | 如何连接下一层 |
| --- | --- | --- |
| 项目 | [data/projects/](data/projects/) | 项目 YAML 登记官网、类别、核心仓库及其角色。 |
| 仓库 | 项目 YAML 与 [data/scans/](data/scans/) | 扫描记录保存提交、清单路径、依赖包和版本。扫描范围见 `scope.json`。 |
| 加密库 | [data/libs/](data/libs/) | 按包生态维护 PURL，通过模块或功能及其出处关联一个或多个原语。 |
| 算法原语 | [data/algorithms.yaml](data/algorithms.yaml) | 稳定的算法 ID 连接实现与声明，并记录算法族、数学假设和量子风险分类。 |

**代码实测轨**沿“项目 → 仓库 → 加密库 → 算法”追踪。扫描器读取 Cargo.lock、go.mod、package-lock.json 或 .gitmodules 等清单，将依赖与目录中的 PURL 匹配。例如，锁文件可以证明某个版本的库出现在依赖树里。要判断某条运行路径是否调用某个原语，还需检查启用的功能与对应源码。

**官网宣称轨**从项目直接连接算法，保存官方材料链接与使用场景。例如，Ethereum 条目将验证者签名声明关联到 BLS 原语。数据库视图 `v_claim_vs_detected` 按项目和原语比较两轨证据，区分双轨命中、仅有声明、仅有代码侧记录。两轨之间的差异可用于安排进一步核查。[Ethereum 条目](data/projects/ethereum.yaml) · [交叉验证报告](reports/claim_vs_detected.md)

## 核心数据库表

下表列出两条证据轨的连接键。完整字段、约束、扫描覆盖表和分析视图见 [schema/schema.sql](schema/schema.sql)。

| 表 | 主键 | 常用查询字段 |
| --- | --- | --- |
| `projects` | `project_id` | `name`、`category`、`ecosystem`、`website_url` |
| `repositories` | `repo_id` | `project_id`、`repo_url`、`role`、`primary_lang` |
| `crypto_libs` | `lib_id`（PURL） | `name`、`pkg_ecosystem`、`repo_url`、`is_multi_algo` |
| `algorithms` | `algo_id` | `family`、`primitive`、`curve_or_params`、`math_assumption`、`quantum_status` |
| `repo_lib_deps` | `dep_id` | `repo_id`、`package_purl`、`version`、`dep_type`、`manifest_path`、`scanned_commit_sha` |
| `lib_algorithm_map` | `(lib_id, algo_id, module_or_feature)` | `confidence`、`evidence_url`、`notes` |
| `project_algo_claims` | `claim_id` | `project_id`、`repo_id`、`algo_id`、`usage_context`、`source_type`、`evidence_url`、`verbatim_quote` |

## 仓库布局

```text
data/
  algorithms.yaml   算法原语字典
  libs/             各包生态的加密库及实现映射
  projects/         每个项目一个 YAML，登记仓库和文档声明
  reviewed/         采集脚本使用的人工审核表
  scans/            正式依赖观测和扫描范围
schema/             SQL 表、分析视图及 JSON Schema
pipelines/          采集、校验、建库和导出
queries/lenses/     前端高亮透镜的 SQL 定义
dist/               四层图谱及本地生成的数据库
reports/            文档声明与依赖观测的交叉验证报告
web/                Vite + TypeScript 前端
  public/data/      前端加载的图谱与透镜快照
```

## 快速开始

在仓库根目录运行以下命令。需要 Python 3.11+、Make、Node.js 22.12+ 和 npm。已发布的数据足以离线校验和建库，安装依赖时需要可用的软件包源。

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install .
make validate build-db export-graph
cd web
npm ci
npm run dev
```

打开 Vite 输出的本地地址即可浏览图谱。在 `web/` 中运行 `npm run build` 可生成静态站点，再运行 `npm run preview` 可预览生产构建。主分支上的 Pages 工作流会重新导出数据并构建站点，部署时需在仓库设置中选择 GitHub Actions 作为 Pages 来源。

`make validate` 检查数据结构与跨文件引用。`make build-db` 生成 `dist/crypto_cbom.duckdb` 和 `dist/crypto_cbom.sqlite`。`make export-graph` 依赖建库目标，同时刷新四层图谱与前端快照。[Schema 与分析视图](schema/) · [示例查询](queries/) · [采集及构建脚本](pipelines/)

只有重新采集 GitHub 清单时才需要为 GitHub CLI（`gh`）配置访问凭据。可在仓库根目录执行 `cp .env.example .env`，在本地填写只读的 `GITHUB_TOKEN`，然后在当前 shell 中加载：

```sh
set -a
. ./.env
set +a
```

## SQL 高亮透镜

前端读取导出时预计算的高亮结果。每个透镜先用 SQL 选出种子节点并解释命中原因，再分别沿上下游关系展开。

| 内置透镜 | 选取条件 |
| --- | --- |
| [AI 数学难题前沿关注](queries/lenses/ai_math_watch.sql) | 数学假设或标签涉及格、配对或代数友好哈希等关注方向。 |
| [声明与代码差异](queries/lenses/claim_vs_code_gap.sql) | 项目与算法仅在一条证据轨上出现。 |
| [Shor 量子风险](queries/lenses/quantum_shor.sql) | 原语标记为 `vulnerable_shor`。 |
| [单点依赖库](queries/lenses/single_point_libs.sql) | 至少五个不同项目共同依赖的加密库。 |

例如，在 `queries/lenses/hash_family.sql` 中添加以下内容即可定义一个透镜：

```sql
-- lens_id: hash_family
-- title: 哈希算法族
-- description: 查看哈希族原语及相关的项目和库。
-- theme: info
SELECT 'algorithm' AS node_type, algo_id AS node_id,
       '算法族为 Hash-based' AS reason
FROM algorithms
WHERE family = 'Hash-based';
```

`lens_id` 须唯一。查询返回 `node_type`、`node_id`、`reason` 三列。节点类型支持 `project`、`crypto_lib` 和 `algorithm`，ID 取数据库原始主键，原因填写非空文本。运行 `make export-graph` 后刷新开发页面，新透镜会自动出现。静态部署需重新构建前端。

## 贡献

### 新项目

在 `data/projects/<project_id>.yaml` 登记项目，给仓库和声明分配全局唯一的 ID。下面摘自 Solana 条目，保留了一条带原文的声明。新增项目时，按相同结构填写自己的 ID、证据链接和使用场景。[项目 Schema](schema/project.schema.json) · [Solana 完整条目](data/projects/solana.yaml)

```yaml
project_id: solana
name: Solana
category: L1
repositories:
- repo_id: solana/anza-xyz/agave
  repo_url: https://github.com/anza-xyz/agave
  role: other
claims:
- claim_id: solana-blake3-system-call
  algo_id: blake3
  usage_context: system_call
  source_type: official_docs
  confidence: high
  evidence_url: https://raw.githubusercontent.com/solana-foundation/solana-com/main/apps/docs/content/docs/en/core/programs/syscall-reference.mdx
  verbatim_quote: Computes a Blake3 hash over one or more byte slices.
```

### 加密库与算法映射

在对应包生态的 YAML 中使用无版本 PURL 标识库，通过 `mappings` 引用算法字典里的 ID。以下是 Cargo 目录中的 Ed25519 实现。[库 Schema](schema/libs.schema.json) · [Cargo 库目录](data/libs/cargo.yaml)

```yaml
- lib_id: pkg:cargo/ed25519-dalek
  name: ed25519-dalek
  pkg_ecosystem: cargo
  mappings:
  - algo_id: ed25519
    confidence: high
    evidence_url: https://docs.rs/ed25519-dalek
  repo_url: https://github.com/dalek-cryptography/curve25519-dalek/tree/main/ed25519-dalek
```

如果涉及新原语，先在 `data/algorithms.yaml` 登记名称、算法族、原语类型和量子风险分类。对包含多个算法的库，可设置 `is_multi_algo: true`，并用 `module_or_feature` 标明每条映射对应的模块或功能。

### 透镜与 PR 检查

- **添加透镜**。提交带四行元数据的 SQL 文件，并核对命中原因及前端高亮结果。
- **提交 PR**。运行快速开始中的三个 Make 目标和前端构建，提交正式数据、相关脚本或 SQL 与更新后的 JSON 快照。PR 说明中列出证据链接、扫描提交和覆盖范围。

## 开源协议

本仓库采用 [Apache License 2.0](LICENSE)。
