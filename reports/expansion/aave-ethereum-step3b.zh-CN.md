# Ethereum 主网 Aave V3 市场与 Core 资产生态关联

在 Ethereum 主网（eip155:1）终局块 **26,614,622**，固定地址簿的四个市场均通过 Provider → Pool → Provider 回读。区块哈希为 `0x8c848108795b71e4e7e5c5b008d2afc28505c6783e63c96e84bea808357d35af`，地址簿提交为 `6aa961b07362da6dfe70fee4b6c9e6b0b066c499`。每个市场核实了 AddressesProvider、Pool、PoolConfigurator、AaveOracle 和 ProtocolDataProvider。

| 市场 | 储备 | 组件 | 已定位实现的代理 |
|---|---:|---:|---:|
| Ethereum | 68 | 5 | 2 |
| EthereumLido | 9 | 5 | 2 |
| EthereumEtherFi | 4 | 5 | 2 |
| EthereumHorizon | 13 | 5 | 2 |

表 1 共 20 行。Pool 和 PoolConfigurator 的 EIP-1967 实现槽均指向有运行时代码的地址，共 6 个不同实现。组件列提供 Sourcify 验证合约名及匹配等级。来源仓库为地址登记仓库。非 Core 覆盖储备数组、每项 aToken 及一级价格源配置。市场候选核对表同时列出配置项与固定 Git 树中的 Ethereum 库，两类记录按独立 Provider/Pool 去重。

表 2 有 128 行，覆盖全部 68 个 Core 地址。25 项已核验资产方，其中本步晋升 22 项。54 项可追溯至已核验价格提供方，6 项有包装目标。43 项资产方未决，其中 38 项有候选，另 5 项缺少候选。即使有价格方或包装边，资产方未决时仍保留一行 unresolved。

新增资产方证据覆盖 Pendle 的 16 项本金代币、Lido 的 LDO 治理代币、Ethena 的 USDe 和 sUSDe、Liquity 的 LUSD、Coinbase 的 cbBTC，以及 Paxos 发行的 PYUSD。上游已核验的三项是 wstETH 经 stETH 关联 Lido，以及 USDC、EURC 关联 Circle。每个角色和相应官方资料可在表 2 及逐边证据明细中查到。

表 2 的 listing_run 对应本次市场登记，registration 阶段符号仅作显示。上游深度路径标明原观测区块 26,614,590；价格路径要求本次一级源与原观测相同。通过 listing_edge 和 path_edge_ids 在证据明细中按 run_id 查找每一跳；价格路径首跳属于本次，后续深度观测属于原运行。结果说明指定块的配置，交易活动、历史调用和资金流需另行取证。

| 对象 | 已有复用 | 候选发现（待核） | 新增已核验晋升 | 未决 |
|---|---:|---:|---:|---:|
| 项目/组织 | 4 | 31 | 5 | 43 |
| 仓库 | 1 | 8 | 1 | 8 |
| 部署 | 204 | 0 | 72 | 0 |
| 关系边 | 215 | 38 | 151 | 43 |

复用与新增以两个上游运行的已发布事实为基线。项目/组织按节点计，候选按不同名称计，未知身份无法去重，未决按资产归属槽位计。仓库复用指沿用一个已登记的 GitHub 数字 ID，晋升指本次有证据进入正式市场来源图的一个仓库，候选按仍待核资产附带的 GitHub 数字 ID 去重，仓库未决为这些候选与生产部署尚缺版本匹配的数量。部署限本次已发布边涉及的规范地址。关系按主语、关系、宾语、资产及有语义的角色和市场去重，候选及未决按资产方关系槽位计；含候选的未决数与候选数有重叠。

## QA 与缺口

外键违规 0，规范地址重复 0，悬空证据 0。三阶段 1008 条正式边全部可由证据 ID 回溯至校验通过的文件。逐市场回对 4 个 Pool、94 个 aToken 和每项资产的 Oracle 配置。三个运行各自通过 chainId、finalized 头、哈希及状态请求检查。本次归档 326 项成功状态观测。在独立 SQLite 中从空库重放三个运行，五张核心表与全部附属表行数、规范化行 SHA-256 与主库一致。

待核资产逐项记录候选、角色、地址及缺少的证据。优先补发行方的带网络地址清单、未查明的包装器和上游定制适配器的验证源码，再按新区块取证。市场组件与实现代码可按证据回查，正式仓库边的角色为地址簿。

导出目录 `warehouse/exports/aave-step3b-ecdff090974c`，运行清单及 QA 位于 `warehouse/runs/aave-step3b-ecdff090974c`。两张核心表分别为 `markets_deployments.csv`、`markets_assets.csv`，对应同名 SQL；`markets_proofs.csv` 提供逐边证据定位。
