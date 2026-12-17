"""Offline Ethereum Core asset review. Entry point and replay CLI at end of file."""

import argparse
import csv
import gzip
import hashlib
import json
import re
import shutil
import sqlite3
import subprocess
import tempfile
import uuid
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

from step4b_collect import SOURCES, capture_path, collect, registry

ROOT = Path("warehouse/runs")
BASE = Path("warehouse/atlas.sqlite")
SCHEMA = Path(__file__).with_name("schema_step4b.sql")
TABLES = (
    "asset_review_43",
    "core_coverage_68",
    "asset_roles",
    "asset_proofs",
    "asset_unresolved",
    "project_repo_delta",
)
NET = "eip155:1"
INPUT = {}
PT_FIELDS = ("expiry", "underlyingAsset", "sy", "yt", "underlying_protocol_lead")


def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    path = Path(path)
    data = path.read_bytes()
    checksum = digest(data)
    if str(path) in INPUT:
        assert INPUT[str(path)] == checksum, path
    INPUT[str(path)] = checksum
    return data


@lru_cache(maxsize=256)
def doc(path):
    data = read(path)
    if str(path).endswith(".gz"):
        data = gzip.decompress(data)
    return json.loads(data)


def rows(path):
    import io

    return list(csv.DictReader(io.StringIO(read(path).decode())))


def keyed(records, key="underlying"):
    result = {r[key]: r for r in records}
    assert len(result) == len(records)
    return result


def insert(db, table, row):
    columns = ",".join(row)
    db.execute(
        f'INSERT INTO {table}({columns}) VALUES({",".join("?" for _ in row)})',
        tuple(row.values()),
    )


def quadrant(asset, price):
    return (
        ("both" if price else "asset_only")
        if asset
        else ("price_only" if price else "neither")
    )


class Inputs:
    def __init__(self):
        self.steps = [doc(str(ROOT / f"step{s}.json")) for s in ("2", "3a", "3b", "4a")]
        s2, sa, sb, s4 = self.steps
        assert all(s["status"] == "complete" for s in self.steps)
        self.ids = [s["run_id"] for s in self.steps]
        assert self.ids[-1] == "atlas-step4a-9e319fa8e251"
        for i, s in enumerate(self.steps):
            assert s["upstream_run_ids"] == self.ids[:i]
        for i, (s, b) in enumerate(zip(self.steps, [26614526, 26614590, 26614622])):
            assert s["network"] == NET and s["block_number"] == b
            assert s4["upstream_observations"][i] == {
                k: s[k] for k in ("run_id", "network", "block_number", "block_hash")
            }
        a2, aa, ab, a4 = [s["artifacts"] for s in self.steps]
        for path, expected in [
            (a4["database"], s4["database_sha256"]),
            (a4["input_checksums"], s4["input_checksums_sha256"]),
        ] + [(Path(a4["exports"]) / f, h) for f, h in s4["export_sha256"].items()]:
            assert digest(read(path)) == expected, path
        self.assets = keyed(rows(a2["assets"]))
        self.screen = keyed(rows(a2["screening"]))
        self.repos2 = rows(a2["repositories"])
        self.trace = keyed(rows(aa["asset_attributions"]))
        self.edges = rows(aa["edge_proofs"])
        self.adapters = keyed(rows(aa["unknown_adapters"]), "address")
        self.unres = keyed(rows(ab["unresolved_csv"]))
        self.candidates = keyed(rows(ab["candidates_csv"]))
        self.market = defaultdict(dict)
        for r in rows(ab["markets_assets_csv"]):
            assert r["listing_edge"].startswith("market:aave-v3:eip155:1:core|")
            assert r["channel"] not in self.market[r["underlying"]]
            self.market[r["underlying"]][r["channel"]] = r
        self.hops = defaultdict(list)
        for r in rows(ab["markets_proofs_csv"]):
            self.hops[(r["run_id"], r["edge_id"])].append(r)
        self.official = doc(ab["party_sources.json"])["files"]
        self.failures = doc(ab["gaps.json"])["failed_optional_sources"]
        self.party_text = {}
        for label, ref in self.official.items():
            if label not in ("pendle-markets", "book-tree"):
                envelope = doc(ref["path"])
                assert INPUT[ref["path"]] == ref["sha256"]
                self.party_text[label] = (
                    envelope["body"].lower(),
                    envelope["observed_at"],
                    ref["path"],
                )
        self.projects = keyed(rows(a4["project_map"]), "atlas_object_id")
        self.oldrepos = rows(a4["repo_map"])
        self.collection = doc(a4["collection"])
        self.manifest = doc(aa["run_directory"] + "/manifest.json")
        self.scope = doc("data/scans/scope.json")
        self.bottom = {
            x["github_slug"].lower()
            for x in rows("reports/expansion/repositories-2026-12-12.csv")
        }
        self.checks = {}
        for s in self.steps[:3]:
            path = ROOT / s["run_id"] / "sha256.json"
            self.checks.update(doc(str(path)))
        # Final Step 4A input fingerprint also pins the shared upstream database.
        self.checks.update(doc(a4["input_checksums"]))
        assert (
            len(self.projects) == 50
            and len(self.oldrepos) == 61
            and len(self.collection) == 58
        )
        assert (
            set(self.assets) == set(self.screen) == set(self.trace) == set(self.market)
        )
        assert (
            len(self.assets) == 68
            and len(self.unres) == 43
            and len(self.candidates) == 38
        )
        assert set(self.candidates) == {
            a for a, r in self.unres.items() if r["candidate"]
        }
        assert len({r["candidate"] for r in self.candidates.values()}) == 31
        assert len(self.scope) == 645
        assert set(self.candidates) == {
            a for a, r in self.screen.items() if a in self.unres and r["party"]
        }
        for a in self.assets:
            assert re.fullmatch("0x[0-9a-f]{40}", a)
        for a in self.unres:
            project = self.screen[a]["project_id"]
            if project:
                yaml = Path("data/projects") / (project + ".yaml")
                import yaml as yaml_parser

                record = yaml_parser.safe_load(read(yaml))
                assert record["project_id"] == project
                hits = [
                    t
                    for t in record.get("onchain_targets", [])
                    if t.get("address", "").lower() == a
                ]
                assert not hits or json.loads(self.screen[a]["matched_targets"])


