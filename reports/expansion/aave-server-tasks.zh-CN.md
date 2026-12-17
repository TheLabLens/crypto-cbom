# Aave Ethereum 服务器工单

第一步由 Mac 完成。以下三段均在 采集服务器 的 Codex 中顺序执行，每次开新会话也可以直接引用本文件对应章节。以本文件范围为准。先完整盘点 Ethereum 的 Aave V3 市场候选，深度覆盖 Ethereum Core。其余市场在第三步补齐部署关系。每阶段结束时保存进度，下一段读取上一段输出。

## 共用约定

从仓库根目录执行，分支 codex/aave-ethereum。先读 schema/atlas.sql、data/projects/aave-v3.yaml、reports/expansion/atlas-phase-one.zh-CN.md 第 5 节。输入还包括 data/projects、data/catalog、reports/expansion 下的 CSV；本地忽略的 staging 和 dist 数据库未同步。新增采集与校验代码放 pipelines/atlas/，说明放 reports/expansion/。数据库 warehouse/atlas.sqlite，每次连接开启 PRAGMA foreign_keys=ON。原始证据进 warehouse/raw/，固定提交的源码快照进 warehouse/repos/，运行清单、错误、游标与报告进 warehouse/runs/<run_id>/，导出进 warehouse/exports/<run_id>/。每步在 warehouse/runs/ 下写 step2.json、step3a.json 或 step3b.json 作为阶段索引，引用输入 run_id、代码版本和产物相对路径。

总存储软上限 100 GB，先检查 df 和 du。只用免费公开接口，限速、缓存、有限重试，不启动常驻任务。仅取所需仓库的固定提交文件或浅快照。每步交付可复跑脚本、离线解析命令、运行日志、证据清单、缺项与 QA 结果。按网络和规范化地址去重，项目复用 project_id，仓库用 GitHub 数字 ID 对齐 repo_id。按相同输入幂等写入，禁止跨区块拼接。正式结果只从 published_edges 导出，未决候选另表输出。每次执行结束报告磁盘占用、运行目录和下一步输入。

## 第二步 · 全量登记和项目初筛

在服务器按共用约定直接编写并运行一次采集。固定 aave-dao/aave-address-book 的提交并枚举 Ethereum mainnet 上的 V3 市场候选，记录每个市场的来源文件、标识及状态。对 Core 取最新 finalized 区块并核对 chainId=1、区块哈希。先保存原始响应，再查 AddressesProvider、Pool、Configurator、Oracle、DataProvider 和储备清单，校验代码存在及地址簿与链上集合双向差分。对全部储备逐项记录 underlying、symbol、decimals、可获得的储备代币地址、一级价格源和证据。68 是历史参考数。对每个资产列出候选项目、关系角色、官方地址出处、关联仓库及未决原因。按官方来源区分发行、包装、协议份额和治理代币，禁止只靠符号认定项目。先取地址簿，其他仓库先登记 URL、ID、归属及用途，按需取小文件。发布市场清单、Core 组件表、全量资产与项目映射表、差分和覆盖率。失败项保留并可断点重跑。

## 第三步 1 · 从合约追查实际关联

在服务器读取共用约定和 warehouse/runs/step2.json，先做 wstETH 和 USDC。沿同块 Oracle 配置解析价格适配器、底层 feed、包装或发行关系、代理与实现。按需取 aave-dao/aave-price-feeds、aave-dao/aave-v3-origin、Lido 等匹配版本文件，用链上代码与验证元数据检查匹配程度。分别证明 Lido、Circle 及实际价格提供方的角色。每条边保存调用参数、结果定位、区块哈希、源码路径和证据等级。把可复用的识别规则应用到其他储备。若原区块已不可读则离线使用已有响应，新增观测另开快照。输出两条证据路径、全量资产新增归属、未知适配器和证据缺口。配置和静态源码只能证明相应层次的关联。

## 第三步 2 · 补齐部署并回答研究问题

在服务器按共用约定读取 step2.json 和 step3a.json。逐项核对 Ethereum V3 市场候选，按市场确认网络、主要组件、代理实现、项目归属、仓库和来源。对 Core 每个登记资产给出项目及其具体角色，未能判断的逐项列原因。其余市场至少核实核心部署并标注资产覆盖范围。检查外键、重复地址、悬空证据、跨市场错误归并、区块一致性及离线重跑一致性。输出可复跑 SQL、CSV 和中文报告。第一张表回答 Ethereum 上 Aave V3 有哪些市场、每个市场有哪些合约、部署在哪条链；第二张表回答 Core 登记了什么资产、各自关联哪些项目、通过什么关系、证据在哪里。统计新增项目、仓库、部署、关系及未决数量，区分候选与已核验。保存 step3b.json。
