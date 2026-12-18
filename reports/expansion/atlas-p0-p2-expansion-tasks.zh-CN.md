# Crypto-CBOM · P0–P2 正式项目与核心仓库扩充工单

更新时间：2026-12-17 · 代码基线：`main @ 35c122a`（已合入 `codex/aave-atlas`）
工作目录：`/home/justin/workspace/crypto_Cbom` · 扩充分支：`codex/expand-p0-p2`

---

## 1. 全局阶段全景与当前进度看板

本项目从单应用链上实证到跨生态密码学依赖图谱共划分为 **7 个阶段**。每完成一个阶段，执行 Agent 必须在本表更新状态与提交哈希：

| 全局阶段 | 代号 | 核心目标 | 当前状态 | 对应基线 / 交付物 |
|---|---|---|---|---|
| 第 1 阶段 | **Step 1–3B** | Aave V3 Ethereum 四市场组件部署与 Core 68 项储备链上取证 | ✅ **已完成** | `warehouse/runs/step2.json`、`step3a.json`、`step3b.json` |
| 第 2 阶段 | **Step 4A–4C** | 项目身份消歧、Core 68 资产 100% 归属核验与离线跨层依赖穿透 | ✅ **已完成** | `warehouse/runs/step4a.json`、`step4b.json`、`step4c.json` |
| 第 3 阶段 | **Main Merge** | 将应用依赖星图合入 v5 主站（247 正式项目 / 647 仓库记录） | ✅ **已完成** | `main @ 35c122a`（合并提交 `4b6bb83`） |
| **第 4 阶段** | **P0** | **Atlas 已核实的 18 个未入正式库仓库筛选转正、新建 11 个正式项目并全链路扫描** | ✅ **已完成** | [P0 完成报告](p0-completion.zh-CN.md) · 提交 `61fd9e8` |
| **第 5 阶段** | **P1** | **Aave Core 68 资产背后 15 个“零仓库”主体的正式建档 / 闭源核查与全链路扫描** | ✅ **已完成** | [P1 完成报告](p1-completion.zh-CN.md) · 提交 `b434811` |
| **第 6 阶段** | **P2** | **30 个跨生态标杆建档、既有标杆修补、全标杆 L4 可达性拉齐与全库总验收** | ✅ **已完成** | [30 标杆清单](atlas-cohort-p2-complete.csv) · [总报告](atlas-p0-p2-summary.zh-CN.md) · 提交定位 `:/^Complete P2 coverage` |
| 第 7 阶段 | **P3–P5（后续远期）** | 应用星图深层节点重绑、888 加密库上游 218+ 仓自扫描、向 500 / 773 / 2,000+ 项目扩充 | ⏸️ **本单不执行** | 留待 P0–P2 合入 `main` 后另行立项 |

### 当前位置与本单具体目标
- **当前运行位置**为第 6 阶段结束。P0–P2 全部完成，共 280 个项目、707 条仓库记录、705 个固定快照，30/30 个标杆均有正式项目、仓库及链上目标。第 7 阶段仍暂停。
- **P2 提交哈希**可通过 `git log -1 --format=%H --diff-filter=A -- reports/expansion/atlas-p0-p2-summary.zh-CN.md` 获取。看板与总报告同次提交，父提交为 `b434811`。
- **当前起点基线（`main @ 35c122a`）**：
  - 正式项目 **247 个**，正式仓库记录 **647 条**（去重 GitHub URL **643 个**，扫描快照 **645 个**）；
  - 加密库 **888 个**，算法原语 **135 个**，依赖观测 **54,837 条**，锁文件边 **57,419 条**，源码发现 **67,404 条**，入口可达性 **14,149 条**（320 仓，其中 Solidity 仅 6 仓、JS 仅 21 仓），链上目标 **36 个**（21 个项目）/ 发现 **122 条**；
  - 30 个跨生态标杆仅 **14 个**在正式库建档（16 个 `project_id` / 35 仓）；Aave Core 68 资产的 36 个已核验主体中仍有 **15 个主体在全库 0 仓库**。
