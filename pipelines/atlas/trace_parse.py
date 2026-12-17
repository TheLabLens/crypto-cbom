"""Offline reconstruction and publication of Core configuration dependency edges."""

import argparse
import json
import re
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

from common import BASE, NET, W, db, digest, load, reserves, rpc_result, save, symbol
from parse import MARKET, dep, unpack
from qa import require, write_csv
from trace_collect import (
    CLONE,
    DOCS,
    FEEDS,
    ROLES,
    SLOTS,
    WRAPPERS,
    as_address,
    inputs,
    keccak_hex,
    selector,
)

STETH = "0xae7ab96520de3a18e5e111b5eaab095312d7fe84"


def reconstruct(cx, m, s, old):
    rid = m["run_id"]
    block = m["block_hash"]
    run = W / "runs" / rid
    require(
        m.get("collected") and m["upstream"] == s["run_id"], "collection incomplete"
    )
    hashes = load(run / "sha256.json")
    for path, sha in hashes.items():
        require(digest(path) == sha, "changed input " + path)
    anchors = m["anchors"]
    for url, (chain_ref, header_ref) in anchors.items():
        chain, req, src = rpc_result(chain_ref)
        require(
            chain == "0x1" and req["method"] == "eth_chainId" and src == url, "chain"
        )
        header, req, src = rpc_result(header_ref)
        require(
            src == url
            and req["params"] == [hex(m["block_number"]), False]
            and header["hash"] == block
            and int(header["number"], 16) == m["block_number"],
            "header",
        )
    h, req, _ = rpc_result(m.get("finalized", old["finalized"]))
    require(req["params"] == ["finalized", False] and h["hash"] == block, "finality")
    cx.executescript(Path("schema/atlas.sql").read_text())
    cx.executescript((BASE / "schema_ext.sql").read_text())
    cx.execute("BEGIN IMMEDIATE")

    def put(table, *vals):
        cx.execute(
            f"INSERT OR IGNORE INTO {table} VALUES ({','.join('?' for _ in vals)})",
            vals,
        )

    prior = cx.execute("select block_hash from runs where run_id=?", (rid,)).fetchone()
    if prior:
        require(rid.startswith("aave-step3a-") and prior[0] == block, "run collision")
        # Replace only this run's derived rows inside the replay transaction.
        for table in (
            "edge_evidence",
            "edge_attributes",
            "trace_evidence_attributes",
            "observations",
            "edges",
            "evidence",
        ):
            cx.execute("delete from " + table + " where run_id=?", (rid,))
    put(
        "runs",
        rid,
        NET,
        m["block_number"],
        block,
        m["observed_at"],
        str(run / "manifest.json"),
        "running",
    )
    require(
        cx.execute("select block_hash from runs where run_id=?", (rid,)).fetchone()[0]
        == block,
        "run collision",
    )

    def deployment(a):
        put("nodes", dep(a), "deployment", a, NET, a)
        return dep(a)

    def evidence(key, uri, loc, path, grade, result, source=None, match=None):
        put("evidence", rid, key, uri, loc, path, hashes[path])
        put(
            "trace_evidence_attributes",
            rid,
            key,
            grade,
            source,
            match,
            json.dumps(result, ensure_ascii=False),
        )
        return key

    def edge(a, rel, b, proof, role, asset=None, grade="onchain_state"):
        eid = "|".join((a, rel, b, asset or "", role))
        put("edges", rid, eid, a, rel, b, asset, "verified")
        put("edge_attributes", rid, eid, role, grade)
        for k in proof:
            put("edge_evidence", rid, eid, k)

    observed = {}
    pointers = {}
    for k, ref in m["observations"].items():
        v, req, url = rpc_result(ref)
        require(
            url in anchors
            and req["params"][-1] == dict(blockHash=block, requireCanonical=True),
            "state anchor",
        )
        observed[k] = v
        pointers[k] = (ref, req, url)
    components = old["markets"]["Ethereum"]["components"]
    for k, v in observed.items():
        ref, req, url = pointers[k]
        method = "eth_call"
        if ":" in k:
            name, a = k.split(":", 1)
            if name == "code":
                method, params = "eth_getCode", [a]
            elif name in SLOTS:
                method, params = "eth_getStorageAt", [a, SLOTS[name]]
            elif name == "source":
                params = [
                    dict(
                        to=as_address(observed["ORACLE"]),
                        data="0x92bf2be0" + a[2:].zfill(64),
                    )
                ]
            else:
                params = [dict(to=a, data="0x" + selector(name))]
        else:
            a = (
                as_address(observed["POOL"])
                if k == "reserves"
                else components[ROLES[0]]
            )
            sig = {"POOL": "026b1d5f", "ORACLE": "fca513a8", "reserves": "d1946dbc"}[k]
            params = [dict(to=a, data="0x" + sig)]
        require(
            req["method"] == method and req["params"][:-1] == params, "request " + k
        )
        result = v
        if k.startswith("code:"):
            result = {"keccak256": "0x" + keccak_hex(bytes.fromhex(v[2:]))}
        elif k == "reserves":
            result = reserves(v)
        elif k.startswith("description:") and v != "0x":
            result = symbol(v)
        evidence(
            k,
            url,
            f"JSON-RPC id={ref['id']}.result",
            ref["path"],
            "onchain_state",
            result,
        )
        put("observations", rid, k, block, method, json.dumps(req["params"]))
    gaps = []
    sources = {}
    abi = {}
    docs = {}
    for key, f in m["files"].items():
        body = load(f["path"])["body"]
        if key in DOCS:
            docs[key] = body
            continue
        if not key.startswith("src-"):
            continue
        a = key[4:]
        j = json.loads(body)
        c = j.get("compilation") or {}
        if (
            str(j.get("chainId")) != "1"
            or str(j.get("address")).lower() != a
            or j.get("runtimeMatch") not in ("match", "exact_match")
            or (j.get("runtimeBytecode") or {}).get("onchainBytecode")
            != observed.get("code:" + a)
        ):
            gaps.append(
                dict(
                    kind="source",
                    target=a,
                    reason="Sourcify runtime not matched at this block",
                )
            )
            continue
        abi[a] = {x.get("name") for x in j.get("abi", []) if x["type"] == "function"}
        sources[a] = c["name"]
        evidence(
            key,
            f["url"],
            "compilation.fullyQualifiedName + runtimeBytecode.onchainBytecode",
            f["path"],
            "verified_source",
            c["name"],
            c["fullyQualifiedName"],
            j["runtimeMatch"],
        )
        if j.get("sources"):
            for path, src in j["sources"].items():
                for i, line in enumerate(src["content"].splitlines(), 1):
                    for getter in (
                        "BASE_TO_USD_AGGREGATOR",
                        "ASSET_TO_USD_AGGREGATOR",
                        "RATIO_PROVIDER",
                    ):
                        if getter in line and (
                            ".latestAnswer()" in line
                            or ".getPooledEthByShares(" in line
                        ):
                            evidence(
                                f"line:{a}:{getter}",
                                f["url"],
                                f"sources[{path}].content:L{i}",
                                f["path"],
                                "verified_source",
                                line.strip(),
                                path,
                                j["runtimeMatch"],
                            )
    for key, error in m["failures"].items():
        gaps.append(
            dict(
                kind="source" if key.startswith("src-") else "official_docs",
                target=key.removeprefix("src-"),
                reason=error,
            )
        )
    if not m["etherscan_key_configured"]:
        gaps.append(
            dict(kind="service", target="Etherscan V2", reason="未配置 API key，跳过")
        )

    def srcproof(a):
        return ["src-" + a] if a in sources else []

    def code(a):
        return observed.get("code:" + a, "0x") != "0x"

    def pointer(name, a):
        return as_address(observed.get(name + ":" + a))

    put("nodes", MARKET, "market", "Ethereum Core", None, None)
    assets = reserves(observed["reserves"])
    feeds = {a: pointer("source", a) for a in assets}
    pool, oracle = map(as_address, (observed["POOL"], observed["ORACLE"]))
    book = old["files"]["AaveV3Ethereum"]
    hashes[book["path"]] = book["sha256"]
    evidence(
        "registry:provider",
        book["url"],
        "AaveV3Ethereum.POOL_ADDRESSES_PROVIDER",
        book["path"],
        "official_registry",
        components[ROLES[0]],
        book["path"],
    )
    for role, a in (("POOL", pool), ("ORACLE", oracle)):
        edge(MARKET, "has_component", deployment(a), ["registry:provider", role], role)
    for a, b in feeds.items():
        require(code(a) and code(b), "missing asset/source runtime " + a)
        edge(
            MARKET,
            "lists_asset",
            deployment(a),
            ["registry:provider", "POOL", "reserves", "code:" + a],
            "underlying",
        )
        edge(
            MARKET,
            "uses_oracle",
            deployment(b),
            ["registry:provider", "ORACLE", "source:" + a, "code:" + b],
            "getSourceOfAsset",
            dep(a),
        )
    implementations = {}
    for a in m["visited"]:
        if not code(a):
            continue
        clone = CLONE.fullmatch(observed["code:" + a])
        for name in (*SLOTS, "implementation", "EIP1167"):
            b = (
                ("0x" + clone[1] if clone else None)
                if name == "EIP1167"
                else pointer(name, a)
            )
            if (
                not b
                or not code(b)
                or (
                    name == "implementation"
                    and "proxy" not in sources.get(a, "").lower()
                )
            ):
                continue
            proofs = ["code:" + a, "code:" + b, *srcproof(a), *srcproof(b)]
            if name != "EIP1167":
                proofs.append(name + ":" + a)
            edge(deployment(a), "has_implementation", deployment(b), proofs, name)
            implementations[a] = b
    links = defaultdict(set)

    def known_functions(a):
        return abi.get(a, set()) | abi.get(implementations.get(a), set())

    for a in assets:
        for name in WRAPPERS:
            b = pointer(name, a)
            if not b or not code(b):
                continue
            methods = known_functions(a)
            if (name == "asset" and {"deposit", "redeem", "asset"} <= methods) or (
                name == "stETH" and {"wrap", "unwrap", "stETH"} <= methods
            ):
                edge(
                    deployment(a),
                    "wraps_asset",
                    deployment(b),
                    [
                        name + ":" + a,
                        "code:" + b,
                        *srcproof(a),
                        *srcproof(implementations.get(a)),
                    ],
                    name,
                )
            else:
                gaps.append(
                    dict(
                        kind="wrapper",
                        target=a,
                        reason=name
                        + " getter returned "
                        + b
                        + "; wrapper semantics unconfirmed",
                    )
                )
    directory = json.loads(docs.get("chainlink", "[]"))
    official = docs.get("chainlink_docs", "").lower()
    directory_trusted = DOCS["chainlink"].lower() in official

    def document(key, loc, result):
        f = m["files"][key]
        return evidence(
            key + ":" + sha256(loc.encode()).hexdigest()[:20],
            f["url"],
            loc,
            f["path"],
            "official_docs",
            result,
            loc,
        )

    catalog = {}
    if directory_trusted:
        for i, row in enumerate(directory):
            for field in ("contractAddress", "proxyAddress", "secondaryProxyAddress"):
                a = (row.get(field) or "").lower()
                if a and code(a):
                    catalog[a] = (row, i, field)
    queue = list(feeds.values())
    inspected = set()
    unknown = []
    providers = set()
    while queue:
        a = queue.pop()
        if a in inspected:
            continue
        inspected.add(a)
        is_feed = False
        if a in catalog:
            row, i, field = catalog[a]
            key = document("chainlink", f"$[{i}].{field}", row)
            link = document(
                "chainlink_docs", DOCS["chainlink"], "Ethereum feed directory"
            )
            proof = [key, link, "code:" + a]
            if "description:" + a in observed:
                proof.append("description:" + a)
            put("nodes", "chainlink", "project", "Chainlink Data Feeds", None, None)
            edge(
                deployment(a),
                "provided_by",
                "chainlink",
                proof,
                "data_feed",
                grade="official_docs",
            )
            providers.add(a)
            is_feed = True
        for name in FEEDS:
            b = pointer(name, a)
            if not b or not code(b):
                continue
            if name not in known_functions(a) and not (
                name == "aggregator" and a in catalog
            ):
                continue
            proofs = [name + ":" + a, "code:" + b, *srcproof(a)]
            line = f"line:{a}:{name}"
            if cx.execute(
                "select 1 from evidence where run_id=? and evidence_id=?", (rid, line)
            ).fetchone():
                proofs.append(line)
            edge(deployment(a), "reads_feed", deployment(b), proofs, name)
            links[a].add(b)
            if name not in ("RATIO_PROVIDER", "STETH"):
                queue.append(b)
        if sources.get(a) == "PendlePriceCapAdapter":
            unknown.append(
                dict(
                    address=a,
                    bytecode_keccak256="0x"
                    + keccak_hex(bytes.fromhex(observed["code:" + a][2:])),
                    contract=sources[a],
                    reason="已解析配置的美元 feed。PT 到期与自定义折价分支未展开。",
                )
            )
        elif not links[a] and not is_feed:
            unknown.append(
                dict(
                    address=a,
                    bytecode_keccak256="0x"
                    + keccak_hex(bytes.fromhex(observed["code:" + a][2:])),
                    contract=sources.get(a),
                    reason="无已核验的通用 feed getter 或官方 Chainlink 地址匹配",
                )
            )

    def party(key, a, node, kind, label, rel, role, proof):
        body = docs.get(key, "")
        if key.startswith("circle"):
            hit = next(
                (
                    l
                    for l in body.splitlines()
                    if re.match(r"\|\s*Ethereum\s*\|", l) and a in l.lower()
                ),
                None,
            )
        else:
            hit = a if a in body.lower() else None
        if not hit or not code(a):
            gaps.append(
                dict(kind="party", target=a, reason="官方地址或同块字节码未核验")
            )
            return
        put("nodes", node, kind, label, None, None)
        e = document(key, hit, a)
        edge(
            deployment(a),
            rel,
            node,
            [e, "code:" + a, *proof],
            role,
            grade="official_docs",
        )

    if STETH in m["visited"]:
        party(
            "lido",
            STETH,
            "lido",
            "project",
            "Lido",
            "provided_by",
            "liquid_staking",
            ["implementation:" + STETH] if STETH in implementations else [],
        )
    for key in ("circle", "circle_eurc"):
        body = docs.get(key, "")
        for a in assets:
            if a in body.lower():
                party(
                    key,
                    a,
                    "organization:circle",
                    "organization",
                    "Circle",
                    "issued_by",
                    "native_issuer",
                    ["ZeppelinOS:" + a] if pointer("ZeppelinOS", a) else [],
                )
    for party_id, info in (
        ("lido", {"project_id": "lido"}),
        ("chainlink", {"product": "Chainlink Data Feeds"}),
        ("organization:circle", {"role": "issuer"}),
    ):
        if cx.execute(
            "select 1 from edges where run_id=? and object_id=?", (rid, party_id)
        ).fetchone():
            put("node_attributes", rid, party_id, json.dumps(info))
    for r in unknown:
        gaps.append(dict(kind="adapter", target=r["address"], reason=r["reason"]))
    cx.execute("update runs set status='complete' where run_id=?", (rid,))
    require(not cx.execute("pragma foreign_key_check").fetchall(), "foreign keys")
    return unknown, gaps


