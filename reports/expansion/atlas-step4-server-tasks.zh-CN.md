# Crypto-CBOM · Web3 Application Dependency Atlas 第四步服务器工单

2026-12-13 · 供 server_local 的 Codex 分会话审阅和执行

## 使用方式

本文件是任务说明。收到“阅读、检查、评审”时只读核对，报告可执行性、缺失输入、口径冲突与建议，不启动采集或写入。收到“执行 Step 4A / 4B / 4C”时，按共用约定和指定章节编写、运行、验证并交付该阶段，完成后停止。三个阶段都在服务器执行，按 4A → 4B → 4C 顺序交接。

可直接复制给服务器 Agent 的审阅提示词：

> 请只读审阅 reports/expansion/atlas-step4-server-tasks.zh-CN.md，检查三个阶段的输入、数据库结构、证据要求、执行成本和交接是否可行。对照服务器实际文件和运行索引，列出可直接复用的部分、需修订之处及真正的阻塞项。不要修改文件或开始执行。

## 共用约定

- 服务器项目根目录为 `/home/justin/workspace/crypto_Cbom`，分支 `codex/aave-ethereum`。Mac 协作分支为 `codex/aave-atlas`。先核对 pwd、分支、HEAD、git status、df 和 warehouse 占用。服务器已有未跟踪采集代码及报告，保留现场，禁止切换或重置分支、覆盖既有成果、自动提交、推送或发布。
- 先读同目录的 [交接记录](atlas-handoff-16baf62.zh-CN.md)、[标杆清单](atlas-cohort-16baf62.csv)、[四市场报告](aave-ethereum-step3b.zh-CN.md)、[首切片模型](aave-ethereum-first-slice.zh-CN.md) 和 [上一轮工单](aave-server-tasks.zh-CN.md)，对照 `schema/atlas.sql`、`schema/schema.sql`、`pipelines/atlas/schema_ext.sql` 及本阶段用到的脚本。注意交接记录中提及的 `pipelines/atlas/README.md`、`web/src/pages/ProjectStars.tsx`、`web/src/pages/aave.json` 及 `web/public/data/` 仅在 Mac 分支 `16baf62`（文档提交 `952e061`），不在服务器基线 `b1556da` 上，不视为缺失阻塞。必须记录实际代码和输入文件 SHA-256，不能只记 Git HEAD。
- 从仓库根目录读取 `warehouse/runs/step2.json`、`step3a.json`、`step3b.json`，按 `artifacts` 相对路径找到 CSV、数据库、运行清单和原始缓存证据。检查 `complete`、上游 `run_id`、`eip155:1`、区块号和哈希。三次历史观测分别为 `26614526`、`26614590`、`26614622`。独立保存各跳的 `run_id`、`edge_id` 和证据，避免把不同块的事实写成同块结论。新链上观测另开运行，无法回查历史块状态时保留缺口。
- 只用免费公开来源，限速、缓存、有限重试、断点续跑。沿用 `warehouse` 总量 100 GB 软上限（单步软上限 2 GB），仅按需获取固定提交目标文件或 `--depth 1 --filter=blob:none --no-recurse-submodules` 浅快照，不跑全生态扫描、不启动常驻任务、不记录凭证。**现有 `data/projects/`、`data/scans/`、`warehouse/atlas.sqlite` 和上游运行目录严格只读**。新增脚本和 SQL 放 `pipelines/atlas/`，中文报告放 `reports/expansion/`。本轮不改前端、不写正式 CBOM 登记、不开展抗量子评级。
- **GitHub 匿名限流与本地缓存优先约定**：服务器当前未配置 GitHub Token（`api.github.com` 匿名配额仅 60 次/小时/IP），且 `data/scans/repository_evidence.jsonl`（587 行，缺 `b1556da` 新增的 4 个 `four-meme` 仓）未保存数字 `github_id`。各步必须：① 优先复用 `warehouse/raw/aave-step2-20261212T135827Z-1faf9a/*repo*.json`（已有 17 份含 `github_id` 的仓库响应）、`warehouse/raw/aave-step3a-*`（已有 194 份 Sourcify v2 响应）和 `warehouse/raw/aave-step3b-*`（含 Pendle 全市场目录等）；② 新增 `/repos/<owner>/<repo>` 请求只针对本阶段必需仓库，响应原样落盘到 `warehouse/raw/<run_id>/` 供下游复用；③ 拉取固定 commit 清单或源码文件优先走 `raw.githubusercontent.com` 或浅克隆（不消耗 REST API 配额）；④ 若遇 `403`/`429` 限流，按 `X-RateLimit-Reset` 退避或如实写入缺口清单（标 `rate_limited`），严禁静默丢行或编造 ID。
- **运行目录隔离与分阶段 SQLite 约定**：原始材料进 `warehouse/raw/<run_id>/`，固定源码进 `warehouse/repos/`，清单、日志、失败项、游标和 QA 放 `warehouse/runs/<run_id>/`，导出放 `warehouse/exports/<run_id>/`。每次连接 SQLite 必须开启 `PRAGMA foreign_keys = ON;`：
  - **4A 与 4C** 属于跨生态/离链代码审计，不受 `schema/atlas.sql` 中 `runs.block_number NOT NULL` 单区块约束限制，分别在 `pipelines/atlas/schema_step4a.sql`、`schema_step4c.sql` 定义运行内独立 SQLite（`warehouse/runs/<run_id>/step4a.sqlite`、`step4c.sqlite`）。
  - **4B** 先将只读 `warehouse/atlas.sqlite` 复制为 `warehouse/runs/<run_id>/atlas.sqlite`（保留历史 `runs`、`nodes`、`published_edges` 以满足外键约束，严禁回写原库），再通过 `pipelines/atlas/schema_step4b.sql` 追加本步审阅与证据表；若 4B 未发起新区块 RPC 链上采集，不伪造新区块 `runs` 行，历史链上事实继续引用原 `run_id`，离链核验事实与候选分表存储。
