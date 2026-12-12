"""Publish Step 3B from a complete offline replay. Run from the repository root."""

import argparse
import json
from pathlib import Path
from common import BASE, NET, W, db, digest, load, save
from markets_parse import candidates, market_id, reconstruct
from markets_qa import validate
from qa import require, write_csv
from trace_collect import inputs


def inventory(old, src):
    rows = candidates(old)
    for r in rows:
        r["source"] = old["files"]["ethereum"]["url"]
    tree = src["files"]["book-tree"]
    listing = json.loads(load(tree["raw"])["body"])
    require(not listing["truncated"], "truncated Git tree")
    expected = {v["library"] + ".sol" for v in old["markets"].values()}
    found = set()
    for entry in listing["tree"]:
        path = Path(entry["path"])
        if (
            path.parent != Path("src")
            or "Ethereum" not in path.name
            or path.suffix != ".sol"
        ):
            continue
        eligible = path.name.startswith("AaveV3Ethereum")
        if eligible:
            found.add(path.name)
        reason = (
            "独立市场配置及市场库"
            if eligible
            else (
                "其他协议版本"
                if path.name.startswith(("AaveV2", "AaveV4"))
                else "辅助或治理库，无独立 V3 市场配置"
            )
        )
        rows.append(
            dict(
                config=str(path),
                name=path.stem,
                chain="mainnet",
                status="included" if eligible else "excluded",
                reason=reason,
                source=tree["url"],
            )
        )
    require(found == expected, "unexpected V3 market library")
    return rows


def accounting(cx, rid, table, pending, unknown):
    def distinct(sql, args=()):
        return {tuple(r) for r in cx.execute(sql, args)}

    def objects(predicate):
        q = (
            """select n.node_id from published_edges e join nodes n on n.node_id in (e.subject_id,e.object_id)
             where n.kind in ("""
            + predicate
            + ") and e.run_id"
        )
        return distinct(q + "<>?", (rid,)), distinct(q + "=?", (rid,))

    def edgekeys(op):
        # Market scope is implicit in the historical Core reserve-token snapshot.
        q = """select subject_id,relation,object_id,ifnull(asset_id,''),
          case when relation in ('has_component','has_reserve_token','provided_by','issued_by','reads_feed','wraps_asset','has_repository') then ifnull(role,'') else '' end,
          case when relation='has_reserve_token' then case when e.run_id=? then substr(e.edge_id,instr(e.edge_id,'|market:')+1) else 'market:aave-v3:eip155:1:core' end else '' end
          from published_edges e join edge_attributes using(run_id,edge_id) where e.run_id"""
        return distinct(q + op + "?", (rid, rid))

    a, b = objects("'organization','project'")
    b.update(
        (r["party"],)
        for r in table
        if r["channel"] in ("asset", "price") and r["party"]
    )
    d1, d2 = objects("'deployment'")
    e1, e2 = edgekeys("<>"), edgekeys("=")
    repo_candidates = {
        v.lower() for r in pending for v in json.loads(r["repositories"])
    }
    registry = dict(cx.execute("select lower(url),github_id from repository_registry"))
    github_candidates = {registry[url] for url in repo_candidates}
    old_repo, current_repo = objects("'repository'")
    registered_nodes = {("github:" + str(i),) for i in registry.values()}
    return {
        "项目/组织": [
            len(a & b),
            len({r["candidate"].casefold() for r in pending}),
            len(b - a),
            len(unknown),
        ],
        "仓库": [
            len(current_repo & registered_nodes),
            len(github_candidates),
            len(current_repo - old_repo),
            len(github_candidates),
        ],
        "部署": [len(d1 & d2), 0, len(d2 - d1), 0],
        "关系边": [len(e1 & e2), len(pending), len(e2 - e1), len(unknown)],
    }