- **P0–P2 完成后的明确量化目标**：
  1. **Atlas 已核实仓 100% 分类收口**：18 个未入正式库仓库完成“合规代码仓全部转正扫描 + 纯文档/纯前端/纯地址表按规剔除留档”；
  2. **Aave Core 36 个资产主体 100% 闭环**：消除全部 15 个空白主体（开源协议全部建档扫仓，确属闭源的持牌发行方给出官方核查定性）；
  3. **30 个跨生态标杆 100% 收口**：除确证完全闭源无合规代码仓的发行主体外，至少 **29/30 个标杆**拥有正式 `data/projects/<id>.yaml`、核心仓库与代表性链上目标（含 Solana 五大核心应用 Program）；正式项目总数提升至 **~271–275 个**，正式仓库提升至 **~720–770 条**；
  4. **纵向 L1–L4 + 链上扫描一次拉齐**：所有新增项目及全部 30 个标杆正式项目 100% 完成依赖（L1/L2）、源码（L3 T0+T2/T3）、入口可达性（L4，补齐 Solidity/JS/Rust/Go）及已登记 `onchain` 目标扫描，全套构建与测试门禁零错误。

---

## 2. 执行方式与共用工程红线（必读）

### 2.1 Agent 执行模式
- **分步或连续执行均可**：
  - 若用户指示「执行当前下一阶段」或「只执行 P0 / P1 / P2」，从上表第一个未完成阶段（`🟡 NEXT` 或 `⏳ PENDING`）执行该单一阶段，通过本阶段全部门禁、更新第 1 节进度表并在 `codex/expand-p0-p2` 分支完成一次 Git 提交后停止。
  - 若用户指示「完整执行 P0–P2」，按 **`P0 → P1 → P2` 严格分阶段顺序推进**；**每做完一个阶段必须先跑通该阶段校验门禁、写好阶段报告、更新进度表并单独 `git commit`，再进入下一阶段**，严禁把三个阶段混成一个未经中间校验的大改。

### 2.2 六条硬性工程红线（违反任一条将导致 `validate.py` 或 `pytest` 失败）
1. **现场与分支保护**：
   - 首次启动先在 `main` 对齐最新提交并切出工作分支：`git checkout -B codex/expand-p0-p2`（若分支已存在则直接检出继续）；**禁止直接往 `main` 提交或推送远程**。
   - `warehouse/` 下的历史 Step 2–4C 运行目录（`aave-step*`、`atlas-step4*`）及 `reports/expansion/` 下未入库的 7 份本地测算文件严格保留，**严禁运行 `git clean -fd`**。
   - 统一将扫描源码缓存指向大容量目录：`export CBOM_CACHE=/home/justin/workspace/crypto_Cbom/warehouse/cbom_cache`。
2. **强制通过 `pipelines/add_repos.py` 登记仓库**：
   - 新增任何仓库**必须**执行：
     ```sh
     python pipelines/add_repos.py --project <ID> --repo https://github.com/<owner>/<repo>=<purpose>
     ```
   - `purpose` 仅限：`node_client`、`contracts`、`sdk`、`wallet`、`key_management`、`proof_system`、`crypto_library`、`service`、`other`。
   - 该脚本会自动校验 GitHub API `full_name` 大小写、写入 `data/scans/repository_evidence.jsonl` 及 fork 的 `repo_relations.jsonl`。**严禁手工伪造 `repository_evidence.jsonl` 行**（`validate.py` 设有只减不增的历史豁免冻结表）。
   - 若核心仓已归档但确为线上部署对应源码，显式加 `--allow-archived`（标 `is_active: 0`）；若代码已迁至新仓，只收新仓。若为 fork，仅在父仓组织已收录且有独立协议实现时传 `--fork-reason URL="一句英文或中文理由"`，否则不收 fork。
3. **四类仓库严禁进入 `data/projects/*.yaml`**（遵循 `CONTRIBUTING.zh-CN.md` 第 59 行）：
   - **纯文档仓**（如 `curvefi/docs`）、**纯前端/UI 仓**（如 `sky-ecosystem/chainlog-ui`）、**代码已迁走的废弃归档仓**、**与协议合约或密码学无关的杂项工具/纯静态地址常量表**一律不收录。
   - 每项目精选 **1–5 个核心实现仓**（核心合约 / Solana Program / 节点核心 / 官方核心 SDK / 证明器或密钥库），严禁把 GitHub 组织下的全部仓库批量灌入。