- 每步在 `warehouse/runs/` 下写 `step4a.json`、`step4b.json` 或 `step4c.json`。索引包含 `status`、`run_id`、`upstream_run_ids`、代码和输入文件 SHA-256、适用的网络与区块（离链阶段填 `null` 并列明上游观测块）、`artifacts` 相对路径、校验摘要和缺口。先写运行内清单，通过 QA 后再原子更新成功索引，失败保留 `incomplete` 清单及续跑命令，不覆盖已有成功索引。下游核对上游身份、哈希和状态。研究上仍未决的条目可明确标记后交接，不能静默漏行。
- 交付可复跑命令、离线重放命令、SQL 或等价查询、CSV 字段说明和中文报告。检查唯一键、外键、悬空证据、分母、候选混入、重复计数及相同输入重放一致性。结束时报告新增、复用、未决、失败、磁盘增量、运行目录和下一步输入。以下数字是对账基线，差异要解释，禁止凑数。

## Step 4A · 项目身份与核心仓库映射

> 请在 server_local 阅读 reports/expansion/atlas-step4-server-tasks.zh-CN.md，遵循共用约定，只执行 Step 4A。完成应用节点和标杆对象的仓库核验，交付可供 4B、4C 直接读取的映射与证据，再停止。

1. **重建主图 9 个对象并规范身份层级**：联合 Step 3B 的 `markets_deployments.csv`（取市场所属 `project = aave-v3`）与 `markets_assets.csv`（**限定 `channel IN ('asset','price')` 且 `status = 'verified'`**，排除 `channel = 'wrapper'` 行中填入 `party` 列的 5 个底层 token `deployment` 节点），结合 `markets_proofs.csv` 和 `published_edges` 重建 Core 主图的 9 个对象：Aave、Lido、Circle、Chainlink Data Feeds、Pendle、Ethena、Coinbase、Paxos、Liquity。严格区分组织（`organization`）、协议/项目（`project`）、产品或业务服务（`product_service`）与协议版本。先核实 Aave、Lido，再处理 Circle 和 Chainlink 两类角色，随后核查其余五个对象。每个对象都要有结果，包括无公开匹配的记录。
2. **统一 `atlas_object_id` 命名空间并兼容历史 `node_id`**：对照标杆 CSV、`data/projects/*.yaml`、`data/catalog/project_catalog.jsonl`、`data/scans/repository_evidence.jsonl`、`data/scans/repo_relations.jsonl`、Step 2 `repositories.csv`（及 `warehouse/raw/aave-step2-*/*repo*.json` 的 17 份缓存）和本地 789 仓清单（`reports/expansion/repositories-2026-12-12.csv`）。
   - 为每个对象分配全局唯一且稳定的 `atlas_object_id`（建议规范前缀如 `proj:<slug>`、`org:<slug>`、`svc:<slug>`，已有正式项目同时填 `formal_project_id`，命中候选目录同时填 `canonical_id`），**并专设 `legacy_step3_node_id` 列精确映射 `warehouse/atlas.sqlite` 既有节点 ID**（`aave-v3`、`lido`、`organization:circle`、`organization:coinbase`、`organization:paxos`、`chainlink`、`pendle`、`ethena`、`liquity`）。
   - **消解 `chainlink` 裸 ID 冲突**：既有库中 `node_id = 'chainlink'` 的标签实为 `Chainlink Data Feeds`；4A 须将 Chainlink 协议/发行主体（供 4B 承接 `LINK` 代币）、`Chainlink Data Feeds` 喂价服务（绑定 `legacy_step3_node_id = 'chainlink'`）与正式库已登记的 `ccip`（跨链服务）拆分为独立或父子关联的 `atlas_object_id`，避免用品牌名强行合并。
   - 按产品、角色、官方来源和 GitHub 数字 ID（`github_id`）核实仓库身份，保留迁移前后的 slug、别名、fork 和共仓关系（注意 `offchainlabs/nitro`、`ethereum-optimism/optimism` 等跨项目共仓情况）。为控制匿名 GitHub API 请求量，仅对 9 个主图对象候选仓、未缓存的标杆仓及关键消歧仓请求 `/repos/<slug>`，其余未查数字 ID 的记录用 `repo_key = slug:<lower_owner_repo>` 并在缺口表标明原因。仓库归属与链上部署源码匹配分别判定。
