# Aave 应用星图交接记录 · 2026-12-13

代码基线为 [codex/aave-atlas 的 16baf62](https://github.com/TheLabLens/crypto-cbom/commit/16baf62e26317ec78e18cad361f078379a4e11ef)，对照起点为 b1556da。下轮先读[30 个标杆对象逐项清单](atlas-cohort-16baf62.csv)、[四市场研究报告](aave-ethereum-step3b.zh-CN.md)与[前端及采集指南](../../pipelines/atlas/README.md)。本记录是该提交的快照，后续扩展请另记版本和分母。

## 当前进度

研究目标是从 Aave 的具体市场和资产找到有证据的关联项目，再按稳定项目 ID 追到 GitHub 仓库、密码库和密码学原语。按三个问题分别验收。

| 问题 | 本版覆盖 | 待完成 |
|---|---|---|
| 30 个标杆谁已有独立应用案例 | 1 个，Aave V3 Ethereum 已完成首轮，覆盖 4 个市场 | 29 个尚未独立建案，Aave 仍有归属缺口 |
| 30 个标杆谁已出现在应用主星图 | 6 个，Aave、Lido、Circle、Chainlink Data Feeds、Pendle、Ethena | 24 个尚未进入主星图 |
| 30 个标杆谁能在主星图展开仓库 | 2 个，Aave 和 Lido | 28 个，其中 12 个已有可复用 CBOM 记录，16 个需先解决身份或正式登记 |
| 当前主星图的全部对象 | 9 个，含上述 6 个及 Coinbase、Paxos、Liquity | 7 个缺仓库映射，优先处理 Circle、Chainlink Data Feeds、Pendle、Ethena |
| 从主星图能直接展开哪些代码依赖 | 7 仓，6 仓有库观测，合计 88 个不同 PURL，其中 47 个两项目共有 | 1 仓 no_manifest。部署实现与源码提交的构建对应关系仍待证实 |

从 b1556da 到 16baf62 的正式登记增量为 **0 个项目、0 条仓库关系**。原有 235 个项目、591 条仓库关系、587 个去重正式仓库，875 个库和 135 个原语。789 仓的研究底表另包含密码库上游仓库。版本增量集中在市场取证、资产方核验、来源仓库和跨层查询。服务器第三步报告里新增的 5 个项目或组织节点、1 个地址簿来源仓库属于 Atlas 层。

## 仓库和项目盘点

| 主星图仓库 | 库数 | 主星图仓库 | 库数 |
|---|---:|---|---:|
| aave/aave-sdk | 28 | lidofinance/core | 65 |
| aave/aave-v3-core | 43 | lidofinance/dual-governance | 4 |
| lidofinance/lido-ethereum-sdk | 40 | lidofinance/reef-knot | 38 |
| lidofinance/diffyscan | 0 | | |

Aave 有 53 个库，Lido 有 82 个。按 PURL 计算并集为 53 + 82 − 47 = 88，包含生产和开发等作用域。示例路径为 Aave Core 登记 wstETH → Lido → lidofinance/core → tweetnacl，可从该库反查两个 Aave 仓库。应用证据来自资产和价格配置，仓库证据来自项目登记与依赖扫描。要断言某条交易执行了某密码学实现，还需版本和执行证据。

服务器第二步另筛出 **12 个仓库**，与主星图 7 仓重合 2 个（aave/aave-v3-core、lidofinance/core），两份清单合并为 17 个不同 slug。

- 12 仓中有 9 个已登记，除上述 2 个外还有 rocket-pool/rocketpool、WrappedBTC/bitcoin-token-smart-contracts、stargate-protocol/stargate、stargate-protocol/stargate-v2、maple-labs/pool-v2、maple-labs/maple-core-v2、Kelp-DAO/LRT-rsETH。
- 其余 3 个均为 aave-dao 名下。aave-address-book 已用于验证地址来源，aave-price-feeds 和 aave-v3-origin 仍需核对部署版本。正式 789 仓底表均未收录这 3 个。按 GitHub 数字 ID 去重，保留旧组织别名。
- 现有 7 个待映射对象需要多少新增仓库仍未知。应先查既有项目、仓库转移和多产品共仓，按业务选择相关仓库。不能用缺项目数推算确切仓库数。

## 三批计划差距

| 批次 | 可定位正式对象 / 10 | 正式 ID 数 | 已登记仓库 | 尚待身份对齐或登记 | 已接主星图 / 能展开仓库 |
|---|---:|---:|---:|---:|---:|
| Ethereum | 6 | 8 | 16 | 4 | 4 / 2 |
| 复杂组合 | 4 | 4 | 12 | 6 | 2 / 0 |
| 跨链及 Solana | 4 | 4 | 7 | 6 | 0 / 0 |
| 合计 | 14 | 16 | 35 | 16 | 6 / 2 |

按品牌或研究对象人工映射，Uniswap V3/V4 和 Compound V2/V3 各占一个标杆。Stargate 按仓库和部署线索暂计，官网信息需复核。Wormhole 有 3 仓登记在 portal 下，Chainlink 的 ccip 有 2 仓，均需按产品核对，未计入 35 仓。CSV 中的 0 表示本轮没有直接匹配。长期 100、500、2,000–3,000 是逐层扩大的目标，16,506 是候选实体池。按独立首轮案例口径，前两个目标距离当前各差 99、499 个，尚未选定完整名单。

## Aave 内部缺口

- 以太坊主网 Core 68、Lido 9、EtherFi 4、Horizon 13，共 94 条登记、78 个不同资产地址。其余三个市场有 26 条登记，较 Core 多 10 个独有地址。深层归属目前只在 Core 核验。
- Core 有 25/68 项资产归属已核验，涉及 Pendle 16、Lido 2、Circle 2、Ethena 2、Coinbase 1、Paxos 1、Liquity 1。剩余 43 项中，38 项有 31 个候选名称，5 项缺候选（eBTC、mUSD、BTC.b、FBTC、tETH）。候选存在别名及已有项目，43 为资产数。
- 54/68 项已有 Chainlink 价格服务路径，14 项未确认价格方。按资产地址交叉统计，双侧确认 23、仅资产方确认 2、仅价格方确认 31、双侧待核 12。Core 全部 68 项已有一级价格源。
- 优先核对第二步 23 个未冻结储备中仍缺资产归属的 16 项，即 WBTC、syrupUSDT、GHO、LINK、XAUt、DAI、cirBTC、AAVE、RLUSD、cbETH、WETH、USDtb、weETH、USDT、USDS、USDG。冻结状态属于登记区块，重采后重新分组。
- Pendle 16 项 PT 已确认资产方。原始目录中有 expiry、underlyingAsset 等字段，仍需把底层关系和期限写入正式快照。四市场的同名资产需要逐市场核对价格源。

## 下一位 agent 的工作入口

1. 在协作分支先确认 HEAD 和工作区差异。前端读 [ProjectStars.tsx](../../web/src/pages/ProjectStars.tsx) 中的 projectIds 与 [aave.json](../../web/src/pages/aave.json)。完整仓库层依赖 cbom export site 生成的项目分片。图中同市场、同储备和直接调用需分开标注。
2. 服务器仓库根目录下读取 warehouse/runs/step2.json、step3a.json、step3b.json。对应区块为 26614526、26614590、26614622。使用索引中 artifacts 的相对路径，检查 repositories.csv、markets_assets.csv、unresolved.csv、markets_proofs.csv。通过 run_id 和区块哈希关联证据。仓库忽略了 warehouse，独立 Git checkout 可先查静态快照与本记录。
3. 建议先交付 7 个缺口对象的项目与仓库对照表，逐项附官方角色证据、已有 ID、GitHub 数字 ID、候选仓库用途和未决原因。优先做 Circle 和 Chainlink 两种角色，再扩充 Pendle、Ethena。每新增一个可展开项目，检查仓库扫描状态、分片是否生成、库数和共享库数是否可复算。
4. 数据侧可并行复核 16 项资产。先处理已有候选 ID 的项目，身份不充分时保留未决。完成后按同一统计口径对照本版，报告新增、复用、未决和证据样例。下一个独立案例建议以 Uniswap 与 1inch 成交路径补足执行层证据。

本次交接仅作版本盘点，后续采集、正式数据晋升和对外发布按新的任务授权执行。