4. **禁止创建 0 仓库的空项目 YAML**：
   - 每个 `data/projects/<id>.yaml` 必须包含 **≥1 个**合规公开实现仓库。
   - 对完全闭源、GitHub 上无任何合规实现仓的中心化/持牌发行机构：**绝不创建空 YAML，也绝不拿官网/文档/无关周边仓凑数**；保留其在 Atlas 中的 `org:*` 身份，并在阶段完成报告中单列 `closed_source_no_public_repo` 及核查证据（若其代币合约采用独立开源技术协议实现，如 mUSD 使用 M0 协议源码，则为该开源技术协议建档并说明关系）。
5. **声明（`claims`）、机构关联（`affiliations`）与链上目标（`onchain`）规范**：
   - 新项目暂无逐行核实的源码算法声明时填 `claims: []`；若填 `claims`，`evidence_url` 必须为固定 40 位 commit 的 GitHub blob 行号链接且 `verbatim_quote` 逐字匹配，严禁编造。
   - 两个已收录正式项目存在运营/开发/分拆/归属关系时，使用 `affiliations`（`operated_by` / `built_by` / `spun_out_of` / `owned_by` + `https://` 官方 `source_url`）连接。
   - 凡有官方主网地址出处的代表性核心合约（EVM 用 `evm:1` + `0x` 40 位十六进制）或 Solana 主网 Program（`solana:mainnet` + Base58 地址），在项目 YAML 的 `onchain:` 下登记 1–3 个核心目标（`target_id` 格式 `<project_id>/<slug>`，附 `https://` 官方 `source_url`）。
6. **`tests/test_application_atlas.py` 与 `coinbase` 隔离兼容规则**：
   - `test_application_atlas.py` 强制校验 `formal.keys() | DATA["catalog"].keys() == data/projects/*.yaml`。因此**每次新增或修改 `data/projects/*.yaml` 后，必须运行 `python pipelines/export_atlas_site.py`** 刷新 `web/src/pages/atlas-data/` 的目录集合。
   - `test_coinbase_catalog_is_separate_from_wrapped_tokens` 要求交易所档案 `coinbase` 留在 `DATA["catalog"]["coinbase"]` 且 `org:coinbase` 的 `formal` 保持 `None`：补充 `coinbase/wrapped-tokens-os` 至 `data/projects/coinbase.yaml` 时，保持历史 Step 4A 快照中 `org:coinbase` 的 `formal=None` 不变即可通过测试。

### 2.3 每个新增/变更项目的标准 5 步扫描流水线
登记完项目 YAML 与仓库后，必须对该项目依次执行：
```sh
export CBOM_CACHE=/home/justin/workspace/crypto_Cbom/warehouse/cbom_cache

# 1) 依赖清单扫描（保持已有老仓 commit 不变，仅将新仓 pin 到当前 HEAD）
python pipelines/scan_deps.py --project <ID> --pin-from-scope --pin-new

# 2) 下载固定 commit 源码快照到 CBOM_CACHE
cbom fetch --project <ID>

# 3) 源码层扫描（T0 路径 + T2/T3 AST 确认，自动更新 code_scans.jsonl 与 code_findings.jsonl）
cbom scan code --project <ID> --tiers t0,t2

# 4) L4 入口可达性扫描（Rust / Go / Solidity / JS/TS）
cbom scan reach --project <ID>

# 5) 链上扫描（凡配有 onchain 目标的项目必跑）
cbom scan onchain --project <ID>
```
> 若第三方仓库在固定 commit 中自带故意写坏的测试 fixture 清单导致 `Incomplete scan`，核实该文件后加 `--accept-partial <repo_id>` 重跑，并在阶段报告中记录具体文件路径与原因。

### 2.4 每阶段结束时的强制 QA 门禁（必须全部退出码为 0）
```sh
python pipelines/export_atlas_site.py
make validate build-db export-graph
python -m pytest -q tests
cbom bench --confirmed-only
cd web && npm run test:unit && npm run build
```

---

## 3. 阶段 P0 任务单：Atlas 已核实 18 仓筛选转正与扫描

### 3.1 P0 执行清单（共 18 个 Atlas 未入正式库仓库，逐项落实）

