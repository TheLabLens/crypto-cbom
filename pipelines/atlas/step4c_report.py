"""Render the handoff from the verified database, including scope-sensitive counts."""

import json
import re
from pathlib import Path
from step4c_sources import A, RUN, RUN_DIR, EXPORT, rows


def report(db, qa, out, stage):
    text = []

    def add(s):
        text.append(s)

    def table(headers, records):
        text.extend(
            ["", "| " + " | ".join(headers) + " |", "|" + "---|" * len(headers)]
        )
        for row in records:
            text.append(
                "| "
                + " | ".join(
                    "NULL" if x is None else str(x).replace("|", "&#124;") for x in row
                )
                + " |"
            )
        text.append("")

    def query(sql):
        return db.execute(sql).fetchall()

    queries = Path(__file__).with_name("step4c_queries.sql").read_text().split(";")
    add(
        f"""# Step 4C · Aave Ethereum Core 的仓库、依赖与原语

运行 `{RUN}`。固定 35 仓的 32 仓有库观测，共 325 个 PURL，库映射覆盖 75 个原语。叠加 16 个正式项目的声明、源码与链上证据后，并集为 80 个。原主图 7 仓全作用域共有 50 个库。在两项目各自均为纯 confirmed_non_dev 的口径下，共有 0 个。

## 输入与分母

上游五个索引均为 complete。Step 2、3A、3B 共用历史库，先核对 4A/4B 输入哈希，再在临时副本中从空库按时间顺序重放，21 个 CSV 与原件字节一致。4A、4B 的两份独立库和 11 个 CSV 均与发布索引相符。运行输入清单和 step4c_upstream.json 保存原始字节指纹。历史链上事实分别来自 Ethereum 主网块 26614526、26614590、26614622，4C 无新增链上块。

4A 的 50 行对象、61 行绑定与 4B 的 31 行增量合并，保留父子身份与共仓绑定。65 个仓库版本按 repo_key 与 commit_sha 去重。固定 35 仓含原 7 仓，扩展 30 仓含 11 个正式扫描复用、9 个定点补扫与 10 个暂缓仓。1inch 钱包、Rocket Pool 和 Stargate 等按实际 4A 布尔标志归组。价格检索只取服务直接绑定。LINK 资产主体的子对象仓库关联保留在资产通道，CCIP 不进入价格通道。"""
    )
    table(
        [
            "组",
            "登记仓",
            "complete",
            "no_manifest",
            "defer",
            "有库观测仓",
            "PURL",
            "库映射原语",
        ],
        [
            (
                name,
                *query(
                    f"select count(*),sum(status='complete'),sum(status='no_manifest'),sum(status='deferred') from repo_scan_status where {cond}"
                )[0],
                *query(
                    f"select count(distinct repo),count(distinct package_purl),count(distinct algo_id) from repo_scan_status join repo_dependencies using(repo) left join library_primitives using(package_purl) where {cond}"
                )[0],
            )
            for name, cond in [
                ("固定 35", "in_cohort_35"),
                ("其中主图 7", "in_main_7"),
                ("扩展", "in_expansion"),
            ]
        ],
    )
    add(
        "定点仓均取 codeload 固定 SHA 归档。解析常规文件，不递归子模块或跟随归档符号链接。Chainlink EVM 提取全仓受支持的清单及 contracts/src/，Lido 复用基线，只补取清单和 4 份合约做入口核查。每份快照的归档与逐文件 SHA-256 见运行目录 sources/。"
    )
    table(
        ["扩展定点仓", "固定提交", "清单", "依赖行", "源码命中"],
        query(
            "select repo_slug,commit_sha,json_array_length(manifest_paths),(select count(*) from repo_dependencies d where d.repo=r.repo),(select count(*) from finding f where f.repo=r.repo) from repo_scan_status r where scan_action='targeted_rescan' order by 1"
        ),
    )
    add("### 固定组四个原零库观测案例")
    table(
        ["仓库", "清单状态", "实际清单", "T0/T2/T3 命中", "规则示例"],
        query(
            """select repo_slug,status,manifest_paths,count(evidence),min(rule_id) from repo_scan_status join finding using(repo) where repo_slug in ('lidofinance/diffyscan','Layr-Labs/curvesma.sh','Uniswap/v4-periphery','morpho-org/morpho-blue') group by repo_slug order by 1"""
        ),
    )
    add(
        "本次采用 247 项目、647 条仓库记录的 CBOM 底表。diffyscan 已解析 pyproject.toml 和 uv.lock，未命中登记库。curvesma.sh 在 tests/requirements.txt 命中 eth-hash 和 py-ecc，均为 dev_only。v4-periphery 与 morpho-blue 已解析 Foundry 等清单，依赖未命中登记库。可按 finding.rule_id、tier、path、line 区分文件名提示、注释和合约原生操作。onchain_findings 按项目、地址和块记录，单仓缺少 commit 绑定时不能认领这些命中。"
    )
    add("## 主图 7 仓的作用域重算")
    add(
        "固定 35 仓中，生产路径下恰有 1,811 条记录的 is_dev_dep 为 NULL，全部保留在 unknown_dev_flag。全证据并集比依赖轨多出的五项为 frost、mimc、pasta、pedersen-hash、sr25519。"
    )
    add(
        "每行以 classify(manifest_path, False) 和原始三态标记分类。测试、文档、构建路径或显式开发依赖进入 dev_only。生产路径下，0 进入 confirmed_non_dev，空值进入 unknown_dev_flag。同一项目同一 PURL 跨类别进入 mixed，版本沿用该 PURL 的项目类别。表中共有、并集在每个口径内单独求集合，不能跨行相加。PURL/version 保留清单报告的版本文本，包括范围与空字符串。"
    )
    table(["项目内口径", "计数单位", "Aave", "Lido", "共有", "并集"], query(queries[2]))
    add("下表进一步保留 mixed 库中满足条件的单行观测，供反查任一明确非开发证据时使用。")
    table(
        ["单行类别", "Aave PURL", "Lido PURL", "共有", "并集"],
        query(
            """with g as (select scope,package_purl,max(object='proj:lido') l,max(object='proj:aave-v3') a from repo_dependencies join binding using(repo) join repo_scan_status using(repo) where in_main_7 group by 1,2) select scope,sum(a),sum(l),sum(a*l),count(*) from g group by 1"""
        ),
    )
    add("### tweetnacl 的五条原始记录")
    table(
        ["仓库", "清单", "版本", "依赖类型", "原始开发标志", "单行类别"],
        query(queries[3]),
    )
    add(
        "aave-v3-core 的 package-lock 直接父包为 @metamask/eth-sig-util、eth-sig-util、sshpk、bcrypt-pbkdf。依赖边精度到包与清单，无法给同一父边分配子版本。Lido core 的 yarn.lock 无对应父边。旧聚合将 NULL 当 False，把未知行计入 production，并将 SDK 的证据扩展到项目维度。Aave 的 SDK 有明确非开发行，Core 的两条记录为开发依赖。Lido 没有明确非开发 tweetnacl 行。三者均无依赖清单通往某笔交易的执行证据。"
    )
    add("## 从 Core 部署穿透的三条样板")
    add(
        "三条路径均从 Core Pool 0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2 的登记出发。cross_layer_paths 每个观察带独立证据键。同一跳可有多个来源，清单与原生操作为两条并列证据。"
    )
    add(
        "1. wstETH 包装 stETH（0xae7ab96520de3a18e5e111b5eaab095312d7fe84），stETH 关联 proj:lido。固定 Lido core 中，StETHPermit.sol 的 permit 第 99 行可达第 104 行 keccak256。该见证属于签名授权入口。\n2. USDC（0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48）关联 org:circle。FiatTokenV2_2.sol 第 95 行 permit 的五参数重载调用继承的 EIP2612._permit，第 91 行计算 keccak256。同文件分析返回 unknown_dispatch，另存固定源文件的继承链、重载与调用证据。\n3. USDC 喂价从 0x3f73f03aa83b2a48ed27e964ed0fdb590332095b 经 ASSET_TO_USD_AGGREGATOR 到 0xea674bbc33ae708bc9eb4ba348b04e4eb55b496b，归属 svc:chainlink-data-feeds。该服务的代表仓 DataFeedsCache.sol 中 checkFeedPermission 可达第 594 行报告哈希。真实源地址与此代表合约之间保留构建断点。"
    )
    table(
        ["样板", "清单对象", "库", "单行口径"],
        query(
            "select sample,source,target,scope from cross_layer_paths where relation='records_library' order by 1"
        ),
    )
    add(
        "库支持 keccak-256 是第 1 层，原生 keccak256 静态命中是第 2 层，入口见证是第 3 层。固定组原 reach 文件只有 cargo-crate-graph / go-import-graph，Solidity/JS 记录为零。补核入口方法、调用点与原有记录分开保存。第 4 层上，三条样板的仓库部署等级均为 repo_level_only。4B 的 60 条 runtime_matched 证明按各自地址定位已验证构建，缺少从该构建到所选 Git 提交的对应证据。既有 onchain_findings 中的操作码与验证源码也仅按各自地址及块解释。第 5 层的交易执行无观测。"
    )
    add("## 反向检索与 QA")
    add(
        "从 tweetnacl 和 keccak-256 反查仓库，再经对象与 Core 角色计算去重储备地址。严格列取至少一条 confirmed_non_dev 依赖行，原语另允许生产路径、非 vendored、T3 确认的 Solidity 原生调用。库映射和源码调用可分别回查。direct 为直接绑定，child_repository 或 parent_repository 表示仅经一代对象层级关联。敞口表示对象关联范围。"
    )
    table(
        ["组", "信号", "通道", "全部仓", "严格仓", "全部储备", "严格储备"],
        query(
            """select case in_cohort_35 when 1 then '固定35' else '扩展' end,signal,channel,count(distinct repo),count(distinct case when strict then repo end),count(distinct underlying),count(distinct case when strict then underlying end) from reverse_exposure join repo_scan_status using(repo) group by 1,2,3 order by 1,2,3"""
        ),
    )
    table(
        ["信号", "通道", "对象关联", "示例储备", "严格口径示例仓"],
        query(
            """select distinct signal,channel,association,symbol,repo_slug from reverse_exposure join repo_scan_status using(repo) join asset using(underlying) where strict and (signal='pkg:npm/tweetnacl' and symbol in ('GHO','WBTC') or signal='keccak-256' and symbol='USDC' and channel='price') order by 1,2,3,4,5"""
        ),
    )
    add(
        f"独立从储备向仓库遍历得到 {qa['reverse_forward_rows']} 条（信号、仓、对象、关联类型、通道、储备、严格标志）记录，与反向遍历双向集合差为零。固定组成员按仓键和提交逐一比对。外键、重复主键、悬空证据均为零。两个独立空库产生 {len(qa['tables'])} 张业务表，逐表行数、规范化 SHA-256 以及六份 CSV 字节 SHA-256 完全一致。"
    )
    add("## 复跑与字段字典")
    add(
        f"""从工作区根目录运行，Python 使用项目 pyproject.toml 的解析依赖及 rg。沿用本地源码快照。4A/4B 引用的旧底表文件从本地 Git 提交 b1556da 提取并校验 SHA-256，独立存放在运行目录 upstream/，当前扫描使用工作树底表。离线重放目标须为空目录。

```sh
python -B pipelines/atlas/step4c_publish.py
python -B pipelines/atlas/step4c_publish.py --replay "$(mktemp -d)"
sqlite3 -readonly -cmd 'PRAGMA foreign_keys=ON' warehouse/runs/{RUN}/step4c.sqlite < warehouse/exports/{RUN}/queries.sql
```"""
    )
    table(
        ["文件或表", "字段口径"],
        [
            (
                "repo_scan_status",
                "repo 为 repo_key@commit_sha，缺失的暂缓提交保留空值。repo_slug、三个分组标志、scan_action、status、manifest_paths、dependency_rows、code_hits 保留逐仓边界。",
            ),
            (
                "repo_dependencies",
                "每条清单记录保留仓键、提交、manifest_path、package_purl、version、dep_type、is_dev_dep、path_scope、scope、repo_purl_scope、evidence。CSV 空开发标志对应 SQL NULL。",
            ),
            (
                "library_primitives",
                "全登记库的能力字典。package_purl、algo_id、confidence 和 evidence 定位 data/libs 映射。具体组须先连接其依赖行。",
            ),
            (
                "cross_layer_paths",
                "sample/step 是案例和展示顺序，source/target/relation 存方向。scope、grade、status、commit_sha 与 evidence 限定结论，run_id、block_number、edge_id 保留观测上下文。",
            ),
            (
                "path_evidence",
                "evidence 是定位键。source_file、sha256、locator 可回查原件。JSONL 定位用从 1 起的行号。run_id、block_number、edge_id 保存来源，CBOM 表示正式扫描输入。",
            ),
            (
                "scan_gaps",
                "repo、reason、detail 记录延后原因、零库观测、入口缺口和执行缺口。",
            ),
            (
                "运行库明细",
                "binding/object_repo 保存直接和父子归属。exposure/asset 给出储备角色。dependency_edge 记录清单父子包。finding/reach 保存源码层及入口层。project_fact 保存项目级声明和链上发现。upstream_proof/support 回溯每条关联的地址、等级和原始来源。",
            ),
        ],
    )
    files = [f for f in (stage / "exports").iterdir() if f.is_file()]
    payload = (stage / "step4c.sqlite").stat().st_size + sum(
        p.stat().st_size for p in files
    )
    snapshots = 0
    past = set()
    for p in Path("warehouse/runs").glob("atlas-step4[ab]*/input_sha256.json"):
        past.update(json.loads(p.read_bytes()))
    for i in (RUN_DIR / "sources").glob("*.json"):
        d = json.loads(i.read_bytes())
        slug, rev = d["url"].split("github.com/")[1].split("/tar.gz/")
        for name in d["files"]:
            p = Path("warehouse/repos") / slug / rev / name
            if str(p) not in past:
                snapshots += p.stat().st_size
    add(
        f"磁盘按文件逻辑大小计，固定源码相对上游清单新增约 {snapshots/2**20:.2f} MiB，独立库及 CSV/SQL 为 {payload/2**20:.2f} MiB，另有文件指纹与 QA 清单。临时重放库不计入交付占用。"
    )
    add("定点补扫失败 0 仓。4A 暂缓 2 仓、4B 暂缓 8 仓，其逐仓理由见 scan_gaps.csv。")
    add("## 可安全交给 Mac 前端/主库融合的材料清单")
    add(
        f"- warehouse/runs/step4c.json 和 warehouse/runs/{RUN}/ 的 step4c.sqlite、manifest.json、input_sha256.json、sources/、upstream/、qa.json。\n- warehouse/exports/{RUN}/ 的六份 CSV 与 queries.sql。消费路径时保留通道、证据等级、来源块、提交和父子关联类型，固定组标签随行保留。\n- pipelines/atlas/schema_step4c.sql、step4c 系列离线构建脚本与上游指纹文件。"
    )
    add("## 当前证据尚不能支持的结论清单")
    add(
        "- 单凭库映射、仓库级归属或包的开发标志，无法认定某主网合约调用了该库或原语。\n- 三个样板均缺少部署构建与对应固定提交的完整匹配。普通入口静态可达不能证明特定交易执行、调用频率或风险金额。\n- 未扫描子模块、暂缓仓、未知开发标记和动态分派不能作缺失密码学能力的证明。Core 结果不覆盖其他市场，材料不含抗量子迁移评级。"
    )
    out.write_text(
        re.sub(r"\n{3,}", "\n\n", "\n\n".join(text).replace("\n\n|", "\n|")) + "\n"
    )
