"""Preserve upstream observation contexts and branch the three source examples."""

from collections import defaultdict
import json
from pathlib import Path
from step4c_sources import A, B, rows

C = Path("warehouse/exports/aave-step3b-ecdff090974c")


def paths(db, put, ev, proof):
    catalog = {}
    for f in [A / "repo_evidence.csv", B / "asset_proofs.csv"]:
        for r in rows(f):
            e = proof(f, r)
            catalog[r["evidence_id"]] = e
            put(
                "upstream_proof",
                f.parent.name,
                r["evidence_id"],
                r.get("underlying"),
                r.get("evidence_grade"),
                e,
            )

    def support(e, ids):
        for key in set(json.loads(ids)):
            db.execute("insert or ignore into support values (?,?)", (e, catalog[key]))

    for f in [A / "repo_map.csv", B / "project_repo_delta.csv"]:
        for r in rows(f):
            if r["repo_key"]:
                repo = r["repo_key"] + "@" + r["pinned_commit"]
                e = db.execute(
                    "select evidence from binding where object=? and repo=?",
                    (r["atlas_object_id"], repo),
                ).fetchone()[0]
                support(e, r["evidence_ids"])
    for r in rows(B / "core_coverage_68.csv"):
        put("asset", r["underlying"], r["symbol"])
    for i, r in enumerate(rows(B / "asset_roles.csv"), 2):
        if r["atlas_object_id"] and r["verification_status"] == "verified":
            e = ev(B / "asset_roles.csv", i, B.name)
            put(
                "exposure", r["underlying"], "asset", r["role"], r["atlas_object_id"], e
            )
            support(e, r["evidence_ids"])
    raw = defaultdict(list)
    for r in rows(C / "markets_proofs.csv"):
        raw[r["edge_id"]].append((r["run_id"], r))
    legacy = {
        "lido": "proj:lido",
        "organization:circle": "org:circle",
        "chainlink": "svc:chainlink-data-feeds",
    }
    cases = {
        ("USDC", "asset"): ("circlefin/stablecoin-evm", "%/EIP2612.sol"),
        ("wstETH", "asset"): ("lidofinance/core", "%/StETHPermit.sol"),
        ("USDC", "price"): (
            "smartcontractkit/chainlink-evm",
            "%/data-feeds/DataFeedsCache.sol",
        ),
    }
    component = next(
        r
        for r in rows(C / "markets_deployments.csv")
        if r["market"].endswith(":core") and r["role"] == "POOL"
    )
    for i, r in enumerate(rows(C / "markets_assets.csv"), 2):
        if r["status"] != "verified":
            continue
        case = (r["symbol"], r["channel"])
        if r["channel"] == "price":
            e = ev(C / "markets_assets.csv", i, r["proof_run"])
            put("exposure", r["underlying"], "price", r["role"], legacy[r["party"]], e)
            for seq in json.loads(r["path_edge_ids"]):
                for key in seq:
                    for _, p in raw[key]:
                        db.execute(
                            "insert or ignore into support values (?,?)",
                            (e, proof(C, p)),
                        )
        if case not in cases:
            continue
        sample = "/".join(case)

        def hop(n, src, dst, rel, e, grade, status="observed", scope=None, commit=None):
            db.execute(
                "insert or ignore into cross_layer_paths values (?,?,?,?,?,?,?,?,?,?)",
                (sample, n, src, dst, rel, scope, grade, status, commit, e),
            )

        market = component["market"]
        hop(
            0,
            "eip155:1:" + component["address"],
            market,
            "pool_of",
            ev(
                C / "markets_deployments.csv",
                component["role"] + "/" + market,
                C.name,
                component["block_number"],
            ),
            "registry_rpc",
        )
        sequences = json.loads(r["path_edge_ids"])
        seq = next(
            (
                seq
                for seq in sequences
                if any("ASSET_TO_USD_AGGREGATOR" in edge for edge in seq)
            ),
            sequences[0],
        )
        n = 0
        for key in [r["listing_edge"], *seq]:
            n += 1
            src, rel, target, *_ = key.split("|")
            facts = raw[key]
            assert facts, key
            for _, p in facts:
                hop(n, src, target, rel, proof(C, p), "upstream_edge")
        oid = legacy[r["party"]]
        hop(
            n + 1,
            target,
            oid,
            "legacy_identity",
            ev(A / "project_map.csv", oid, A.name),
            "identity",
        )
        slug, pattern = cases[case]
        repo, commit, grade, e = db.execute(
            "select repo,commit_sha,deploy_match_grade,evidence from binding join repo_scan_status using(repo) where object=? and repo_slug=?",
            (oid, slug),
        ).fetchone()
        hop(
            n + 2,
            oid,
            repo,
            "direct_repository",
            e,
            grade,
            "identity_only",
            commit=commit,
        )
        result = db.execute(
            "select path,line,rule_id,algo_id,evidence from finding where repo=? and path like ? and rule_id='api.keccak256' and tier='T3' order by line limit 1",
            (repo, pattern),
        ).fetchone()
        path, line, rule, algo, fe = result
        root = Path("warehouse/repos") / slug / commit
        site = f"{repo}/{path}#L{line}"
        hop(
            n + 3,
            repo,
            site,
            "contains_source",
            ev(root / path, line),
            "pinned_file",
            commit=commit,
        )
        hop(n + 4, site, algo, rule, fe, "T3", "static_hit", "production", commit)
        for reachable, entry, re in db.execute(
            "select reachable,entry_unit,evidence from reach where finding=?", (fe,)
        ):
            hop(
                n + 5,
                entry or path,
                site,
                "entry_calls",
                re,
                "static_entry",
                "reachable" if reachable else "unknown_dispatch",
                "production",
                commit,
            )
        if sample == "USDC/asset":
            caller = "contracts/v2/FiatTokenV2_2.sol"
            witness = ev(
                root / caller,
                "95-103: permit(address,address,uint256,uint256,bytes) -> _permit/5",
            )
            for source, loc in [
                (caller, "34: FiatTokenV2_1"),
                ("contracts/v2/FiatTokenV2_1.sol", "29: FiatTokenV2"),
                ("contracts/v2/FiatTokenV2.sol", "30: EIP2612"),
                (path, "77-103: _permit/5 -> keccak256"),
            ]:
                put("support", witness, ev(root / source, loc))
            put(
                "reach",
                fe,
                "reviewed-solidity-inheritance",
                1,
                caller + "#permit/5",
                witness,
            )
            hop(
                n + 5,
                caller + "#permit/5",
                site,
                "entry_calls",
                witness,
                "reviewed_static_entry",
                "reachable",
                "production",
                commit,
            )
        d = db.execute(
            "select manifest_path,package_purl,scope,evidence from repo_dependencies where repo=? and package_purl in (select package_purl from library_primitives where algo_id='keccak-256') order by scope='confirmed_non_dev' desc,manifest_path,package_purl limit 1",
            (repo,),
        ).fetchone()
        if d:
            manifest, purl, scope, de = d
            hop(
                n + 6,
                repo,
                repo + "/" + manifest,
                "contains_manifest",
                de,
                "manifest",
                commit=commit,
            )
            hop(
                n + 7,
                repo + "/" + manifest,
                purl,
                "records_library",
                de,
                "manifest",
                scope=scope,
                commit=commit,
            )
            me = db.execute(
                "select evidence from library_primitives where package_purl=? and algo_id=? order by evidence limit 1",
                (purl, algo),
            ).fetchone()[0]
            hop(
                n + 8,
                purl,
                algo,
                "library_supports",
                me,
                "library_capability",
                scope=scope,
            )
        hop(
            n + 9,
            repo,
            seq[-1].split("|")[0],
            "deployment_build",
            e,
            grade,
            "unmatched",
            commit=commit,
        )
        hop(
            n + 10,
            site,
            "transaction",
            "execution",
            fe,
            "no_trace",
            "unobserved",
            commit=commit,
        )