| 处置类别 | 目标 `project_id` | 目标仓库 / 核查范围 | 动作与具体要求 |
|---|---|---|---|
| **按规剔除（不入 `data/projects/`）** | —（保留于 Atlas） | `curvefi/docs`、`sky-ecosystem/chainlog-ui` | 分别为纯文档仓与纯前端 UI 仓，按红线 3 不入正式库，在 `p0-completion.zh-CN.md` 记录剔除依据 |
| **地址簿核查后定性** | — 或对应项目 | `aave-dao/aave-address-book`、`maple-labs/address-registry` | 检查实际代码：若仅为静态地址常量/JSON 清单且无协议业务合约或密码学逻辑，归为 Atlas 地址簿层不入正式库并写明理由 |
| **既有正式项目补仓** | `aave-v3` | `aave-dao/aave-v3-origin`（`contracts`）、`aave-dao/aave-price-feeds`（`contracts`） | 用 `add_repos.py` 补入 `aave-v3.yaml` 并重跑 `aave-v3` 5 步扫描 |
| **既有正式项目补仓** | `coinbase` | `coinbase/wrapped-tokens-os`（`contracts`） | 用 `add_repos.py` 补入 `coinbase.yaml`（保持 Step 4A `org:coinbase.formal=None` 不变）并跑 `coinbase` 扫描 |
| **新建正式项目（标杆 1/6）** | `circle` | `circlefin/stablecoin-evm`（`contracts`）及核实的 Circle 官方稳定币合约/核心 SDK 仓（≤4 仓） | 新建 `circle.yaml`，登记 `evm:1` 原生 USDC、EURC 为 `onchain` 目标 |
| **新建正式项目（标杆 2/6）** | `chainlink-data-feeds` | `smartcontractkit/chainlink-evm`（`contracts`）及喂价核心实现仓（≤3 仓） | 新建 YAML，与既有 `ccip` 建立 `affiliations`，登记 Step 3A 已核实的代表性喂价 Aggregator 为 `onchain` 目标 |
| **新建正式项目（标杆 3/6）** | `pendle` | `pendle-finance/pendle-core-v2-public`（`contracts`）及核实的 V2 核心合约仓（≤3 仓） | 新建 `pendle.yaml`，登记代表性主网 Router/Market 合约为 `onchain` 目标 |
| **新建正式项目（标杆 4/6）** | `ethena` | 核查 `ethena-labs/bbp-public-assets` 及 `ethena-labs` 名下官方公开 USDe/sUSDe 合约仓 | 新建 `ethena.yaml`，登记 `evm:1` USDe、sUSDe 为 `onchain` 目标 |
| **新建正式项目（标杆 5/6）** | `curve` | `curvefi/curve-dao-contracts` + Curve 核心 AMM 与 `crvUSD` 合约仓（如 `curve-stablecoin`、`stableswap-ng`、`tricrypto-ng`，≤5 仓） | 新建 `curve.yaml`（不含 `curvefi/docs`），登记 CRV、crvUSD 为 `onchain` 目标 |
| **新建正式项目（标杆 6/6）** | `sky` | `makerdao/sdai` + Sky / MakerDAO 核心合约仓（如 `makerdao/dss`、`sky-ecosystem/usds` 等，≤5 仓） | 新建 `sky.yaml`（不含 `chainlog-ui`），登记 DAI、sDAI、USDS、MKR 为 `onchain` 目标 |
| **新建正式项目** | `paxos` | `paxosglobal/paxos-token-contracts`（`contracts`） | 新建 `paxos.yaml`，登记 PYUSD、USDG 为 `onchain` 目标 |
| **新建正式项目** | `liquity` | `liquity/dev`（`contracts`）及核实的 Liquity V2 `liquity/bold` 核心合约仓 | 新建 `liquity.yaml`，登记 LUSD 为 `onchain` 目标 |
| **新建正式项目** | `frax` | `fraxfinance/frax-solidity`（`contracts`）及核实的 Frax 核心合约仓 | 新建 `frax.yaml`，登记 FRAX、FXS 为 `onchain` 目标 |
| **新建正式项目** | `stader` | `stader-labs/ethx`（`contracts`） | 新建 `stader.yaml`，登记 ETHx 为 `onchain` 目标 |
| **新建正式项目** | `stakewise` | `stakewise/v3-core`（`contracts`） | 新建 `stakewise.yaml`，登记 osETH 为 `onchain` 目标 |

