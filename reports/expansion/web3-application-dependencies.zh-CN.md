# 从 Crypto-CBOM 到 Web3 应用依赖图谱

**研究构想与候选清单 · 2026-12-12 · 讨论稿 v0.1**

当前共识是优先研究应用之间如何接入、部署和相互依赖。Ethereum 首批 10 个项目已得到初步认可。跨生态名单、实施顺序、预算和验收标准仍待讨论。本文用于延续研究讨论，尚未启动批量采集。

## 1. 下次讨论从哪里开始

**核心问题是，一项看似独立的 Web3 业务，实际依赖哪些外部项目、资产和服务？仅检查代码仓库会遗漏其中多少关系？**

建议用两条能交叉验证的路径做第一版。用户在 Aave 抵押 wstETH 时，可以沿着资产和价格配置找到 Lido 及实际定价组件。用户通过聚合器兑换资产时，可以沿着一笔已执行交易找到实际提供流动性的池。前者体现长期配置，后者体现一次真实调用。两类证据结合后，才能讨论持续依赖和共同影响范围。

| 先读这些部分 | 要解决的问题 |
|---|---|
| 第 2–3 节 | 现有证据能支持什么新研究？ |
| 第 4–6 节 | 先做哪几个案例，如何从 ETH 扩展到其他生态？ |
| 第 7–8 节 | 如何定义一条可靠的依赖关系，如何判断样例做成功了？ |
| 第 9–10 节 | 成本可能在哪里增长，下次需要决定什么？ |

**建议优先讨论的取舍**是先深挖一个有历史事件的协议，还是先横向比较两个生态。前者可用 Aave Core / Prime 的 wstETH 事件，后者可用 Ethereum 的 1inch 与 Solana 的 Jupiter。若只能做一项，建议先完成前者，确认数据可以回溯，再扩展第二条路径。

## 2. 与 Frank 老师的 OpenShare 工作如何衔接

