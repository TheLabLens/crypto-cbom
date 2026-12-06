# 六源 Web3 项目池摸底报告

## 来源快照

| 来源 | 原始条目 | 下载秒数 | 完成时间 UTC | 状态 |
| --- | --- | --- | --- | --- |
| DefiLlama | 9617 | 1.22 | 2026-12-06T12:41:34 | 完整 |
| L2BEAT | 282 | 11.33 | 2026-12-06T12:41:45 | 完整 |
| Electric Capital | 7690 | 3.41 | 2026-12-06T12:41:37 | 完整 |
| Cosmos Chain Registry | 286 | 6.41 | 2026-12-06T12:41:40 | 完整 |
| Walletbeat | 39 | 13.37 | 2026-12-06T12:41:47 | 完整 |
| Awesome ZK | 86 | 1.1 | 2026-12-06T12:41:34 | 完整 |

DefiLlama 含 426 条链、9191 条协议，两接口耗时相加。其余依次计项目配置或具名 DA 条目、迁移重放后的生态、主网 chain.json、钱包产品、带 GitHub 链接的项目条目。Cosmos 含登记的非 Cosmos 主网，排除测试网及模板。Walletbeat 不含模板及单独的钱包合约。Awesome ZK 计入语言、库与工具，排除纯教程和论文。

Electric Capital 重放得到 935,052 条规范化后直接生态→GitHub 仓库映射（生态内去重）。

## 去重与正式库覆盖

| 合并前条目 | 去重后实体 | 命中正式库 | 尚未收录 |
| --- | --- | --- | --- |
| 18000 | 16506 | 100 | 16406 |

六源混合收录链、协议版本、钱包、工具和上层生态。实体优先按唯一规范化名称或别名匹配，其次按无冲突的具体仓库、完整站点路径匹配。保留同源不同产品、版本与歧义项。TVL 取命中条目的最大单项值，交易所条目的值可能代表储备。source_records 可追溯原始条目，formal_ids 可核对正式库命中。

## 赛道与仓库覆盖

| 赛道 | 项目 | 有仓库 | 仅账号 | 无 GitHub 线索 | 仓库覆盖率 |
| --- | --- | --- | --- | --- | --- |
| L1 | 362 | 327 | 1 | 34 | 90.3% |
| L2 | 236 | 148 | 53 | 35 | 62.7% |
| ZK_Privacy | 173 | 127 | 16 | 30 | 73.4% |
| Wallet_MPC | 109 | 90 | 7 | 12 | 82.6% |
| Bridge_DA_Oracle | 456 | 100 | 46 | 310 | 21.9% |
| DeFi_App | 8055 | 815 | 1005 | 6235 | 10.1% |
| Infra_Tooling | 135 | 81 | 8 | 46 | 60.0% |
| Other | 6980 | 6262 | 71 | 647 | 89.7% |
| 合计 | 16506 | 7950 | 1207 | 7349 | 48.2% |

仓库覆盖率按来源明确列出的 GitHub owner/repo 计算。Electric Capital 采用直接生态归属，排除子生态递归展开；账号含仓库 owner，可能为组织或个人。生态内的第三方仓库也会计入。未逐仓检查许可证、可访问性或最近提交。赛道按单一主类计，来源未提供可靠分类的项目进入 Other，仅凭链名无法判断结算层的也进入 Other。

## 分层

| 分层 | 项目 | 命中正式库 | 尚未收录 |
| --- | --- | --- | --- |
| Tier 1 | 789 | 70 | 719 |
| Tier 2 | 7057 | 3 | 7054 |
| Tier 3 | 8660 | 27 | 8633 |

Tier 1 要求有具体仓库，且归入 L1、L2（含 L3 扩容链）、ZK、钱包、桥/DA/预言机、基础设施工具，或 TVL 至少 1 亿美元。Tier 2 为其余有仓库的项目。Tier 3 包含无具体仓库和源中明确标记退役的项目。活跃度资料缺失时不推断停更。

若首批要求 Tier 1、尚未收录、至少两个来源，且至少一个非 Electric Capital 来源给出具体仓库（project_repo_evidence），共有 121 个候选。

## 各赛道尚未收录的 Tier 1 前 15

| 赛道 | 符合数 | 代表项目（依序） |
| --- | --- | --- |
| L1 | 248 | Injective、Noble、Terra2、Terra Classic、MANTRA、Nolus、Dymension、ZetaChain、XPLA、CosmosHub、Juno、XION、Althea、HAQQ、Canto |
| L2 | 71 | Arbitrum Nova、Zora、Xai、Lisk、Robinhood Chain、Katana、MegaETH、Plume Mainnet、Mode、Cronos zkEVM、Cyber、Zkfair、Zircuit、Eclipse、Swan |
| ZK_Privacy | 117 | Umbra、RISC Zero、Privacy Boost、Tacit、The Interfold、zkAPI、zkMove、ZoKrates、Fluidkey、Noir、Valida、Linea Prover、zkBob、Sherpa Cash、ShadeCash |
| Wallet_MPC | 90 | Ambire Wallet、Zerion Wallet、Rainbow Wallet、Safe、Phantom Wallet、MetaMask、imToken、Trust Wallet、Daimo、Gem Wallet、Cloaked、Rabby Wallet、Frame、Family、Keycard Shell |
| Bridge_DA_Oracle | 94 | Meson、Butter Network、Relay、Gas.zip、WBTC、PumpBTC、Elysium、Proxy、ioTube、Hashport、Rosen Bridge、Wanchain、KEEP Network、PepeTeam Bridge、Supra |
| DeFi_App | 9 | Maple、Kelp、Liquid Collective、Convex Finance、Symbiotic、Yearn Finance、Curvance、cap、Lofty |
| Infra_Tooling | 80 | Livepeer、Flashbots、AltLayer、bloXroute、Space and Time、Zero1 Labs、Revoke.cash、Aethir、TriggerX、Hardhat、Foundry、Code 423n4、Lit Protocol、Streaming Fast、Ergo Developer Tooling |
| Other | 10 | OKX、Bybit、Bitfinex、Robinhood、Bitget、Deribit、SwissBorg、BingX、Bitvavo、Phemex |

按来源数、项目级仓库证据、TVL、直接关联仓库数依次降序，再以 canonical_id 排序。少于 15 个的赛道列出全部。

## 复现

默认校验并重用 raw/ 缓存。运行 `.venv/bin/python -B pipelines/sync_universe.py --refresh` 拉取新快照。各输入的 URL、提交、SHA-256 与 UTC 拉取时间见 raw/ 下的 latest.json 和历史清单。数据库表名为 universe_projects。