3. **标杆与主图仓库交叉复算**：复算 30 个标杆中已匹配的 14 个对象、16 个正式 `project_id` 和 35 个去重仓库。单列其余 16 个标杆对象的候选目录线索（`canonical_id` / `known_repos`）和待核原因（特别注意排除 `fluidkey` 对 `Fluid` 的误匹配）。核对主图 7 仓与 Step 2 的 12 仓交集（2 仓）及并集（17 个 slug）。区分地址簿、核心合约、价格适配器、SDK、前端、治理和工具角色。专项核查 `aave-dao` 三个仓库（`aave-address-book`、`aave-price-feeds`、`aave-v3-origin`）、Data Feeds 与 CCIP、Wormhole 与 `portal` 名下 3 仓、`1inch` 钱包（`wallet-core`）与聚合路由合约仓缺口，以及 `stargate` 登记页（`stargate.vechain.org` vs `docs.stargate.finance`）的域名冲突。
4. **结构化交付与跨阶段锁定 Schema**：输出 `project_map.csv`、`repo_map.csv`、`cohort_audit.csv`、`repo_evidence.csv`、`repo_gaps.csv`（写入 `warehouse/exports/<run_id>/`，同时落入 `step4a.sqlite`）。项目与仓库允许多对多。为确保 4B、4C 无缝连接，必须固定以下核心字段：
   - `project_map.csv` 至少含：`atlas_object_id,object_kind,display_name,parent_object_id,formal_project_id,canonical_id,legacy_step3_node_id,cohort_name,in_main_graph_9,role_summary,official_url,verification_status,evidence_ids,gap_reason`。
   - `repo_map.csv` 至少含：`atlas_object_id,repo_key,github_id,repo_slug,previous_slugs,repo_url,cbom_repo_id,in_789_csv,in_main_7,in_cohort_35,in_step2_12,repo_role,related_deployments,pinned_commit,verification_status,deploy_match_grade,scan_action,scan_action_reason,evidence_ids`。
   - 其中 `deploy_match_grade` 枚举固定为 `exact_bytecode` / `verified_source_match` / `official_registry_only` / `repo_level_only` / `unverified`；给 4C 的 `scan_action` 枚举固定为：`reuse_existing_scan`（已在 `data/scans/` 35 仓或 591 仓内）、`targeted_rescan`（仅限不在 `data/scans/` 内的主图 9 对象核心合约/喂价/适配器代表仓，供 4C 做轻量定点扫描）、`defer`（前端/周边工具/超大型非合约节点仓或身份待核仓，说明暂缓原因）。
