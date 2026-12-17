"""Offline, transactional replay from checksum-sealed input files."""

import argparse
import json
from pathlib import Path
from common import (
    BASE,
    GETTERS,
    NET,
    ROLES,
    W,
    ZERO,
    address,
    constants,
    db,
    digest,
    load,
    reserves,
    rpc_result,
    symbol,
    words,
)

MARKET = "market:aave-v3:eip155:1:core"


def dep(a):
    return NET + ":" + a


def unpack(m, cx):
    rid = m["run_id"]
    run = W / "runs" / rid
    if not m.get("collected") or m["failures"]:
        raise ValueError("collection incomplete")
    for file, expected in load(run / "sha256.json").items():
        if digest(file) != expected:
            raise ValueError("checksum mismatch: " + file)
    cx.executescript(Path("schema/atlas.sql").read_text())
    cx.executescript((BASE / "schema_ext.sql").read_text())

    def insert(table, *xs):
        cx.execute(
            "INSERT OR IGNORE INTO "
            + table
            + " VALUES ("
            + ",".join("?" for _ in xs)
            + ")",
            xs,
        )

    def node(n, kind, label, addr=None, props=None):
        insert("nodes", n, kind, label, NET if addr else None, addr)
        if props:
            insert("node_attributes", rid, n, json.dumps(props))
        return n

    def deployment(a, **props):
        if a == ZERO:
            raise ValueError("zero deployment")
        return node(dep(a), "deployment", a, a, props)

    def edge(s, rel, o, proof, role=None, asset=None, grade="onchain_state"):
        key = "|".join([s, rel, o, asset or "", role or ""])
        insert("edges", rid, key, s, rel, o, asset, "verified")
        for e in proof:
            insert("edge_evidence", rid, key, e)
        insert("edge_attributes", rid, key, role, grade)

    def ev(key, url, loc, path):
        insert("evidence", rid, key, url, loc, path, digest(path))

    block = m["block_hash"]
    if cx.execute(
        "SELECT 1 FROM runs WHERE run_id=? AND block_hash<>?", (rid, block)
    ).fetchone():
        raise ValueError("conflicting run identity")
    cx.execute("BEGIN IMMEDIATE")
    insert(
        "runs",
        rid,
        NET,
        m["block_number"],
        block,
        m["observed_at"],
        str(run / "manifest.json"),
        "running",
    )

    def header(ref):
        value, q, url = rpc_result(ref)
        if value["hash"] != block or int(value["number"], 16) != m["block_number"]:
            raise ValueError("header mismatch")
        return q, url

    if header(m["finalized"])[0]["params"] != ["finalized", False]:
        raise ValueError("missing finalized header")
    for url, (chain, by_number) in m["anchors"].items():
        v, q, chain_url = rpc_result(chain)
        if (v, q["method"], chain_url) != ("0x1", "eth_chainId", url) or header(
            by_number
        ) != (
            dict(
                id=1,
                jsonrpc="2.0",
                method="eth_getBlockByNumber",
                params=[hex(m["block_number"]), False],
            ),
            url,
        ):
            raise ValueError("endpoint anchor mismatch")
    cache = {}

    def result(key, method, params):
        v, q, url = rpc_result(m["observations"][key])
        expected = params + [dict(blockHash=block, requireCanonical=True)]
        if (q["method"], q["params"]) != (method, expected) or url not in m["anchors"]:
            raise ValueError("RPC evidence mismatch: " + key)
        ref = m["observations"][key]
        ev(key, url, "JSON-RPC id=" + str(ref["id"]) + " result", ref["path"])
        insert("observations", rid, key, block, method, json.dumps(expected))
        return v

    def call(key, to, calldata):
        return result(key, "eth_call", [dict(to=to, data="0x" + calldata)])

    def one(value):
        (word,) = words(value)
        return word

    def code(a):
        k = "code:" + a
        if a not in cache:
            raw = bytes.fromhex(result(k, "eth_getCode", [a])[2:])
            if not raw:
                raise ValueError("empty code " + a)
            cache[a] = True
            edge(deployment(a), "deployed_on", NET, [k])
        return k

    node(NET, "network", "Ethereum mainnet", props=dict(legacy="evm:1"))
    node("aave-v3", "project", "Aave V3")
    node(MARKET, "market", "Ethereum Core")
    f = m["files"]["AaveV3Ethereum"]
    c = constants(f["path"])
    for role in ROLES:
        ev("registry:" + role, f["url"], role, f["path"])
    provider = c[ROLES[0]]
    roots = {
        k: address(one(call(k, provider, getter))) for k, getter in GETTERS.items()
    }
    if address(one(call("provider", roots["POOL"], "0542975c"))) != provider:
        raise ValueError("Pool provider mismatch")
    roots[ROLES[0]] = provider
    for role, a in roots.items():
        proofs = [role if role in GETTERS else "provider", code(a)]
        if c[role] == a:
            proofs.append("registry:" + role)
        edge(MARKET, "has_component", dep(a), proofs, role)
    edge(
        "aave-v3",
        "has_market",
        MARKET,
        ["registry:" + ROLES[0], "provider", "POOL"],
        grade="official_registry",
    )
    assets = reserves(call("reserves", roots["POOL"], "d1946dbc"))
    screen = load(m["screening"]["path"])
    mapped = {r["underlying"]: r for r in screen["rows"]}
    if set(mapped) != set(assets):
        raise ValueError("screening incomplete")
    for a in assets:
        arg = a[2:].zfill(64)
        sym = symbol(call("symbol:" + a, a, "95d89b41"))
        dec = one(call("decimals:" + a, a, "313ce567"))
        cfg = one(call("config:" + a, roots["POOL"], "c44b11f7" + arg))
        if not sym or dec != ((cfg >> 48) & 255):
            raise ValueError("invalid token metadata " + a)
        tokens = [
            address(x)
            for x in words(
                call(
                    "tokens:" + a,
                    roots["AAVE_PROTOCOL_DATA_PROVIDER"],
                    "d2493b6c" + arg,
                )
            )
        ]
        at, st, vt = tokens
        src = address(one(call("source:" + a, roots["ORACLE"], "92bf2be0" + arg)))
        backing = code(a)
        edge(MARKET, "lists_asset", dep(a), ["reserves", backing])
        if src != ZERO:
            edge(
                MARKET,
                "uses_oracle",
                deployment(src),
                ["ORACLE", "source:" + a],
                asset=dep(a),
            )
        for role, t in zip(
            ["aToken", "stableDebtToken", "variableDebtToken"], tokens, strict=True
        ):
            if t != ZERO:
                edge(
                    dep(a),
                    "has_reserve_token",
                    deployment(t),
                    ["tokens:" + a, "AAVE_PROTOCOL_DATA_PROVIDER"],
                    role,
                )
        insert(
            "reserve_snapshots",
            rid,
            MARKET,
            dep(a),
            sym,
            dec,
            (cfg >> 56) & 1,
            (cfg >> 57) & 1,
            (cfg >> 60) & 1,
            hex(cfg),
            at if at != ZERO else None,
            vt if vt != ZERO else None,
            st if st != ZERO else None,
            src if src != ZERO else None,
            json.dumps(
                [
                    k + ":" + a
                    for k in [
                        "symbol",
                        "decimals",
                        "config",
                        "tokens",
                        "source",
                        "code",
                    ]
                ]
            ),
        )
        row = mapped[a]
        insert(
            "asset_screening",
            rid,
            dep(a),
            row["status"],
            json.dumps(row, ensure_ascii=False),
        )
    for repo in screen["repos"].values():
        insert(
            "repository_registry",
            rid,
            repo["github_id"],
            repo["owner"],
            repo["full_name"],
            "https://github.com/" + repo["full_name"],
            repo["observed_at"],
            repo["party"],
            repo["use"],
            repo["cbom_repo_id"],
            repo["listed"],
        )
    cx.execute("UPDATE runs SET status='complete' WHERE run_id=?", (rid,))
    cx.commit()


if __name__ == "__main__":
    cli = argparse.ArgumentParser(__doc__)
    cli.add_argument("run_id")
    cli.add_argument("--db", default=str(W / "atlas.sqlite"))
    args = cli.parse_args()
    with db(args.db) as cx:
        unpack(load(W / "runs" / args.run_id / "manifest.json"), cx)