def export(cx, m, s, old, unknown, gaps, qa):
    rid = m["run_id"]
    run = W / "runs" / rid
    out = W / "exports" / rid
    out.mkdir(parents=True, exist_ok=True)
    query = (BASE / "published.sql").read_text()
    (out / "published.sql").write_text(query)
    rows = [dict(r) for r in cx.execute(query, {"run": rid})]
    write_csv(out / "published.csv", rows)
    query = """SELECT p.edge_id,p.subject_id,p.relation,p.object_id,p.asset_id,a.role,
       e.evidence_id,e.source_uri,e.locator,e.raw_path,e.sha256,
       r.block_number,r.block_hash,t.grade,t.source_path,t.runtime_match,
       o.method,o.params,t.result_json
       FROM published_edges p JOIN runs r USING(run_id)
       JOIN edge_attributes a USING(run_id,edge_id)
       JOIN edge_evidence x USING(run_id,edge_id) JOIN evidence e USING(run_id,evidence_id)
       JOIN trace_evidence_attributes t USING(run_id,evidence_id)
       LEFT JOIN observations o USING(run_id,evidence_id)
       WHERE p.run_id=:run ORDER BY p.edge_id,e.evidence_id"""
    (out / "edge_proofs.sql").write_text(query + ";\n")
    write_csv(out / "edge_proofs.csv", cx.execute(query, {"run": rid}))
    write_csv(
        out / "unknown_adapters.csv",
        sorted(unknown, key=lambda r: r["address"]),
        ["address", "bytecode_keccak256", "contract", "reason"],
    )
    by_subject = defaultdict(list)
    for row in rows:
        by_subject[row["subject_id"]].append(row)
    screen = {r["underlying"]: r for r in load(old["screening"]["path"])["rows"]}
    samples = s["next_inputs"]["samples"]
    by_asset = {v["underlying"]: k for k, v in samples.items()}
    trace_paths = {}
    verified = []
    pending = []
    diffs = []
    scope = {r["object_id"] for r in rows if r["relation"] == "lists_asset"}
    other = set()
    totals = defaultdict(set)

    def walk(nodes, relations):
        seen = set()
        edges = []
        while nodes:
            root = nodes.pop()
            if root in seen:
                continue
            seen.add(root)
            for e in by_subject[root]:
                if e["relation"] in relations:
                    edges.append(e)
                    nodes.append(e["object_id"])
        return edges

    def track(a, k):
        totals[k].add(a)

    for aid in sorted(scope):
        a = aid.split(":")[-1]
        if a not in by_asset:
            other.add(a)
        roots = [
            r
            for r in by_subject[MARKET]
            if (r["object_id"] == aid and r["relation"] == "lists_asset")
            or (r["asset_id"] == aid and r["relation"] == "uses_oracle")
        ]
        price = next(r["object_id"] for r in roots if r["relation"] == "uses_oracle")
        asset_edges = walk(
            [aid], {"wraps_asset", "provided_by", "issued_by", "has_implementation"}
        )
        feed_edges = walk([price], {"reads_feed", "provided_by", "has_implementation"})
        reached = {price, *[r["object_id"] for r in feed_edges]}
        names = {
            r["object_id"]
            for r in asset_edges
            if r["relation"] in {"provided_by", "issued_by"}
        }
        price_parties = {
            r["object_id"] for r in feed_edges if r["relation"] == "provided_by"
        }
        w = [r["object_id"] for r in by_subject[aid] if r["relation"] == "wraps_asset"]
        impl = [
            r["object_id"]
            for r in by_subject[aid]
            if r["relation"] == "has_implementation"
        ]
        info = screen.get(a, {})
        if names:
            track(a, "verified_asset_party")
            if info.get("status") == "candidate":
                track(a, "candidate_to_verified_asset_party")
        else:
            pending.append(
                dict(
                    underlying=a,
                    upstream_symbol=info.get("symbol"),
                    status=info.get("status", "unresolved"),
                    candidate=info.get("party"),
                    reason=info.get("reason", "no upstream screening"),
                )
            )
        if price_parties:
            track(a, "verified_price_party")
        if "chainlink" in price_parties:
            track(a, "chainlink_price_path")
        if w:
            track(a, "wrapper_identified")
        if impl:
            track(a, "implementation_identified")
        verified.append(
            dict(
                underlying=a,
                upstream_symbol=info.get("symbol"),
                verified_asset_parties=sorted(names),
                verified_price_parties=sorted(price_parties),
                wraps=w,
                implementations=impl,
                unknown_price_nodes=sorted(
                    r["address"] for r in unknown if dep(r["address"]) in reached
                ),
            )
        )
        if a in by_asset:
            trace_paths[by_asset[a]] = dict(
                roots=roots,
                asset=asset_edges,
                price=feed_edges,
                components=[r for r in rows if r["relation"] == "has_component"],
            )
        prev = old["observations"].get("source:" + a)
        before = as_address(rpc_result(prev)[0]) if prev else None
        diffs.append(
            dict(
                pointer="getSourceOfAsset",
                asset=a,
                step2=before,
                current=price.split(":")[-1],
                changed=dep(before) != price if before else True,
            )
        )
    for a in sorted(set(screen) - {i.split(":")[-1] for i in scope}):
        diffs.append(
            dict(
                pointer="getSourceOfAsset",
                asset=a,
                step2=as_address(rpc_result(old["observations"]["source:" + a])[0]),
                current=None,
                changed=True,
            )
        )
    for key, name in (("ORACLE", "getPriceOracle"), ("POOL", "getPool")):
        prev, cur = [
            as_address(rpc_result(x["observations"][key])[0]) for x in (old, m)
        ]
        diffs.append(
            dict(pointer=name, asset=None, step2=prev, current=cur, changed=prev != cur)
        )
    for sym, data in trace_paths.items():
        require(
            any(r["object_id"] == "chainlink" for r in data["price"])
            and any(r["role"] == "aggregator" for r in data["price"]),
            "sample price incomplete " + sym,
        )
        party = "lido" if sym == "wstETH" else "organization:circle"
        require(
            any(r["object_id"] == party for r in data["asset"])
            and any(r["relation"] == "has_implementation" for r in data["asset"]),
            "sample asset incomplete " + sym,
        )
    require(set(trace_paths) == set(samples), "missing sample")
    save(
        out / "sample_paths.json",
        dict(
            run_id=rid,
            block_hash=m["block_hash"],
            scope="当前块配置与验证源码结构。未测量历史活跃度、实际调用或资金流。",
            paths=trace_paths,
        ),
    )
    write_csv(out / "asset_attributions.csv", verified)
    write_csv(
        out / "pending.csv",
        pending,
        ["underlying", "upstream_symbol", "status", "candidate", "reason"],
    )
    write_csv(out / "snapshot_diff.csv", diffs)
    write_csv(out / "gaps.csv", gaps, ["kind", "target", "reason"])

    def counts(group):
        return {k: len(v & group) for k, v in totals.items()}

    with db(":memory:") as upstream:
        unpack(old, upstream)
        previous_edges = {
            tuple(r)
            for r in upstream.execute(
                "select subject_id,relation,object_id,asset_id from published_edges where run_id=?",
                (s["run_id"],),
            )
        }
    current_edges = {
        (r["subject_id"], r["relation"], r["object_id"], r["asset_id"]) for r in rows
    }
    statistics = dict(
        reserves=len(scope),
        other_reserves=len(other),
        all_assets=counts(set.union(other, set(by_asset))),
        other_assets=counts(other),
        unpromoted_other_asset_parties=len(other - totals["verified_asset_party"]),
        unknown_adapters=len(unknown),
        gaps=len(gaps),
        gaps_by_kind={
            kind: sum(r["kind"] == kind for r in gaps)
            for kind in sorted({r["kind"] for r in gaps})
        },
        published_edges=len(rows),
        new_distinct_relations_vs_step2=(
            len(current_edges - previous_edges) if previous_edges else None
        ),
        traceable_published_edges=len(
            {
                r[0]
                for r in cx.execute(
                    "select distinct edge_id from edge_evidence where run_id=?", (rid,)
                )
            }
        ),
        pending_asset_parties={
            status: sum(r["status"] == status for r in pending)
            for status in ("candidate", "unresolved")
        },
        root_changes=sum(r["changed"] for r in diffs),
    )
    save(run / "qa.json", dict(status="pass", **qa, counts=statistics))
    artifacts = {p.stem: str(p) for p in sorted(out.glob("*")) if p.suffix != ".sql"}
    artifacts.update(
        published_sql=str(out / "published.sql"),
        edge_proofs_sql=str(out / "edge_proofs.sql"),
        database=str(W / "atlas.sqlite"),
        run_directory=str(run),
        manifest=str(run / "manifest.json"),
        raw=str(W / "raw" / rid),
        log=str(run / "run.log"),
        checksums=str(run / "sha256.json"),
        qa=str(run / "qa.json"),
    )
    index = dict(
        step="3a",
        run_id=rid,
        upstream_run_ids=[s["run_id"]],
        status="complete",
        git_commit=m["git_commit"],
        network=NET,
        block_number=m["block_number"],
        block_hash=m["block_hash"],
        address_book_commit=s["address_book_commit"],
        artifacts=artifacts,
        counts=statistics,
        next_inputs=[
            str(W / "runs/step2.json"),
            s["artifacts"]["markets"],
            s["artifacts"]["components"],
            s["artifacts"]["assets"],
            s["artifacts"]["screening"],
            *[
                artifacts[k]
                for k in (
                    "database",
                    "manifest",
                    "checksums",
                    "sample_paths",
                    "edge_proofs",
                    "asset_attributions",
                    "pending",
                    "unknown_adapters",
                    "gaps",
                    "snapshot_diff",
                    "qa",
                )
            ],
        ],
        pipeline_sha256={
            str(p): digest(p) for p in sorted(BASE.glob("*")) if p.is_file()
        },
    )
    index["snapshot_policy"] = dict(
        upstream_block=s["block_number"],
        upstream_hash=s["block_hash"],
        expired_probe=m.get("expired_probe"),
        readability_checks=m.get("readability_checks", []),
        comparison=artifacts["snapshot_diff"],
    )
    index["rerun"] = dict(
        collect="python pipelines/atlas/trace_collect.py",
        offline=f"python pipelines/atlas/trace_parse.py {rid}",
    )
    return index