5. **验收与交付**：分别统计主图 9 个对象、30 个标杆、去重仓库和项目-仓库关系对，说明集合重叠。抽查 Circle 和 Chainlink 各一条从应用节点到仓库的完整证据路径或明确断点。交付 `reports/expansion/atlas-step4a.zh-CN.md` 与 `warehouse/runs/step4a.json`。

## Step 4B · Aave Core 43 项未决资产归属

> 请在 server_local 阅读 reports/expansion/atlas-step4-server-tasks.zh-CN.md，遵循共用约定，读取并校验 step4a.json，只执行 Step 4B。逐项核验原 43 项未决资产，补齐已缓存的底层包装/期限元数据，保留历史基线，交付完整对账表和证据，再停止。

1. **全量接入本地既有证据与缓存（禁止重复盲采）**：按 `eip155:1` 和全小写规范化 `underlying` 地址连接以下全部本地输入：
   - Step 2：`assets.csv`、`screening.csv`（复用 `registry_label`、`canonical_id`、`matched_targets`、`ecosystem_leads`）、`repositories.csv`；
   - Step 3A：`asset_attributions.csv`、`edge_proofs.csv`、`unknown_adapters.csv` 及 **`warehouse/raw/aave-step3a-b47473e41198/src-*.json`**（优先离线解析其中已缓存的全部 43 个未决资产 Sourcify v2 验证响应、17 项已定位的代理实现合约及 4 条已验证 `wraps_asset` 链上边：`syrupUSDT → USDT`、`sDAI → DAI`、`eUSDe → USDe`、`tETH → 0x1b62...`）；
   - Step 3B：`unresolved.csv`、`candidates.csv`、`markets_assets.csv`、`markets_proofs.csv`、`party_sources.json` 与 `gaps.json`（参考已记录的失效端点，不重复请求已知 404 URL）；
   - Step 4A：`project_map.csv` 与 `repo_map.csv`。
   固定原 Core 68 个地址，先精确复核历史基线：25 已核验、43 未决（38 有候选、31 个去重候选名、5 项缺候选），价格方已核验 54 项。严格区分资产方与价格方，绝不能从价格源推定资产发行方。
2. **分优先级核验 43 项未决资产**：先核验 Step 2 登记时未冻结（`isFrozen = 0`）的 16 项：`WBTC`、`syrupUSDT`、`GHO`、`LINK`、`XAUt`、`DAI`、`cirBTC`、`AAVE`、`RLUSD`、`cbETH`、`WETH`、`USDtb`、`weETH`、`USDT`、`USDS`、`USDG`。随后核查其余 27 项。交叉标注已有正式 `project_id` 线索的 9 项（`1INCH`、`WBTC`、`syrupUSDT`、`GHO`、`AAVE`、`rsETH`、`rETH`、`STG`、`RPL`）和无候选的 5 项（`eBTC`、`mUSD`、`BTC.b`、`FBTC`、`tETH`）。分组有重叠，统计时不重复计数。冻结标记明确标注仅属于 Step 2 观测区块 `26614526`。
3. **多源交叉取证与既有 25 项元数据补强**：
   - 从本地已缓存 Sourcify 验证源码/代理实现、已登记 CBOM `onchain_targets`、官方分网络地址清单、固定版本部署记录、治理执行记录和链上只读配置取证。逐项说明主体（`atlas_object_id`）、角色、链、地址、证据适用时间/区块和冲突。
   - 严格区分角色枚举：原生发行（`issuer`）、治理代币（`governance`）、包装资产（`wrapper`）、底层资产（`underlying_asset`）、协议份额/收益凭证（`protocol_share`，如 LST/LRT/ERC-4626/PT）及协议自身资产（`native_protocol_asset`，如 Aave 生态内的 `AAVE`/`GHO`）。同一资产允许多角色（如包装方 + 底层发行方、协议自身治理 + 质押模块）与未知主体。仅有符号、同品牌、仓库名或市场共现而无主网地址级官方/链上闭环证据时，保留 `candidate` 或 `unresolved`，现时网页资料不能自动外推证明历史身份（须注明抓取时间与适用边界）。
   - **顺带兑现 Pendle 16 项 PT 元数据（零额外网络请求）**：直接离线解析已缓存的 `warehouse/raw/aave-step3b-ecdff090974c/pendle-markets-4504b9f169.json`，将原已核验 25 项中 Pendle 16 项本金代币的 `expiry`、`underlyingAsset`、`sy`、`yt` 及底层协议线索补入 `core_coverage_68.csv` 与 `asset_roles.csv`（此项作为已核验条目的属性补强，不改变历史 25/43 基线分母）。