class Review:
    def __init__(self, db, run, inputs):
        self.db, self.run, self.i = db, run, inputs
        self.seen = {}
        self.objects = defaultdict(list)
        self.links = defaultdict(list)
        self.wrapped = []
        self.rules = defaultdict(list)
        read(SOURCES)
        for r in registry():
            for symbol in r["symbols"].split(","):
                self.rules[symbol].append(r)
        self.ids = inputs.ids
        self.blocks = {s["run_id"]: s for s in inputs.steps[:3]}
        self.alias = {
            v["legacy_step3_node_id"]: k
            for k, v in inputs.projects.items()
            if v["legacy_step3_node_id"]
        }
        self.pt = {}
        self.pendle = inputs.official["pendle-markets"]
        envelope = doc(self.pendle["path"])
        for i, m in enumerate(json.loads(envelope["body"])["markets"]):
            if m["chainId"] == 1 and m["pt"][2:].lower() in inputs.assets:
                a = m["pt"][2:].lower()
                assert m["pt"].lower() == "1-" + a and a not in self.pt
                self.pt[a] = (i, m)
        assert len(self.pt) == 16

    def proof(
        self,
        hop,
        path,
        uri,
        locator,
        grade,
        *,
        run=None,
        block=False,
        edge=None,
        upstream=None,
        observed=None,
    ):
        path = str(path)
        if path not in INPUT:
            read(path)
        if path.endswith((".json", ".gz")):
            observed = doc(path).get("observed_at", observed)
        snapshot = self.blocks.get(run, {}) if block else {}
        row = dict(
            underlying=self.addr,
            hop=hop,
            source_uri=uri,
            raw_path=path,
            sha256=INPUT[path],
            locator=locator,
            observed_at=observed,
            run_id=run,
            block_number=snapshot.get("block_number"),
            block_hash=snapshot.get("block_hash"),
            edge_id=edge,
            upstream_evidence_id=upstream,
            evidence_grade=grade,
        )
        eid = "4b:" + digest(js(row).encode())[:26]
        if eid not in self.seen:
            insert(self.db, "asset_proofs", dict(evidence_id=eid, **row))
            self.seen[eid] = row
        return eid

    def historical(self, hop, record, rid):
        p = record["raw_path"]
        assert INPUT.get(p, record["sha256"]) == record["sha256"]
        # Official documents and fixed files carry their retrieval time, never the block as their date.
        is_rpc = "rpc" in record["locator"].lower()
        observed = self.db.execute(
            "SELECT observed_at FROM runs WHERE run_id=?", (rid,)
        ).fetchone()[0]
        eid = self.proof(
            hop,
            p,
            record["source_uri"],
            record["locator"],
            record.get("grade") or ("onchain_state" if is_rpc else "upstream_document"),
            run=rid,
            block=is_rpc,
            edge=record.get("edge_id"),
            upstream=record["evidence_id"],
            observed=observed,
        )
        assert INPUT[p] == record["sha256"], p
        return eid

    def path(self, row, name):
        result = []
        for chain in json.loads(row["path_edge_ids"]):
            for n, edge in enumerate(chain):
                rid = row["proof_run"]
                recs = self.i.hops[rid, edge]
                if not recs:
                    matches = [
                        (r, items)
                        for (r, k), items in self.i.hops.items()
                        if k == edge and items
                    ]
                    assert len(matches) == 1
                    rid, recs = matches[0]
                result.extend(self.historical(f"{name}.{n+1}", v, rid) for v in recs)
        return result

    def contract(self, address):
        m = self.i.manifest
        item = m["files"]["src-" + address]
        j = doc(item["path"])
        b = json.loads(j["body"])
        assert (
            j["status"] == 200
            and str(b["chainId"]) == "1"
            and b["address"].lower() == address
        )
        rid = self.ids[1]
        obs = m["observations"]["code:" + address]
        rpc = doc(obs["path"])
        value = next(
            v["result"] for v in json.loads(rpc["body"]) if v["id"] == obs["id"]
        )
        exact = value == b["runtimeBytecode"]["onchainBytecode"] and b.get(
            "runtimeMatch"
        ) in ("match", "exact_match")
        eid = self.proof(
            "contract.runtime",
            obs["path"],
            rpc["url"],
            f"JSON-RPC id={obs['id']}.result",
            "onchain_state",
            run=rid,
            block=True,
            upstream="code:" + address,
        )
        name = b["compilation"]["fullyQualifiedName"]
        sid = self.proof(
            "contract.metadata",
            item["path"],
            j["url"],
            "body.compilation.fullyQualifiedName="
            + name
            + "; runtimeMatch="
            + str(b.get("runtimeMatch")),
            "runtime_matched" if exact else "compilation_only",
            run=rid,
            block=exact,
        )
        return [eid, sid], name, b

    def official(self, symbol):
        proofs, checks = [], []
        obj = None
        roles = []
        for r in self.rules[symbol]:
            url = r["url"]
            p = capture_path(self.run, url)
            d = doc(str(p))
            checks.append(
                dict(
                    url=url,
                    status=d["status"],
                    at=d["observed_at"],
                    raw=str(p),
                    decision=r["decision"],
                    address_found=self.addr in d["body"].lower(),
                )
            )
            if r["decision"] == "checked":
                continue
            assert d["status"] == 200
            if r["decision"] == "asset_app":
                term = "/assets/index-CnZ6HSAP.js"
                pos = d["body"].index(term)
                loc = f"body[{pos}:] script src={term}"
                hop = "party.app_bundle"
            elif r["decision"] == "issuer_statement":
                term = {
                    "RLUSD": "the issuer of RLUSD",
                    "USDtb": "Anchorage Digital Issues USDtb",
                    "cirBTC": "Circle International Bermuda Limited",
                }[symbol]
                pos = d["body"].lower().index(term.lower())
                loc = f"body[{pos}:] {term}"
                hop = "party.issuer_statement"
            else:
                term = self.addr
                body = d["body"].lower()
                start = 0
                if symbol in ("FXS", "FRAX"):
                    start = re.search(
                        r"\b" + symbol + r':\s*"' + term, d["body"], re.I
                    ).start()
                if symbol == "RPL":
                    start = body.index("| mainnet    | rpl")
                if symbol == "eUSDe":
                    start = body.index("contracts:{vault:{depositcap:")
                    assert (
                        "0x4c9edd5852cd905f086c759e8383e09bff1e68b3"
                        in body[start : start + 200]
                    )
                pos = body.index(term, start)
                loc = f"body[{pos}:{pos+len(term)}] (case-insensitive) {term}"
                hop = "party.mainnet_address"
                obj = r["object_id"]
                roles = r["roles"].split(",")
            eid = self.proof(
                hop,
                p,
                url,
                loc,
                (
                    "official_statement"
                    if hop.endswith("statement")
                    else "official_address"
                ),
            )
            proofs.append(eid)
            if symbol == "mUSD" and r["decision"] == "reviewed_address":
                label = "Issued by Bridge"
                idx = d["body"].lower().index(label.lower())
                proofs.append(
                    self.proof(
                        "party.issuer_statement",
                        p,
                        url,
                        f"body[{idx}:] {label}",
                        "official_statement",
                    )
                )
            if r["decision"] == "reviewed_address":
                self.objects[obj].append((symbol, roles, url, eid))
                slug = repo_from(url)
                if slug:
                    self.links[obj, slug].append((self.addr, eid))
        return obj, roles, proofs, checks

    def role(self, role, obj, target, kind, ids, pt):
        insert(
            self.db,
            "asset_roles",
            dict(
                underlying=self.addr,
                role=role,
                atlas_object_id=obj,
                related_address=target,
                target_kind=kind,
                verification_status="verified",
                evidence_ids=js(sorted(set(ids))),
                **pt,
            ),
        )

    def asset(self, a):
        self.addr = a
        i = self.i
        token, screen, t, channels = i.assets[a], i.screen[a], i.trace[a], i.market[a]
        symbol = token["symbol"]
        node = NET + ":" + a
        u = i.unres.get(a)
        old = channels["asset"]
        history = old["status"] == "verified"
        assert history == (u is None)
        price = channels.get("price", {}).get("status") == "verified"
        assert not json.loads(t["verified_price_parties"]) or price
        s2, sa, sb, _ = self.ids
        listing = self.i.hops[sb, old["listing_edge"]]
        assert listing
        ids = [self.historical("core.listing", r, sb) for r in listing]
        wraps = channels.get("wrapper")
        target = wraps["party"].split(":")[-1] if wraps else None
        pt = dict.fromkeys(PT_FIELDS)
        obj = None
        roles = []
        gap = next_need = None
        checks = []
        impl = sorted({v.split(":")[-1] for v in json.loads(t["implementations"])})
        if history:
            obj = self.alias[old["party"]]
            roles = [
                {
                    "native_issuer": "issuer",
                    "protocol_dollar": "native_protocol_asset",
                    "governance_token": "governance",
                    "protocol_stablecoin": "native_protocol_asset",
                    "liquid_staking": "protocol_share",
                    "staking_share": "protocol_share",
                    "wrapped_btc": "wrapper",
                    "principal_token": "protocol_share",
                }[old["role"]]
            ]
            ids += self.path(old, "asset.history")
            if a in self.pt:
                idx, m = self.pt[a]
                for k in ("underlyingAsset", "sy", "yt"):
                    assert re.fullmatch("1-0x[0-9a-fA-F]{40}", m[k])
                    pt[k] = m[k][2:].lower()
                pt.update(expiry=m["expiry"], underlying_protocol_lead=m["protocol"])
                ids.append(
                    self.proof(
                        "pt.metadata",
                        self.pendle["path"],
                        self.pendle["url"],
                        f"body.markets[{idx}] pt=1-{a}; expiry,underlyingAsset,sy,yt,protocol",
                        "official_address",
                        run=sb,
                    )
                )
        else:
            source_ids, name, body = self.contract(a)
            ids += source_ids
            names = [name]
            for edge in i.edges:
                if (
                    edge["subject_id"] == node
                    and edge["relation"] == "has_implementation"
                ):
                    assert edge["object_id"].split(":")[-1] in impl
                    ids.append(self.historical("proxy.implementation", edge, sa))
            for addr in impl:
                more, name, _ = self.contract(addr)
                ids += more
                names.append(name)
            obj, roles, address_proofs, checks = self.official(symbol)
            ids += address_proofs
            checks.append(
                dict(
                    sourcify=names,
                    implementation_addresses=impl,
                    prior_official_search=[
                        dict(source=k, at=when, address_present=a in text, path=path)
                        for k, (text, when, path) in i.party_text.items()
                    ],
                    registry_uri=screen["registry_uri"],
                    price_adapter_context=[
                        i.adapters[x.split(":")[-1]]
                        for x in json.loads(t["unknown_price_nodes"])
                        if x.split(":")[-1] in i.adapters
                    ],
                )
            )
            if symbol == "WETH":
                abi = {f.get("name"): f for f in body["abi"]}
                assert (
                    names == ["WETH9.sol:WETH9"]
                    and {"deposit", "withdraw"} <= abi.keys()
                )
                assert self.seen[source_ids[-1]]["evidence_grade"] == "runtime_matched"
                roles = ["wrapper"]
                src = i.manifest["files"]["src-" + a]
                ids.append(
                    self.proof(
                        "contract.wrapper_abi",
                        src["path"],
                        src["url"],
                        "body.abi: deposit() payable; withdraw(uint256); compilation.name=WETH9",
                        "runtime_matched",
                        run=sa,
                        block=True,
                    )
                )
            if not roles:
                gap = f"{names[-1]} 已审阅，现有材料不足以确认独立主网主体。"
                next_need = f'{a} 的 Ethereum 主网官方部署记录或治理交易，明确绑定 {u["candidate"]} 与该合约的职责。'
        status = (
            "verified" if roles else ("candidate" if u["candidate"] else "unresolved")
        )
        if obj:
            self.db.execute("INSERT OR IGNORE INTO b_object VALUES(?)", (obj,))
        insert(
            self.db,
            "core_coverage_68",
            dict(
                network=NET,
                underlying=a,
                node_id=node,
                symbol=symbol,
                isFrozen=int(token["isFrozen"]),
                freeze_block=26614526,
                historical_asset_status="verified" if history else "unresolved",
                asset_status=status,
                price_status="verified" if price else "unresolved",
                historical_quadrant=quadrant(history, price),
                updated_quadrant=quadrant(status == "verified", price),
                wraps_underlying=target,
                **pt,
            ),
        )
        for role in roles:
            self.role(
                role,
                obj,
                a if symbol == "WETH" else None,
                "self_contract" if symbol == "WETH" else "atlas_object",
                ids,
                pt,
            )
        if symbol == "WETH":
            self.role("underlying_asset", None, None, "native_eth", ids, pt)
        if wraps:
            wids = self.path(wraps, "wrapper.underlying")
            self.wrapped.append((a, target, wids, pt))
            ids += wids
            if obj and "wrapper" not in roles:
                self.role("wrapper", obj, None, "atlas_object", ids, pt)
        if pt["expiry"]:
            self.role(
                "underlying_asset",
                None,
                pt["underlyingAsset"],
                "pendle_underlying",
                ids,
                pt,
            )
        if u:
            assert (i.candidates.get(a) or u)["candidate"] == u["candidate"]
            insert(
                self.db,
                "asset_review_43",
                dict(
                    underlying=a,
                    symbol=symbol,
                    old_status="candidate" if u["candidate"] else "unresolved",
                    new_status=status,
                    atlas_object_id=obj,
                    primary_role=roles[0] if roles else None,
                    original_unfrozen=1 - int(token["isFrozen"]),
                    formal_lead=int(bool(screen["project_id"])),
                    original_no_candidate=int(not u["candidate"]),
                    candidate_name=u["candidate"],
                    project_id=screen["project_id"],
                    registry_label=screen["registry_label"],
                    canonical_id=screen["canonical_id"],
                    matched_targets=screen["matched_targets"],
                    ecosystem_leads=screen["ecosystem_leads"],
                    implementation_addresses=js(impl),
                    checked_sources=js(checks),
                    review_note={
                        "cirBTC": "主网技术评估和 Circle 产品页交叉核对；集团映射复用 org:circle，产品发行实体为 Circle International Bermuda Limited。",
                        "USDtb": "产品部署清单与 Anchorage Digital Bank 发行公告分别取证；保留原 Ethena 候选。",
                        "RLUSD": "Ripple 的主网代理清单与发行条款分开取证；主体使用条款中的持牌实体。",
                        "mUSD": "MetaMask 产品页列出合约及 Bridge 发行角色；M0 是技术提供方。",
                        "eBTC": "Ether.fi 主网清单指向此 BoringVault 实例。通用金库实现本身不足以定位产品。",
                        "BTC.b": "Lombard Ethereum 清单明确区分 BTC.b 与 LBTC 的独立代理。",
                        "WETH": "WETH9 自包装；原生 ETH 无 ERC-20 底层地址，主体留空。",
                        "STG": "采用 Stargate Finance 桥的主网 STG 部署；保留 4A 正式登记的域名消歧缺口。",
                        "eUSDe": "预存应用的金库及底层配置与固定块链上资产读取一致。",
                        "GHO": "资产归 Aave 协议，原 aave-v3 字段保留作正式项目线索。",
                        "AAVE": "Aave 协议原生治理资产；代理升级记录属于 Step 3A 固定块。",
                        "LINK": "协议原生资产归 proj:chainlink；喂价服务在价格侧。",
                        "tETH": "Treehouse 金库的底层部署可定位，底层发行或管理方单独待证。",
                    }.get(
                        symbol,
                        "主网产品地址与部署元数据交叉检查，主体角色按官方材料取证时点记录。",
                    ),
                    evidence_ids=js(sorted(set(ids))),
                    gap_reason=gap,
                    next_evidence=next_need,
                ),
            )

    def delta(self):
        i = self.i
        names = {
            "org:standard-custody": "Ripple Custody & Trust Co. (Standard Custody & Trust Company, LLC)",
            "org:bridge": "Bridge",
            "org:anchorage-digital": "Anchorage Digital Bank",
            "proj:ens": "ENS",
            "proj:fbtc": "FBTC",
            "proj:kyber": "Kyber Network",
            "proj:stakewise": "StakeWise",
        }
        for obj, records in sorted(self.objects.items()):
            old = i.projects.get(obj)
            if old and old["verification_status"] not in ("candidate", "identity_only"):
                continue
            # Preserve legacy identity fields. Current role evidence is distinct from formal CBOM registration.
            row = (
                {k: v or None for k, v in old.items()}
                if old
                else dict(
                    atlas_object_id=obj,
                    object_kind="organization" if obj.startswith("org:") else "project",
                    display_name=names.get(obj, obj.split(":")[1].title()),
                    in_main_graph_9=0,
                )
            )
            row.update(
                delta_kind="object_upgrade" if old else "object_new",
                verification_status="verified",
                role_summary=" / ".join(
                    sorted({v for _, roles, _, _ in records for v in roles})
                ),
                gap_reason=None,
                official_url=(old or {}).get("official_url") or records[0][2],
                evidence_ids=js(
                    sorted(
                        {eid for _, _, _, eid in records}
                        | {
                            eid
                            for eid, p in self.seen.items()
                            if p["hop"] == "party.issuer_statement"
                            and self.i.assets[p["underlying"]]["symbol"]
                            in {r[0] for r in records}
                        }
                    )
                ),
            )
            if not old:
                leads = {
                    i.screen[p["underlying"]]["canonical_id"]
                    for _, _, _, eid in records
                    for p in [self.seen[eid]]
                }
                if obj.split(":")[-1] in leads:
                    row["canonical_id"] = obj.split(":")[-1]
            insert(self.db, "project_repo_delta", row)
        oldlinks = {(r["atlas_object_id"], r["repo_slug"].lower()) for r in i.oldrepos}
        scope = {}
        identities = {
            v["repo_id"]: v
            for v in map(
                json.loads, read("data/scans/repository_evidence.jsonl").splitlines()
            )
        }
        for k, v in i.scope.items():
            record = identities.get(k, {})
            for slug in (
                record.get("full_name"),
                record.get("requested_repo"),
                k.partition("/")[2],
            ):
                if slug:
                    scope[slug.lower()] = (k, v["sha"])
        for (obj, slug), records in sorted(self.links.items()):
            if (obj, slug) in oldlinks:
                continue
            gh = None
            cached = i.collection.get(slug)
            if cached and cached["status"] == 200:
                content = doc(cached["path"])
                body = content["body"]
                gh = json.loads(body)["id"] if isinstance(body, str) else body["id"]
            key = f"github:{gh}" if gh else "slug:" + slug
            scanned = scope.get(slug)
            pin = scanned[1] if scanned else None
            if slug == "makerdao/sdai":
                pin = "665879762f8b5df5d234463f45d1d6a49bd4fbeb"
            insert(
                self.db,
                "project_repo_delta",
                dict(
                    delta_kind="repo_link",
                    atlas_object_id=obj,
                    repo_key=key,
                    github_id=gh,
                    repo_slug=slug,
                    previous_slugs="[]",
                    repo_url="https://github.com/" + slug,
                    cbom_repo_id=scanned[0] if scanned else None,
                    in_789_csv=int(slug in i.bottom),
                    in_main_7=int(
                        any(
                            r["repo_slug"].lower() == slug and r["in_main_7"] == "1"
                            for r in i.oldrepos
                        )
                    ),
                    in_cohort_35=int(
                        any(
                            r["repo_slug"].lower() == slug and r["in_cohort_35"] == "1"
                            for r in i.oldrepos
                        )
                    ),
                    in_step2_12=int(any(r["slug"].lower() == slug for r in i.repos2)),
                    repo_role="主网部署清单或包含部署记录的合约仓",
                    related_deployments=js(sorted({NET + ":" + a for a, _ in records})),
                    pinned_commit=pin,
                    verification_status="verified_repository",
                    deploy_match_grade="official_registry_only",
                    scan_action="reuse_existing_scan" if scanned else "defer",
                    scan_action_reason=(
                        "复用已有扫描"
                        if scanned
                        else "4B 增量仓，暂缓扫描，待正式晋升后复核。"
                    ),
                    evidence_ids=js(sorted({e for _, e in records})),
                    repo_relations="[]",
                ),
            )

    def build(self):
        for obj in self.i.projects:
            insert(self.db, "b_object", {"atlas_object_id": obj})
        for a in sorted(self.i.assets, key=lambda a: (self.i.assets[a]["isFrozen"], a)):
            self.asset(a)
        for a, target, ids, pt in self.wrapped:
            self.addr = a
            owners = self.db.execute(
                """SELECT DISTINCT atlas_object_id,evidence_ids FROM asset_roles WHERE underlying=?
                                   AND role IN ('issuer','native_protocol_asset')""",
                (target,),
            ).fetchall()
            if owners:
                for obj, other in owners:
                    self.role(
                        "underlying_asset",
                        obj,
                        target,
                        "deployment",
                        ids + json.loads(other),
                        pt,
                    )
            else:
                self.role("underlying_asset", None, target, "deployment", ids, pt)
        self.delta()


