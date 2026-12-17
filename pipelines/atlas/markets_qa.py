"""Whole-store QA and standalone reconstruction before publishing any CSV."""

import hashlib
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from common import NET, ROLES, W, db, digest, load, rpc_result
from markets_parse import market_id, reconstruct
from parse import dep, unpack
from qa import require
from trace_parse import reconstruct as reconstruct_trace


def signatures(cx):
    out = {}
    for (table,) in cx.execute(
        "select name from sqlite_master where type='table' order by name"
    ):
        n = len(cx.execute("pragma table_info(" + table + ")").fetchall())
        rows = cx.execute(
            "select * from "
            + table
            + " order by "
            + ",".join(map(str, range(1, n + 1)))
        )
        sha = hashlib.sha256()
        count = 0
        for row in rows:
            sha.update(
                json.dumps(
                    tuple(row), ensure_ascii=False, separators=(",", ":")
                ).encode()
                + b"\n"
            )
            count += 1
        out[table] = dict(rows=count, sha256=sha.hexdigest())
    return out


def validate(cx, m, s, old, trace, markets):
    require(not cx.execute("pragma foreign_key_check").fetchall(), "foreign keys")
    addresses = set()
    for n, net, a in cx.execute(
        "select node_id,network,address from nodes where kind='deployment' or address is not null"
    ):
        require(
            net == NET
            and re.fullmatch("0x[0-9a-f]{40}", a)
            and n == dep(a)
            and (net, a) not in addresses,
            "normalized deployment",
        )
        addresses.add((net, a))
    hashes = {}
    count = 0
    for path, sha in cx.execute("select raw_path,sha256 from evidence"):
        if path not in hashes:
            hashes[path] = digest(path)
        require(hashes[path] == sha, "changed evidence " + path)
        count += 1
    unlinked = cx.execute(
        """select count(*) from evidence e left join edge_evidence x using(run_id,evidence_id)
        where x.edge_id is null and not exists(select 1 from observations o where o.run_id=e.run_id and o.evidence_id=e.evidence_id)
        and not exists(select 1 from trace_evidence_attributes t where t.run_id=e.run_id and t.evidence_id=e.evidence_id)"""
    ).fetchone()[0]
    require(not unlinked, "orphan evidence")
    verified = cx.execute(
        "select count(*) from edges where review='verified'"
    ).fetchone()[0]
    published = cx.execute("select count(*) from published_edges").fetchone()[0]
    require(verified == published and published > 0, "untraceable edge")
    seen_at = set()
    pools = set()
    for name, (roots, assets) in markets.items():
        mid = market_id(name)
        rows = cx.execute(
            """select a.role,e.object_id from published_edges e join edge_attributes a using(run_id,edge_id)
            where e.run_id=? and e.subject_id=? and e.relation='has_component'""",
            (m["run_id"], mid),
        )
        require(
            dict(rows) == {k: dep(v) for k, v in roots.items()}
            and roots["POOL"] not in pools,
            "component assignment",
        )
        pools.add(roots["POOL"])

        def rows_for(rel):
            return cx.execute(
                "select * from published_edges where run_id=? and subject_id=? and relation=?",
                (m["run_id"], mid, rel),
            )

        require(
            {r["object_id"] for r in rows_for("lists_asset")} == set(map(dep, assets)),
            "market reserves",
        )
        require(
            {r["asset_id"]: r["object_id"] for r in rows_for("uses_oracle")}
            == {dep(a): dep(v) for a, (_, v) in assets.items() if v},
            "oracle assignment",
        )
        atrows = cx.execute(
            """select e.subject_id,e.object_id from published_edges e join edge_evidence x using(run_id,edge_id)
           where e.run_id=? and e.relation='has_reserve_token' and x.evidence_id=?""",
            (m["run_id"], name + ":AAVE_PROTOCOL_DATA_PROVIDER"),
        )
        ats = {a: t for a, t in atrows}
        require(
            ats == {dep(a): dep(t) for a, (t, _) in assets.items()}
            and not seen_at.intersection(ats.values())
            and len(set(ats.values())) == len(ats),
            "aToken assignment",
        )
        seen_at.update(ats.values())
    anchor_stats = {}
    for manifest in [old, trace, m]:
        rid = manifest["run_id"]
        block = manifest["block_hash"]
        number = manifest["block_number"]
        run = cx.execute(
            "select network,block_hash,block_number from runs where run_id=?", (rid,)
        ).fetchone()
        require(tuple(run) == (NET, block, number), "stored block")
        header, q, url = rpc_result(manifest.get("finalized", old["finalized"]))
        require(
            q["method"] == "eth_getBlockByNumber"
            and q["params"] == ["finalized", False]
            and header["hash"] == block
            and int(header["number"], 16) == number
            and url in manifest["anchors"],
            "finality",
        )
        for url, (c, b) in manifest["anchors"].items():
            value, req, src = rpc_result(c)
            require(
                (value, req["method"], req["params"], src)
                == ("0x1", "eth_chainId", [], url),
                "chainId",
            )
            h, req, src = rpc_result(b)
            require(
                src == url
                and req["method"] == "eth_getBlockByNumber"
                and req["params"] == [hex(number), False]
                and h["hash"] == block
                and int(h["number"], 16) == number,
                "block anchor",
            )
        for ref in {
            **manifest["observations"],
            **manifest.get("negative", {}),
        }.values():
            raw = load(ref["path"])
            req = raw["request"]
            if isinstance(req, list):
                req = next(row for row in req if row["id"] == ref["id"])
            require(
                raw["url"] in manifest["anchors"]
                and req["params"][-1] == dict(blockHash=block, requireCanonical=True),
                "observation anchor",
            )
        require(
            not cx.execute(
                "select 1 from observations where run_id=? and block_hash<>?",
                (rid, block),
            ).fetchone(),
            "observation hash",
        )
        anchor_stats[rid] = dict(
            chainId=1,
            block_number=number,
            block_hash=block,
            state_results=len(manifest["observations"]),
        )
    tmp = W / "tmp"
    tmp.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=tmp) as directory:
        file = Path(directory) / "replay.sqlite"
        replay = db(file)
        try:
            unpack(old, replay)
            reconstruct_trace(replay, trace, s, old)
            replay.commit()
            reconstruct(replay, m, old)
            replay.commit()
            result = signatures(replay)
            require(result == signatures(cx), "full offline replay mismatch")
        finally:
            replay.close()
        file.replace(tmp / "replay_check.sqlite")
    return dict(
        status="passed",
        foreign_keys=dict(violations=0),
        normalized_addresses=dict(addresses=len(addresses), duplicates=0),
        evidence=dict(
            rows=count,
            orphaned=unlinked,
            verified=verified,
            published=published,
            traceable=published,
            rate=1,
        ),
        market_isolation=dict(
            markets=len(markets),
            distinct_pools=len(pools),
            distinct_aTokens=len(seen_at),
        ),
        single_block=anchor_stats,
        offline_replay=result,
    )