4. **输出规范与向 4C 的同构增量交接**：将 `warehouse/atlas.sqlite` 复制到 `warehouse/runs/<run_id>/atlas.sqlite` 并加载 `schema_step4b.sql` 建表校验后，导出至 `warehouse/exports/<run_id>/`：
   - `asset_review_43.csv`（43 项一地址一行：原状态、新状态 `verified`/`candidate`/`unresolved`、核验主体 `atlas_object_id`、主要角色、是否原未冻结 16 项、已查来源、剩余缺口）；
   - `core_coverage_68.csv`（68 项一地址一行：整合原 25 项 + 新晋升项 + 仍未决项、资产方状态、价格方状态、包装底层地址、Pendle `expiry`、历史基线四格分类 vs 本步更新后四格分类）；
   - `asset_roles.csv`（资产 × 角色 × 关联主体/底层地址明细，支持一资产多角色）；
   - `asset_proofs.csv`（每条新核验或修订关系逐跳回溯至 `raw_path`、`sha256`、`locator`、`observed_at`/`block_number` 和 `evidence_grade`）；
   - `asset_unresolved.csv`（本步结束后仍未达 `verified` 的资产清单、已排查来源与下一步所需精确证据）；
   - `project_repo_delta.csv`（保留 4A 原表不修改，仅输出 4B 新增或补充关联的对象与仓库增量；**必须严格复用 4A `project_map.csv` 与 `repo_map.csv` 的核心列名、`atlas_object_id` 命名规则、`deploy_match_grade` 与 `scan_action` 枚举**。凡已在 `data/scans/` 591 仓内的标 `reuse_existing_scan`，其余 4B 新增非主图样板仓库默认标 `defer` 并注明留待正式晋升后补扫，防止 4C 范围膨胀）。
   - 其他三个市场（`EthereumLido`、`EthereumEtherFi`、`EthereumHorizon`）不自动继承 Core 结论。
5. **验收与对账**：严格对账 ① 原 43 项中本次晋升 `verified` 与仍未决（含 `candidate` / 无候选）之和 = 43；② 原 25 项的任何属性补强或修订说明；③ 68 项资产方 × 价格方四格统计的**历史基线（双侧 23、仅资产方 2、仅价格方 31、双侧待核 12）vs 本步更新后四格统计**；④ 未冻结 16 项的逐项核验结果统计。交付 `reports/expansion/atlas-step4b.zh-CN.md` 与 `warehouse/runs/step4b.json`。

## Step 4C · 仓库、代码依赖、密码库与原语追溯

> 请在 server_local 阅读 reports/expansion/atlas-step4-server-tasks.zh-CN.md，遵循共用约定，校验 step4a.json 和 step4b.json，只执行 Step 4C。以 35 仓为固定比较组，叠加主图及定点补扫的核心代表仓库，完成逐仓密码学依赖分析和跨层路径验证，交付后停止。

