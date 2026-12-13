"""Build Step 4A exclusively from local, fingerprinted inputs."""

import argparse
import csv
import hashlib
import json
import sqlite3
import subprocess
import tempfile
from collections import defaultdict
from contextlib import closing
from pathlib import Path

from step4a_report import render
from step4a_collect import COHORT, PRODUCTS, RUNS, read, rows, save, validated, project

BASE = Path("pipelines/atlas")
SCHEMA = BASE / "schema_step4a.sql"
CAT = Path("data/catalog/project_catalog.jsonl")
SCANS = Path("data/scans")
INV = Path("reports/expansion/repositories-2026-12-12.csv")
REPORT = Path("reports/expansion/atlas-step4a.zh-CN.md")
EXPORTS = ("project_map", "repo_map", "cohort_audit", "repo_evidence", "repo_gaps")
LEGACY = {
    "aave-v3": "proj:aave-v3",
    "lido": "proj:lido",
    "chainlink": "svc:chainlink-data-feeds",
    "organization:circle": "org:circle",
    "organization:coinbase": "org:coinbase",
    "organization:paxos": "org:paxos",
    "pendle": "proj:pendle",
    "ethena": "proj:ethena",
    "liquity": "proj:liquity",
}
# Directory-owner hints can occur under broad ecosystem entries. Never promote
# such entries to a product's canonical_id, even when the repository is relevant.
LEADS = {
    "Chainlink Data Feeds": ("svc:chainlink-data-feeds", "smartcontractkit"),
    "Circle / USDC": ("org:circle", "circlefin"),
    "Tether / USDT": ("org:tether", "tetherto"),
    "Curve": ("proj:curve", "curvefi"),
    "Ethena": ("proj:ethena", "ethena-labs"),
    "Pendle": ("proj:pendle", "pendle-finance"),
    "Sky / MakerDAO": ("proj:sky", "makerdao sky-ecosystem"),
    "Spark": ("proj:spark", "sparkdotfi"),
    "Ether.fi": ("proj:ether-fi", "etherfi-protocol"),
    "Fluid": ("proj:fluid", "instadapp"),
    "Wormhole": ("proj:wormhole", "wormhole-foundation"),
    "Jupiter": ("proj:jupiter", "jup-ag"),
    "Raydium": ("proj:raydium", "raydium-io"),
    "Orca": ("proj:orca", "orca-so"),
    "Kamino": ("proj:kamino", "kamino-finance"),
    "Jito": ("proj:jito", "jito-foundation jito-labs"),
}
URLS = {
    "org:circle": "https://developers.circle.com",
    "svc:chainlink-data-feeds": "https://docs.chain.link/data-feeds",
    "proj:chainlink": "https://chain.link",
    "proj:ethena": "https://docs.ethena.fi",
    "proj:pendle": "https://pendle.finance",
    "org:coinbase": "https://www.coinbase.com/cbbtc",
    "org:paxos": "https://www.paxos.com/pyusd",
    "proj:liquity": "https://docs.liquity.org",
}
SPECIAL = {
    "1inch": "wallet-core 为钱包 fork；聚合路由合约无该产品正式登记。",
    "Stargate": "登记网站 stargate.vechain.org 与桥文档 docs.stargate.finance 冲突；仅按桥仓及 YAML 部署暂计。",
    "Fluid": "排除 fluidkey；Instadapp 组织线索仍需核对 Fluid 产品。",
    "Wormhole": "portal 名下三仓按已登记产品保留；Wormhole Gateway 属另一产品。",
    "Chainlink Data Feeds": "ccip 为独立跨链产品；仅喂价服务承接历史 chainlink 节点。",
}


