"""Reconstruct the market graph from archived requests, registry files and disclosures."""

import json
import re
from pathlib import Path
from bs4 import BeautifulSoup
from common import BASE, BOOK, NET, ROLES, W, ZERO, constants, digest, load, rpc_result
from markets_collect import snapshot
from parse import MARKET, dep
from qa import require


def market_id(name):
    return (
        MARKET
        if name == "Ethereum"
        else MARKET.rsplit(":", 1)[0] + ":" + name.removeprefix("Ethereum").lower()
    )


def candidates(old):
    text = Path(old["files"]["ethereum"]["path"]).read_text()
    result = []
    for key, body in re.findall(
        r"export const (\w+): PoolConfig = \{(.*?)\n\};", text, re.S
    ):
        chain = re.search(r"chainId: ChainId\.(\w+)", body)[1]
        name = re.search(r"name: '(\w+)'", body)[1]
        status = (
            "included" if chain == "mainnet" and "v3" in key.lower() else "excluded"
        )
        result.append(
            dict(
                config=key,
                name=name,
                chain=chain,
                status=status,
                reason=(
                    "独立 Provider/Pool"
                    if status == "included"
                    else ("测试网" if chain != "mainnet" else "Aave V2")
                ),
            )
        )
    require(
        {r["name"] for r in result if r["status"] == "included"} == set(old["markets"]),
        "candidate universe",
    )
    return result


def parties(files, assets):
    markets = (
        json.loads(load(files["pendle-markets"]["path"])["body"])["markets"]
        if "pendle-markets" in files
        else []
    )
    for i, r in enumerate(markets):
        pt = r["pt"].removeprefix("1-")
        if r["chainId"] == 1 and r["pt"] == "1-" + pt and pt in assets:
            yield pt, "pendle", "project", "Pendle", "provided_by", "principal_token", "pendle-markets", f"$.markets[{i}].pt"
    rules = [
        (
            "lido-governance",
            "lido",
            "project",
            "Lido",
            "governance_token",
            "0x5a98fcbea516cf06857215779fd812ca3bef1b32",
            "LDO token governs",
        ),
        (
            "ethena",
            "ethena",
            "project",
            "Ethena",
            "protocol_dollar",
            "0x4c9edd5852cd905f086c759e8383e09bff1e68b3",
            "USDe Token Contract: https://etherscan.io/address/{a}",
        ),
        (
            "ethena",
            "ethena",
            "project",
            "Ethena",
            "staking_share",
            "0x9d39a5de30e57443bff2a8307a4256c8797a3497",
            "sUSDe Token Contract: https://etherscan.io/address/{a}",
        ),
        (
            "liquity",
            "liquity",
            "project",
            "Liquity",
            "protocol_stablecoin",
            "0x5f98805a4e8be255a32880fdec7f6728c6568ba0",
            "lusdToken {a}",
        ),
        (
            "coinbase",
            "organization:coinbase",
            "organization",
            "Coinbase",
            "wrapped_btc",
            "0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf",
            "cbBTC Ethereum {a}",
        ),
        (
            "paxos",
            "organization:paxos",
            "organization",
            "Paxos",
            "native_issuer",
            "0x6c3ea9036406852006290770bedfcaba0e23a0e8",
            "PayPal USD is issued by Paxos",
        ),
    ]
    for key, node, kind, label, role, a, phrase in rules:
        if key not in files or a not in assets:
            continue
        body = load(files[key]["path"])["body"].lower()
        txt = " ".join(BeautifulSoup(body, "html.parser").stripped_strings)
        phrase = phrase.lower().format(a=a)
        if phrase in txt and (a in txt or "etherscan.io/token/" + a in body):
            yield a, node, kind, label, (
                "issued_by" if role == "native_issuer" else "provided_by"
            ), role, key, phrase + " / " + a