1. **仓库分组去重与只读补扫边界**：读取 4A `project_map.csv`、`repo_map.csv` 以及 4B `project_repo_delta.csv`、`core_coverage_68.csv`、`asset_roles.csv`。保留**主图原 7 仓**、**标杆原 35 仓**、**4A/4B 新增关联仓库**三个布尔分组标签（同一仓库可同时属于多组），按规范仓库身份（`repo_key`：`github:<github_id>` 或 `slug:<lower_owner_repo>`）与 `commit_sha` 去重，始终分开报告**固定比较组（原 35 仓 / 原 7 仓）**与**扩展组**。
   - **底表复用**：服务器无 Mac 站点分片，直接读取 `data/scans/` 下的 `manifests.jsonl`、`dep_chain_edges.jsonl`、`code_findings.jsonl`、`reach_findings.jsonl`、`onchain_findings.jsonl`、`scope.json` 以及 `data/libs/*.yaml`、`data/algorithms.yaml`（可在内存或 `step4c.sqlite` 中参考 `pipelines/validate.py` 的校验装载逻辑，但**严禁掉入下述 `scope` 派生陷阱**）。凡 4A/4B 关联到的正式库既有仓库（如 `wbtc`、`rocket-pool`、`kelp`、`maple`、`1inch`、`stargate`、`ccip`、`portal` 等已在 `data/scans/` 内的仓库）直接复用既有扫描记录，归入扩展组统计，不得混入原 35 仓固定分母。
   - **只读隔离定点补扫（严禁调用 `cbom scan` CLI 或 `pipelines/scan_deps.py` 改写 `data/`）**：因现有 CLI 强依赖 `data/projects/*.yaml` 且会覆写 `data/scans/*.jsonl`，对 4A/4B 标为 `targeted_rescan` 的不在 `data/scans/` 内的主图核心代表仓（限 `aave-dao` 3 仓及 Circle、Chainlink Data Feeds、Pendle、Ethena 已核验核心合约/适配器代表仓，总数控制在约 5–10 仓内），在 `pipelines/atlas/` 下编写只读包装器，直接调用 `pipelines/dependency_manifests.py`、`cbom/scope.py`、`cbom/t0.py`、`cbom/t2.py`、`cbom/entry_reach.py` 的纯解析函数，按固定 `commit_sha` 将清单或浅快照存入 `warehouse/repos/`，解析结果只写 `warehouse/runs/<run_id>/` 与 `warehouse/exports/<run_id>/`。对超大型单体仓（如 `smartcontractkit/chainlink`）优先按固定 commit 拉取 manifest 文件与目标合约目录，不做全历史整仓拉取；标为 `defer` 的其余新增仓只登记 `repo_scan_status.csv` 与 `scan_gaps.csv`。
2. **细粒度字段与防误判作用域重算（关键口径修正）**：每个仓库记录 `commit_sha`、`manifest_path`、`package_purl`、`version`、`dep_type`（`direct` / `transitive` / `submodule` / `vendored` / `unresolved`）、可用依赖链（来自 `dep_chain_edges.jsonl`）、**原始 `is_dev_dep`（`0` / `1` / `null`）**、路径分类（`cbom.scope.classify(manifest_path, False)`）、综合作用域分类、源码命中位置（`code_findings`）、入口可达性（`reach_findings`）、原语映射来源（`lib_algorithm_map` vs `code_findings` vs `onchain_findings` vs `project_algo_claims`）及置信度。
   - **严禁直接把 `pipelines/validate.py` 派生的 `repo_lib_deps.scope == 'production'` 当作“明确非开发”**：现有管线执行 `bool(row.get("is_dev_dep"))` 时把 `is_dev_dep = null`（如 `yarn.lock` 未解析开发标记的 1,780 条记录）静默归入了 `production`。4C 必须按原始 `manifests.jsonl` 严格拆分为四类单行作用域：① `confirmed_non_dev`（路径非测试/文档/构建 且 `is_dev_dep = 0`）；② `dev_only`（`is_dev_dep = 1` 或路径命中 `test`/`docs`/`build`）；③ `unknown_dev_flag`（路径非测试/文档/构建 但 `is_dev_dep IS NULL`）；并在按仓库/项目聚合 PURL 时单列 ④ `mixed`（同一 PURL 在不同清单或子目录同时出现上述多种状态）。
   - 严格区分五个证明层级：① 密码库具备某原语能力（`lib_algorithm_map`）；② 仓库源码静态引用/AST 命中（`code_findings` T0/T2/T3）；③ 入口静态可达（`reach_findings`）；④ 链上部署字节码/验证源码匹配（`deploy_match_grade` / `onchain_findings`）；⑤ 实际交易执行观测（本轮不外推）。无 manifest 或无库命中时，必须单独核查 `code_findings`、Solidity/EVM 原生预编译或操作码（如 `keccak256`、`ecrecover`）及已有 `onchain_findings`。