def main():
    parser = argparse.ArgumentParser(__doc__)
    parser.add_argument("run_id")
    parser.add_argument("--database", default=str(W / "atlas.sqlite"))
    args = parser.parse_args()
    s, old = inputs()
    m = load(W / "runs" / args.run_id / "manifest.json")
    require(m["run_id"] == args.run_id, "manifest identity")
    from qa import logical_tables

    with db(":memory:") as replay, db(args.database) as cx:
        reconstruct(replay, m, s, old)
        unknown, gaps = reconstruct(cx, m, s, old)
        nodes = {r[0] for r in replay.execute("select node_id from nodes")}
        logical = logical_tables(replay, args.run_id, nodes)
        require(
            logical == logical_tables(cx, args.run_id, nodes), "logical replay mismatch"
        )
        require(
            [
                tuple(r)
                for r in replay.execute(
                    "select * from trace_evidence_attributes order by evidence_id"
                )
            ]
            == [
                tuple(r)
                for r in cx.execute(
                    "select * from trace_evidence_attributes where run_id=? order by evidence_id",
                    (args.run_id,),
                )
            ],
            "trace evidence replay",
        )
        require(
            not cx.execute(
                "select address from nodes where address<>lower(address) or (address is not null and length(address)<>42)"
            ).fetchall(),
            "address normalization",
        )
        qa = dict(
            offline_replay=logical,
            single_finalized_hash=m["block_hash"],
            foreign_key_violations=0,
            all_raw_sha256_verified=True,
        )
        index = export(cx, m, s, old, unknown, gaps, qa)
        cx.commit()
    if Path(args.database) == W / "atlas.sqlite":
        save(W / "runs/step3a.json", index)
    print(json.dumps(index["counts"], ensure_ascii=False))


if __name__ == "__main__":
    main()
