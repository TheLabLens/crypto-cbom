# Ethereum 上的 Aave V3 Core：第一张生态关系图

2026-12-12 讨论稿。范围固定为 Ethereum mainnet、一个 Aave V3 Core 市场、wstETH 和原生 USDC 两个样本。第一张图回答三个问题：市场列入了谁的资产，给这两项资产配置了哪个价格源，研究者能从哪个社区仓库复查这些地址。社区先取「公开仓库归属」和「项目公开资料」两个可观察的含义。一个 GitHub 组织账号不自动代表治理主体，论坛提案也不自动代表治理执行。

## 1. 清点和增量

清点依据为本地 dist/crypto_cbom.sqlite、data/projects、789 仓 CSV 和 data/staging/universe/universe_projects.jsonl。正式登记、候选发现和需要下载的仓库分别计数。

| 对象 | 已有 | 第一批增量 |
|---|---|---|
| 正式项目 | aave-v3、ethereum、lido 可复用。Aave 已有 core、SDK 两仓，Lido 已有 5 仓。 | **0 个必需新增 Project**。以候选 circle 映射一个发行机构 Organization，USDC 作为资产地址，保留 usd-coin 为候选交叉引用。以后要研究 Circle 的其他产品时再讨论品牌层 Project。 |
| 外部社区 | candidate chainlink 和正式 ccip 均可检索 | 本轮不晋升 Chainlink 项目。查到底层 feed 和官方归属再增加 Chainlink Data Feeds；CCIP 属于另一业务。Lido 沿用正式 ID。 |
| 来源仓库 | aave-v3/pool 的 source_url 已指向地址簿，789 仓登记表不含这个仓库的新旧 slug；六源候选已收录新 slug | **1 个必需纳入 Atlas 的仓库**。aave-dao/aave-address-book，GitHub repository ID 490991821，旧 bgd-labs 链接重定向到同一仓。首轮下载一份固定 SHA 的地址簿文件或源码包即可。 |
| 可选仓库 | 六源候选有 aave-dao/aave-price-feeds、aave-dao/aave-v3-origin，均未列入 789 仓 CSV | 最多加 **2 个**。解释适配器逻辑才取 price-feeds（ID 743963960）；匹配线上实现版本才取 v3-origin（ID 783624304）。两者不能仅凭源码相似就连为生产部署。 |
| 合约地址 | Pool = aave-v3/pool；stETH = lido/steth | 首图计划共 8 个不同地址，**复用 2 个、新登记 6 个**：wstETH、USDC、AddressesProvider、AaveOracle、wstETH 价格源、USDC 价格源。对后续运行发生变化的地址按新区块另出版本。 |

