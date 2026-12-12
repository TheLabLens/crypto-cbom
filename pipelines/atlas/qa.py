"""Verify and export one collected Core run, including isolated offline replay."""

import argparse
import csv
import shutil
import tempfile
from collections import Counter
import hashlib
import json
import re
from pathlib import Path
from common import (
    BASE,
    ROLES,
    NET,
    W,
    book_assets,
    constants,
    db,
    digest,
    load,
    reserves,
    rpc_result,
    save,
)
from parse import MARKET, dep, unpack


def write_csv(path, rows, fields=None):
    rows = list(rows)
    with path.open("w") as out:
        writer = csv.DictWriter(out, fields or rows[0].keys())
        writer.writeheader()
        for r in rows:
            writer.writerow(
                {
                    k: (
                        json.dumps(v, ensure_ascii=False)
                        if isinstance(v, (dict, list))
                        else v
                    )
                    for k, v in dict(r).items()
                }
            )


def logical_tables(cx, rid, only_nodes=None):
    tables = [
        "runs",
        "nodes",
        "evidence",
        "edges",
        "edge_evidence",
        "edge_attributes",
        "observations",
        "reserve_snapshots",
        "node_attributes",
        "asset_screening",
        "repository_registry",
    ]
    signatures = {}
    for t in tables:
        if t == "nodes":
            rows = cx.execute("SELECT * FROM nodes ORDER BY node_id")
            rows = [
                tuple(r)
                for r in rows
                if only_nodes is None or r["node_id"] in only_nodes
            ]
        else:
            rows = sorted(
                tuple(r)
                for r in cx.execute("SELECT * FROM " + t + " WHERE run_id=?", (rid,))
            )
        signatures[t] = dict(
            rows=len(rows), sha256=hashlib.sha256(json.dumps(rows).encode()).hexdigest()
        )
    return signatures


def require(condition, message):
    if not condition:
        raise ValueError(message)


