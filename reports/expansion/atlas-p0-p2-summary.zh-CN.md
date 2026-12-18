# P0–P2 扩充总报告

2026-12-18 · `codex/expand-p0-p2` · 起点 `35c122a` · P2 父提交 `b434811`

**30/30 个标杆均有正式档案、核心仓和链上目标**，超过最低要求的 29 个。Uniswap、Compound 各保留两个版本，合计 32 个项目、73 条仓库记录、46 个链上目标。逐项 ID、URL、目标和各层计数见 [P2 清单](atlas-cohort-p2-complete.csv)，顺序沿用[原始清单](atlas-cohort-16baf62.csv)。Portal 作为关联应用单列在全库，不重复计入 Wormhole。

## 全库变化

| 指标 | 基线 | P0 · 61fd9e8 | P1 · b434811 | P2 | 累计净增 |
|---|---:|---:|---:|---:|---:|
| 正式项目 | 247 | 258 | 272 | 280 | 33 |
| 仓库记录 | 647 | 669 | 687 | 707 | 60 |
| 去重 URL | 643 | 665 | 683 | 703 | 60 |
| 固定快照 | 645 | 667 | 685 | 705 | 60 |
| 加密库 / 原语 | 888 / 135 | 888 / 135 | 888 / 135 | 888 / 135 | 0 / 0 |
| 依赖观测 | 54,837 | 55,896 | 56,570 | 57,780 | 2,943 |
| 锁文件边 | 57,419 | 58,354 | 58,554 | 60,786 | 3,367 |
| 源码扫描仓库 | 632 | 654 | 672 | 692 | 60 |
| 源码发现 | 67,404 | 70,641 | 72,641 | 75,594 | 8,190 |
| L4 记录 | 14,149 | 17,106 | 18,859 | 22,504 | 8,355 |
| 链上目标 | 36 | 57 | 77 | 97 | 61 |
| 链上发现 | 122 | 200 | 307 | 366 | 244 |
| 完整图节点 / 边 | 1,917 / 57,026 | 1,950 / 58,107 | 1,982 / 58,799 | 2,010 / 60,029 | 93 / 3,003 |

项目数高于预估区间 271–275，仓库数距预估下限 720 还差 13 条。按独立实现筛选，单仓承载多个核心模块时只计一次，剔除文档、前端和地址表，跨项目共用的实现不重复登记。全库 L4 覆盖 395 仓，含 Solidity 77 仓、JS/TS 66 仓，语言间有重叠。16,705 条可达、1,276 条不可达、4,523 条未决。

## P0 与 P1 的核查结论