def publish(rid):
    s, old = inputs()
    t = load(W / "runs/step3a.json")
    trace = load(t["artifacts"]["manifest"])
    run = W / "runs" / rid
    m = load(run / "manifest.json")
    require(m["upstream_run_ids"] == [s["run_id"], t["run_id"]], "wrong upstream")
    src = load(run / "party_sources.json")
    ex = W / "exports" / rid
    ex.mkdir(parents=True, exist_ok=True)
    report = Path("reports/expansion/aave-ethereum-step3b.zh-CN.md")
    artifacts = dict(
        report=str(report),
        database=str(W / "atlas.sqlite"),
        replay_database=str(W / "tmp/replay_check.sqlite"),
        raw=str(W / "raw" / rid),
        fixed_registry=s["artifacts"]["repos"],
        run_directory=str(run),
        exports=str(ex),
    )
    with db(W / "atlas.sqlite") as cx:
        markets, impl = reconstruct(cx, m, old)
        qa = validate(cx, m, s, old, trace, markets)
        sqls = {}
        for name in ["markets_deployments", "markets_assets", "markets_proofs"]:
            sql = (BASE / (name + ".sql")).read_text()
            for tag, id_ in dict(
                current=rid, trace=t["run_id"], registration=s["run_id"]
            ).items():
                sql = sql.replace(":" + tag, "'" + id_.replace("'", "''") + "'")
            rows = [dict(r) for r in cx.execute(sql)]
            sqls[name] = (sql, rows)
        dep = sqls["markets_deployments"][1]
        assets = sqls["markets_assets"][1]
        require(
            len(dep) == 5 * len(markets)
            and len({(r["market"], r["role"]) for r in dep}) == len(dep),
            "deployment table grain",
        )
        core = set(markets["Ethereum"][1])
        require(
            {r["underlying"] for r in assets} == core
            and len(
                {
                    (r["underlying"], r["channel"], r["relation"], r["party"])
                    for r in assets
                }
            )
            == len(assets),
            "asset table grain",
        )
        screened = {r["underlying"]: r for r in load(old["screening"]["path"])["rows"]}
        no_party = {r["underlying"] for r in assets if r["status"] == "unresolved"}
        pending, unknown = [], []
        for a in sorted(no_party):
            info = screened.get(a, {})
            party = info.get("party")
            role = info.get("role") or ""
            symbol = info.get("symbol", a)
            reason = (
                f"{symbol} 的地址簿条目只核实登记。尚缺 {party} 官方资料将主网地址 {a} 与 {role} 角色对应。"
                if party
                else f"{symbol}（{a}）仅有市场登记与合约线索，现有材料未指明可交叉核验的资产方及角色。"
            )
            row = dict(
                underlying=a,
                symbol=symbol,
                candidate=party or "",
                role=role,
                project_id=info.get("project_id"),
                canonical_id=info.get("canonical_id"),
                repositories=json.dumps(info.get("repositories", [])),
                registry_uri=info.get("registry_uri"),
                reason=reason,
            )
            if party:
                pending.append(dict(row, status="candidate"))
            unknown.append(dict(row, status="unresolved"))
        market_rows = inventory(old, src)
        counts = dict(
            markets=len(markets),
            components=len(dep),
            proxies=len(impl),
            distinct_implementations=len(set(impl.values())),
            reserves={name: len(configs) for name, (_, configs) in markets.items()},
            core_asset_rows=len(assets),
            verified_asset_parties=len(core - no_party),
            unresolved_asset_parties=len(no_party),
            candidate_assets=len(pending),
            without_candidate=len(no_party) - len(pending),
            price_party_assets=len(
                {r["underlying"] for r in assets if r["channel"] == "price"}
            ),
            wrapper_assets=len(
                {r["underlying"] for r in assets if r["channel"] == "wrapper"}
            ),
            promoted_assets=len(
                {
                    r["underlying"]
                    for r in assets
                    if r["channel"] == "asset" and r["proof_run"] == rid
                }
            ),
            published_current=cx.execute(
                "select count(*) from published_edges where run_id=?", (rid,)
            ).fetchone()[0],
        )
        counts["accounting"] = accounting(cx, rid, assets, pending, unknown)
        qa["exports"] = dict(
            distinct_core_assets=len(core),
            unique_component_rows=len(dep),
            unique_asset_relation_party_rows=len(assets),
        )
        save(run / "qa.json", qa)
        cx.commit()
    for name, (sql, rows) in sqls.items():
        (ex / (name + ".sql")).write_text(sql)
        write_csv(ex / (name + ".csv"), rows)
    for name, rows in [
        ("candidates", pending),
        ("unresolved", unknown),
        ("market_inventory", market_rows),
    ]:
        write_csv(ex / (name + ".csv"), rows)
    gaps = dict(
        asset_attribution=str(ex / "unresolved.csv"),
        upstream_adapters=t["artifacts"]["unknown_adapters"],
        unconfirmed_repositories="候选 CSV 的 repositories 列保留仓库线索；生产实现源码归属需匹配具体提交和编译产物。",
        failed_optional_sources={**m["failures"], **src["failures"]},
        endpoints="Pendle 已改用全市场官方目录。Rocket Pool 抓取页未提供可核对的资产地址。",
        etherscan="本轮使用 Sourcify v2 和公共 RPC",
    )
    save(run / "gaps.json", gaps)
    summary = [
        "# Ethereum 主网 Aave V3 市场与 Core 资产生态关联",
        "",
        f"在 Ethereum 主网（{NET}）终局块 **{m['block_number']:,}**，固定地址簿的四个市场均通过 Provider → Pool → Provider 回读。区块哈希为 `{m['block_hash']}`，地址簿提交为 `{m['address_book_commit']}`。每个市场核实了 AddressesProvider、Pool、PoolConfigurator、AaveOracle 和 ProtocolDataProvider。",
        "",
        "| 市场 | 储备 | 组件 | 已定位实现的代理 |",
        "|---|---:|---:|---:|",
    ]
    for name, (roots, cfg) in markets.items():
        summary.append(
            f"| {name} | {len(cfg)} | {len(roots)} | {sum(a in impl for a in roots.values())} |"
        )
    summary.extend(
        [
            "",
            f"表 1 共 {len(dep)} 行。Pool 和 PoolConfigurator 的 EIP-1967 实现槽均指向有运行时代码的地址，共 {len(set(impl.values()))} 个不同实现。组件列提供 Sourcify 验证合约名及匹配等级。来源仓库为地址登记仓库。非 Core 覆盖储备数组、每项 aToken 及一级价格源配置。市场候选核对表同时列出配置项与固定 Git 树中的 Ethereum 库，两类记录按独立 Provider/Pool 去重。",
            "",
            f"表 2 有 {len(assets)} 行，覆盖全部 {len(core)} 个 Core 地址。{counts['verified_asset_parties']} 项已核验资产方，其中本步晋升 {counts['promoted_assets']} 项。{counts['price_party_assets']} 项可追溯至已核验价格提供方，{counts['wrapper_assets']} 项有包装目标。{len(unknown)} 项资产方未决，其中 {len(pending)} 项有候选，另 {counts['without_candidate']} 项缺少候选。即使有价格方或包装边，资产方未决时仍保留一行 unresolved。",
            "",
            "新增资产方证据覆盖 Pendle 的 16 项本金代币、Lido 的 LDO 治理代币、Ethena 的 USDe 和 sUSDe、Liquity 的 LUSD、Coinbase 的 cbBTC，以及 Paxos 发行的 PYUSD。上游已核验的三项是 wstETH 经 stETH 关联 Lido，以及 USDC、EURC 关联 Circle。每个角色和相应官方资料可在表 2 及逐边证据明细中查到。",
            "",
            f"表 2 的 listing_run 对应本次市场登记，registration 阶段符号仅作显示。上游深度路径标明原观测区块 {trace['block_number']:,}；价格路径要求本次一级源与原观测相同。通过 listing_edge 和 path_edge_ids 在证据明细中按 run_id 查找每一跳；价格路径首跳属于本次，后续深度观测属于原运行。结果说明指定块的配置，交易活动、历史调用和资金流需另行取证。",
            "",
            "| 对象 | 已有复用 | 候选发现（待核） | 新增已核验晋升 | 未决 |",
            "|---|---:|---:|---:|---:|",
        ]
    )
    for kind, n in counts["accounting"].items():
        summary.append("| " + kind + " | " + " | ".join(map(str, n)) + " |")
    summary.extend(
        [
            "",
            "复用与新增以两个上游运行的已发布事实为基线。项目/组织按节点计，候选按不同名称计，未知身份无法去重，未决按资产归属槽位计。仓库复用指沿用一个已登记的 GitHub 数字 ID，晋升指本次有证据进入正式市场来源图的一个仓库，候选按仍待核资产附带的 GitHub 数字 ID 去重，仓库未决为这些候选与生产部署尚缺版本匹配的数量。部署限本次已发布边涉及的规范地址。关系按主语、关系、宾语、资产及有语义的角色和市场去重，候选及未决按资产方关系槽位计；含候选的未决数与候选数有重叠。",
            "",
            "## QA 与缺口",
            "",
            f"外键违规 0，规范地址重复 0，悬空证据 0。三阶段 {qa['evidence']['published']} 条正式边全部可由证据 ID 回溯至校验通过的文件。逐市场回对 {len(markets)} 个 Pool、{qa['market_isolation']['distinct_aTokens']} 个 aToken 和每项资产的 Oracle 配置。三个运行各自通过 chainId、finalized 头、哈希及状态请求检查。本次归档 {qa['single_block'][rid]['state_results']} 项成功状态观测。在独立 SQLite 中从空库重放三个运行，五张核心表与全部附属表行数、规范化行 SHA-256 与主库一致。",
            "",
            "待核资产逐项记录候选、角色、地址及缺少的证据。优先补发行方的带网络地址清单、未查明的包装器和上游定制适配器的验证源码，再按新区块取证。市场组件与实现代码可按证据回查，正式仓库边的角色为地址簿。",
            "",
            f"导出目录 `{ex}`，运行清单及 QA 位于 `{run}`。两张核心表分别为 `markets_deployments.csv`、`markets_assets.csv`，对应同名 SQL；`markets_proofs.csv` 提供逐边证据定位。",
        ]
    )
    report.write_text("\n".join(summary) + "\n")
    for p in sorted(ex.iterdir()):
        artifacts[p.stem + "_" + p.suffix[1:]] = str(p)
    for p in sorted(run.iterdir()):
        if p.is_file():
            artifacts[p.name] = str(p)
    for p in sorted(BASE.glob("markets_*")):
        artifacts[p.name] = str(p)
    save(
        W / "runs/step3b.json",
        dict(
            step="3b",
            run_id=rid,
            upstream_run_ids=m["upstream_run_ids"],
            status="complete",
            git_commit=m["git_commit"],
            network=NET,
            block_number=m["block_number"],
            block_hash=m["block_hash"],
            address_book_commit=m["address_book_commit"],
            artifacts=artifacts,
            counts=counts,
            accounting_columns=["已有复用", "候选发现", "新增已核验晋升", "未决"],
            pipeline_sha256={
                str(p): digest(p) for p in sorted(BASE.glob("markets_*")) if p.is_file()
            },
            next_inputs=[
                str(ex / "unresolved.csv"),
                str(run / "gaps.json"),
                str(ex / "markets_proofs.csv"),
            ],
            rerun=dict(
                collect="python pipelines/atlas/markets_collect.py",
                party_sources="python pipelines/atlas/markets_sources.py " + rid,
                offline="python pipelines/atlas/markets_publish.py " + rid,
            ),
        ),
    )
    print(json.dumps(counts, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(__doc__)
    parser.add_argument("run_id")
    publish(parser.parse_args().run_id)
