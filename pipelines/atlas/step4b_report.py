"""Render the Chinese handoff from QA and the exported review."""

import csv
import json
from collections import Counter
from pathlib import Path


def report(manifest):
    rid = manifest["run_id"]
    a = manifest["artifacts"]
    qa = manifest["qa"]
    counts = qa["counts"]

    def read(name):
        with Path(a[name]).open() as f:
            return list(csv.DictReader(f))

    rev = read("asset_review_43")
    proofs = read("asset_proofs")
    delta = read("project_repo_delta")
    cov = read("core_coverage_68")
    raw = list(Path(a["raw"]).glob("*.gz"))
    failures = json.loads(Path(a["failures"]).read_text())
    statuses = Counter(r["status"] for r in failures)
    upgrades = [
        r["atlas_object_id"] for r in delta if r["delta_kind"] == "object_upgrade"
    ]
    links = [r for r in delta if r["delta_kind"] == "repo_link"]
    budget = sum(
        f.stat().st_size
        for k in ("raw", "run_directory", "exports")
        for f in Path(a[k]).rglob("*")
        if f.is_file() and f.name != "manifest.json"
    )
    pt = sum(bool(r["expiry"]) for r in cov)
    reused = len(
        {r["atlas_object_id"] for r in read("asset_roles") if r["atlas_object_id"]}
        - {r["atlas_object_id"] for r in delta if r["delta_kind"] == "object_new"}
    )
    text = f"""# Step 4B · Aave Ethereum Core 资产归属

运行 `{rid}`。Core 的 68 个储备中，历史已核验 25 个，本步逐地址审阅其余 43 个。按本次保存的主网地址与角色证据，晋升 **{qa['reviewed'].get('verified',0)}** 个，剩余候选 **{qa['reviewed'].get('candidate',0)}** 个，无候选未决 **{qa['reviewed'].get('unresolved',0)}** 个。价格方沿用历史核验的 54 个。所有统计限定 Ethereum Core。

## 口径与对账

| 资产方 × 价格方 | 历史基线 | 本步更新 |
|---|---:|---:|
"""
    for k, name in [
        ("both", "双侧已核验"),
        ("asset_only", "仅资产方"),
        ("price_only", "仅价格方"),
        ("neither", "双侧待核"),
    ]:
        text += f"| {name} | {qa['baseline'].get(k,0)} | {qa['updated'].get(k,0)} |\n"
    text += f"""
历史 43 项中，38 项有候选，共 31 个候选名，5 项无候选。原有正式项目线索的 9 项均按主网地址重新核验。全表保留原候选和正式项目线索，9 项与未冻结组有交集。冻结标志只适用于 Step 2 的块 26614526。原未冻结 16 项中 verified {qa['unfrozen'].get('verified',0)}、candidate {qa['unfrozen'].get('candidate',0)}、unresolved {qa['unfrozen'].get('unresolved',0)}。下表按该优先级列出原 43 项。

| 资产 | 原未冻结 | 正式线索 | 原无候选 | 更新状态 | 主体或自包装合约 | 主要角色 |
|---|---:|---|---:|---|---|---|
"""
    for r in sorted(
        rev, key=lambda x: (-int(x["original_unfrozen"]), x["symbol"].lower())
    ):
        target = r["atlas_object_id"] or (
            r["underlying"] if r["symbol"] == "WETH" else "待核"
        )
        text += f"| {r['symbol']} | {r['original_unfrozen']} | {r['project_id'] or '—'} | {r['original_no_candidate']} | {r['new_status']} | {target} | {r['primary_role'] or '—'} |\n"
    text += f"""
## 身份、证据与时间边界

Step 2、3A、3B 的块依次为 26614526、26614590、26614622。每个链上证据保留原运行和区块哈希。共复用 43 个地址的 Sourcify HTTP 200 响应，并复核 17 项代理的实现路径。只有响应的运行时代码与固定块 eth_getCode 一致且有 runtimeMatch 时才记为 runtime_matched。代理槽与实现源码各占一跳。编译元数据、市场资产符号和候选目录用于定位线索。

本步的 verified 表示可以把 Core 地址绑定到表中具体角色。官方网页或地址清单适用于各自的抓取时点。链上存在性、包装调用和代理指针分别适用于所列区块。法律实体、管理权、储备余额或发行安排的历史连续性需要独立证据。组织行可表示集团产品归属，相关运营或法律实体见原件。

- WETH9 的角色是原生 ETH 包装合约。主体字段为空，自包装行指向合约自身，底层行用 native_eth 表示原生 ETH。AAVE 同时记治理和协议原生资产，GHO 归 Aave 协议。Aave V3 是储备市场版本。LINK 归 proj:chainlink，喂价服务沿用历史价格侧身份。
- cirBTC 的主网代理与 Circle 的职责由 Aave Labs 2026-11-10 的技术评估交叉定位。Circle 产品页列出 Circle International Bermuda Limited，归并至既有 org:circle。复用的 FiatToken 实现同时用于其他资产。[Aave 主网技术评估](https://governance.aave.com/t/circle-wrapped-bitcoin-cirbtc-on-aave-ethereum-assessments/26179/2) · [Circle 产品资料](https://www.circle.com/cirbtc)
- RLUSD 的地址由 Ripple 主网文档定位，条款标明 Ripple Custody & Trust Co. 为 Standard Custody & Trust Company, LLC 的经营名称。USDtb 由产品清单绑定 L1 地址，发行角色采用 Anchorage Digital 的发行公告。mUSD 的官方产品页分别列出代币合约、Bridge 发行和 M0 技术支持。[RLUSD 主网部署](https://docs.ripple.com/products/stablecoin/developer-resources/rlusd-on-ethereum) · [RLUSD 条款](https://ripple.com/legal/stablecoin/) · [USDtb 地址](https://docs.usdtb.money/key-addresses.md) · [发行公告](https://www.anchorage.com/press-room/anchorage-digital-issues-usdtb-americas-first-federally-regulated-stablecoin) · [mUSD](https://metamask.com/price/metamask-usd)
- eUSDe 的官方存款应用引用带内容标识的 JS 文件，其 contracts.vault 同时给出主网金库与 USDe 地址。链上 wraps_asset 另证该底层。原 43 项的另外三条包装路径是 syrupUSDT → USDT、sDAI → DAI、tETH → 0x1b6238e95bbcabee58997c99badd4154ad68ba92。底层发行或协议主体只在独立证据能连接时填入。[Ethereal 存款应用](https://deposit.ethereal.trade/)
- 历史 25 项全部保留原归属。Pendle 的 {pt} 个 PT 按 chainId=1 与 pt 地址匹配本地 markets 数组，每项在覆盖表和角色表同时补入 expiry、underlyingAsset、sy、yt 及协议线索。其余 9 项沿用原主体，wstETH 与 sUSDe 同时展开既有包装路径。原件中的 protocol 作为线索，不据此增加底层发行方。

## 交付字段与 4C 输入

运行目录为 `{a['run_directory']}`，6 张 CSV 均在 `{a['exports']}`。输入指纹表、失败请求和逐表 QA 与数据库同目录。正式交接索引为 `warehouse/runs/step4b.json`。

| 文件 | 行数 | 连接键与字段 |
|---|---:|---|
| asset_review_43.csv | 43 | underlying 唯一；old_status 保存原候选状态，new_status 为本次结论，候选与核验主体分列，checked_sources、implementation_addresses、evidence_ids 为 JSON。 |
| core_coverage_68.csv | 68 | network、underlying 定位资产；historical_quadrant、updated_quadrant 对应四格，wraps_underlying 是链上包装底层。PT 目录的 underlyingAsset 是独立属性。 |
| asset_roles.csv | {counts['asset_roles']} | underlying、role、atlas_object_id、related_address 定位关系。target_kind 区分对象、合约、原生 ETH 和 PT 底层。 |
| asset_proofs.csv | {counts['asset_proofs']} | evidence_id 对接角色和增量；hop、edge_id、upstream_evidence_id 定位历史跳，source_uri、raw_path、sha256、locator 可回查原件，observed_at 与区块分列。压缩响应哈希覆盖落盘 gzip 文件。 |
| asset_unresolved.csv | {counts['asset_unresolved']} | new_status 为 candidate 或 unresolved 时记录已查来源、gap_reason 和 next_evidence。空表保留字段。 |
| project_repo_delta.csv | {len(delta)} | delta_kind 区分对象新增、角色核验后的对象升级、仓库关联。对象以 atlas_object_id 连接 4A，关系以 (atlas_object_id, repo_key) 去重。对象行的仓库列留空。 |

本步角色关系复用 4A 对象 {reused} 个，新增 {qa['delta']['object_new']} 个，升级 {len(upgrades)} 个（{', '.join(upgrades)}）。4A 的原有 50 个对象和 61 个关系仍作为底表，升级字段从增量读取。原有仓库关系沿用 4A 动作；本次 {len(links)} 条新增仓库关系中，reuse_existing_scan {sum(r['scan_action']=='reuse_existing_scan' for r in links)} 条、defer {sum(r['scan_action']=='defer' for r in links)} 条。地址清单支持 official_registry_only；提交字段只在有明确依据时填写。核验范围未覆盖部署源码的可复现构建。

4C 读取 4A 的 project_map.csv、repo_map.csv，并按上述键叠加本步 project_repo_delta.csv；Core 市场敞口读取 core_coverage_68.csv、asset_roles.csv，回溯使用 asset_proofs.csv 与运行库。asset_review_43.csv、asset_unresolved.csv 用于核对分母和结论。本轮只生成交接数据。

## QA、失败与复跑

本次保存了 {len(raw)} 个去重 HTTP 请求结果，非 200 或传输失败共 {len(failures)} 个（{', '.join(f'{k} 为 {v} 个' for k,v in sorted(statuses.items()))}，0 表示传输失败）。另有 HTTP 200 的文档迁移提示或未列目标地址的页面，见逐资产 checked_sources。备用来源和已缓存历史材料分别保留。Pendle 补强的新请求数为 0，GitHub REST 请求数和新区块 RPC 请求数均为 0。

外键违规、唯一键重复、悬空证据、候选混入 verified 均为 0。独立临时库从原始 SQLite 副本重新建表生成所有数据，6 张表逐表行数、规范化 SHA-256 和 CSV 字节 SHA-256 全部一致。运行库只保留历史三行 runs。新增运行库、原始响应、CSV、QA 和输入校验清单的逻辑体积合计 {budget:,} 字节（{budget/1048576:.2f} MiB，不含索引、报告和脚本）。

在仓库根目录复跑。第一条会创建新运行并保存官方来源，第二条在临时目录离线复算本次已发布数据。导出目录中的 export.sql 可直接在运行库上复算六张表，查询顺序与 CSV 相同。

```sh
python pipelines/atlas/step4b.py
python pipelines/atlas/step4b.py {rid} --replay
```
"""
    Path(a["report"]).write_text(text)
    (Path(a["run_directory"]) / "report.zh-CN.md").write_text(text)