def reconstruct(cx, m, old):
    rid = m["run_id"]
    run = W / "runs" / rid
    for manifest in ["sha256.json", "party_sha256.json"]:
        for p, h in load(run / manifest).items():
            require(digest(p) == h, "input checksum " + p)
    require(
        m["collected"] and m["address_book_commit"] == old["address_book_commit"],
        "run inputs",
    )
    candidates(old)
    cx.execute("BEGIN IMMEDIATE")

    def put(table, *values):
        cx.execute(
            "insert or ignore into "
            + table
            + " values ("
            + ",".join("?" for _ in values)
            + ")",
            values,
        )

    prior = cx.execute("select block_hash from runs where run_id=?", (rid,)).fetchone()
    require(not prior or prior[0] == m["block_hash"], "run collision")
    put(
        "runs",
        rid,
        NET,
        m["block_number"],
        m["block_hash"],
        m["observed_at"],
        str(run / "manifest.json"),
        "running",
    )

    def ev(key, url, loc, path):
        put("evidence", rid, key, url, loc, path, digest(path))
        return key

    def node(a):
        require(a and a != ZERO, "invalid address")
        put("nodes", dep(a), "deployment", a, NET, a)
        return dep(a)

    def edge(s, rel, o, proof, role="", asset=None, grade="onchain_state", scope=""):
        key = "|".join([s, rel, o, asset or "", role, scope])
        put("edges", rid, key, s, rel, o, asset, "verified")
        put("edge_attributes", rid, key, role, grade)
        for k in proof:
            put("edge_evidence", rid, key, k)

    def read(items):
        values = []
        for key, method, params in items:
            ref = m["observations"][key]
            v, q, url = rpc_result(ref)
            expected = params + [dict(blockHash=m["block_hash"], requireCanonical=True)]
            require(
                q["params"] == expected
                and q["method"] == method
                and url in m["anchors"],
                "invalid request " + key,
            )
            ev(key, url, "JSON-RPC id=" + str(ref["id"]) + " result", ref["path"])
            put("observations", rid, key, m["block_hash"], method, json.dumps(expected))
            values.append(v)
        return values

    markets, impl = snapshot(old, read)
    repo = old["files"]["book-repo"]
    metadata = json.loads(load(repo["raw"])["body"])
    require(
        metadata["full_name"].lower() == BOOK and metadata["id"] == old["repo_id"],
        "repository identity",
    )
    repo_node = "github:" + str(metadata["id"])
    put("nodes", repo_node, "repository", BOOK, None, None)
    repo_ev = ev("book-repo", repo["url"], "$.id, $.full_name", repo["raw"])
    for name, (roots, configs) in markets.items():
        mid = market_id(name)
        put("nodes", mid, "market", name, None, None)
        f = old["files"][old["markets"][name]["library"]]
        registry = constants(f["path"])
        pref = name + ":"
        provider = pref + "provider"
        reg = ev(
            pref + "registry",
            f["url"],
            "library " + old["markets"][name]["library"],
            f["path"],
        )
        require(registry[ROLES[0]] == roots[ROLES[0]], "registry provider")
        edge(
            "aave-v3",
            "has_market",
            mid,
            [reg, provider, pref + "POOL"],
            grade="official_registry",
        )
        edge(
            mid,
            "has_repository",
            repo_node,
            [reg, repo_ev, provider],
            "address_registry",
            grade="official_registry",
        )
        for role, a in roots.items():
            proof = [
                provider if role == ROLES[0] else pref + role,
                "code:" + a,
                "slot:" + a,
            ]
            if registry[role] == a:
                proof.append(reg)
            src = m["files"].get("src-" + a)
            if src:
                data = json.loads(load(src["path"])["body"])
                if (
                    str(data["chainId"]) == "1"
                    and data["address"].lower() == a
                    and data["runtimeMatch"] in ("match", "exact_match")
                    and data["runtimeBytecode"]["onchainBytecode"].lower()
                    == rpc_result(m["observations"]["code:" + a])[0]
                ):
                    proof.append(
                        ev(
                            "src:" + a,
                            src["url"],
                            data["compilation"]["fullyQualifiedName"]
                            + " / "
                            + data["runtimeMatch"],
                            src["path"],
                        )
                    )
            edge(mid, "has_component", node(a), proof, role)
            edge(dep(a), "deployed_on", NET, ["code:" + a])
            if a in impl:
                b = impl[a]
                edge(
                    dep(a),
                    "has_implementation",
                    node(b),
                    ["code:" + a, "slot:" + a, "code:" + b],
                )
                edge(dep(b), "deployed_on", NET, ["code:" + b])
        for a, (at, source) in configs.items():
            edge(
                mid,
                "lists_asset",
                node(a),
                [pref + "reserves"] + (["code:" + a] if name == "Ethereum" else []),
            )
            edge(
                dep(a),
                "has_reserve_token",
                node(at),
                [pref + "tokens:" + a, pref + ROLES[-1], pref + "reserves"],
                "aToken",
                scope=mid,
            )
            if source:
                edge(
                    mid,
                    "uses_oracle",
                    node(source),
                    [pref + "source:" + a, pref + "ORACLE"],
                    asset=dep(a),
                )
    files = load(run / "party_sources.json")["files"]
    for a, n, kind, label, rel, role, k, loc in parties(files, markets["Ethereum"][1]):
        put("nodes", n, kind, label, None, None)
        f = files[k]
        e = ev(k + ":" + a, f["url"], loc, f["path"])
        edge(
            dep(a),
            rel,
            n,
            [e, "code:" + a, "Ethereum:reserves"],
            role,
            grade="official_docs",
        )
    cx.execute("update runs set status='complete' where run_id=?", (rid,))
    return markets, impl
