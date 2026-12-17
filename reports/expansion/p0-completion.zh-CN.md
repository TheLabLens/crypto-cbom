# P0 完成报告 · Atlas 仓库转正

2026-12-17 · 分支 `codex/expand-p0-p2` · 父提交 `39547c2`。工单基线 `35c122a` 到父提交之间没有正式数据变动。

本阶段新增 **11 个项目、22 个去重仓库、21 个以太坊主网目标**。18 个 Atlas 仓库中收录 14 个，排除 4 个。另从官方组织补充 8 个核心实现仓。未执行 P1 或 P2。

## 18 仓处置

按 Step 4C 的 repo_scan_status 与基线正式 URL 做小写差集。另有一条 `ethena-labs/usde` 查找占位，Step 4A 和本次 GitHub API 均为 HTTP 404，无仓库 ID，不计入 18 仓。表中提交为本轮扫描的 SHA 前缀，完整值见 [scope.json](../../data/scans/scope.json)。

| Atlas 仓库 | 正式项目或去向 | 实现与核查结果 |
|---|---|---|
| aave-dao/aave-address-book | 保留在 Atlas | [AaveV3Ethereum.sol](https://github.com/aave-dao/aave-address-book/blob/main/src/AaveV3Ethereum.sol) 导出地址常量与类型，配套接口及生成工具不承担借贷业务 |
| maple-labs/address-registry | 保留在 Atlas | [contracts](https://github.com/maple-labs/address-registry/tree/HEAD/contracts) 仅 ETH、BASEL2 两个地址登记合约，均无业务函数 |
| curvefi/docs | 保留在 Atlas | [文档与部署清单](https://github.com/curvefi/docs)，可作 crvUSD 地址出处 |
| sky-ecosystem/chainlog-ui | 保留在 Atlas | [地址查询前端](https://github.com/sky-ecosystem/chainlog-ui)，使用其主网清单核对地址 |
| aave-dao/aave-v3-origin | aave-v3 | V3 核心合约 · 86f4239f |
| aave-dao/aave-price-feeds | aave-v3 | 价格适配器 · d1d6a2fb |
| coinbase/wrapped-tokens-os | coinbase | 包装代币合约 · 5697a90f |
| circlefin/stablecoin-evm | circle | FiatToken · fc85788b |
| smartcontractkit/chainlink-evm | chainlink-data-feeds | 数据喂价合约 · f3d67c98 |
| pendle-finance/pendle-core-v2-public | pendle | V2 路由与市场 · 82e69f0b |
| ethena-labs/bbp-public-assets | ethena | 已归档，按非活跃仓登记 · f3e56d5f |
| curvefi/curve-dao-contracts | curve | CRV 及治理 · fa127b1c |
| makerdao/sdai | sky | GitHub 规范名 sky-ecosystem/sdai · 2b7acb95 |
| paxosglobal/paxos-token-contracts | paxos | 发行合约 · a9728cbb |
| liquity/dev | liquity | V1 借贷及 LUSD · 3e64ee1b |
| fraxfinance/frax-solidity | frax | FraxFinance 单仓含 Frax、FXS、Fraxswap 等核心实现 · 2702e7e1 |
| stader-labs/ethx | stader | ETHx · 9d4a9211 |
| stakewise/v3-core | stakewise | V3 及 osETH · 513fa34f |

## 11 个新项目及 3 个既有项目

各项目 YAML 含主网地址和官方来源。表中 L3、L4 和链上发现按项目统计本次全量结果，包含复扫的老仓。L4 为进入分析的发现数，含未决项。

| 项目 | 上表之外的新增仓 | 主网目标 | L3 | L4 | 链上发现 |
|---|---|---|---:|---:|---:|
| [circle](../../data/projects/circle.yaml) | circlefin/evm-cctp-contracts | usdc、eurc | 128 | 111 | 4 |
| [chainlink-data-feeds](../../data/projects/chainlink-data-feeds.yaml) | smartcontractkit/libocr | dai-usd | 938 | 796 | 4 |
| [pendle](../../data/projects/pendle.yaml) | — | router | 96 | 80 | 1 |
| [ethena](../../data/projects/ethena.yaml) | — | usde、susde | 302 | 276 | 14 |
| [curve](../../data/projects/curve.yaml) | curvefi/curve-stablecoin、stableswap-ng、tricrypto-ng | crv、crvusd | 35 | 0 | 5 |
| [sky](../../data/projects/sky.yaml) | sky-ecosystem/dss、usds | dai、sdai、usds、mkr | 77 | 75 | 16 |
| [paxos](../../data/projects/paxos.yaml) | — | pyusd、usdg | 166 | 142 | 5 |
| [liquity](../../data/projects/liquity.yaml) | liquity/bold | lusd | 111 | 101 | 5 |
| [frax](../../data/projects/frax.yaml) | — | frax、fxs | 369 | 326 | 8 |
| [stader](../../data/projects/stader.yaml) | — | ethx | 145 | 139 | 5 |
| [stakewise](../../data/projects/stakewise.yaml) | — | oseth | 379 | 357 | 7 |
| [aave-v3](../../data/projects/aave-v3.yaml) | — | pool | 221 | 214 | 2 |
| [coinbase](../../data/projects/coinbase.yaml) | — | cbbtc | 673 | 44 | 2 |
| [ccip](../../data/projects/ccip.yaml) | — | router | 474 | 370 | 3 |

## 证据边界与例外

- 新增仓均由 `pipelines/add_repos.py` 通过 GitHub API 规范名登记，无 fork。新项目在临时目录完成首仓登记和编译后才移入正式目录，全部 `claims: []`。登记过程中一次校验读到了 Liquity 复扫前后的不同版本，自动回滚。等扫描结束后重新登记成功。
- [Ethena 合约仓](https://github.com/ethena-labs/bbp-public-assets/tree/f3e56d5f06bfef82367d5d5b561398e91d5bebc1/contracts/contracts) 使用 `--allow-archived`、`is_active: 0`。逐行对照 Sourcify 主网验证源码，[USDe](https://sourcify.dev/server/v2/contract/1/0x4c9edd5852cd905f086c759e8383e09bff1e68b3?fields=sources,compilation.name) 和 [StakedUSDeV2](https://sourcify.dev/server/v2/contract/1/0x9d39a5de30e57443bff2a8307a4256c8797a3497?fields=sources,compilation.name) 主文件仅 pragma 不同，基类另有排版差异。未据此认定精确部署提交。该新项目只有归档仓，先用 `scan_deps.py --project ethena` 固定 HEAD 并扫描 14 份清单，再执行标准流程。带 `--pin-from-scope` 的步骤跳过非活跃仓，保留首次结果。Coinbase 既有归档仓 kryptology 仍按原规则跳过。
- [Chainlink 官方说明](https://docs.chain.link/ccip/overview)将 CCIP 和 Data Feeds 列为同一网络的不同服务。按工单关联要求，在 CCIP 侧用 `built_by` 指向代表 Chainlink 网络的 `chainlink-data-feeds` 档案。该关系只表达网络层归属，现有四种关系无法精确表达同一平台的并列产品，不能推断喂价合约开发或调用了 CCIP。两套代码分别扫描。DAI/USD 使用 Step 3A 区块 26614590 验证的聚合器，官方目录证据为 `chainlink:e52627e14b85a5adebae`。
- Sky 按 P0 逐项清单登记四个指定代币，超出共用建议的三个目标。Coinbase 保留既有六仓并补入指定的第七仓，Atlas 中 `org:coinbase.formal` 仍为空。另核查的 `FraxFinance/frax-foundry` 返回 404，未登记。
- GitHub HEAD 接口返回 429。临时流水线副本以 Git 的 ls-remote、浅取和 ls-tree 读取 HEAD、目录及 blob ID。仓库元数据仍由 GitHub REST 提供，Sky 复用同日重定向后的官方响应并核对规范 URL。未改动生产脚本或手写证据。22 个新增仓逐个核对了 API 状态、源码路径、Git 提交或树标识、依赖快照和源码扫描 SHA。用原版扫描器在隔离副本对 14 个项目重放 `--pin-from-scope --pin-new`，scope 完全一致，依赖和锁文件记录排序后逐行相同，未用 `--accept-partial`。

## 全库净变化

| 指标 | 基线 | P0 后 | 增量 |
|---|---:|---:|---:|
| 项目 | 247 | 258 | 11 |
| 仓库记录 | 647 | 669 | 22 |
| 去重 URL | 643 | 665 | 22 |
| 固定快照 | 645 | 667 | 22 |
| 密码库 / 原语 | 888 / 135 | 888 / 135 | 0 / 0 |
| 依赖观测 | 54,837 | 55,896 | 1,059 |
| 锁文件边 | 57,419 | 58,354 | 935 |
| 已做源码扫描的仓库 | 632 | 654 | 22 |
| 源码发现 | 67,404 | 70,641 | 3,237 |
| 可达性记录 | 14,149 | 17,106 | 2,957 |
| 链上目标 | 36 | 57 | 21 |
| 链上发现 | 122 | 200 | 78 |
| 完整图节点 / 边 | 1,917 / 57,026 | 1,950 / 58,107 | 33 / 1,081 |

原 645 个快照的 SHA 全部保持不变。22 个新增仓均为 complete，贡献 2,922 条源码发现、2,573 条可达性记录，其余增量来自既有仓复扫。14 个项目本轮 L4 共 3,031 条，其中可达 1,887、不可达 34、未决 1,110。Curve 四仓以 Vyper 为主，L4 执行成功但无适用记录，不能推断不可达。以太坊 22 个目标全部成功，含 Aave 原有 Pool，观测区块范围为 26651165–26651189。

## QA 门禁

| 命令 | 结果（退出码均为 0） |
|---|---|
| `python pipelines/export_atlas_site.py` | 6 次历史运行、231 个目录项目、407 个库、49 个分片。对比主站基线只有 catalog 新增 11 个项目 |
| `make validate build-db export-graph` | 校验、SQLite、DuckDB、图谱均通过 |
| `python -m pytest -q tests` | 623 通过，1 条 tree-sitter 接口弃用警告 |
| `cbom bench --confirmed-only` | 51 项目，T2+T3 确认源码命中 558/561，复核精确率 90.1% |
| `cd web && npm run test:unit && npm run build` | 104 通过，TypeScript 与 Vite 构建通过 |

**复现站点导出时须选用合并版 Step 4C。** 本机原工作区同名历史运行仅含 396 个库、48 个分片。最终导出使用独立目录，原版导出器、当前 data 和 web 配合合并提交 `4b6bb83` 留存的 warehouse。该快照的 `runs/step4c.json` SHA-256 为 `73faab1ee0c29efa5f3ddf02a9edefd4983138dd0931b5c11dc3be8f09b0385c`。可在本机从 `warehouse/cbom_cache/p0/site` 运行表中首条命令。未改写原 Step 2–4C 或七份本地测算文件。
