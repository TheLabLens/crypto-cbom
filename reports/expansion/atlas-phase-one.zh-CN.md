# Web3 应用生态依赖图谱 · 第一阶段工程与研究设计

2026-12-12，讨论稿。范围为仓库基线 `b1556da`、工作区扩展材料、采集服务器 单次只读盘点和小样本公开查询。以下实施步骤、配额与验收线均为建议。

## 1. 研究起点与已有工程

建议把研究问题收窄到「同一市场、同一部署版本、同一时点，资产的价格由哪些组件决定，哪些外部依赖在对应的生产代码依赖中可见？」先做 Aave V3 Ethereum Core 的完整储备清单，再深挖 wstETH 与 USDC 两种价格路径。Lido、Circle、Chainlink 各自可能承担包装、发行、喂价等不同角色。先回答这些角色如何由证据支持，再用第二个借贷市场和一个实际成交路由检验可推广性。开发者、PR 和 OpenRank 可按仓库身份与时间窗连接 OpenShare，独立发布。

| 已核查的工程入口 | 可复用内容及接口边界 |
|---|---|
| `data/projects`、`data/libs`、`schema/schema.sql` 与 `dist/crypto_cbom.sqlite` | 只读 SQL 实数为 235 项目、591 仓库记录、875 库、135 原语、36 链上目标、122 发现。591 是登记关系，按 URL 去重后 587。Aave 已有 `aave-v3`、`aave-v3/pool` 和带项目前缀的 repo_id。Uniswap V3/V4 已分 ID，需要显式品牌与版本映射。 |
| `pipelines/sync_universe.py`、候选和正式目录 | 16,506 个六源候选实体可用于分层抽样。复算网络 CSV 得到 14,420 行、514 个原始网络名、7,394 个 slug。以 slug、网络原名和快照日期保存候选，地址与链 ID 核实后才计部署。 |
| 仓库 CSV 与依赖扫描 | 789 仓，376 个有月度统计，窗口 54,511 条 PR，413 缺测。依赖侧使用固定 commit、manifest、scope、PURL 和锁文件边。研究分母需注明有部署映射、有相应时期源码并扫描成功的子集。 |
| `cbom/cli.py`、`cbom/onchain.py`、`data/kb` | fetch、code、reach、onchain、KB 复核可复用。EVM 扫描先读头部高度，再按高度取 EIP-1967 槽及字节码；Solana 扫程序。已有 block 和代码 SHA-256 可用于关联能力。Atlas 需要由调用者指定已终局区块，记录区块哈希、链和历史实现；静态 CALL 特征仅作线索。 |
| `pipelines/validate.py`、`build_db.py`、`cbom/site.py`、`queries/lenses` | YAML/JSONL 校验和批量建 DuckDB/SQLite，站点导出分片 JSON，另有图 JSON、CycloneDX。沿用固定输入、离线构建、可下载快照与 SQL 透镜约定。 |
| `web/src`、`.github/workflows/deploy-pages.yml` | React/TypeScript、WebGL、布局 worker 和项目详情可承载按市场查证据。主分支 Pages 当前从仓库建库、导出、Vite 构建。另设 Atlas 清单与命名空间，网站只读取已发布版本。旧版 234 项目和 30 目标的 release 与工作区分别标版本。 |

原始统计、仓库去重、候选来源和三批名单见[前期研究规划](web3-application-dependencies.zh-CN.md)、[测算底稿](README.md)与[工程说明](../../README.zh-CN.md)。

## 2. 资源预算与部署决策

共享服务器的单次负载观测无法代表长期可用容量。部署前应核实独立存储空间、现有任务的资源占用和备份恢复能力。

**部署建议。** 同仓独立模块、独立数据产品。Mac 上先用 Python、DuckDB、Parquet 和文件清单把一个发布版本跑通；采集服务器 后续接手限额批处理。按现状建议原型占用上限 20 GiB（含临时文件）、2 个逻辑 CPU、4 GiB RAM、单 worker。该额度属于规划值，长期可承诺配额仍取决于其他项目增长和备份位置。按日采集前先记录七天可用空间最低值、I/O 等待、CPU 和已有任务时段。单盘副本只能帮助回滚，公开发布前应从独立介质上的快照完成一次恢复并校验哈希。

