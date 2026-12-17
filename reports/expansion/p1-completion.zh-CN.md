# P1 完成报告 · Aave Core 资产主体核查

2026-12-17 · `codex/expand-p0-p2` · 基线 `61fd9e8`

工单第 4 节的 **15 个主体均完成核查**。其中 13 个按主体建档，mUSD 另为技术提供方 M0 建档，Ethereal 只保留 Atlas 身份和公开证据。合计新增 **14 个项目、18 个仓库、20 个以太坊主网目标**。20 个目标包括 17 个储备资产及两个 Balancer Vault 和一个 Synthetix Core。Ethereal 的 eUSDe 单独核验，未计入正式库。没有变更历史星图的身份绑定。

## 逐项处置

表内仓库均由 GitHub 规范名登记。对应地址、官方来源和用途见下方逐项目 YAML。登记发行方的密码学仓只表明该组织发布了相关实现，不能据此推断代币在使用它。

| 工单 | 主体与资产 | 正式项目及核查结论 |
|---|---|---|
| A1 | ether.fi · weETH、eBTC | `ether-fi` 收录 [smart-contracts](https://github.com/etherfi-protocol/smart-contracts)。两地址取自 [部署表](https://etherfi.gitbook.io/etherfi/contracts-and-integrations/deployed-contracts)。eBTC 的验证合约为 BoringVault，未推断两种资产共用实现 |
| A2 | Balancer · BAL | `balancer` 收录 [V2](https://github.com/balancer/balancer-v2-monorepo) 和 [V3](https://github.com/balancer/balancer-v3-monorepo) 合约。两个已归档仓分别对应官方 [V2 Vault](https://github.com/balancer/balancer-deployments/blob/master/v2/tasks/20210418-vault/output/mainnet.json) 和 [V3 Vault](https://github.com/balancer/balancer-deployments/blob/master/v3/tasks/20241204-v3-vault/output/mainnet.json) 产品线 |
| A3 | ENS · ENS | `ens` 收录 [ens-contracts](https://github.com/ensdomains/ens-contracts)，按 [ENS FAQ](https://docs.ens.domains/faq/) 登记代币 |
| A4 | Synthetix · SNX | `synthetix` 收录归档的 [synthetix-v3](https://github.com/Synthetixio/synthetix-v3)，另核对 [部署项目](https://github.com/Synthetixio/synthetix-deployments) 和主网 CoreProxy。指定的 [synthetix](https://github.com/Synthetixio/synthetix) 返回 404，Git 也未取得公开 HEAD。SNX 地址由 [2.102.1 部署清单](https://unpkg.com/synthetix@2.102.1/publish/deployed/mainnet/deployment.json) 核实，未将 V3 源码当成 SNX 代理的部署源码 |
| A5 | Threshold · tBTC | `threshold` 收录 [solidity-contracts](https://github.com/threshold-network/solidity-contracts)。既有 `tbtc` 和 `keep-network` 分别保留 tbtc-v2 与 keep-core。按 [官方合并记录](https://www.threshold.network/blog/decentralized-merger)，用现有词表的 `spun_out_of` 表示 Keep 前身关系，描述中注明另一个前身 NuCypher |
| A6 | Kyber · KNC | `kyber` 收录 [ks-aggregation-router](https://github.com/KyberNetwork/ks-aggregation-router) 的 KSAggregationRouterV3。按 [KNC 部署表](https://docs.kyberswap.com/governance/knc-token/knc-contract-addresses) 核对代币。未纳入 fork 仓 dao_sc |
| A7 | Renzo · ezETH | `renzo` 收录 [contracts-public](https://github.com/Renzo-Protocol/contracts-public)，含 RestakeManager，GitHub 标记为独立仓 |
| A8 | Lombard · LBTC、BTC.b | `lombard` 收录 [evm-smart-contracts](https://github.com/lombard-finance/evm-smart-contracts)。两个代理地址按 [部署表](https://docs.lombard.finance/learn/transparency/smart-contracts) 分别登记 |
| A9 | Treehouse · tETH | `treehouse` 由 [协议文档](https://docs.treehouse.finance/protocol/tasset/security/audits) 确认 treehouse-gaia 组织，收录含 TAsset、Vault 和路由的 [tETH](https://github.com/treehouse-gaia/tETH)，排除审计报告仓 |
| A10 | FBTC · FBTC | `fbtc` 按 [地址表](https://docs.fbtc.com/developers/smart-contracts) 和 [fbtc-com 源码](https://github.com/fbtc-com/fbtc-contract) 核对。FBTC.sol、FToken.sol、BaseOwnableUpgradeable.sol 和 BasePausableUpgradeable.sol 去除首尾空白后与 [Sourcify 验证源码](https://sourcify.dev/server/v2/contract/1/0xc96de26018a54d51c097160568752c4e3bd6c364?fields=sources,compilation.name) 一致 |
| A11 | Ethereal · eUSDe | 无合规公开 GitHub 仓。见下节源码与字节码核查，不建空 YAML |
| B1 | Tether · USDT、XAUt | `tether` 收录 [WDK 基础钱包](https://github.com/tetherto/wdk-wallet) 和 [EVM 钱包](https://github.com/tetherto/wdk-wallet-evm)。两种代币按 [支持网络表](https://tether.to/en/supported-protocols/) 单独扫描 |
| B2 | Ripple · RLUSD | 原库仅有 `xrpl-evm`，没有 `xrpl` 或 `ripple`。新建 `ripple` 并收录 [RLUSD-Implementation](https://github.com/ripple/RLUSD-Implementation)，含 StablecoinProxy、MultiSign 和实现合约 |
| B3 | Anchorage Digital · USDtb | `anchorage-digital` 依据 [发行声明](https://www.anchorage.com/press-room/anchorage-digital-issues-usdtb-americas-first-federally-regulated-stablecoin) 和 [USDtb 地址](https://docs.usdtb.money/key-addresses) 登记。收录 [Anchorage Digital OSS](https://github.com/anchorageoss) 的 awsnitroverifier 与 sqisign-rs。未发现其组织公开的 USDtb 实现仓，[Sourcify](https://sourcify.dev/server/v2/contract/1/0xc139190f447e929f090edeb554d95abb8b18ac1c?fields=sources,compilation.name) 对应代理。未将 Ethena 的竞赛仓归到 Anchorage |
| B4 | Bridge · mUSD | [MetaMask 公告](https://metamask.io/news/metamask-announces-stablecoin-metamask-usd) 区分 Bridge 发行和 M0 技术角色。[Bridge 组织查找](https://github.com/orgs/bridge-xyz/repositories) 未找到可归属的 mUSD 核心仓。保留 `org:bridge`，为 `m0` 收录 [mUSD](https://github.com/m0-platform/mUSD) 和 [protocol](https://github.com/m0-platform/protocol)。后者来自旧 m0-foundation 路径迁移，代币地址由 mUSD 仓内以太坊部署表核对 |

### tBTC 地址更正

工单原值 `0x18084fba666a33d37592fa2633f49a74dd93a885` 在以太坊区块 26651284 的 `eth_getCode` 返回空代码。[官方主网清单](https://docs.threshold.network/contract-addresses/tbtc) 和 Step 4B 的 core_coverage_68.csv 均指向 `0x18084fba666a33d37592fa2633fd49a74dd93a88`，同块有 12,877 字节运行时代码，[Sourcify](https://sourcify.dev/server/v2/contract/1/0x18084fba666a33d37592fa2633fd49a74dd93a88?fields=sources,compilation.name) 识别为 TBTC。本次登记后者。其余 17 个工单地址与 Step 4B 一致。

### 无公开实现仓的处理

按工单 `closed_source_no_public_repo` 口径保留 Ethereal 和 Bridge 的身份。该标签仅指本次未找到符合收录条件的公开实现仓，不推断所有代码均闭源。Bridge 的技术实现已通过 M0 覆盖。

Ethereal 的 [官方合约页](https://docs.ethereal.trade/protocol-reference/contracts) 与 [SDK 说明](https://docs.ethereal.trade/developer-guides/sdk/python-sdk) 提供链上与客户端入口。[官方 SDK 0.2.1](https://pypi.org/project/ethereal-sdk/0.2.1/) 提供源码包，[Meridian 组织](https://github.com/orgs/meridianxyz/repositories) 未列出公开仓，ethereal-py-sdk 和 ethereal-contracts 的 GitHub API 均返回 404。Step 4B 从 [存款应用](https://deposit.ethereal.trade/) 核实代币地址。

独立调用同版 EVM 扫描器检查 [eUSDe 验证源码](https://sourcify.dev/server/v2/contract/1/0x90d2af7d622ca3141efa4d8f1f24d86e5974cc8f?fields=sources,compilation.name)，取得 19 个源码文件，主合约为 EtherealPreDepositVault。区块 26651305 的运行时 SHA-256 为 `87d647ef3fb93588943e46eebd54153090d656365ddc07bb2d07fc7ed08cc72a`，字节码命中一条 keccak-256。未向正式扫描文件写入无项目归属的记录。

## 正式项目扫描

SHA 前缀按项目 YAML 中的仓库顺序排列。完整固定提交见 [scope.json](../../data/scans/scope.json)。L4 包括未决项。

| 项目 | 固定提交 | 依赖观测 | 锁文件边 | 源码发现 | L4 | 链上发现 | 目标 |
|---|---|---:|---:|---:|---:|---:|---:|
| [ether-fi](../../data/projects/ether-fi.yaml) | 15ff96d4 | 5 | 3 | 763 | 717 | 12 | 2 |
| [ens](../../data/projects/ens.yaml) | e2287fce | 6 | 0 | 170 | 135 | 7 | 1 |
| [renzo](../../data/projects/renzo.yaml) | fc8c8e08 | 100 | 143 | 45 | 37 | 3 | 1 |
| [lombard](../../data/projects/lombard.yaml) | d7f2a0d4 | 105 | 0 | 438 | 381 | 21 | 2 |
| [ripple](../../data/projects/ripple.yaml) | 58bf362b | 0 | 0 | 10 | 6 | 7 | 1 |
| [tether](../../data/projects/tether.yaml) | 35d09afa、430c8fd6 | 34 | 25 | 33 | 17 | 10 | 2 |
| [m0](../../data/projects/m0.yaml) | 1124f5b2、b42fe5bc | 54 | 1 | 8 | 7 | 5 | 1 |
| [threshold](../../data/projects/threshold.yaml) | 25e3b753 | 105 | 0 | 22 | 21 | 4 | 1 |
| [kyber](../../data/projects/kyber.yaml) | a7643210 | 0 | 1 | 5 | 5 | 3 | 1 |
| [treehouse](../../data/projects/treehouse.yaml) | 5389f69f | 0 | 0 | 35 | 32 | 7 | 1 |
| [fbtc](../../data/projects/fbtc.yaml) | b1c559f5 | 0 | 0 | 12 | 12 | 1 | 1 |
| [anchorage-digital](../../data/projects/anchorage-digital.yaml) | e3abf764、0e941571 | 29 | 27 | 39 | 8 | 8 | 1 |
| [balancer](../../data/projects/balancer.yaml) | e91a2b64、2b9ce4b1 | 152 | 0 | 184 | 155 | 16 | 3 |
| [synthetix](../../data/projects/synthetix.yaml) | 23585f73 | 84 | 0 | 236 | 220 | 3 | 2 |

18 个仓库均已固定提交并完成 T0、T2/T3 及 L4 扫描。16 个仓库的依赖状态为 complete，Ripple 和 Treehouse 为 no_manifest，均未使用 `--accept-partial`。L4 新增 1,753 条，894 条可达、1 条不可达、858 条未决。20 个正式目标全部扫描成功，区块范围 26651290–26651312。链上观测和静态源码扫描分开计数。

## 全库净变化

| 指标 | P0 后 | P1 后 | 增量 |
|---|---:|---:|---:|
| 正式项目 | 258 | 272 | 14 |
| 仓库记录 | 669 | 687 | 18 |
| 去重 URL | 665 | 683 | 18 |
| 固定快照 | 667 | 685 | 18 |
| 密码库 / 原语 | 888 / 135 | 888 / 135 | 0 / 0 |
| 依赖观测 | 55,896 | 56,570 | 674 |
| 锁文件边 | 58,354 | 58,554 | 200 |
| 已扫描源码仓库 | 654 | 672 | 18 |
| 源码发现 | 70,641 | 72,641 | 2,000 |
| 可达性记录 | 17,106 | 18,859 | 1,753 |
| 链上目标 | 57 | 77 | 20 |
| 链上发现 | 200 | 307 | 107 |
| 完整图节点 / 边 | 1,950 / 58,107 | 1,982 / 58,799 | 32 / 692 |

## 采集与复核

- 本机未认证 GitHub REST 配额已耗尽。通过已连接的 GitHub 应用读取同日 REST 仓库元数据，供发现缓存使用。临时工作副本沿用 P0 的 Git 原生传输读取 HEAD、目录树和 blob ID。所有仓库由未改动的 `pipelines/add_repos.py` 登记，证据由脚本生成。项目首仓登记和编译在隔离目录完成，正式目录只接收有仓库的档案。没有新增 fork 或算法声明。
- 3 个归档仓使用 `--allow-archived`，均标为 `is_active: 0`。因标准固定提交模式跳过非活跃仓，两个仅有归档仓的新项目先分别执行 `python pipelines/scan_deps.py --project ID`，Balancer 扫描 57 个清单路径，Synthetix 扫描 44 个，再运行工单五步流程。归档仓只作历史实现证据，不声称当前生产部署与固定提交逐字一致。
- 逐仓核对 API 规范名、归档状态、Git 树、源码路径、固定提交与源码扫描 SHA。原有 667 个快照 SHA 均未变化，旧扫描记录全部保留。独立副本使用原版脚本对 14 项重放 `--pin-from-scope --pin-new`，scope 完全一致，依赖观测与锁文件边排序后逐行相同。归档仓重放保留首扫数据。
- 站点导出沿用 [P0 的合并版 Step 4C 快照](p0-completion.zh-CN.md)，本机运行目录为 `warehouse/cbom_cache/p1/site`，原版导出器指向当前 data、web 和合并版 warehouse。与基线比较，只有 catalog 增加 14 项，Coinbase 隔离和原有身份绑定保持不变。未改写历史运行或七份本地测算文件。

## QA 门禁

| 命令 | 结果（退出码均为 0） |
|---|---|
| `python pipelines/export_atlas_site.py` | 245 个目录项目，407 个库，49 个清单分片 |
| `make validate build-db export-graph` | 校验、SQLite、DuckDB、图谱导出通过。SQLite 外键违规为 0 |
| `python -m pytest -q tests` | 637 通过，1 条 tree-sitter 接口弃用警告 |
| `cbom bench --confirmed-only` | 51 项目，T2+T3 确认源码命中 558/561，召回率 99.5%，复核精确率 90.1% |
| `cd web && npm run test:unit && npm run build` | 单元测试 104 通过，TypeScript 与 Vite 构建通过 |