3. **固定组历史基线对账**：对照并复算 35 仓固定基线：33 个 `complete`、2 个 `no_manifest`、31 个有密码库依赖观测，**依赖轨并集 314 个去重 PURL、75 个库映射原语**（注意：若叠加 `claims`、`code_findings`、`onchain_findings` 全证据轨，16 个正式项目分片掩码并集为 **80 个原语**；报告中须将“依赖库映射轨 75 原语”与“多轨并集 80 原语”分开列示，禁止混为一谈）。
   - 逐个拆解 4 个零库命中或缺清单样本的真实成因：`lidofinance/diffyscan` 与 `Layr-Labs/curvesma.sh`（均为 `no_manifest`，但 `code_findings` 分别有 2 条和 30 条代码层命中）、`Uniswap/v4-periphery` 与 `morpho-org/morpho-blue`（均为 `complete` 且已解析 Foundry/清单文件，因无命中已收录 `crypto_libs` 而标 `no_mapped_library`，但 `code_findings` 分别有 23 条和 14 条命中）。
   - 复算主图原 7 仓基线：Aave 53、Lido 82、共有 47、并集 88。分别按「全作用域」「明确非开发（`confirmed_non_dev`）」「仅开发/测试/构建/文档（`dev_only`）」「开发标记未知（`unknown_dev_flag`）」及聚合「混合（`mixed`）」五个口径报告库数与原语数，并对比“按 PURL 去重”与“按 `(PURL, version)` 统计”的数量差异。
4. **焦点案例穿透与跨层断点验证**：
   - **复核 `tweetnacl` 聚合失真案例**：逐行对比 `aave/aave-sdk`（`pnpm-lock.yaml`, `1.0.3`, `dep_type=unresolved`, `is_dev_dep=0`）、`aave/aave-v3-core`（`package-lock.json`, `0.14.5` 与 `1.0.3`, `dep_type=transitive`, `is_dev_dep=1`，经 `dep_chain_edges` 追溯至 `@metamask/eth-sig-util`、`eth-sig-util`、`sshpk`、`bcrypt-pbkdf` 等开发测试工具链）、`lidofinance/core`（`yarn.lock`, `0.14.5` 与 `1.0.3`, `dep_type=unresolved`, `is_dev_dep=null` 被旧管线误归入 `production`，且无 `dep_chain_edges`），直观展示旧项目级聚合分片为何会夸大生产环境密码学共享依赖。
   - **三条正向跨层样板路径 + 一条反向检索验证**：以 ① `Aave Core → wstETH → stETH → Lido`、② `Aave Core → USDC → Circle`、③ `Aave Core 价格路径 → Chainlink Data Feeds` 为例，从链上 `deployment` 逐跳向下追到「关联主体 → 仓库与固定 commit → 合约/代码文件与清单 → 密码库/原生指令 → 密码学原语」，给出每一跳的证据定位与精确断点（注意：既有 `reach_findings.jsonl` 对 35 仓仅有 Rust/Go 图记录、Solidity/JS 可达性记录为 0；对上述三条样板路径可在浅快照上按需运行 `cbom/entry_reach.py` 或静态核对合约入口调用，其余如实标 `reachability_unscanned`）。再任选一个高频库或原语（如 `tweetnacl` / `ecdsa-secp256k1` / `keccak-256`）反向查询关联仓库、项目与 Aave 市场敞口，严格区分生产合约与开发工具链。缺少编译字节码构建匹配或链上交易执行观测时，必须在对应层明确截断推断。
5. **输出规范、QA 与最终收口**：在 `step4c.sqlite` 校验通过后导出至 `warehouse/exports/<run_id>/`：`repo_scan_status.csv`、`repo_dependencies.csv`、`library_primitives.csv`、`cross_layer_paths.csv`、`path_evidence.csv`、`scan_gaps.csv` 及可复算 SQL 查询脚本。跨层路径表保留有向关系、稳定 ID（`atlas_object_id` / `repo_key` / `deployment` / `purl` / `algo_id`）、来源 `run_id`、区块号或 `commit_sha`、细粒度作用域、证据等级及核验状态。完成固定组基线对账、反向查询校验、重放一致性校验和去重检查；在报告末尾单列「可安全交付 Mac 前端/主库融合的材料清单」与「当前证据尚不能支持的结论清单」。交付 `reports/expansion/atlas-step4c.zh-CN.md` 与 `warehouse/runs/step4c.json`。到此停止，前端融合和抗量子迁移专题另行讨论。