需要并发复核、持续增量写入后，在同一主机启用 Atlas 专用 PG 数据库、用户和卷；数据库内按 core/evidence/ops 分 schema。推荐独立容器以独立限制内存、WAL、备份和升级周期。与现有业务数据库隔离。初期文件系统以内容哈希寻址；跨机备份或多年历史达到扩容节点时再评估独立对象存储桶及生命周期。后续用 systemd timer 运行一次性任务，设置互斥、超时和断点；Mac 调试使用同一 CLI、固定 fixtures。站点构建只需 release manifest 和小分片，发布失败时继续引用上一版。

## 3. 模型与数据流

| 实体或表族 | 身份、时间及连接 |
|---|---|
| Organization / Project / Protocol / Version | Atlas 内分配稳定 ID，别名、迁移、治理或品牌归属另存带来源的关系。crosswalk 记录实体、外部系统、外部 ID、CBOM release、依据与复核状态，支持多对多。只有已对齐的记录连接 CBOM project_id、repo_id。 |
| Blockchain / Network / Deployment | 链族与具体主网、测试网分列。网络键采用 CAIP-2 或有说明的本地映射，旧 `evm:1` 对应 `eip155:1`。地址规范化按链处理，保留原字符串。EVM 合约实例用网络、地址与代码存续区间标识；Solana Program 与 ProgramData、升级 slot 分列。 |
| Contract / Program / Infrastructure Service | 部署归属具体版本；代理、实现、beacon、喂价代理及聚合器分别记录角色、生效区间和 code hash。链下服务可有稳定服务 ID、配置或文档证据，保留实际使用方的可观测边界。 |
| Asset / Market / Pool / Oracle / Bridge | 资产族与分链 token/mint 分层。原生、桥接、包装、到期版本各自有身份；symbol 只用于显示。市场关联版本、网络、地址管理器；池可跨多个资产；预言机、桥可关联多份部署。 |
| Dependency / Evidence / Observation | 有向边键含主体、关系、客体、市场/业务角色与网络。事实证据多对多，可支持或反驳；保留 URI、来源版本、许可、内容摘要、定位（文件行/ABI 方法/日志序号）、采集时间、采集器 commit 和复核人。观测按 block hash/slot、运行 ID 固定，链上有效区间与研究者录入修订时间分离，未知边界留空。 |
| Transaction / Call / Snapshot | EVM 用 chain、block hash、tx hash、trace path 或 log index；记录成功、回滚祖先、代理转发。Solana 用 signature、slot、外层指令序号和内层执行位置。快照列出各链独立水位、schema 版本、文件哈希、覆盖窗口、遗漏和被替代版本。 |

关系从消费方指向提供方。部署用 `deployed_on`；业务按 `uses_oracle`、`accepts_collateral`、`uses_liquidity`、`wraps_asset`、`allocates_to`、`uses_bridge`、`uses_verification` 细分；未细分且有接入证据时用 `integrates`。执行观测派生 `calls`；归属与控制各用 `issued_by`、`governed_by`。共同依赖按同一提供方、相容的角色和重叠有效期反查。间接路径保留中间节点与证据，按同一时点做有限深度遍历、去环，展示不同消费者数；资产规模沿包装路径去重。

采集顺序为源清单 → 不可变原始响应或受限来源定位符 → 规范化观测 → 复核后关系 → 发布快照。部署与证据索引进入结构化库，按链、日期分区的明细与日聚合进 Parquet，小分区定期合并。游标记录已完成区间与末块哈希，重试按自然键幂等，临时分区校验后原子提交；重组或源更正时标记旧观测失效，重算受影响分区。日志记录请求数、重试、扫描字节、丢弃/未决行、开始结束水位。每版附可复跑命令、schema、变更记录、来源署名和可公开文件清单。

## 4. 来源选择与实测边界

表内更新周期为建议拉取节奏。已实测的 API 见第 5 节；其他按官方文档或本地快照评估。自动化首次运行须记录实际限额、首末可查区块、分页截断和最新数据滞后。上游代码、网页文字、API 输出与自行核验的链上事实分别登记许可。现有项目的 CC BY-SA 4.0 仅覆盖具备相应权利的输出。[本仓库 NOTICE](../../NOTICE)