def repo_from(url):
    m = re.match(
        r"https://(?:raw.githubusercontent.com|github.com)/([^/]+/[^/]+)/", url
    )
    return m[1].lower() if m else None


def emit(path, obj):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n")
    tmp.replace(path)


def build(run, database, out):
    INPUT.clear()
    doc.cache_clear()
    i = Inputs()
    read(BASE)
    if database.exists():
        assert (
            digest(database.read_bytes()) == INPUT[str(BASE)]
        ), "工作副本须为未处理的上游库"
    else:
        shutil.copyfile(BASE, database)
    out.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(database)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    assert db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    with db:
        db.executescript(read(SCHEMA).decode())
        hist = [
            tuple(r)
            for r in db.execute(
                "SELECT run_id,network,block_number,block_hash FROM runs ORDER BY block_number"
            )
        ]
        assert hist == [
            tuple(s[k] for k in ("run_id", "network", "block_number", "block_hash"))
            for s in i.steps[:3]
        ]
        review = Review(db, run, i)
        review.build()

    def scalar(q):
        return db.execute(q).fetchone()[0]

    assert (
        not list(db.execute("PRAGMA foreign_key_check"))
        and scalar("PRAGMA integrity_check") == "ok"
    )
    assert scalar("SELECT count(*) FROM runs") == 3
    for table in ("asset_roles", "asset_review_43", "project_repo_delta"):
        assert (
            scalar(
                f"""SELECT count(*) FROM {table} t WHERE json_array_length(t.evidence_ids)=0 OR EXISTS
          (SELECT 1 FROM json_each(t.evidence_ids) j LEFT JOIN asset_proofs p ON p.evidence_id=j.value WHERE p.evidence_id IS NULL)"""
            )
            == 0
        )
    assert (
        scalar(
            """SELECT count(*) FROM asset_review_43 r WHERE (r.new_status='verified') <>
       EXISTS(SELECT 1 FROM asset_roles t WHERE t.underlying=r.underlying AND t.role<>'underlying_asset')"""
        )
        == 0
    )
    assert (
        scalar(
            """SELECT count(*) FROM asset_review_43 r JOIN core_coverage_68 c USING(underlying)
                    WHERE r.new_status<>c.asset_status OR c.historical_asset_status='verified'"""
        )
        == 0
    )
    assert (
        scalar(
            """SELECT count(*) FROM core_coverage_68 WHERE expiry IS NOT NULL AND
                     underlyingAsset IS NOT NULL AND sy IS NOT NULL AND yt IS NOT NULL"""
        )
        == 16
    )
    assert (
        scalar(
            "SELECT count(*) FROM asset_roles WHERE role='protocol_share' AND expiry IS NOT NULL"
        )
        == 16
    )
    assert {
        r[0] for r in db.execute("SELECT symbol FROM asset_review_43 WHERE formal_lead")
    } == set("1INCH WBTC syrupUSDT GHO AAVE rsETH rETH STG RPL".split())
    assert {
        r[0]
        for r in db.execute(
            "SELECT symbol FROM asset_review_43 WHERE original_no_candidate"
        )
    } == set("eBTC mUSD BTC.b FBTC tETH".split())
    assert {
        r[0]
        for r in db.execute(
            "SELECT symbol FROM asset_review_43 WHERE original_unfrozen"
        )
    } == set(
        "WBTC syrupUSDT GHO LINK XAUt DAI cirBTC AAVE RLUSD cbETH WETH USDtb weETH USDT USDS USDG".split()
    )
    assert scalar("SELECT sum(formal_lead) FROM asset_review_43") == 9
    assert scalar("SELECT sum(original_no_candidate) FROM asset_review_43") == 5
    assert scalar("SELECT sum(original_unfrozen) FROM asset_review_43") == 16
    assert (
        scalar(
            "SELECT count(*) FROM asset_review_43 WHERE json_array_length(implementation_addresses)>0"
        )
        == 17
    )

    def counts(q):
        return dict(db.execute(q))

    baseline = counts(
        "SELECT historical_quadrant,count(*) FROM core_coverage_68 GROUP BY 1"
    )
    assert baseline == dict(both=23, asset_only=2, price_only=31, neither=12)
    qa = dict(
        foreign_keys=0,
        duplicate_keys=0,
        dangling_evidence=0,
        candidate_in_verified=0,
        counts={},
        normalized_sha256={},
        csv_sha256={},
        baseline=baseline,
        updated=counts(
            "SELECT updated_quadrant,count(*) FROM core_coverage_68 GROUP BY 1"
        ),
        reviewed=counts("SELECT new_status,count(*) FROM asset_review_43 GROUP BY 1"),
        unfrozen=counts(
            "SELECT new_status,count(*) FROM asset_review_43 WHERE original_unfrozen=1 GROUP BY 1"
        ),
        delta=counts("SELECT delta_kind,count(*) FROM project_repo_delta GROUP BY 1"),
    )
    export_queries = []
    for table in TABLES:
        cols = [r[1] for r in db.execute("PRAGMA table_info(" + table + ")")]
        export_queries.append(
            f"-- {table}.csv\nSELECT * FROM {table} ORDER BY " + ",".join(cols) + ";"
        )
        result = [
            tuple(r)
            for r in db.execute(f"SELECT * FROM {table} ORDER BY " + ",".join(cols))
        ]
        p = out / (table + ".csv")
        with p.open("w", newline="") as f:
            w = csv.writer(f)
            w.writerow(cols)
            w.writerows(result)
        qa["counts"][table] = len(result)
        qa["normalized_sha256"][table] = digest(js(result).encode())
        qa["csv_sha256"][p.name] = digest(p.read_bytes())
    assert (
        qa["counts"]["asset_review_43"] == sum(qa["reviewed"].values()) == 43
        and qa["counts"]["core_coverage_68"] == 68
    )
    assert qa["counts"]["asset_unresolved"] == 43 - qa["reviewed"]["verified"]
    for r in db.execute("SELECT * FROM project_repo_delta"):
        if r["delta_kind"] == "repo_link":
            assert not any(
                row["atlas_object_id"] == r["atlas_object_id"]
                and row["repo_slug"].lower() == r["repo_slug"]
                for row in i.oldrepos
            )
            assert (r["scan_action"] == "reuse_existing_scan") == (
                r["cbom_repo_id"] in i.scope
            )
        else:
            assert (r["delta_kind"] == "object_upgrade") == (
                r["atlas_object_id"] in i.projects
            )
    assert (
        scalar(
            "SELECT count(*) FROM core_coverage_68 WHERE wraps_underlying IS NOT NULL"
        )
        == 6
    )
    for address, u in i.unres.items():
        summary = db.execute(
            "SELECT new_status,primary_role,evidence_ids FROM asset_review_43 WHERE underlying=?",
            (address,),
        ).fetchone()
        if summary["new_status"] == "verified":
            hops = {review.seen[e]["hop"] for e in json.loads(summary["evidence_ids"])}
            required = {"core.listing", "contract.runtime", "contract.metadata"}
            required.add(
                "contract.wrapper_abi"
                if u["symbol"] == "WETH"
                else "party.mainnet_address"
            )
            assert required <= hops
    db.close()
    (out / "export.sql").write_text(
        "PRAGMA foreign_keys=ON;\n" + "\n".join(export_queries) + "\n"
    )
    for key in ("both", "asset_only", "price_only", "neither"):
        qa["updated"].setdefault(key, 0)
    for key in ("verified", "candidate", "unresolved"):
        qa["reviewed"].setdefault(key, 0)
        qa["unfrozen"].setdefault(key, 0)
    for path, h in INPUT.items():
        if path in i.checks:
            assert h == i.checks[path], path
    return qa, dict(sorted(INPUT.items()))