### 3.2 P0 交付与检查点
1. 对上述全部新增/修改项目跑完 2.3 节 5 步扫描流水线与 2.4 节强制 QA 门禁。
2. 输出 `reports/expansion/p0-completion.zh-CN.md`（含 18 仓逐项处置表、11 个新项目清单、扫描指标增量）。
3. 将本文档第 1 节 `P0` 状态更新为 `✅ 已完成`、`P1` 更新为 `🟡 待执行（NEXT）`，在 `codex/expand-p0-p2` 分支提交 `git commit`。

---

## 4. 阶段 P1 任务单：Aave Core 68 资产剩余 15 个“零仓库”主体补全

### 4.1 P1 执行清单（共 15 个在 Step 4B 已核验链上地址但尚无仓库的主体）

| 分组 | 建议 `project_id` | 对应 Core 资产与主网地址 | 核查与收录要求 |
|---|---|---|---|
| **A1（同属 30 标杆）** | `ether-fi` | `weETH` (`0xcd5fe23c85820f7b72d0926fc9b05b43e359b7ee`), `eBTC` (`0x657e8c867d8b37dcc18fa4caead9c45eb088c642`) | 核实 `etherfi-protocol` 官方公开核心合约仓（≤4 仓），登记 `weETH`、`eBTC` 为 `onchain` 目标 |
| **A2 协议主体** | `balancer` | `BAL` (`0xba100000625a3754423978a60c9317c58a424e3d`) | 收录 `balancer` V2/V3 核心合约仓（≤3 仓），登记 BAL / Vault 为 `onchain` 目标 |
| **A3 协议主体** | `ens` | `ENS` (`0xc18360217d8f7ab5e7c516566761ea12ce7f9d72`) | 收录 `ensdomains/ens-contracts` 等核心合约仓，登记 ENS 为 `onchain` 目标 |
| **A4 协议主体** | `synthetix` | `SNX` (`0xc011a73ee8576fb46f5e1c5751ca3b9fe0af2a6f`) | 收录 `Synthetixio/synthetix`、`synthetix-v3` 核心合约仓，登记 SNX 为 `onchain` 目标 |
| **A5 协议主体** | `threshold` | `tBTC` (`0x18084fba666a33d37592fa2633fd49a74dd93a88`) | 收录 `threshold-network/solidity-contracts` 等 tBTC v2 核心仓；**与既有 `keep-network.yaml` 建立 `affiliations`，不重复登记 `keep-core`** |
| **A6 协议主体** | `kyber` | `KNC` (`0xdefa4e8a7bcba345f687a2f1456f5edd9ce97202`) | 核实 `KyberNetwork` 官方公开核心合约仓并登记 KNC `onchain` 目标 |
| **A7 协议主体** | `renzo` | `ezETH` (`0xbf5495efe5db9ce00f80364c8b423567e58d2110`) | 核实 `Renzo-Protocol` 官方公开核心合约仓（避开无独立逻辑的纯外部 fork），登记 ezETH `onchain` 目标 |
| **A8 协议主体** | `lombard` | `LBTC` (`0x8236a87084f8b84306f72007f36f2618a5634494`), `BTC.b` (`0xb0f70c0bd6fd87dbeb7c10dc692a2a6106817072`) | 核实 `lombard-finance` 官方公开合约/跨链账本核心仓，登记 LBTC、BTC.b `onchain` 目标 |
| **A9 协议主体** | `treehouse` | `tETH` (`0xd11c452fc99cf405034ee446803b6f6c1f6d5ed8`) | 核查 Treehouse 官方文档指向的 GitHub 公开核心合约仓（无公开仓则按红线 4 如实定性） |
| **A10 协议主体** | `fbtc` | `FBTC` (`0xc96de26018a54d51c097160568752c4e3bd6c364`) | 核查 `docs.fbtc.com` 指向的官方 GitHub 公开核心合约仓（无公开仓则按红线 4 如实定性） |
| **A11 协议主体** | `ethereal` | `eUSDe` (`0x90d2af7d622ca3141efa4d8f1f24d86e5974cc8f`) | 核查 Ethereal 官方公开合约仓（若仅链上 Sourcify 验证而无 GitHub 仓，按红线 4 如实定性） |
| **B1 发行方（同属 30 标杆）** | `tether`（若有合规仓） | `USDT` (`0xdac17f958d2ee523a2206206994597c13d831ec7`), `XAUt` (`0x68749665ff8d2d112fa859aa293f07a622782f38`) | 核查 `tetherto` 官方 GitHub（如开源钱包密钥库 `wdk-*` 或公开代币合约仓）：有真实密码学/合约核心实现仓则建档并登记 USDT/XAUt `onchain` 目标；若无合规仓则按红线 4 记录 |
| **B2 持牌发行方** | `ripple`（若有合规仓） | `RLUSD` (`0x8292bb45bf1ee4d140127049757c2e0ff06317ed`) | 先核对既有库是否已有 `xrpl`/`ripple`；核查 `ripple` 官方 GitHub 是否有公开 `RLUSD` 合约或机构托管密码学核心仓，按红线 4 实证处置 |
| **B3 持牌发行方** | `anchorage-digital`（若有合规仓） | `USDtb` (`0xc139190f447e929f090edeb554d95abb8b18ac1c`) | 核查 Anchorage Digital 或 `usdtb` 官方 GitHub 是否有公开合约/密码学核心仓，无则按闭源持牌发行方记录证据 |
| **B4 发行方 / 底层协议** | `m0` / `bridge` | `mUSD` (`0xaca92e438df0b2401ff60da7e4337b687a2435da`) | mUSD 由 Bridge 发行、M0 提供底层协议支持：核查 Bridge 与 `m0-foundation`（如 M0 核心开源合约仓），若有开源核心协议仓则为开源协议建档并记录与 mUSD 的关系 |