def publish(rid):
    run = W / "runs" / rid
    out = W / "exports" / rid
    out.mkdir(exist_ok=True, parents=True)
    m = load(run / "manifest.json")
    cx = db(W / "atlas.sqlite")
    with tempfile.TemporaryDirectory(dir=W / "tmp") as temp:
        replay = db(Path(temp) / "replay.sqlite")
        unpack(m, replay)
        nodes = {r[0] for r in replay.execute("SELECT node_id FROM nodes")}
        sig = logical_tables(replay, rid)
        require(sig == logical_tables(cx, rid, nodes), "offline logical row mismatch")
        replay.close()
    require(not list(cx.execute("PRAGMA foreign_key_check")), "foreign keys")
    for n in cx.execute("SELECT network,address FROM nodes WHERE address IS NOT NULL"):
        require(
            n["network"] == NET and re.fullmatch(r"0x[0-9a-f]{40}", n["address"]),
            "deployment normalization",
        )

    def query(sql):
        return list(cx.execute(sql, dict(run=rid)))

    proofs = query("SELECT * FROM evidence WHERE run_id=:run")
    for e in proofs:
        require(
            digest(e["raw_path"]) == e["sha256"], "bad evidence " + e["evidence_id"]
        )
    published = query((BASE / "published.sql").read_text())
    total = query("SELECT count(*) FROM edges WHERE run_id=:run AND review='verified'")[
        0
    ][0]
    require(
        total == len(published) and all(r["evidence_ids"] for r in published),
        "publication gate",
    )
    assets = query(
        """SELECT n.address AS underlying,s.symbol,s.decimals,s.isActive,s.isFrozen,s.isPaused,
        s.aToken,s.variableDebtToken,s.stableDebtToken,s.price_source,s.configuration,s.evidence_ids
        FROM published_edges p JOIN reserve_snapshots s ON s.run_id=p.run_id
        AND s.market_id=p.subject_id AND s.underlying=p.object_id JOIN nodes n ON n.node_id=p.object_id
        WHERE p.run_id=:run AND p.relation='lists_asset' ORDER BY n.address"""
    )
    core = m["markets"]["Ethereum"]
    book = book_assets(constants(core["source"]))
    chain = {r["underlying"] for r in assets}
    actual = reserves(rpc_result(m["observations"]["reserves"])[0])
    require(set(actual) == chain and len(assets) == len(actual), "Core list coverage")
    diff = dict(
        address_book_only=sorted(book.keys() - chain),
        onchain_only=sorted(chain - book.keys()),
    )
    components = [r for r in published if r["relation"] == "has_component"]
    require(
        len(components) == len(ROLES)
        and all(r["subject_id"] == MARKET for r in components),
        "component coverage",
    )
    require(
        len(set(v["components"]["POOL"] for v in m["markets"].values()))
        == len(m["markets"]),
        "duplicate market pool",
    )
    byrel = Counter(r["relation"] for r in published)
    mapping = [
        json.loads(r[0])
        for r in query(
            "SELECT details FROM asset_screening WHERE run_id=:run ORDER BY underlying"
        )
    ]
    require({r["underlying"] for r in mapping} == chain, "asset mapping coverage")
    status = Counter(r["status"] for r in mapping)
    for row in assets:
        for rel, subject, obj, asset, role in [
            ("uses_oracle", MARKET, row["price_source"], dep(row["underlying"]), None),
            *(
                ("has_reserve_token", dep(row["underlying"]), row[t], None, t)
                for t in ("aToken", "variableDebtToken", "stableDebtToken")
            ),
        ]:
            if obj:
                require(
                    any(
                        (
                            e["relation"],
                            e["subject_id"],
                            e["object_id"],
                            e["asset_id"],
                            e["role"],
                        )
                        == (rel, subject, dep(obj), asset, role)
                        for e in published
                    ),
                    "asset configuration mismatch",
                )
    markets = [
        dict(
            market=k,
            network=NET,
            status="Core 储备与组件已核验" if k == "Ethereum" else "待核实",
            **v,
        )
        for k, v in m["markets"].items()
    ]
    failures = []
    rpc_errors = 0
    transport = Counter()
    for p in sorted((W / "raw" / rid).glob("*.json")):
        r = load(p)
        if "url" not in r:
            continue
        transport[r["status"]] += 1
        if r["status"] != 200:
            failures.append(
                dict(
                    path=str(p),
                    source=r["url"],
                    status=r["status"],
                    detail=r["body"][:500],
                )
            )
        elif r["request"]:
            resp = json.loads(r["body"])
            for item in resp if isinstance(resp, list) else [resp]:
                if "error" in item:
                    failures.append(
                        dict(
                            path=str(p),
                            source=r["url"],
                            status="RPC",
                            detail=item["error"],
                        )
                    )
                    rpc_errors += 1
    coverage = {
        f: sum(r[f] is not None for r in assets)
        for f in assets[0].keys()
        if f not in ("underlying", "configuration", "evidence_ids")
    }
    repos = query(
        "SELECT * FROM repository_registry WHERE run_id=:run ORDER BY github_id"
    )
    counts = dict(
        markets=len(markets),
        components=len(components),
        reserves=len(assets),
        registry_reserves=len(book),
        address_book_only=len(diff["address_book_only"]),
        onchain_only=len(diff["onchain_only"]),
        coverage=coverage,
        active=sum(r["isActive"] for r in assets),
        frozen=sum(r["isFrozen"] for r in assets),
        paused=sum(r["isPaused"] for r in assets),
        screening=status,
        repositories=len(repos),
        verified_edges=total,
        edges_by_relation=byrel,
        evidence=len(proofs),
        state_observations=len(m["observations"]),
        transport_status=transport,
        rpc_errors=rpc_errors,
        failed_attempts=len(failures),
        outstanding_failures=len(m["failures"]),
    )
    qa = dict(
        status="pass",
        checks=[
            "foreign_keys",
            "normalized_unique_deployments",
            "all_evidence_sha256",
            "verified_edges_traceable",
            "core_market_and_asset_scope",
            "per_request_chain_hash_and_method",
            "offline_replay_logical_rows",
        ],
        traceable_edges=total,
        logical_tables=sig,
    )
    save(run / "qa.json", qa)
    save(out / "coverage.json", counts)
    save(out / "reserve_diff.json", diff)
    write_csv(out / "markets.csv", markets)
    shutil.copyfile(BASE / "published.sql", out / "published.sql")
    write_csv(out / "published.csv", published)
    write_csv(out / "components.csv", components)
    write_csv(out / "assets.csv", assets)
    write_csv(out / "screening.csv", mapping)
    write_csv(
        out / "unresolved.csv",
        [r for r in mapping if r["status"] == "unresolved"],
        mapping[0].keys(),
    )
    write_csv(out / "repositories.csv", repos)
    write_csv(out / "evidence.csv", proofs)
    write_csv(
        run / "failed_attempts.csv", failures, ["path", "source", "status", "detail"]
    )
    save(
        run / "missing.json",
        dict(
            collection=m["failures"],
            attribution_pending=[r["underlying"] for r in mapping],
            stable_debt_absent=[
                r["underlying"] for r in assets if not r["stableDebtToken"]
            ],
        ),
    )
    artifacts = {p.stem: str(p) for p in sorted(out.iterdir()) if p.suffix != ".sql"}
    artifacts.update(
        export_sql=str(out / "published.sql"),
        run_directory=str(run),
        raw=str(W / "raw" / rid),
        repos=str(Path(core["source"]).parents[1]),
        database=str(W / "atlas.sqlite"),
        manifest=str(run / "manifest.json"),
        checksums=str(run / "sha256.json"),
        log=str(run / "run.log"),
        qa=str(run / "qa.json"),
        failed_attempts=str(run / "failed_attempts.csv"),
        missing=str(run / "missing.json"),
    )
    samples = {
        book[a]: dict(r)
        for r in assets
        if (a := r["underlying"]) in book and book[a] in ("wstETH", "USDC")
    }
    next_inputs = dict(
        paths=[
            artifacts[k]
            for k in [
                "manifest",
                "checksums",
                "database",
                "assets",
                "components",
                "markets",
                "screening",
                "evidence",
                "missing",
                "raw",
                "repos",
            ]
        ],
        samples=samples,
        oracle=next(r["object_id"] for r in components if r["role"] == "ORACLE"),
        block_policy="Recheck pinned block before use. For expired state, open a new finalized run and re-read provider and oracle pointers.",
    )
    save(
        W / "runs/step2.json",
        dict(
            step=2,
            run_id=rid,
            upstream_run_ids=[],
            status="complete",
            git_commit=m["git_commit"],
            network=NET,
            block_number=m["block_number"],
            block_hash=m["block_hash"],
            pipeline_sha256={
                str(p): digest(p)
                for p in sorted(BASE.iterdir())
                if p.suffix in (".sql", ".py")
            },
            address_book_commit=m["address_book_commit"],
            reference_commit_equal=m["reference_equal"],
            artifacts=artifacts,
            counts=counts,
            next_inputs=next_inputs,
        ),
    )
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(__doc__)
    cli.add_argument("run_id")
    publish(cli.parse_args().run_id)