这里“新增仓库”指从候选提升到 Atlas 取证清单。原 235 项目、591 条仓库关系和密码学报告的统计口径保持独立。两项资产是深度样本；完整储备数组作为一次配置观测保存。即使该块有 68 项储备，节点晋升也不要求增加 68 个项目或下载 68 个仓库。仓库身份按 GitHub 数字 ID 去重，固定提交用于重放，owner/login 保留抓取时点。[地址簿](https://github.com/aave-dao/aave-address-book) · [价格组件源码](https://github.com/aave-dao/aave-price-feeds) · [V3 Origin](https://github.com/aave-dao/aave-v3-origin)

## 2. 最小图模型

沿用 Project、Repository，把 onchain_targets 投影为 Deployment（主键为网络与规范化地址的组合）。给 Deployment 标 token、oracle、adapter、pool 等角色，保留与旧 target_id 的映射。对暂不知归属的价格源，Atlas 允许 project_id 为空。这样无需改动旧表的非空项目约束，也避免一个 token 在同一网络因兼具“资产”和“合约”被计两次。

**新增 3 种节点类型，首图 4 个实例**：Network 一个（eip155:1）；Market 一个（Aave V3 Ethereum Core）；Organization 两个（Circle 发行机构、aave-dao GitHub 组织账号，用 kind 区分）。ethereum 项目和 eip155:1 网络分别保留。资产跨链归并、DAO 法律主体以及人员身份可以在以后单独建模。

| 建议新增的关系类型 | 首批实例及其成立条件 |
|---|---|
| has_market（Project → Market） | aave-v3 → Ethereum Core，以官方市场地址簿界定。 |
| deployed_on（Deployment → Network） | 同块代码存在且网络 ID 一致时，为相应地址登记部署。市场的网络可由部署派生。 |
| has_component（Market → Deployment） | Pool、AddressesProvider、AaveOracle，附角色和配置依据。 |
| lists_asset（Market → token Deployment） | wstETH、USDC 两条。以同块 getReservesList 数组为证。 |
| uses_oracle（Market → 价格源 Deployment） | 每条边必须限定 asset_id，并记录经过的 AaveOracle、方法和区块；两种资产分别一条。 |
| wraps_asset（token → token） | wstETH → stETH，按 Lido 合约接口或部署文档核验。既有 stETH 目标已能连接 Lido。 |
| issued_by（token → Organization） | Ethereum 原生 USDC → Circle，以发行方公布的链和地址核验。 |
| owned_by_account（Repository → Organization） | 地址簿 → aave-dao，记录 GitHub 返回的 owner 和抓取日期。这是账号归属证据。 |

共 **8 种新关系语义**。原有 project_id → repo_id、target_id → project_id 的关系读旧库。地址簿作为市场关系的 evidence 引用，前端可由引用反查“哪个仓库记录了这个市场”，无需再写一条泛化的社区依赖。首次也无需建立 calls、governed_by、accepts_collateral、持续活跃或开发者贡献边。证据行至少含类型、URL/commit 或 chain/block hash、方法/文件定位、内容 SHA-256、观察时间与审核状态；前端只展示有证据的正式边。按层查询即可得到「Core → wstETH → stETH → Lido」与「Core → USDC → Circle」。[Aave 市场地址](https://aave.com/docs/reference/addresses) · [Lido 主网地址](https://docs.lido.fi/deployed-contracts/) · [Circle 主网地址](https://developers.circle.com/stablecoins/usdc-contract-addresses)

## 3. Mac 与 采集服务器 的交接

**Mac 负责定义和发布。** 在本仓维护 allowlist、解析代码、节点/边约束、固定样本和验收查询。给服务器的每一单写清代码 commit、地址簿 SHA、chain ID、目标区块、查询方法、输出目录和预计字节。收回 manifest、结构化小表、未决清单和两条可核验路径，复核后纳入 Atlas 版本。现有站点发布不依赖 SSH 或线上 RPC。

**服务器负责保存和重跑。** 建议分开存放代码和采集数据。100 GB 按十进制总预算理解，约 93.1 GiB，建议分给源码快照 10 GB、原始证据 35 GB、结构化结果 15 GB、运行日志与 manifest 5 GB、临时区 10 GB、余量 25 GB。额度是逻辑预算，尚未设置操作系统 quota。首单建议以 1 GB 为软上限；运行前重查 df 与项目 du。按 SHA/内容哈希重用文件，避免每次运行复制同一仓库。起步只用普通文件和一次性 Python 进程。一次运行一个 run_id，服务器保存输入、原始响应和日志，即使 Mac 断线也能从完成项继续。跨机传输使用精确文件列表和校验和；单盘数据另需独立副本才有恢复保障。

**可交给服务器 Codex 的第一单**（规划批准后使用；本轮没有派发）：

> 执行一次 Aave V3 Ethereum Core 生态样本采集。只用公开免费接口，先检查本项目目录、当前磁盘余量，记录开始时间、工具版本和运行 ID。读取 aave-dao/aave-address-book 固定提交 6aa961b07362da6dfe70fee4b6c9e6b0b066c499 下的 src/AaveV3Ethereum.sol，并保存 GitHub 仓库 ID、当时查询到的 owner 及文件 SHA-256。目标 chain ID 1、区块 26614302、预期哈希和地址见随单提供的 atlas-phase-one.zh-CN.md 第 5 节。查区块、Pool 储备、AddressesProvider 的 oracle、两项资产价格源及目标代码；先保存完整请求和原始成功/失败响应，再解码。历史状态不可用时标记该区块 incomplete，可另建 run_id 用最新 finalized 块演示，保留各自区块哈希与覆盖差异。用官方出处核对 Lido 和 Circle 身份，标注尚未完成的边。写入独立运行目录，生成 manifest、校验和、nodes/edges/evidence 小表和未决清单，返回相对路径、磁盘占用、请求数与成功/失败数。遇到付费要求、空间不足或持续限流即记录原因结束。只执行这一单，不修改现有数据库、系统服务或设置定时任务。

Mac 交接时要包含本讨论稿及上一份规划，确保服务器已检出包含两份文档的提交。后续实现了固定版本 CLI 后，工单改为引用该 CLI 与参数；首次探索由服务器 agent 产生的采集脚本也应随结果返回本机复核。

**验收**：同一运行内网络和区块哈希一致；地址簿与链上数组以规范化地址作集合差分并报告双侧缺项；每个已发布的样本边都有可检索的证据行；两种 token 和价格源可分别查询；地址簿旧名、新名只计一个仓库；第二次用同一原始输入可离线得到相同节点与边。报告需分别列出已有、候选、晋升和未决数量。[上轮实测区块与调用记录](atlas-phase-one.zh-CN.md)