### 4.2 P1 交付与检查点
1. 对 P1 所有新建项目跑完 2.3 节 5 步扫描流水线与 2.4 节强制 QA 门禁。
2. 输出 `reports/expansion/p1-completion.zh-CN.md`（15 个主体逐项建档表 + 闭源无公开仓主体的核查 URL 与链上 Sourcify 替代证据说明）。
3. 将本文档第 1 节 `P1` 更新为 `✅ 已完成`、`P2` 更新为 `🟡 待执行（NEXT）`，在 `codex/expand-p0-p2` 分支提交 `git commit`。

---

## 5. 阶段 P2 任务单：30 标杆全面收口、L4 可达性批量拉齐与总交付

### 5.1 P2 执行清单（剩余 8 个待建档标杆 + 2 个既有标杆修复 + 全标杆 L4 可达性回填）

| 任务项 | 目标 `project_id` | 核心仓库与链上目标要求 | 关键注意事项 |
|---|---|---|---|
| **新建标杆 1/8** | `spark` | `marsfoundation` / `sparkdotfi` 官方 SparkLend、Spark Vaults/ALM 核心合约仓（≤4 仓）；登记 `evm:1` SparkLend Pool 或 sUSDS `onchain` 目标 | 与 `sky` 建立 `affiliations`；若 GitHub 标记为 Aave fork，按规传 `--fork-reason` |
| **新建标杆 2/8** | `fluid` | `Instadapp/fluid-contracts-public` 等 Fluid 官方公开核心合约仓（≤3 仓）；登记 `evm:1` Fluid Liquidity `onchain` 目标 | **严禁混入 `fluidkey`** |
| **新建标杆 3/8** | `wormhole` | 核对既有 `portal.yaml`（已含 `wormhole-foundation` 3 仓）：收录尚未覆盖的 Wormhole 官方核心跨链合约/NTT/SDK 仓（不与 `portal` 重复同一仓）；登记 `evm:1` Wormhole Core Bridge `onchain` 目标 | 与 `portal` 建立 `affiliations`，理清协议层与桥应用层映射 |
| **新建标杆 4/8（Solana）** | `jupiter` | `jup-ag` 官方公开的核心链上 Rust Program（如 limit-order / perpetuals / vault 等公开程序）与核心路由 SDK 仓（≤4 仓）；登记官方 `solana:mainnet` 核心 Program ID（如 v6 Aggregator `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4`） | `chain` 格式严格为 `solana:mainnet`，附官方 `https://` `source_url` |
| **新建标杆 5/8（Solana）** | `raydium` | `raydium-io` 官方开源 AMM / CLMM / CP-Swap 核心 Rust Program 仓（如 `raydium-amm`、`raydium-clmm`、`raydium-cp-swap`）；登记官方 `solana:mainnet` Program 目标 | 精选核心链上程序仓（≤4 仓），不收纯前端 UI |
| **新建标杆 6/8（Solana）** | `orca` | `orca-so/whirlpools` 等官方核心 Rust Program / SDK 仓；登记 Whirlpool 官方 `solana:mainnet` Program（`whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc`）目标 | 跑通 Rust crate 图 L4 可达性与 Solana `onchain` 扫描 |
| **新建标杆 7/8（Solana）** | `kamino` | `Kamino-Finance/klend`、`kfarms` / `kliquidity` 等官方开源核心 Rust Program 仓（≤4 仓）；登记 Kamino Lending 官方 `solana:mainnet` Program 目标 | 跑通 Rust 依赖、AST、可达性与 Solana `onchain` 扫描 |
| **新建标杆 8/8（Solana）** | `jito` | `jito-foundation` 官方质押池 / Stakenet / MEV 核心公开仓（如 `jito-programs`、`stakenet`、`restaking` 等精选 ≤4 仓）；登记官方 `solana:mainnet` Program 目标 | 区分质押程序与验证者基础设施角色 (`purpose`) |
| **既有标杆修复 1/2** | `1inch` | 在既有 `1inch/wallet-core` 基础上，补充 1inch 官方公开聚合路由 / 限价单核心合约仓（如 `1inch/limit-order-protocol`、`limit-order-settlement` 等 ≤3 仓），补齐 `website_url`/`docs_url`，登记 `evm:1` 主网 Router/LimitOrder `onchain` 目标 | 解决 4A 查出的“只有钱包仓、缺路由合约”缺口 |
| **既有标杆修复 2/2** | `stargate` | 将 `data/projects/stargate.yaml` 中误填的 `website_url: https://stargate.vechain.org/` 更正为 Stargate Finance 官网 `https://stargate.finance/` | 解决 4A 查出的登记页域名冲突 |
| **纵向可达性批量回填** | 原 16 个既有标杆 `project_id` | 对 `aave-v3`, `uniswap-v3`, `uniswap-v4`, `lido`, `compound-v2`, `compound-v3`, `1inch`, `rocket-pool`, `morpho-blue`, `eigencloud`, `yearn-finance`, `convex-finance`, `layerzero-v2`, `stargate`, `across`, `pyth-network` 检查并补跑 `cbom fetch --project <ID>` + `cbom scan reach --project <ID>` | 填补原 30 标杆中 Solidity / JS 入口可达性为空的纵向短板 |