| 来源 | 覆盖与历史、自动化和更新 | 成本、稳定性与公开发布处理 |
|---|---|---|
| DefiLlama | 分类、slug、chains、TVL 与按产品可得的历史序列；目录每周快照留删除项，适合发现，缺地址和部署时点。 | 有无密钥免费接口和付费计划；缓存、退避。原始 API 与适配器分别审查条款；公开图边用独立证据。[API](https://api-docs.defillama.com/) · [条款](https://defillama.com/terms) |
| L2BEAT | L2、桥、托管与验证合约配置；每周固定 Git commit，历史按提交回查，覆盖偏向 Ethereum 扩容。 | Git 拉取免费，配置目录可能迁移；记录文件与对应许可，网页评价单独引用。[官方仓库](https://github.com/l2beat/l2beat) |
| 官方 GitHub | release、部署脚本、ABI、构建设置有提交历史；按 tag/commit 差量。仓库可能归档或换组织。 | 公开仓库可免费读取，REST 有主次限流，缓存 SHA。逐仓按 LICENSE 处理代码与 ABI。[GitHub 配额](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) |
| 官方地址簿 | 精确到市场和网络，解析固定版本，按新提交拉取；地址簿可能落后或保留停用储备。 | 公开免费，可固定版本复跑，生成文件格式可能变。公开地址和链上核验依据，源码按仓库许可。[Aave 地址入口](https://aave.com/docs/reference/addresses) |
| 协议文档 | 包装、发行、市场定义和部署归属；每次 release 或月度检查。网页常只列现状，可得版本须记录。 | 免费，结构变更需人工复核；发布 URL、访问日期和自行提取的事实。[Lido 部署](https://docs.lido.fi/deployed-contracts/) · [Circle 合约](https://developers.circle.com/stablecoins/usdc-contract-addresses) |
| 治理论坛 | 提案、执行线索和事后报告；按主题增量，保存编辑版本与执行交易关联。 | 免费阅读，分页、编辑、删除影响完整性；链接加摘要。治理提案须另验执行。[Aave 事件主题](https://governance.aave.com/t/post-mortem-exchange-rate-misallignment-on-wsteth-core-and-prime-instances/24269) |
| Etherscan V2 等浏览器 | ABI、已验证源码、日志与交易；按地址/区块分页，内部交易覆盖依端点。浏览器标签只作线索。 | 官方列 Free 3 次/秒、每日 10 万、部分链。批量公开输出受服务条款约束，源码另核许可。[限额](https://docs.etherscan.io/rate-limits) · [条款](https://etherscan.io/apiterms) |
| Sourcify | 按链和地址取验证等级、编译元数据与源码；新实现出现时查询。未提交验证的合约会缺失；需另验历史运行时代码。 | 公共 GET 可用，按客户端限流；保留 exact/match 等级、哈希和链接，源码再分发按原许可。[API 与使用说明](https://sourcify.dev/server/api-docs/) |
| Dune | Ethereum traces、日志及跨链解码表，适合按窗口批量验证与历史聚合；表、延迟和解码版本随链检查。 | 当前 pricing 将免费档列作浏览，SQL/API 执行及导出按套餐和 credits，数据再分发另有许可。预算基线只用公开结果作对照。[Trace 字段](https://docs.dune.com/data-catalog/evm/ethereum/raw/traces) · [价格与授权](https://dune.com/pricing) |
| Google Blockchain Analytics | 公共 BigQuery 表，按链核对 logs/receipts/traces，按月时间分区；日更时保留水位，历史状态仍需 RPC。数据集存在迁移和停更。 | 按扫描 TiB 与账号剩余免费额度，执行前 dry run 和 maximum bytes billed。数据集条款逐表确认；公开自写 SQL 与可独立复算的结果。[表结构与迁移](https://docs.cloud.google.com/blockchain-analytics/docs/schema) · [计价](https://cloud.google.com/bigquery/pricing) |
| 公共 Ethereum RPC | 区块、代码、配置与小窗口日志，按已终局区块取样。旧状态和完整 trace 依节点，近期查询成功也可能无法读历史。 | 免密钥抽样，限速及保留可变；正式发布留请求参数、规范区块和解码值，核对端点条款。[PublicNode](https://ethereum.publicnode.com/) |
| 商业 RPC | 可补 archive、扩展日志、trace；按链和方法验证保留深度、失败语义，按需查缺。 | 方法计费单位不同，不能用 HTTP 请求数直接报价。按计划锁上限，公开衍生结果先核合同。[Alchemy 方法成本](https://github.com/alchemyplatform/docs/blob/main/content/api-reference/pricing-resources/pricing/compute-unit-costs.mdx) |
| 各链原生接口及索引商 | Solana 先查 finalized signature，再查版本化交易和 innerInstructions，解析地址查找表。历史缺失、未记录 CPI 与失败交易单列。后续 Move 按对象版本、IBC 按 channel/sequence 对齐。 | 原生接口适合抽样，托管历史与增强 API 有各自额度、许可和保留期。每条新链先跑已知交易作为能力测试。[Solana getTransaction](https://solana.com/developers/docs/rpc/http/gettransaction) · [Helius 套餐](https://www.helius.dev/pricing) |

## 5. 一个已跑通的 Aave 配置样本

Ethereum mainnet 区块 **26,614,302**，时间 2026-12-12 12:57:59 UTC。公共 RPC 的 finalized 响应与随后按高度取得的哈希同为 `0x669f769061c1ca361f09cbfbfa528b791dd86cd187a0a35c7d802f3be41b5dff`。地址簿固定提交 `6aa961b07362da6dfe70fee4b6c9e6b0b066c499`，Solidity 文件字节 SHA-256 为 `ffeba816559cfbfd10e953a98c78028ea815810a16a4df3e8153464ea9170cb9`。[地址簿原文件](https://github.com/bgd-labs/aave-address-book/blob/6aa961b07362da6dfe70fee4b6c9e6b0b066c499/src/AaveV3Ethereum.sol) · [区块](https://etherscan.io/block/26614302)

| 固定区块的只读调用 | 实测结果 |
|---|---|
| Pool `0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2`，`getReservesList()` | 68 个地址，地址簿有 68 个 UNDERLYING 常量。抽查 wstETH、USDC 均在返回数组内；其余资产仍需逐项对集合、归属及状态。 |
| AddressesProvider `0x2f39d218133AFaB8F2B819B1066c7E434Ad94E9e`，`getPriceOracle()` | `0x54586be62e3c3580375ae3723c145253060ca0c2` |
| 该 Oracle 的 `getSourceOfAsset(wstETH)` | `0xe1d97bf61901b075e9626c8a2340a7de385861ef`。Sourcify 返回 exact_match、WstETHPriceCapAdapter。[验证元数据](https://sourcify.dev/server/v2/contract/1/0xe1D97bF61901B075E9626c8A2340a7De385861Ef?fields=compilation) |
| 同一 Oracle 的 `getSourceOfAsset(USDC)` | `0x3f73f03aa83b2a48ed27e964ed0fdb590332095b`。两项结果均与地址簿对应 ORACLE 常量相符。 |

复核可对公共端点 `https://ethereum-rpc.publicnode.com` 使用 JSON-RPC `eth_call`，第二参数固定为 `0x1961a1e`。以上三个方法的 calldata 分别以 `0xd1946dbc`、`0xfca513a8`、`0x92bf2be0` 开头，第三个追加左补零到 32 字节的 token 地址。wstETH 为 `0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0`，USDC 为 `0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48`。读取动态数组时校验 ABI offset、长度与实际返回字节；重跑前按高度校验区块哈希。相同端点在区块 24,500,000 的 getPriceOracle 返回 -32602，提示历史状态需要个人 token。随后为逐项对齐 68 个地址重取数组时，端点两次返回 HTTP 403；本轮没有保留首次完整数组，集合差分仍未验证。正式采集应在解码之前先保留原始响应。本次只完成配置取证和源码验证抽样，底层 feed、抵押规则、持续活跃、三月历史状态均待取证。

**第一份可验收数据集（建议 1–2 周）。**

1. 固定一个 Core 区块、地址簿 SHA 和 ABI 版本；交付完整储备清单，逐项比对两侧集合并记录差分。每项须有 token 地址、decimals、活跃/冻结/暂停、抵押与借贷参数、eMode 适用范围、价格源及归属状态。区分登记、可新增抵押、既有抵押和实际持仓。归属允许 unresolved，单独报告解决比例及原因。
2. 对 wstETH 和 USDC 各交付一条从市场到价格源、再到可识别底层组件的证据路径。按已验证实现和同块配置确定是否接入 Chainlink、feed 地址与备用机制；用 Lido/Circle 地址交叉确认资产身份。每条正式边能定位到请求、解码值、版本和支持材料。全量资产目录与两条深度路径分别报告覆盖。
3. 回取同一市场一个明确的 7 天窗口，给出区块上下界、成功 receipt、至少一笔实际业务事件及定位、失败/缺页数、每日计数。事件能支持具体业务发生；只有 trace 或等价执行证据才正式标记内部调用。无免费历史状态时先从近期已终局窗口建立基线，若免费日志也受限则缩小窗口并标记交付未达标。
4. 交付自包含 manifest、采集/离线重放命令、schema、运行日志、QA 表、Parquet/DuckDB 和一张带证据的市场图。清单集合检查 100%，正式边可回溯率 100%，两条重点路径全部人工复核，含一个「同名异地址」或「登记但受限」的负例；相同输入两次构建产生相同逻辑行和分区校验值。
5. 第二个里程碑才加 Prime 与 2026-03-10 CAPO。先查治理执行的 tx 和区块 B，以 B−1、B 及后续终局块对齐实现、配置与报价，同块多交易用交易序号区分。对两个 Pool 去重 LiquidationCall，按资产原始单位、数量和取价时点汇总，再与治理报告对读。归档状态和日志若无法取得，发布覆盖缺口，事件归因维持报告层级。[事件复盘](https://governance.aave.com/t/post-mortem-exchange-rate-misallignment-on-wsteth-core-and-prime-instances/24269)

## 6. 容量、调用预算与扩容门槛

下表是**可复算的低深度情景**，用于判断哪些数据在本机可留。设每项目跟踪 30 个有效地址 A（跨项目合并后须重算），每地址每日 100 条可索引业务观测，选留 10% 明细。部署元数据连索引按 20 KB/地址，日聚合 200 B/地址、精简明细 150 B/行。原始 trace 按前期底稿 1–5 KB/条，仅外推这组目标的 100 条/日；实际完整交易树长度分布、热点和全链扫描量可能大得多。历史表为滚动 365 天，十进制 GB，单副本，未计原始响应、排序、WAL 或备份。

| 项目数 / A | 部署库 MB | 年聚合 GB | 选留明细 GB/年 | 聚合＋选留每日 MB | 全量目标 trace GB/年 |
|---|---:|---:|---:|---:|---:|
| 10 / 300 | 6 | 0.022 | 0.164 | 0.51 | 10.95–54.75 |
| 30 / 900 | 18 | 0.066 | 0.493 | 1.53 | 32.85–164.25 |
| 100 / 3,000 | 60 | 0.219 | 1.643 | 5.10 | 109.5–547.5 |
| 500 / 15,000 | 300 | 1.095 | 8.213 | 25.50 | 547.5–2,737.5 |

若全部精简调用都保留，明细列乘 10；真实发生率由 100 增至 1,000 时，明细与 trace 再乘 10。部署库只含一次地址级元数据，逐日聚合若也进 PG，按两倍逻辑字节预留索引与行开销，则年 PG 约为 0.05 / 0.15 / 0.50 / 2.49 GB；实际关系历史、Evidence 数和索引须量 `pg_total_relation_size`。原规划 30 项涉及 3,000–10,000 个目标，比本表 900 大 3.3–11.1 倍，应将真实 A 代回公式；池工厂和聚合器会进一步放大差距。建议持久文件另加一份异机备份，工作盘预留至少一份重算分区，与系统余量分别计量。

**请求与机器时间。** 以可按地址和事件批量筛选的日志方案为例，起步配置 8A 次逻辑读取，每链每 20 地址一组，每组每天 8 个日志窗口，另加 10% 请求余量。下表按单链或每组填满估计；多链须按链分别向上取整。30 天回填含一次初始化，按有效吞吐 2 次/秒连续运行；单次分页、索引任务、失败重试及人工复核可能使实际时间显著增长。内部调用全量回填需按索引查询的扫描字节或目标交易数另计，日志接口无从提供完整内部调用。

| 项目数 | 首次配置请求 | 增量请求/日（含余量） | 30 日回填请求约数 / 理想机器时 | 建议 worker 总 CPU / RAM | 月例行复核人时情景 |
|---|---:|---:|---:|---|---:|
| 10 | 2,400 | 132 | 6,600 / 0.92 h | 2 核 / 4 GiB | 2.5 |
| 30 | 7,200 | 396 | 19,800 / 2.75 h | 2 核 / 4–8 GiB | 7.5 |
| 100 | 24,000 | 1,320 | 66,000 / 9.17 h | 2–4 核 / 8 GiB | 25 |
| 500 | 120,000 | 6,600 | 330,000 / 45.83 h | 分链错峰，4 核 / 8–16 GiB | 125 |

回填公式为 1.1 × (8A + 天数 × 8 × 各链地址组数之和)。365 天日志回填同口径约 5.08 万 / 15.25 万 / 50.82 万 / 254.1 万次。日增量表仅含日志；定期全量复查配置另加 8A/次，按变更复核则按变更地址数计。取样 receipt、单笔 trace 与归档配置均要单独记账。每项目每月 15 分钟例行复核为人工情景，不含首建适配器和事件调查。

**月度现金与回填成本。** 在自有主机、已有网络及免费配额内，四档均以新增 API 支出 0 元为设计目标，500 项的可行性未经验证。报价应按「月度日志请求＋配置读取＋样例交易 × 各方法单价」或「分区扫描 TiB 超出账号免费余额 × 地区费率」单独计算。例如按条件假设每千次等价请求 1 元且免额为零，仅日志月度约 4 / 12 / 40 / 198 元，30 日回填约 7 / 20 / 66 / 330 元；这是假设单价敏感性算例，不能直接套用到按 CU、credits 或 TiB 收费的提供方。另计电费（增量平均瓦数 × 0.72 × 每 kWh 电价/月）、异机备份、出网及人工。全量历史 trace 需先量样例返回字节、按交易去重后的所需调用数及归档能力，再报价；初期保留少量样例与日聚合。

## 7. 分期与科研验收

| 阶段与建议人力周期 | 交付和进入下一阶段的条件 |
|---|---|
| Core 原型，1–2 周 | 达成第 5 节前四项；记录 7 日观察的实际地址数、请求/方法、延迟、错误率、扫描字节、压缩字节及复核时间。 |
| Ethereum 10 项，约 3–6 周 | 在 Lido、Circle 和实际 feed 提供方身份对齐后，加入 Uniswap 池与 1inch 成交，验证配置型边和运行型边各有正例、负例；再扩到其余首批项目。测 30 天的热点、滞后与成本。 |
| 三批 30 项，约 2–4 个月 | 先选 Compound/Morpho 对照配置，再提前取一条 Jupiter→DEX 的 CPI 路径，及一条能跨链对上消息 ID 的路径。随后补齐原名单，每个适配器至少保留一个离线可重放样本。 |
| 100 项，约 1–2 个季度 | 按网络、业务类型和可观测性分层，纳入 BTCFi、BNB、TRON、Hyperliquid、Base/Arbitrum/OP、Avalanche/Polygon、Sui/Aptos、Cosmos、TON。逐链记录最低可回溯高度和缺测原因。每种关系分层抽查，公开分母、未决数和区间；跨链身份与单位通过复核后发布。 |
| 500 项及后续，滚动发布 | 按上一阶段实测的字节、人工和预算划定深度；首轮仅做身份、部署和有依据的配置，历史按专题抽样。2,000–3,000 应用用于广覆盖，16,506 候选保留来源和去重历史。扩到 500 前另行确认独立备份空间与轮转容量。 |

研究表中分别表示官方声明、已部署、已配置、观测到成功调用、持续活跃和业务关键性。持续活跃可先报告 7/30 天成功交易数、活跃天数、观察缺口与业务事件数；预注册不同频率阈值并做敏感性分析，低频治理执行另分层。关键性需核验故障时受影响功能、替代源和切换机制。价格路径的共同节点可用于计算配置影响范围；清算额、敞口、净损失使用各自定义与单位。

与代码侧比较时，先把部署实现关联到可复现构建和固定 release/commit，再取生产依赖、分别标出 SDK/测试项。按同一版本与市场得到应用侧 A、仓库侧 C，报告交集、双侧独有与无法对齐数；应用侧新增率为 |A−C|/|A|，只在双侧可观测的外部提供方集合上计算。现有 CBOM 偏向密码库，应用 SDK/外部协议需要另做对照映射。记录缺测、滞后与抽样偏倚，避免把代码库收录范围解释为生态整体的漏检率。通过部署、实现、构建和仓库证据链才可继续连接 PURL 与密码学原语，具体业务执行仍需独立证据。