[OpenShare 演示](https://open-share.cn/crypto-opendigger-demo.html)基于较早的 Crypto-CBOM 快照，连接项目、密码库、源码仓库和开发者。演示页内嵌数据包含 100 个项目、376 个仓库节点、404 个库、897 位开发者。贡献数据覆盖 2025 年 12 月至 2026 年 11 月，每仓最多展示 12 位合并 PR 作者。样本依赖图上的 OpenRank 和仓库全域 OpenRank 应分开解释。

| 视角 | 研究对象 | 能回答的问题 |
|---|---|---|
| 开源协作 | 开发者、PR、Review、Commit、Release | 谁维护组件？一次变更何时进入发布版本？ |
| 现有 Crypto-CBOM | 软件包、源码、密码学原语、协议声明 | 某项能力在哪里实现？证据来自哪里？ |
| 应用依赖 | 市场、资产、价格源、部署、调用、跨链路径 | 哪个应用在什么时间、哪条链上、通过哪项业务用到了它？ |

一个协议可以通过配置中的合约地址读取外部价格，而无需直接引用该服务的 GitHub 仓库。反过来，一个仓库包含的 SDK 也可能只用于测试。**这两类差异就是可研究的数据。**

长期希望打通两条路径。工程路径从 PR、提交、发布、构建产物追踪到部署版本。业务路径从用户操作追踪到应用、外部服务、具体部署和可验证的密码学实现。连接两条路径时保留构建证据，单靠仓库名无法确认线上版本。

## 3. 已有基础与数据口径

本地基线为 Git 提交 `b1556da`。以下统计来自当前工作区文件和已保存的查询结果。历史发布页与当前工作区的数量有所不同。

| 范围 | 已观察到的数据 | 边界 |
|---|---|---|
| [正式项目](../../data/projects/) | 235 个项目、591 条仓库关系、587 个去重仓库 | 113 个项目有 contracts 角色仓库，不代表已部署 |
| [密码库](../../data/libs/) | 875 个库、135 个原语。366 个库登记了 GitHub 地址，对应 226 个仓库 | 与正式仓重叠 24 个，合并后 789 个仓库 |
| [链上发现](../../data/scans/onchain_findings.jsonl) | 21 个项目，36 个目标，122 条发现 | Ethereum 21、BNB Chain 6、Solana 9。静态发现不能证明实际执行 |
| [GitHub 逐仓结果](repositories-2026-12-12.csv) | 789 个仓库中 376 个取得月度数据，窗口内 54,511 条 PR，可见历史合计 564,697 条 | 413 个缺测。OpenDigger 变更请求包含未合并 PR |
| [候选目录](../../data/catalog/project_catalog.jsonl) | 773 个项目、388,343 个去重仓库 URL | 含大量生态关联和非核心仓库 |
| [六源项目池报告](../universe/2026-12-06/UNIVERSE_REPORT.md) | 16,506 个候选实体、709,803 个去重仓库 URL | 包含产品版本、生态、工具等，未统一为品牌级项目 |
| [DefiLlama 网络与产品清单](web3-ecosystems-2026-12-06.csv) | 排除 CEX 后有 514 个网络原名、7,394 个产品标识、14,420 条关联 | 按产品的 chains 字段展开。链的别名、子网和产品版本尚未归并 |

DefiLlama 2026-12-06 的原始协议快照有 9,191 条产品记录、15,718 条产品与网络关联。上表 CSV 排除了 CEX，并且没有网络记录的条目无法展开。独立 chains 接口中的 426 条链与产品表里的 514 个网络原名口径不同。不能把这些数字相加，也不能据此认定真实部署数。

## 4. 最值得先展示的案例

| 案例 | 听众能直接理解的问题 | 第一件可交付成果 |
|---|---|---|
| Aave × Lido | 抵押 wstETH 时，谁决定它值多少钱？ | 一个市场、一个区块的定价路径和证据卡 |
| Aave Core × Prime | 两个市场为什么会同时受到影响？ | 两个市场配置对照、历史时间线和清算汇总 |
| 1inch × Uniswap / Curve | 用户点了一次兑换，最后由谁提供流动性？ | 从成交交易还原实际路由，区分报价与执行 |
| Lido × Rocket Pool | 两种质押资产分别被哪些协议接受？ | 按抵押、交易、包装和持仓分列的矩阵 |
| USDC × USDT | 同一稳定币在哪些网络由谁发行或桥接？ | 发行方、网络、合约地址及桥接来源对照 |
| Aave × Morpho | 借贷市场和 Vault 是否共用价格组件？ | 按资产、市场、预言机地址对比，而非仅按品牌 |
| Ethena × Pendle × 借贷市场 | 一种抵押品背后有几层收益资产？ | 标出到期日和有效期的资产包装路径 |
| LayerZero × Stargate | 一笔跨链操作如何连接源链与目的链？ | 用同一消息标识对齐两侧事件与应用配置 |
| Jupiter × Raydium / Orca | Solana 的多跳交易如何分配给不同 DEX？ | 报价路线与实际执行指令对照，和 EVM 样例比较 |

### 重点案例 A · 2026 年 3 月 10 日 wstETH 事件

据 [Chaos Labs 在 Aave 治理论坛发布的复盘](https://governance.aave.com/t/post-mortem-exchange-rate-misallignment-on-wsteth-core-and-prime-instances/24269)，CAPO 价格适配器更新时，兑换率快照和时间戳未能对齐，Aave 采用的有效兑换率下降约 2.85%。Ethereum Core 和 Prime 合计发生约 10,938 wstETH 的清算，约合 2,660 万美元。复盘报告称协议没有产生坏账。另见[补偿提案](https://governance.aave.com/t/direct-to-aip-wsteth-capo-oracle-incident-user-reimbursement/24275)。

这里的美元金额表示清算规模，不能当作用户净损失。复盘指向 Aave 定价配置，不能把事件归因于 Lido 或外部行情服务。以上为公开报告数据，尚未独立重放。

建议先冻结事件前的区块，分别解析两个市场的资产、适配器、兑换率来源和参数。再核对更新交易、事件后报价与清算日志。最后比较**只用事件前配置能识别的潜在范围**与**事后实际发生清算的范围**。若结果和复盘有差异，列出计量单位、取价时点和统计范围。

### 重点案例 B · 一条关系什么时候结束

[Pendle 的 PT 说明](https://docs.pendle.finance/pendle-v2/ProtocolMechanics/YieldTokenization/PT)和 [Aave 的 PT-sUSDe 接入提案](https://governance.aave.com/t/arfc-onboard-pt-susde-aug14-expiry-to-aave-v3-core-market-and-aave-v4-ethereum/24924)提供了追踪资产期限的入口。逐项核验提案、治理执行、实际启用、到期与退出。另可用 [Balancer 与 Aave 的历史接入说明](https://governance.aave.com/t/bgd-statatoken-operational-update/14497)和[池状态页](https://balancer.fi/pools/ethereum/v3/0x85b2b559bc2d21104c4defdd6efca8a20343361d)展示曾经接入和当前可用之间的差别。

## 5. 已讨论的三批 30 个标杆对象

这是一套按研究问题组织的名单。第 6 节的跨生态方案从另一角度覆盖同一批对象，不能将两份名单直接相加。

| 批次 | 10 个对象 | 希望验证的关系 |
|---|---|---|
| 第一批 · Ethereum | Aave、Uniswap、Lido、Chainlink、Circle / USDC、Tether / USDT、Compound、Curve、1inch、Rocket Pool | 价格、抵押、发行、流动性和交易路由 |
| 第二批 · 复杂组合 | Morpho、Ethena、Pendle、Sky / MakerDAO、Spark、EigenLayer / EigenCloud、Ether.fi、Yearn、Convex、Fluid | 资产包装、资金配置、再质押、间接依赖和历史变更 |
| 第三批 · 跨链与 Solana | LayerZero、Stargate、Wormhole、Across、Pyth、Jupiter、Raydium、Orca、Kamino、Jito | 消息传递、跨链资产、程序间调用和跨生态比较 |

另有 20 个扩展候选，按问题选取即可。钱包与治理包括 Safe、MetaMask、Rabby。交易和衍生品包括 CoW Protocol、PancakeSwap、Aerodrome、SushiSwap、Hyperliquid、dYdX、GMX。跨链包括 Axelar、Hyperlane、deBridge。资产包括 WBTC、Ondo、Symbiotic。共享服务包括 The Graph、Alchemy、Celestia、Flashbots。

## 6. 全 Web3 候选索引

以下是选题入口，包含不同层级的网络、协议、软件实现、资产与历史案例。列在同一行表示值得共同考察，尚未证明彼此直接依赖。尤其要核查迁移、停用、版本切换和实际部署。完整批量候选见[网络与产品 CSV](web3-ecosystems-2026-12-06.csv)，该文件只覆盖本地 DefiLlama 快照，链下服务和非金融应用需另补。

### 6.1 优先关注的十个生态

| 生态 | 核心候选 | 最有辨识度的问题 |
|---|---|---|
| Ethereum | 第 5 节第一批 10 个 | 多个独立应用如何共享资产、价格源与流动性？ |
| Solana | Jupiter、Raydium、Orca、Kamino、Jito、Pyth、Marinade、Meteora、Pump.fun / PumpSwap、Sanctum | Program 调用、聚合器路由和质押资产接入 |
| Bitcoin / BTCFi | Bitcoin Core、Lightning、LND、Core Lightning、Eclair、LDK、BTCPay、Stacks、Rootstock、Babylon、Lombard、Solv、WBTC、tBTC、cbBTC | 区分客户端与支付网络、托管映射资产和跨链验证 |
| BNB Chain | PancakeSwap、Venus、Lista、Four.meme、Aster、THENA、Biswap、PinkSale、Binance Bridge、BSC Token Hub | 资产发行到交易和借贷，保留历史桥接关系 |
| TRON | USDT-TRC20、JustLend、SUN、SunSwap、SunPump、USDD、JustCryptos、JustStable、TronLink、BitTorrent Chain | 区分稳定币转账、支付服务和应用接入 |
| Hyperliquid | HyperCore、HyperEVM、Bridge、HLP、HyperLend、Kinetiq、HyperSwap、Unit、Hyperbeat、Felix | 交易系统、执行环境和外部资产如何互联？ |
| Base | Aerodrome、Morpho、Moonwell、cbBTC、cbETH、USDC、Uniswap、Aave、Virtuals、Farcaster 相关应用 | 钱包、支付入口与链上金融服务 |
| Arbitrum | GMX、Camelot、Aave、Uniswap、Pendle、Radiant、Gains、Morpho、Treasure、原生桥 | 衍生品、价格源、跨链与历史迁移 |
| Sui | Suilend、NAVI、Cetus、DeepBook、Aftermath、Scallop、Haedal、SpringSui、Bluefin、Walrus | 从 Move 包、共享对象和交易命令还原应用关系 |
| Cosmos / IBC | Cosmos Hub、IBC、Cosmos SDK、CometBFT、Osmosis、Injective、dYdX Chain、Celestia、Noble、Stride | 区分同用框架、实际跨链通道和资产流转 |

### 6.2 后续生态与代表项目

| 网络或生态组 | 重点候选 |
|---|---|
| OP Mainnet / Superchain | OP Stack、Velodrome、Synthetix、Exactly、跨链桥，以及 Base、Unichain、Ink、World Chain、Soneium、Fraxtal 等网络 |
| Polygon、Avalanche、Gnosis | QuickSwap、Polymarket、BENQI、LFJ、Avant、Safe、CoW Protocol、sDAI、Gnosis Pay |
| Starknet、ZKsync、Linea、Scroll | Ekubo、Vesu、Endur、AVNU、SyncSwap、Koi、Lynex、Ambient、各网络原生桥 |
| Mantle、Celo、Unichain | mETH、Merchant Moe、Agni、Mento、Valora、Uniswap V4、Euler |
| Aptos | Thala、PancakeSwap、Liquidswap、Aries、Echelon、Amnis、Hyperion、Decibel、Cellana、Aptos Names |
| NEAR、TON | NEAR Intents、RHEA、Meta Pool、LiNEAR、Rainbow Bridge、STON.fi、DeDust、Tonstakers、EVAA、Telegram Mini Apps |
| Polkadot、Cardano | Hydration、Moonbeam、Bifrost、Acala、Asset Hub、Minswap、Liqwid、SundaeSwap、Indigo、Djed |
| Stellar、XRP Ledger、Algorand、Hedera | Stellar DEX、Soroban、Blend、Aquarius、XRPL DEX / AMM、RLUSD、Folks Finance、Tinyman、SaucerSwap |
| Bitcoin 扩展及应用链 | Liquid、Citrea、Mezo、BOB、Merlin、sBTC、StackingDAO、Zest、Sovryn、Fedimint、Ordinals |
| Cosmos 周边 | Axelar、Neutron、Secret、Akash、THORChain、Kava、Keplr、Skip、Helix、Levana、Mars、Astroport |
| 其他独立网络 | ICP、Tezos、MultiversX、Cronos、Kaia、Conflux、Flow、Filecoin |
| 新网络观察池 | Monad、Berachain、Sonic、Sei、MegaETH、Plasma、Tempo、Arc、X Layer、Stable、Flare、Katana、Robinhood Chain、Pharos、Fuel、Movement |

### 6.3 跨网络共享服务和非 DeFi 应用

| 领域 | 候选项目或组件 | 需要补充的证据 |
|---|---|---|
| 跨链消息与资产 | LayerZero、Wormhole、CCIP、Axelar、Hyperlane、Across、Stargate、deBridge、CCTP、IBC、THORChain、Chainflip、LI.FI、Relay | 源链和目的链事件、消息编号、桥接资产身份 |
| 预言机 | Chainlink、Pyth、RedStone、Chronicle、API3、Band、Switchboard、Tellor、UMA、Stork、Uniswap TWAP | 市场配置、适配器和底层数据源 |
| 稳定币与支付 | USDT、USDC、PYUSD、RLUSD、DAI、USDS、GHO、crvUSD、LUSD、USDe、sUSDe、EURC | 发行主体、原生或桥接版本、包装和兑换规则 |
| 钱包、治理、账户 | Safe、Squads、MetaMask、Rabby、Phantom、Keplr、WalletConnect、Privy、Turnkey、ZeroDev | 金库归属、账户配置、前端集成和治理执行 |
| RPC、索引与交易基础设施 | Alchemy、Infura、QuickNode、Helius、The Graph、Goldsky、Blockscout、Flashbots、Jito | 公开部署配置和服务声明，链上通常无法识别实际 RPC 提供商 |
| 模块化与证明系统 | Celestia、EigenDA、Avail、OP Stack、Orbit、Polygon CDK、ZK Stack、RISC Zero、SP1、Noir、Halo2、gnark、arkworks | 构建版本、验证器、结算合约、数据发布记录 |
| AI 与 DePIN | Bittensor、Akash、Render、Helium、io.net、Hivemapper、Grass、Virtuals | 服务交付、算力或设备记录与链上结算的对应关系 |
| 存储 | Filecoin、IPFS、Arweave、Walrus、Storj、Sia、Pinata、Irys | 内容标识、存储承诺、网关和应用引用 |
| 身份与社交 | ENS、World ID、Farcaster、Lens、XMTP、EAS、Sign Protocol、zkLogin | 解析、证明、登录与应用接入证据 |
| NFT 与游戏 | OpenSea、Blur、Magic Eden、Tensor、Metaplex、Ronin、Axie、Immutable、Flow | 资产合约、市场成交、元数据存储、迁移历史 |
| 预测与衍生品 | Polymarket、Hyperliquid、dYdX、GMX、Drift、Lighter、Aster、Synthetix、UMA | 市场、结果判定、抵押品与结算关系 |
| RWA 与机构金融 | Ondo、BUIDL、Securitize、Centrifuge、Maple、OpenEden、Superstate、Canton、Provenance、Plume | 发行材料、链上凭证、托管与赎回路径 |
| 隐私与密码学应用 | Zcash、Monero、Aleo、Aztec、Mina、Railgun、Privacy Pools、Namada、Zama、Semaphore、zkEmail | 文档声明、代码实现、验证组件与实际可见的执行证据 |

### 6.4 如何选出首批 100 个研究对象

曾讨论的抽样配额如下。它用于检查研究覆盖是否偏向单一生态，并非行业排名。一个跨链协议保留一个主项目标识，分网络记录部署，重复名额留给同组其他候选。

| 分组 | 名额分配 | 小计 |
|---|---|---:|
| 主要生态 | Ethereum 10、Solana 10、Bitcoin 8、BNB Chain 6、TRON 4、Hyperliquid 4 | 42 |
| Ethereum 扩展 | Base 4、Arbitrum 4、OP / Superchain 3 | 11 |
| 其他网络 | Sui 5、Aptos 3、Cosmos 6、Avalanche 3、Polygon 3、TON 3 | 23 |
| 横向与专题 | 跨链 6、其他共享设施 5、ZK 与模块化 5、AI / DePIN / 存储 4、其他应用 4 | 24 |

长期可按 30 个深度案例、100 个跨生态对象、500 个头部项目、2,000–3,000 个主要应用、16,506 个候选实体逐层扩大。前一层包含在后一层中。现有 235 个正式项目和 773 个候选项目目录是选样输入，不代表已完成同等深度的应用研究。

## 7. 怎样定义一条可信的应用依赖

**统一方向**：业务依赖从使用方指向提供方。查询“谁使用它”时反向遍历。部署、发行、治理和调用分别建模。两个项目部署在同一条链上，只能证明共享网络，不能证明它们互相接入。

| 关系 | 示例或判定依据 |
|---|---|
| `deployed_on` | 具体部署 → 网络，附地址、区块和代码标识 |
| `integrates` | 应用 → 外部服务，记录接入功能，能细分时优先用具体关系 |
| `calls` | 调用方 → 被调用方，保留交易和执行路径 |
| `uses_oracle` | 市场或适配器 → 价格来源 |
| `accepts_collateral` | 市场 → 允许作为抵押品的具体资产 |
| `uses_liquidity` | 路由器或策略 → 实际使用的流动性池 |
| `wraps_asset` | 包装资产 → 底层资产，标明兑换机制和到期日 |
| `allocates_to` | Vault → 已分配资金的市场，区分可选与实际资金配置 |
| `uses_bridge` | 应用 → 具体桥接服务，分别记录两个网络 |
| `uses_verification` | 应用 → 验证组件，标明配置与生效区间 |

建议另设 `issued_by`、`governed_by` 表示发行和治理归属。对代理合约记录代理地址、实现地址和生效区间。市场、资产合约、池、程序和项目不能混作同一类型节点。

**每条关系至少记录**使用方、提供方、关系类型、业务功能、网络与地址、版本、证据链接、观测区块或交易、首次与最近观测时间、有效期、采集方式、复核状态。首次观测时间不一定等于上线时间。未知值保留为空。

**证据与关键性分开判断**。官方声明、已配置、已部署、已观测调用、持续活跃可以同时存在。是否关键还需判断功能范围、替代服务和备用路径。一次调用、持有某种代币或经过同一聚合器，都不足以独立判定关键业务依赖。

**统计防误读**。区分成功与失败交易、内部调用与直接调用、技术转发与独立业务、持仓与实际抵押。跨协议累计资产规模时避免重复计算包装资产。共同依赖可以提示潜在影响范围，无法单独给出预期损失或故障概率。

## 8. 如何用小样本检验价值

建议先输出四个可复核的视图，分别展示项目关系、单项资产路径、共享组件和事件时间线。先在现有 DuckDB / Parquet 与 Explorer 上验证，再决定是否引入额外数据库。

| 步骤 | 最小范围 | 完成后应能判断 |
|---|---|---|
| 1. 核验归属 | Ethereum 上的 Aave V3 Core、Prime、wstETH 和一个对照资产 | 能否从登记地址定位到特定区块生效的定价组件？ |
| 2. 回放事件 | 2026-03-10 事件前后各取状态，核对两市场清算日志 | 是否可以独立复核报告，解释数字差距？ |
| 3. 加入真实调用 | 选一笔 1inch 路由成交和一笔对照交易 | 能否区分报价、路由和实际成交池？ |
| 4. 扩展同类协议 | 加入 Compound、Morpho 或另一个价格来源 | 哪部分模型可复用，哪些配置需要专门解析？ |
| 5. 跨生态验证 | Jupiter 与一个 Solana DEX | 相同业务关系能否在不同执行模型中复现？ |

建议记录四项指标，先得到基线再确定目标值。

- **可回溯率**：有可复查原始证据的关系数除以展示关系总数。
- **关系准确率**：分类型抽样后人工确认的关系比例，同时报告未决数。
- **应用证据增量**：已核验的外部项目关系中，同期、同版本仓库依赖扫描没有发现的比例。仅比较两侧都能完成项目归并和版本对齐的样本。
- **覆盖与成本**：登记资产中完成价格路径解析的比例、地址归属未决数、每条链的扫描量、人工复核时间。

## 9. 资源与成本假设

[测算底稿](README.md)保留了数据口径与可替换公式。下表是不同采集深度的初步设想，尚未执行付费历史查询。人民币预算不含人力，耗时按一名主要开发者复用现有工程估算，不能视为报价或交付承诺。

| 范围 | 采集假设 | 粗略资源 |
|---|---|---|
| Aave 原型 | 1 条链、2 个市场、重点资产和一个事件 | 1–10 GB，额外查询预算 0–500 元，约 1–2 周 |
| ETH 首批 10 个 | 300–1,000 个组件，重点调用明细 | 结构化数据 1–10 GB，选定明细 10–50 GB，约 2–3 周 |
| 三批 30 个 | 5–10 个网络、3,000–10,000 个目标，保留选定调用 | 结构化数据 20–100 GB，明细 100–500 GB，约 2–4 个月，试算 500–2,000 元/月 |
| GitHub 深度扩充，可独立安排 | 现有 789 仓，结构化行为和 Git 历史 | 结构化约 50–150 GB。含镜像、临时文件、索引和备份预留 1–2 TB |

**成本对调用密度最敏感。** 假设 1 万个地址、每地址日均 1,000 次调用，精简明细按 150 B/条计算，一年约 547.5 GB。若只留每地址每日 200 B 聚合，一年约 0.73 GB。此例尚未测量真实频次，且按地址聚合无法还原完整调用路径。建议长期保存部署版本、日级指标和样例交易，按需回查原始执行记录。

先用 7 天和 30 天窗口实测扫描字节、调用集中度、压缩率、查询成本和历史状态可得性。链上优先批量读取索引数据，RPC 用于核验。GitHub 优先复用月度数据与本地 Git，只对关键变更补齐 PR 和审查详情。若每个项目人工核验仅需 15–30 分钟，500 个项目也要 125–250 小时，复杂部署另计。

## 10. 下次讨论的决策清单

- [ ] 第一版侧重公开演示，还是量化代码依赖漏掉了多少应用关系？
- [ ] 先回放 Aave 事件，还是并行制作 Ethereum / Solana 兑换路径对照？
- [ ] 统计单位选择协议品牌、市场、资产、部署还是调用？首页和研究表是否分别展示？
- [ ] 哪类证据可以进入正式图谱？推测关系如何与已核验关系区分？
- [ ] 第一轮选择哪些区块、时间窗口、对照样本和成本上限？
- [ ] 哪些 GitHub 关系直接复用 Frank 老师的结果，哪些由 Crypto-CBOM 补充？
- [ ] 哪些指标达到什么水平之后，再从案例扩展到 10、30 或 100 个对象？

### 资料入口

- 项目与仓库数据见 [Crypto-CBOM 中文说明](../../README.zh-CN.md)、[OpenShare 演示](https://open-share.cn/crypto-opendigger-demo.html)和 [OpenDigger PR 指标](https://open-digger.cn/en/docs/user-docs/metrics/change-requests)。
- 网络与生态发现参考 [DefiLlama](https://defillama.com/chains)、[L2BEAT](https://l2beat.com/scaling/activity)、[Cosmos 生态目录](https://legacy.cosmos.network/ecosystem/apps/)和 [Solana DePIN](https://solana.com/solutions/depin)。
- 首批案例可从 [Aave Address Book](https://github.com/bgd-labs/aave-address-book)、[Lido 合约](https://docs.lido.fi/deployed-contracts/)、[Chainlink Data Feeds](https://data.chain.link/)、[Morpho](https://docs.morpho.org/get-started/resources/apps/vault/) 和 [Uniswap](https://developers.uniswap.org/docs/protocols/overview) 开始核验。
- 执行证据参考 [Ethereum Traces](https://docs.dune.com/data-catalog/evm/ethereum/raw/traces)、[Solana Instruction Calls](https://docs.dune.com/data-catalog/solana/instruction-calls)、[Jupiter 路由](https://developers.jup.ag/docs/guides/how-to-build-a-custom-swap-with-metis) 和 [LayerZero 部署目录](https://docs.layerzero.network/v2/deployments/chains/ethereum)。