def pipeline_hashes():
    files = [
        Path(__file__),
        SCHEMA,
        SOURCES,
        Path(__file__).with_name("step4b_collect.py"),
        Path(__file__).with_name("step4b_report.py"),
    ]
    return {
        str(p.relative_to(Path.cwd()) if p.is_absolute() else p): digest(p.read_bytes())
        for p in files
    }


def main():
    from step4b_report import report

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", nargs="?")
    parser.add_argument("--replay", action="store_true")
    args = parser.parse_args()
    run = args.run or "atlas-step4b-" + uuid.uuid4().hex[:12]
    assert re.fullmatch(r"atlas-step4b-[0-9a-f]{12}", run)
    rd = ROOT / run
    out = Path("warehouse/exports") / run
    database = rd / "atlas.sqlite"
    manifest = rd / "manifest.json"
    if args.replay:
        expected = json.loads(manifest.read_text())
        assert (
            expected["status"] == "complete"
            and expected["pipeline_sha256"] == pipeline_hashes()
        )
        assert digest(database.read_bytes()) == expected["database_sha256"]
        assert all(
            digest((out / f).read_bytes()) == h
            for f, h in expected["export_sha256"].items()
        )
        assert (
            digest((out / "export.sql").read_bytes()) == expected["export_sql_sha256"]
        )
        with tempfile.TemporaryDirectory() as temp:
            qa, inputs = build(run, Path(temp) / "atlas.sqlite", Path(temp) / "exports")
        assert inputs == json.loads((rd / "input_sha256.json").read_text())
        for key in ("normalized_sha256", "csv_sha256", "counts"):
            assert qa[key] == expected["qa"][key]
        print("offline replay passed", qa["counts"])
        return
    assert (
        not manifest.exists()
        or json.loads(manifest.read_text())["status"] == "incomplete"
    )
    rd.mkdir(exist_ok=True)
    i = Inputs()
    if not database.exists():
        shutil.copyfile(BASE, database)
    emit(
        manifest,
        dict(
            status="incomplete",
            run_id=run,
            resume=f"python pipelines/atlas/step4b.py {run}",
        ),
    )
    collect(run)
    # Rebuild an interrupted run using a fresh copy, retaining upstream data and completed runs.
    shutil.copyfile(BASE, database)
    qa, inputs = build(run, database, out)
    with tempfile.TemporaryDirectory() as temp:
        again, other = build(run, Path(temp) / "atlas.sqlite", Path(temp) / "exports")
    assert qa == again and inputs == other
    qa["replay"] = "passed"
    qa["replay_tables_equal"] = len(TABLES)
    qa["replay_rows_equal"] = sum(qa["counts"].values())
    emit(rd / "input_sha256.json", inputs)
    emit(rd / "qa.json", qa)
    raw = Path("warehouse/raw") / run
    failures = [
        dict(
            url=j["url"], status=j["status"], path=str(p), observed_at=j["observed_at"]
        )
        for p in sorted(raw.glob("*.gz"))
        for j in [doc(str(p))]
        if j["status"] != 200
    ]
    emit(rd / "failed_attempts.json", failures)
    report_path = Path("reports/expansion/atlas-step4b.zh-CN.md")
    artifacts = dict(
        database=str(database),
        exports=str(out),
        raw=str(raw),
        run_directory=str(rd),
        report=str(report_path),
        manifest=str(manifest),
        qa=str(rd / "qa.json"),
        input_checksums=str(rd / "input_sha256.json"),
        failures=str(rd / "failed_attempts.json"),
        query_script="pipelines/atlas/step4b.py",
        export_sql=str(out / "export.sql"),
        run_report=str(rd / "report.zh-CN.md"),
    )
    artifacts.update({t: str(out / (t + ".csv")) for t in TABLES})
    result = dict(
        step="4b",
        run_id=run,
        status="complete",
        network=NET,
        block_number=None,
        block_hash=None,
        upstream_run_ids=i.ids,
        upstream_observations=i.steps[-1]["upstream_observations"],
        git_commit=subprocess.check_output(
            ["git", "rev-parse", "HEAD"], text=True
        ).strip(),
        pipeline_sha256=pipeline_hashes(),
        artifacts=artifacts,
        database_sha256=digest(database.read_bytes()),
        export_sha256=qa["csv_sha256"],
        input_checksums_sha256=digest((rd / "input_sha256.json").read_bytes()),
        qa=qa,
        gaps=dict(
            unresolved=qa["counts"]["asset_unresolved"], failed_requests=len(failures)
        ),
        next_inputs=[artifacts[t] for t in TABLES]
        + [i.steps[-1]["artifacts"][k] for k in ("project_map", "repo_map")],
    )
    result["export_sql_sha256"] = digest((out / "export.sql").read_bytes())
    report(result)
    result["report_sha256"] = digest(report_path.read_bytes())
    emit(manifest, result)
    emit(ROOT / "step4b.json", result)
    print(run, qa["reviewed"], qa["updated"])


if __name__ == "__main__":
    main()