- [P0 逐仓证据与固定提交](p0-completion.zh-CN.md)覆盖 18/18 仓。Aave 两仓、Coinbase 包装代币仓并入原项目，Circle、Chainlink Data Feeds、Pendle、Ethena、Curve、Sky、Paxos、Liquity、Frax、Stader、StakeWise 各转正一仓。另补 8 个实现仓，合计 22 仓。Ethena 的 bbp-public-assets 标为归档，返回 404 的 usde 占位不计入 18 仓。
- 剔除 [Curve 文档](https://github.com/curvefi/docs)、[Sky 查询前端](https://github.com/sky-ecosystem/chainlog-ui)、[Aave 地址表](https://github.com/aave-dao/aave-address-book)和 [Maple 地址表](https://github.com/maple-labs/address-registry)，保留 Atlas 线索。
- [P1 逐主体证据、地址及源码核查](p1-completion.zh-CN.md)覆盖 Core 36 个主体中的全部 15 个空白。ether.fi、Balancer、ENS、Synthetix、Threshold、Kyber、Renzo、Lombard、Treehouse、FBTC、Tether、Ripple、Anchorage Digital 共 13 个直接建档。tBTC 采用[官方清单](https://docs.threshold.network/contract-addresses/tbtc)与链上代码共同确认的更正地址。钱包、密码库与代币部署分别取证。
- `closed_source_no_public_repo` 表示未找到合规公开实现仓。[Bridge 发行的 mUSD](https://metamask.io/news/metamask-announces-stablecoin-metamask-usd)由 [M0](https://github.com/m0-platform/mUSD) 提供技术实现，单独为 M0 建档。Ethereal 有 [SDK 源码包](https://pypi.org/project/ethereal-sdk/0.2.1/)及 [eUSDe 验证源码](https://sourcify.dev/server/v2/contract/1/0x90d2af7d622ca3141efa4d8f1f24d86e5974cc8f?fields=sources,compilation.name)，独立核查结果见 P1。两主体均保留 Atlas 身份，未建空档案。

## P2 新增与修复

本阶段净增 8 个项目、20 仓、20 个目标。下表链接的档案列明每个地址与出处。链上目标和公开仓分别核查，未验证部署与固定提交逐字节一致。

| 新项目 | 收录范围 | 主网目标 |
|---|---|---|
| [Spark](../../data/projects/spark.yaml) | SparkLend、ALM Controller、Vaults。SparkLend 按独立部署和修改说明登记 fork，父仓为 Aave V3 Core | Ethereum Pool |
| [Fluid](../../data/projects/fluid.yaml) | Instadapp 的 fluid-contracts-public，排除 Fluidkey | Ethereum Liquidity |
| [Wormhole](../../data/projects/wormhole.yaml) | NTT、TypeScript SDK，与 Portal 三仓无重叠 | Ethereum Core Bridge |
| [Jupiter](../../data/projects/jupiter.yaml) | JupUSD 程序、Swap API 客户端、AMM 接口。客户端不作为聚合器部署源码 | Solana Aggregator v6、JupUSD |
| [Raydium](../../data/projects/raydium.yaml) | 三个核心 Rust 程序 | Solana AMM、CLMM、CP-Swap |
| [Orca](../../data/projects/orca.yaml) | whirlpools 程序及 SDK 单仓 | Solana Whirlpool |
| [Kamino](../../data/projects/kamino.yaml) | klend、kfarms | Solana Lending |
| [Jito](../../data/projects/jito.yaml) | stakenet、jito-programs、restaking，均按链上程序登记，未计入验证者客户端 | Solana Validator History |

- [1inch](../../data/projects/1inch.yaml) 保留钱包仓，补充 limit-order-protocol、迁移后的 fusion-protocol、官网、文档和 Router v6。[Stargate Finance](../../data/projects/stargate.yaml) 修正名称与[官网](https://stargate.finance/)。
- Compound V2/V3、Rocket Pool、Morpho Blue、EigenCloud、Yearn、Convex 共七个项目补齐主网目标，Portal 增加 Token Bridge。按现有关系词表，用 `built_by` 表达 [Portal 基于 Wormhole 构建](https://wormhole.com/blog/the-portal-upgrade-is-now-live)，用 `spun_out_of` 表达 [Spark 的 Sky Star 渊源](https://docs.spark.fi/llms-full.txt)。两条关系均不证明法律所有权。
- 对 18 个变更项目完成固定依赖、源码获取、T0/T2、入口分析及链上扫描。原 16 个标杆项目全部重新获取固定源码并执行 L4。其余既有层沿用已核对的扫描结果。清单按标杆合计 4,616 条依赖观测、5,954 条锁文件边、7,694 条源码发现、5,975 条 L4 记录（3,557 可达、24 不可达、2,394 未决）及 148 条链上发现。
- Curve 以 Vyper 为主，Jupiter、Raydium 的源码扫描均无规则命中，三者 L4 成功执行但无适用记录。Solana 主网 getAccountInfo 确认 8 个新增程序均可执行。Raydium 三个目标已扫描，均无链上发现。零命中不能排除密码学用途。

## 复核与验收

沿用 P1 的 GitHub 元数据缓存和临时 Git 原生传输方式读取 HEAD、树与文件对象。通过原版 `pipelines/add_repos.py` 登记，证据与 fork 关系由脚本生成。按项目合并隔离批次的扫描器输出，保留旧依赖行的相对顺序。逐仓核对新增 20 仓的 Git 提交、树、证据路径与源码扫描提交，P1 既有 685 个快照 SHA 不变。原版 `scan_deps.py --pin-from-scope --pin-new` 对 18 个变更项目独立复跑，scope 相同，依赖观测与锁文件边排序后逐行相同。

本机历史 Step 4C 与合并版存在差异，沿用 P0、P1 的合并版 warehouse 和当前 data、web，在缓存副本执行原版 Atlas 导出器。索引与 P1 比对，仅 catalog 增加 8 项。Coinbase 隔离、历史身份绑定及原始标杆 CSV 保持不变。七份本地测算文件与备份逐字节一致。

| 检查 | 结果 |
|---|---|
| `python pipelines/export_atlas_site.py` | 通过，253 个 catalog 项、68 项储备、407 个星图库、49 个清单分片 |
| `make validate build-db export-graph` | 两轮通过，SQLite 外键违规 0，DuckDB 与完整图生成成功 |
| `make update-preview` | 通过，双语统计与预览已更新，默认视图 1,303 个节点、59,322 条边 |
| `cbom export site`、`cbom export cyclonedx` | 280 个项目分片、280 份通过 CycloneDX 1.6 校验的 BOM |
| `python -m pytest -q tests` | 645 通过，0 失败。Solidity 解析器调用有 1 条整数参数弃用警告 |
| `cbom bench --confirmed-only` | 51 项目，561 正例、211 负例。确认源码召回率 99.5%、精确率 90.3%，生产依赖分别为 88.6%、76.8% |
| `cd web && npm run test:unit && npm run build` | 104 通过，0 失败，生产构建成功 |