### 5.2 P2 最终全库构建与总验收交付
1. 对 P2 新增项目及 `1inch` 跑完 2.3 节 5 步扫描流水线，并完成原 16 个既有标杆项目的 `cbom scan reach` 回填。
2. 更新全库数据库、图谱、分片与 README 统计：
   ```sh
   python pipelines/export_atlas_site.py
   make validate build-db export-graph
   make update-preview
   cbom export site
   cbom export cyclonedx
   ```
   核对 `README.md` 与 `README.zh-CN.md` 中描述的项目数、仓库数、加密库数、依赖观测数、源码发现数、可达性数、链上目标数，使其与 `dist/crypto_cbom.sqlite` 最新实测数字保持一致。
3. 运行全量回归门禁（必须全部零错误通过）：
   ```sh
   make validate build-db export-graph
   python -m pytest -q tests
   cbom bench --confirmed-only
   cd web && npm run test:unit && npm run build
   ```
4. 写入两份最终交付文件（保留历史 `atlas-cohort-16baf62.csv` 不覆盖）：
   - `reports/expansion/atlas-cohort-p2-complete.csv`：逐行列出 30 个标杆对应的正式 `project_id`、已登记仓库数、仓库 URL、链上目标数、L1–L4 扫描状态；
   - `reports/expansion/atlas-p0-p2-summary.zh-CN.md`：汇总 P0（18 仓）、P1（15 主体）、P2（30 标杆）最终完成明细、闭源/剔除项证据说明、扩充前后全库指标对比表（对比 `35c122a` 基线）与测试通过记录。
5. 将本文档第 1 节 `P2` 状态更新为 `✅ 已完成`，在 `codex/expand-p0-p2` 分支完成最终 Git 提交（不自动推送或强改 `main`），输出完整总结后停止。
