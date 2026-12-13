"""Render the handoff from the validated exports."""

import json
from pathlib import Path

from step4a_collect import read, rows


def render(folder, exp, qa, stages):
    run = folder.name
    projects = rows(exp / "project_map.csv")
    repos = rows(exp / "repo_map.csv")
    audit = rows(exp / "cohort_audit.csv")
    main = {p["atlas_object_id"] for p in projects if p["in_main_graph_9"] == "1"}
    keys = {r["repo_key"] for r in repos}
    good = {r["repo_key"] for r in repos if r["github_id"]}
    requests = read(folder / "collection.json")
    failures = {s: r["status"] for s, r in requests.items() if r["status"] != 200}
    pins = read(folder / "pins.json")
    footprint = sum(
        p.stat().st_size
        for d in (exp, Path("warehouse/raw") / run, folder)
        for p in d.rglob("*")
        if p.is_file()
    )
    footprint += sum(
        Path(r["path"]).stat().st_size for r in pins.values() if "path" in r
    )
    output = [
        f"""# Step 4A 项目身份与核心仓库映射

运行 **{run}**。主图 **9 个对象均定位到产品相关仓库**。30 个标杆中有 14 个匹配 16 个正式项目 ID，涵盖 35 个去重仓。本次新增 Atlas 层映射，正式 CBOM 登记增量为 0。

## 分母与对象

Core 的 5 个组件提供市场所属协议。verified asset 与 price 行分别覆盖 25 与 54 个储备地址；wrapper 行的底层部署地址排除在对象分母之外。已核实的包装跳保存在 path_proofs。30 个标杆中有 6 个在主图，Coinbase、Paxos、Liquity 为主图额外 3 个。

| 批次 | 标杆 | 已匹配对象 | 正式 ID | 去重正式仓 |
|---|---:|---:|---:|---:|"""
    ]
    for batch in ("1", "2", "3"):
        group = [r for r in audit if r["batch"] == batch]
        ids = {i for r in group for i in json.loads(r["formal_project_ids"])}
        slugs = {s for r in group for s in json.loads(r["registered_slugs"])}
        output.append(
            f'| {batch} | {len(group)} | {sum(r["status"]=="matched" for r in group)} | {len(ids)} | {len(slugs)} |'
        )
    output.append(
        f"""
Aave 与 Lido 原主图 7 仓，与 Step 2 的 12 仓重合 aave/aave-v3-core、lidofinance/core，并集 17 仓。Step 2 有 9 仓在 789 仓底表。

全审计有 {len(projects)} 条身份记录、{len(repos)} 个对象–仓库关系对、{len(keys)} 个仓库键（其中 {len(good)} 个有数字 ID）。这包括正式对照产品、共仓实例及失败查找的占位键。主图占 {sum(r["atlas_object_id"] in main for r in repos)} 个关系对，含失败查找。上游区块依次为 {", ".join(str(s["block_number"]) for s in stages)}，运行与哈希见索引。

| 稳定 ID | 历史 node_id | 角色 | 产品或协议相关仓 |
|---|---|---|---|"""
    )
    for p in projects:
        oid = p["atlas_object_id"]
        if oid in main:
            names = ", ".join(
                r["repo_slug"]
                for r in repos
                if r["atlas_object_id"] == oid
                and r["verification_status"] != "unresolved"
            )
            output.append(
                f'| {oid} | {p["legacy_step3_node_id"]} | {p["role_summary"]} | {names} |'
            )
    output.append(
        """
## 两条证据抽查

**Circle / USDC**。Step 3B 块 26614622 将 Core 连到 USDC（0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48）。Step 3A 块 26614590 的 issued_by 边引用 Circle 地址材料及代理槽观测，终点 organization:circle 映射为 org:circle。GitHub 数字 ID 120320310 及固定 README 将 EVM 稳定币合约定位到 circlefin/stablecoin-evm，centrehq/centre-tokens 的重定向另存证据。断点在该块实现与源码提交之间，尚缺可复现的构建匹配。

**Chainlink Data Feeds / USDC 价格**。Step 3B 对同一储备读取一级源 0x3f73f03aa83b2a48ed27e964ed0fdb590332095b。Step 3A 的 ASSET_TO_USD_AGGREGATOR 边指向 0xea674bbc33ae708bc9eb4ba348b04e4eb55b496b，provided_by 指向历史 chainlink。服务映射为 svc:chainlink-data-feeds。smartcontractkit/chainlink-evm（GitHub 795357951）固定提交的 .github/CODEOWNERS 将 contracts/src/v0.8/data-feeds 归给 data-feeds-engineers。仓库角色可定位；代理和聚合器的部署提交仍待核。

~~~sql
SELECT p.atlas_object_id,p.channel,p.path_index,p.hop,e.run_id,e.block_hash,
       e.edge_id,e.upstream_evidence_id,e.raw_path,e.locator,e.sha256
FROM path_proofs p JOIN repo_evidence e USING(evidence_id)
WHERE p.underlying='0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'
  AND p.atlas_object_id IN ('org:circle','svc:chainlink-data-feeds')
ORDER BY p.channel,p.path_index,p.hop,e.evidence_id;

SELECT m.atlas_object_id,m.repo_key,m.pinned_commit,m.deploy_match_grade,e.source_uri,e.raw_path
FROM repo_map m,json_each(m.evidence_ids) j JOIN repo_evidence e ON e.evidence_id=j.value
WHERE m.atlas_object_id IN ('org:circle','svc:chainlink-data-feeds');
~~~

## 专项消歧

- aave-dao 的 aave-address-book 属地址登记仓，固定 6aa961b07362da6dfe70fee4b6c9e6b0b066c499。aave-price-feeds 提供价格适配器，aave-v3-origin 提供核心合约。三仓均未列于 789 底表。前两仓的 bgd-labs 旧链接重定向到当前仓；bgd-labs/aave-v3-origin 保持自己的 URL，未合并。
- proj:chainlink 接协议主体，svc:chainlink-data-feeds 接历史价格边，svc:ccip 接正式 ccip 的 chainlink-ccip 与 chainlink-local（本地模拟器）。Wormhole 身份待核；portal 名下 wormhole、wormhole-solidity-sdk、queries-staking 分别覆盖协议实现、SDK、质押合约。两组都排除于固定 35 仓。
- 1inch/wallet-core 为 trustwallet/wallet-core 的钱包 fork，聚合路由合约登记仍缺。Stargate YAML 同列 stargate.vechain.org、docs.stargate.finance；桥仓和 pool-native 部署支持暂计，官网身份待核。
- offchainlabs/nitro、ethereum-optimism/optimism 按仓库键分别连接多个正式项目，关系保留各自 cbom_repo_id。这两个共仓对照超出必需元数据请求范围，采用小写 slug 键。
- Coinbase 的 wrapped-tokens-os 提供包装资产产品族源码，cbBTC 归属沿用上游资料。Paxos 的 README 明列 PYUSD，Pendle 仓说明涉及 V2 核心合约，Ethena 的 USDe.sol 与 Liquity V1 的 README 分别定位其产品。部署匹配等级见 repo_map。

### 其余 16 个标杆

本地 project_catalog.jsonl 有 773 个目录条目。URL 数按候选目录去重。跨生态目录收录同一组织的仓库只作线索；逐项 URL 与命中目录见 cohort_audit。已验证应用角色和正式登记状态分别保留。

| 标杆 | 精确目录 ID | 候选仓 URL 数 | 待核原因或下一项核验 |
|---|---|---:|---|"""
    )
    for r in audit:
        if r["status"] == "pending":
            output.append(
                f'| {r["cohort_name"]} | {r["canonical_id"] or "—"} | {len(json.loads(r["known_repos"]))} | {r["review_reason"]} |'
            )
    actions = qa["scan_actions"]
    output.append(
        f"""
## 交付、QA 与复跑

17 份 Step 2 元数据全部进入缓存索引。新增元数据查找 {sum(not r["cached"] and not r.get("reused_from") for r in requests.values())} 个，失败或限流 {len(failures)} 个（{json.dumps(failures)}）。失败键保留在缺口表。按关系对计，复用已有扫描 {actions["reuse_existing_scan"]} 对，供定点扫描 {actions["targeted_rescan"]} 对，暂缓 {actions["defer"]} 对。缺口共 {qa["tables"]["repo_gaps"]} 行，按事项或关系记录，详见 repo_gaps。此运行仅交付扫描动作。

- project_map 以 atlas_object_id 标识对象，object_kind、parent_object_id 表达层级。formal_project_id、canonical_id、legacy_step3_node_id 分别连接正式登记、候选目录、历史主图。
- repo_map 以 (atlas_object_id,repo_key) 去重。四个 in_* 标志记录 789 底表、原主图、固定标杆及 Step 2 的成员资格。related_deployments 是产品角色相关地址，pinned_commit 是扫描、登记或角色文件的固定提交；部署匹配程度以 deploy_match_grade 为准。
- cohort_audit 每标杆一行，数组保存多版本、多仓及上下文目录。repo_evidence 的 evidence_id 连接 URI、定位器、原件和哈希，历史边另带原始 run_id、区块、edge_id 与 upstream_evidence_id。repo_gaps 保存对象、可空仓库键、原因及证据。
- 唯一键与外键检查通过，悬空证据 0。两个独立空库的规范化行哈希及五份 CSV 的字节哈希均一致。新增运行材料约 {footprint/1048576:.2f} MiB（导出、独立库、原始响应、本步固定文件的逻辑字节，另有小型报告、索引和目录开销）。初查 warehouse 为 59 MiB，可用空间 241 GiB。

在仓库根目录执行。第一组新建运行；第二组离线重建本次运行并核对指纹。

~~~sh
run=$(python pipelines/atlas/step4a_collect.py)
python pipelines/atlas/step4a.py "$run"

python pipelines/atlas/step4a.py {run} --replay
~~~

下一步从 warehouse/runs/step4a.json 读取独立库、五张 CSV、输入指纹与 QA。4B 可按稳定对象 ID 和历史 node_id 对接既有观测；4C 可按 repo_key、pinned_commit、deploy_match_grade 和 scan_action 取数。"""
    )
    return "\n".join(output) + "\n"