def js(x):
    return json.dumps(x, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def lines(p):
    with Path(p).open() as f:
        return [json.loads(line) for line in f]


def slug(url):
    return url.split("github.com/")[-1].strip("/").lower()


class Build:
    def __init__(self, run, db):
        self.folder = validated(run)
        self.run = run
        self.db = db
        self.inputs = {}
        self.projects = {}
        self.ev = {}
        self.paths = []
        self.related = defaultdict(set)
        self.roles = defaultdict(set)
        self.stages = []
        self.main = set()
        self.registry = {}
        self.gaps = []
        self.db.executescript(SCHEMA.read_text())

    def track(self, path):
        key = str(path)
        if key not in self.inputs:
            self.inputs[key] = sha(key)
        return key

    def evidence(self, path, locator, source="", stage=None, edge=None, original=None):
        p = self.track(path)
        vals = (
            source or p,
            locator,
            p,
            self.inputs[p],
            stage and stage["run_id"],
            stage and stage["block_number"],
            stage and stage["block_hash"],
            edge,
            original,
        )
        key = "ev:" + hashlib.sha256(js(vals).encode()).hexdigest()[:24]
        if key in self.ev:
            assert self.ev[key] == vals
        self.ev[key] = vals
        return key

    def insert(self, table, vals):
        self.db.execute(
            f"INSERT INTO {table} VALUES ({','.join('?' for _ in vals)})", vals
        )

    def obj(self, oid, name=None, **fields):
        r = self.projects.setdefault(
            oid,
            dict(
                display_name=name or oid.split(":")[1],
                parent_object_id=None,
                formal_project_id=None,
                canonical_id=None,
                legacy_step3_node_id=None,
                cohort_name=None,
                role_summary="待核标杆",
                official_url=URLS.get(oid),
                verification_status="candidate",
                gap_reason=None,
            ),
        )
        if name:
            r["display_name"] = name
        r.update(fields)
        return r

    def gap(self, oid, key, reason, detail, ev):
        self.gaps.append((oid, key, reason, detail, js(sorted(set(ev)))))

    def upstream(self, history):
        for i, (name, number) in enumerate(
            zip(("step2", "step3a", "step3b"), (26614526, 26614590, 26614622))
        ):
            s = read(self.track(RUNS / (name + ".json")))
            assert (
                s["status"] == "complete"
                and s["network"] == "eip155:1"
                and s["block_number"] == number
            )
            assert s["upstream_run_ids"] == [a["run_id"] for a in self.stages]
            a = s["artifacts"]
            manifest = a.get("manifest") or a["manifest.json"]
            sums = read(self.track(a.get("checksums") or a["sha256.json"]))
            assert read(self.track(manifest))["run_id"] == s["run_id"]
            for path, expected in sums.items():
                assert self.inputs.setdefault(path, sha(path)) == expected, path
            actual = history.execute(
                "select network,block_number,block_hash,status from runs where run_id=?",
                (s["run_id"],),
            ).fetchone()
            assert actual == (s["network"], number, s["block_hash"], "complete")
            self.stages.append(s)
        b = self.stages[-1]["artifacts"]
        assets = rows(self.track(b["markets_assets_csv"]))
        deployments = rows(self.track(b["markets_deployments_csv"]))
        verified = [
            r
            for r in assets
            if r["channel"] in ("asset", "price") and r["status"] == "verified"
        ]
        core = [
            r
            for r in deployments
            if r["market"].endswith(":core") and r["project"] == "aave-v3"
        ]
        found = {r["project"] for r in core} | {r["party"] for r in verified}
        assert found == set(LEGACY)
        self.main = {LEGACY[x] for x in found}
        for old in sorted(found):
            (label,) = history.execute(
                "select label from nodes where node_id=?", (old,)
            ).fetchone()
            self.obj(
                LEGACY[old],
                label,
                legacy_step3_node_id=old,
                verification_status="verified",
            )
        stages = {s["run_id"]: s for s in self.stages}
        published = set(history.execute("select run_id,edge_id from published_edges"))
        proofs = defaultdict(list)
        attached = set(
            history.execute("select run_id,edge_id,evidence_id from edge_evidence")
        )
        for p in rows(self.track(b["markets_proofs_csv"])):
            assert (p["run_id"], p["edge_id"], p["evidence_id"]) in attached
            proofs[p["run_id"], p["edge_id"]].append(p)

        def hop(oid, underlying, channel, idx, n, run, edge):
            assert (run, edge) in published and proofs[run, edge], (run, edge)
            for p in proofs[run, edge]:
                e = self.evidence(
                    p["raw_path"],
                    p["locator"],
                    p["source_uri"],
                    stages[run],
                    edge,
                    p["evidence_id"],
                )
                assert (
                    self.inputs[p["raw_path"]] == p["sha256"]
                    and stages[run]["block_hash"] == p["block_hash"]
                )
                self.paths.append((oid, underlying, channel, idx, n, e))

        for r in verified:
            assert stages[r["listing_run"]]["block_hash"] == r["listing_block_hash"]
            assert stages[r["proof_run"]]["block_hash"] == r["relation_block_hash"]
            oid = LEGACY[r["party"]]
            self.roles[oid].add(r["role"])
            for idx, path in enumerate(json.loads(r["path_edge_ids"])):
                assert path[-1].split("|")[2] == r["party"]
                self.related[oid].add(path[-1].split("|")[0])
                hop(
                    oid,
                    r["underlying"],
                    r["channel"],
                    idx,
                    0,
                    r["listing_run"],
                    r["listing_edge"],
                )
                for n, edge in enumerate(path, 1):
                    run = (
                        r["listing_run"]
                        if r["channel"] == "price" and n == 1
                        else r["proof_run"]
                    )
                    hop(oid, r["underlying"], r["channel"], idx, n, run, edge)
        market_edges = [
            (run, edge)
            for run, edge in published
            if run == self.stages[0]["run_id"]
            and edge.split("|")[:3] == ["aave-v3", "has_market", core[0]["market"]]
        ]
        assert len(market_edges) == 1
        hop("proj:aave-v3", core[0]["market"], "market", 0, 0, *market_edges[0])
        for r in core:
            oid = LEGACY[r["project"]]
            self.related[oid].add("eip155:1:" + r["address"])
            self.roles[oid].add("市场所属协议版本")
            for edge in sorted(
                edge
                for run, edge in published
                if run == r["run_id"]
                and edge.split("|")[:3]
                == [r["market"], "has_component", "eip155:1:" + r["address"]]
            ):
                hop(oid, r["address"], "component", 0, 0, r["run_id"], edge)
        for oid, roles in self.roles.items():
            self.projects[oid]["role_summary"] = " / ".join(sorted(roles))
        self.core = core

    def mappings(self):
        catalog = {r["canonical_id"]: r for r in lines(self.track(CAT))}
        cohort = rows(self.track(COHORT))
        inventory = {r["github_slug"].lower() for r in rows(self.track(INV))}
        assert len(inventory) == 789
        collection = self.folder / "collection.json"
        metadata = read(self.track(collection))
        aliases_path = self.folder / "aliases.json"
        aliases = read(self.track(aliases_path))
        pins = read(self.track(self.folder / "pins.json"))
        scope = read(self.track(SCANS / "scope.json"))
        scan_rows = {
            r["repo_id"]: r
            for r in lines(self.track(SCANS / "repository_evidence.jsonl"))
        }
        relations = lines(self.track(SCANS / "repo_relations.jsonl"))
        proj_ev = defaultdict(set)
        pairs = {}
        main7 = set()
        group35 = set()
        audit = []
        stage2 = self.stages[0]["artifacts"]["repositories"]
        step2 = {r["slug"].lower(): r for r in rows(self.track(stage2))}
        shared = {"offchainlabs/nitro", "ethereum-optimism/optimism"}
        selected = (
            {p for r in cohort for p in r["正式项目ID"].split()}
            | {"ccip", "portal"}
            | {r["party"] for r in step2.values()}
        )
        for path in sorted(Path("data/projects").glob("*.yaml")):
            pid = path.stem
            data = project(pid)
            self.track(path)
            oid = ("svc:" if pid in ("portal", "ccip") else "proj:") + pid
            for repo in data["repositories"]:
                s = slug(repo["repo_url"])
                if (
                    pid not in selected
                    or (pid in {"wbtc", "kelp", "maple"} and s not in step2)
                ) and s not in shared:
                    continue
                ev = self.evidence(path, "repositories.repo_id=" + repo["repo_id"])
                proj_ev[oid].add(ev)
                fields = dict(
                    formal_project_id=pid,
                    official_url=data.get("website_url"),
                    verification_status="registered",
                )
                if oid not in self.main:
                    fields["role_summary"] = "正式登记项目或产品"
                self.obj(oid, data["name"], **fields)
                pairs[oid, s] = dict(role=repo["role"], cbom=repo["repo_id"], ev={ev})
                if oid in self.main:
                    main7.add(s)
        for r in cohort:
            name = r["标杆对象"]
            pids = r["正式项目ID"].split()
            registered = {
                s
                for (oid, s) in pairs
                if self.projects[oid]["formal_project_id"] in pids
            }
            assert registered == {slug(url) for url in r["仓库URL"].split()} and len(
                registered
            ) == int(r["已登记仓库数"])
            group35.update(registered)
            ids = ["proj:" + p for p in pids] if pids else [LEADS[name][0]]
            catalog_id = next(
                (k for k in [*pids, ids[0].split(":")[1]] if k in catalog), None
            )
            ev = {self.evidence(COHORT, "标杆对象=" + name)}
            known = set(catalog[catalog_id]["known_repos"]) if catalog_id else set()
            context = set()
            if not pids:
                owners = set(LEADS[name][1].split())
                for c, d in catalog.items():
                    matching = [
                        u for u in d["known_repos"] if slug(u).split("/")[0] in owners
                    ]
                    if matching and c != catalog_id:
                        context.add(c)
                        known.update(matching)
            ev.add(
                self.evidence(
                    CAT,
                    (
                        "canonical_id=" + str(catalog_id)
                        if catalog_id
                        else "无对象级精确命中；按 GitHub owner 查找相关仓："
                        + LEADS.get(name, ("", name))[1]
                    ),
                )
            )
            reason = SPECIAL.get(name, r["下一项核验"])
            for oid in ids:
                obj = self.obj(oid)
                if oid not in self.main and not pids:
                    obj["display_name"] = name
                obj["cohort_name"] = name
                obj["canonical_id"] = (
                    catalog_id
                    if len(ids) == 1
                    else (oid[5:] if oid[5:] in catalog else None)
                )
                if catalog_id and not obj["official_url"]:
                    obj["official_url"] = catalog[catalog_id]["website_url"]
                proj_ev[oid].update(ev)
                if not pids:
                    obj["gap_reason"] = "正式项目待核。" + reason
                    self.gap(oid, None, "formal_identity_pending", reason, ev)
            audit.append(
                (
                    name,
                    int(r["批次"]),
                    js(pids),
                    js(ids),
                    js(sorted(registered)),
                    catalog_id,
                    js(sorted(known)),
                    js(sorted(context)),
                    "matched" if pids else "pending",
                    reason,
                    js(sorted(ev)),
                )
            )
        self.projects["proj:stargate"].update(
            official_url=None,
            verification_status="provisional_registered",
            gap_reason=SPECIAL["Stargate"],
        )
        self.obj(
            "proj:chainlink",
            "Chainlink",
            role_summary="协议主体；LINK 身份核验入口",
            verification_status="identity_only",
        )
        for oid in ("svc:ccip", "svc:chainlink-data-feeds"):
            self.projects[oid]["parent_object_id"] = "proj:chainlink"
        proj_ev["proj:chainlink"].add(
            self.evidence("data/projects/ccip.yaml", "website_url / github_org")
        )
        for pid in ("uniswap", "compound"):
            ids = [oid for oid in self.projects if oid.startswith("proj:" + pid + "-v")]
            self.obj(
                "proj:" + pid,
                pid.title(),
                role_summary="多版本标杆所属协议",
                verification_status="identity_only",
            )
            for oid in ids:
                self.projects[oid]["parent_object_id"] = "proj:" + pid
                proj_ev["proj:" + pid].update(proj_ev[oid])
        self.obj(
            "proj:aave",
            "Aave",
            role_summary="Aave 协议主体",
            verification_status="identity_only",
        )
        self.projects["proj:aave-v3"]["parent_object_id"] = "proj:aave"
        proj_ev["proj:aave"].update(proj_ev["proj:aave-v3"])
        b = self.stages[-1]["artifacts"]
        for old, oid in LEGACY.items():
            path = (
                b["markets_deployments_csv"]
                if old == "aave-v3"
                else b["markets_assets_csv"]
            )
            loc = (
                "market=core, project=aave-v3"
                if old == "aave-v3"
                else "verified asset/price party=" + old
            )
            proj_ev[oid].add(self.evidence(path, loc))
        self.projects["org:coinbase"]["canonical_id"] = "coinbase"
        proj_ev["org:coinbase"].add(self.evidence(CAT, "canonical_id=coinbase"))
        for s, r in step2.items():
            oid = "proj:" + r["party"]
            pair = pairs.setdefault(
                (oid, s), dict(role=r["purpose"], cbom=None, ev=set())
            )
            pair["ev"].add(self.evidence(stage2, "github_id=" + r["github_id"]))
        for s, (oid, role) in PRODUCTS.items():
            pairs[oid, s.lower()] = dict(role=role, cbom=None, ev=set())
        # Preserve the failed lookup alongside the successfully located USDe source.
        if (
            "ethena-labs/usde" in metadata
            and metadata["ethena-labs/usde"]["status"] != 200
        ):
            pairs["proj:ethena", "ethena-labs/usde"] = dict(
                role="unresolved lookup", cbom=None, ev=set()
            )
        for oid, _, _, _, _, eid in self.paths:
            edge = self.ev[eid][-2].split("|")
            if (
                edge[2] == self.projects[oid]["legacy_step3_node_id"]
                or edge[1] == "has_market"
            ):
                proj_ev[oid].add(eid)
        for oid, obj in sorted(self.projects.items()):
            pid = obj["formal_project_id"]
            if pid in catalog:
                obj["canonical_id"] = pid
                proj_ev[oid].add(self.evidence(CAT, "canonical_id=" + pid))
            kind = {"svc": "product_service", "org": "organization", "proj": "project"}[
                oid.split(":")[0]
            ]
            if oid == "svc:portal":
                kind = "product_service"
            if oid == "proj:aave-v3" or obj["parent_object_id"] in (
                "proj:uniswap",
                "proj:compound",
            ):
                kind = "protocol_version"
            ev = sorted(proj_ev[oid])
            assert ev
            self.insert(
                "project_map",
                (
                    oid,
                    kind,
                    obj["display_name"],
                    obj["parent_object_id"],
                    obj["formal_project_id"],
                    obj["canonical_id"],
                    obj["legacy_step3_node_id"],
                    obj["cohort_name"],
                    int(oid in self.main),
                    obj["role_summary"],
                    obj["official_url"],
                    obj["verification_status"],
                    js(ev),
                    obj["gap_reason"],
                ),
            )
        for row in audit:
            self.insert("cohort_audit", row)
        for (oid, s), pair in sorted(pairs.items()):
            rec = metadata.get(s, {})
            ev = pair["ev"]
            meta = {}
            if rec.get("path"):
                ev.add(
                    self.evidence(rec["path"], "GitHub REST repository", rec["source"])
                )
                if rec["status"] == 200:
                    m = read(rec["path"])
                    meta = json.loads(m["body"]) if rec["cached"] else m
                    assert type(meta["id"]) is int
            elif rec:
                ev.add(self.evidence(collection, "request=" + s, rec["source"]))
            gid = meta.get("id")
            if s in step2:
                assert gid == int(step2[s]["github_id"])
            full = meta.get("full_name", s)
            key = "github:" + str(gid) if gid else "slug:" + full.lower()
            identity = (key, gid, full)
            if key not in self.registry:
                self.insert("repository", identity)
                self.registry[key] = identity
            assert self.registry[key] == identity
            cbom = pair["cbom"]
            role = {
                "lidofinance/diffyscan": "verification tool",
                "lidofinance/dual-governance": "governance",
                "lidofinance/reef-knot": "wallet frontend",
                "smartcontractkit/chainlink-local": "local simulator",
                "aave-dao/aave-price-feeds": "price adapters",
                "aave-dao/aave-v3-origin": "core contracts",
            }.get(s, pair["role"])
            scan = scope.get(cbom, {})
            historical = scan_rows.get(cbom, {})
            if historical:
                ev.add(
                    self.evidence(
                        SCANS / "repository_evidence.jsonl", "repo_id=" + cbom
                    )
                )
            if scan:
                ev.add(self.evidence(SCANS / "scope.json", cbom))
            rel = [
                r
                for r in relations
                if cbom and cbom in (r["source_repo_id"], r["target_repo_id"])
            ]
            if rel:
                ev.add(
                    self.evidence(
                        SCANS / "repo_relations.jsonl", "source/target_repo_id=" + cbom
                    )
                )
            past = {s} if s != full.lower() else set()
            for old, item in aliases.items():
                if (
                    item.get("status") == 200
                    and slug(item["url"]) == full.lower()
                    and old != full.lower()
                ):
                    past.add(old)
                    ev.add(self.evidence(aliases_path, "HEAD " + old, item["url"]))
            if historical and slug(historical["requested_repo"]) != full.lower():
                past.add(slug(historical["requested_repo"]))
            pin = pins.get(s, {})
            commit = scan.get("sha")
            if pin.get("path"):
                ev.add(
                    self.evidence(
                        pin["path"], "fixed repository product/role file", pin["source"]
                    )
                )
                commit = pin["commit"]
            grade = "repo_level_only" if gid or cbom else "unverified"
            addresses = set()
            if s == "aave-dao/aave-address-book":
                commit = self.stages[-1]["address_book_commit"]
                grade = "official_registry_only"
                for r in self.core:
                    ev.add(
                        self.evidence(
                            r["registry_file"], r["role"], r["registry_source"]
                        )
                    )
                addresses = self.related[oid]
            elif pin.get("path") and s in PRODUCTS:
                addresses = self.related[oid]
            elif cbom:
                yaml_data = project(self.projects[oid]["formal_project_id"])
                if oid in self.main and role == "contracts":
                    addresses = {
                        a["address"].lower()
                        for a in yaml_data.get("onchain", [])
                        if a.get("chain") == "evm:1"
                    }
                    addresses = {"eip155:1:" + a for a in addresses}
            if scan:
                action, why = (
                    "reuse_existing_scan",
                    "按 scope.json 的 repo_id 与扫描 commit 复用",
                )
            elif pin.get("path") and oid in self.main:
                action, why = (
                    "targeted_rescan",
                    "主图产品的合约或适配器代表仓，已定位固定版本材料",
                )
            else:
                action, why = "defer", "地址登记来源或欠缺可核实的目标源码"
            if not gid:
                reason = rec.get(
                    "reason",
                    (
                        "metadata_http_" + str(rec["status"])
                        if rec
                        else "out_of_request_scope"
                    ),
                )
                self.gap(oid, key, reason, s + "；保留 slug 键", ev)
            if pin.get("error"):
                self.gap(oid, key, "source_fetch_failed", pin["error"], ev)
            if (
                oid in self.main
                and (pin or role == "contracts")
                and grade == "repo_level_only"
            ):
                self.gap(
                    oid,
                    key,
                    "deployment_commit_unmatched",
                    "部署实现与此源码提交尚缺匹配证据",
                    ev,
                )
            assert ev
            self.insert(
                "repo_map",
                (
                    oid,
                    key,
                    gid,
                    full,
                    js(sorted(past)),
                    meta.get("html_url", "https://github.com/" + full),
                    cbom,
                    int(s in inventory),
                    int(s in main7),
                    int(s in group35),
                    int(s in step2),
                    role,
                    js(sorted(addresses)),
                    commit,
                    (
                        "registered"
                        if cbom
                        else (
                            "verified_repository"
                            if grade != "unverified"
                            else "unresolved"
                        )
                    ),
                    grade,
                    action,
                    why,
                    js(sorted(ev)),
                    (meta.get("parent") or {}).get("full_name")
                    or historical.get("parent"),
                    js(rel),
                ),
            )
        for name in ("1inch", "Stargate", "Wormhole", "Chainlink Data Feeds"):
            item = next(r for r in audit if r[0] == name)
            oid = json.loads(item[3])[0]
            self.gap(oid, None, "product_disambiguation", SPECIAL[name], proj_ev[oid])
        for e, vals in sorted(self.ev.items()):
            self.insert("repo_evidence", (e, *vals))
        for row in self.paths:
            self.insert("path_proofs", row)
        for i, row in enumerate(self.gaps, 1):
            self.insert("repo_gaps", (f"gap:{i:03}", *row))
        return self.qa()

    def qa(self):
        db = self.db

        def one(sql):
            return db.execute(sql).fetchone()[0]

        assert (
            one("pragma foreign_keys") == 1
            and db.execute("pragma foreign_key_check").fetchall() == []
        )
        assert one("pragma integrity_check") == "ok"
        for table in ("project_map", "repo_map", "cohort_audit", "repo_gaps"):
            assert (
                one(
                    f"""select count(*) from {table} t,json_each(t.evidence_ids) j
              left join repo_evidence e on e.evidence_id=j.value where e.evidence_id is null"""
                )
                == 0
            )
        assert not one(
            """select count(*) from repo_map m join repository r using(repo_key)
          where m.github_id is not r.github_id or m.repo_slug != r.repo_slug"""
        )
        assert not one(
            """select count(*) from repo_map m join project_map p using(atlas_object_id)
          where scan_action='targeted_rescan' and (not in_main_graph_9 or cbom_repo_id is not null or pinned_commit is null)"""
        )
        sets = {
            k: {
                r[0].lower()
                for r in db.execute(f"select repo_slug from repo_map where {k}")
            }
            for k in ("in_main_7", "in_step2_12", "in_cohort_35")
        }
        m, s, c = sets.values()
        assert (len(m), len(s), len(c), len(m | s)) == (7, 12, 35, 17)
        assert (m & s) == {"aave/aave-v3-core", "lidofinance/core"}
        assert (
            one(
                "select count(*) from project_map where in_main_graph_9 and legacy_step3_node_id is not null"
            )
            == 9
        )
        assert one("select count(distinct atlas_object_id) from path_proofs") == 9
        assert one("select count(*) from cohort_audit") == 30
        assert one("select count(*) from cohort_audit where status='matched'") == 14
        assert (
            one(
                "select count(distinct value) from cohort_audit,json_each(formal_project_ids)"
            )
            == 16
        )
        assert (
            one(
                "select count(*) from cohort_audit where cohort_name='Fluid' and canonical_id is null"
            )
            == 1
        )
        assert (
            one(
                "select count(*) from repo_map where atlas_object_id in ('svc:ccip','svc:portal') and in_cohort_35"
            )
            == 0
        )
        assert (
            one(
                "select count(*) from project_map where legacy_step3_node_id='chainlink' and atlas_object_id='svc:chainlink-data-feeds'"
            )
            == 1
        )
        for batch, expected in [(1, (6, 8, 16)), (2, (4, 4, 12)), (3, (4, 4, 7))]:
            matched = one(
                f"select count(*) from cohort_audit where status='matched' and batch={batch}"
            )
            pids = one(
                f"select count(distinct value) from cohort_audit,json_each(formal_project_ids) where batch={batch}"
            )
            slugs = one(
                f"select count(distinct value) from cohort_audit,json_each(registered_slugs) where batch={batch}"
            )
            assert (matched, pids, slugs) == expected
        assert not one(
            """select count(*) from cohort_audit,json_each(atlas_object_ids) j left join project_map p
                         on p.atlas_object_id=j.value where p.atlas_object_id is null"""
        )
        assert (
            one("select count(*) from repo_map where in_step2_12 and in_789_csv") == 9
        )
        assert (
            one(
                "select count(distinct atlas_object_id) from project_map where cohort_name is not null and in_main_graph_9"
            )
            == 6
        )
        for channel, n in (("asset", 25), ("price", 54), ("component", 5)):
            assert (
                one(
                    f"select count(distinct underlying) from path_proofs where channel='{channel}'"
                )
                == n
            )
        tables = (*EXPORTS, "repository", "path_proofs")
        return dict(
            foreign_key_violations=0,
            dangling_evidence=0,
            main_objects=9,
            cohort_objects=30,
            matched_objects=14,
            pending_objects=16,
            formal_cohort_ids=16,
            main_7=len(m),
            step2_12=len(s),
            fixed_repos=len(c),
            intersection=sorted(m & s),
            union=len(m | s),
            tables={t: one("select count(*) from " + t) for t in tables},
            scan_actions=dict(
                db.execute("select scan_action,count(*) from repo_map group by 1")
            ),
            gaps=dict(db.execute("select reason,count(*) from repo_gaps group by 1")),
        )


def build(run, dest):
    dest.mkdir(parents=True)
    dbpath = dest / "step4a.sqlite"
    old = Path("warehouse/atlas.sqlite")
    with (
        closing(sqlite3.connect(f"file:{old}?mode=ro&immutable=1", uri=True)) as hist,
        closing(sqlite3.connect(dbpath)) as db,
    ):
        hist.execute("pragma foreign_keys=on")
        b = Build(run, db)
        b.track(old)
        b.upstream(hist)
        qa = b.mappings()
        db.commit()
        table_hash = {}
        for t in qa["tables"]:
            cols = [x[1] for x in db.execute(f"pragma table_info({t})")]
            cur = db.execute(f"select * from {t} order by " + ",".join(cols))
            data = cur.fetchall()
            table_hash[t] = hashlib.sha256(js(data).encode()).hexdigest()
            if t in EXPORTS:
                with (dest / (t + ".csv")).open("w", newline="") as f:
                    w = csv.writer(f)
                    w.writerow(cols)
                    w.writerows(data)
    qa["normalized_table_sha256"] = table_hash
    return qa, b


def main(run, replay):
    folder = validated(run)
    manifest = folder / "manifest.json"
    prior = read(manifest)
    if not replay and prior["status"] == "complete":
        raise ValueError("use --replay for a completed run")
    code = {
        str(p): sha(p)
        for p in [
            SCHEMA,
            Path(__file__).relative_to(Path.cwd()),
            BASE / "step4a_collect.py",
            BASE / "step4a_report.py",
        ]
    }
    with tempfile.TemporaryDirectory(dir=folder.parent if not replay else None) as temp:
        a = Path(temp) / "first"
        qa, b = build(run, a)
        hashes = {p.name: sha(p) for p in a.glob("*.csv")}
        if replay:
            assert prior["status"] == "complete" and prior["pipeline_sha256"] == code
            assert read(prior["artifacts"]["input_checksums"]) == b.inputs
            assert (
                qa == read(prior["artifacts"]["qa"])["checks"]
                and hashes == prior["export_sha256"]
            )
            assert sha(prior["artifacts"]["database"]) == prior["database_sha256"]
            assert all(
                sha(Path(prior["artifacts"]["exports"]) / name) == digest
                for name, digest in hashes.items()
            )
            print("Offline replay OK", run)
            return
        other = Path(temp) / "second"
        check, repeat = build(run, other)
        assert check == qa and repeat.inputs == b.inputs
        assert hashes == {p.name: sha(p) for p in other.glob("*.csv")}
        exp = Path("warehouse/exports") / run
        exp.mkdir(exist_ok=True)
        for p in a.glob("*.csv"):
            p.replace(exp / p.name)
        (a / "step4a.sqlite").replace(folder / "step4a.sqlite")
        save(folder / "input_sha256.json", b.inputs)
        save(
            folder / "qa.json",
            dict(checks=qa, replay="independent_empty_database", exports=hashes),
        )
        art = {t: str(exp / (t + ".csv")) for t in EXPORTS}
        art.update(
            database=str(folder / "step4a.sqlite"),
            report=str(REPORT),
            manifest=str(manifest),
            input_checksums=str(folder / "input_sha256.json"),
            qa=str(folder / "qa.json"),
            raw="warehouse/raw/" + run,
            collection=str(folder / "collection.json"),
            exports=str(exp),
            aliases=str(folder / "aliases.json"),
            pins=str(folder / "pins.json"),
            log=str(folder / "run.log"),
        )
        index = dict(
            status="complete",
            step="4a",
            run_id=run,
            network=None,
            block_number=None,
            block_hash=None,
            git_commit=subprocess.check_output(
                ["git", "rev-parse", "HEAD"], text=True
            ).strip(),
            upstream_run_ids=[s["run_id"] for s in b.stages],
            upstream_observations=[
                {k: s[k] for k in ("run_id", "network", "block_number", "block_hash")}
                for s in b.stages
            ],
            pipeline_sha256=code,
            input_checksums_sha256=sha(art["input_checksums"]),
            export_sha256=hashes,
            database_sha256=sha(art["database"]),
            artifacts=art,
            counts=qa["tables"],
            gaps=qa["gaps"],
            qa={"foreign_keys": 0, "dangling_evidence": 0, "replay": "passed"},
            next_inputs=[
                art[t] for t in ("database", *EXPORTS, "input_checksums", "qa")
            ],
        )
        (folder / "run.log").write_text(
            "历史索引、区块与 sha256 已核对。\n独立空库重建两次，行哈希与导出 SHA-256 一致。\n"
        )
        report = render(folder, exp, qa, b.stages)
        report_copy = folder / "report.zh-CN.md"
        report_copy.write_text(report)
        index["artifacts"]["run_report"] = str(report_copy)
        index["report_sha256"] = sha(report_copy)
        tmp_report = REPORT.with_suffix(".tmp")
        tmp_report.write_text(report)
        tmp_report.replace(REPORT)
        save(manifest, index)
        save(RUNS / "step4a.json", index)
        print(js(qa))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run")
    parser.add_argument("--replay", action="store_true")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("QA requires Python assertions enabled")
    main(args.run, args.replay)
