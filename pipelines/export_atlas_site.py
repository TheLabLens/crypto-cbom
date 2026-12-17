"""Build the read-only Step 4 site snapshot, leaving CBOM and Aave inputs intact."""
import csv
import hashlib
import json
import sqlite3
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit

import yaml

ROOT = Path(__file__).resolve().parents[1]
PAGES = ROOT / "web/src/pages"


def load(step):
    run = json.loads((ROOT / f"warehouse/runs/step{step}.json").read_text())
    if run["status"] != "complete" or run["network"] not in ("eip155:1", None):
        raise ValueError(step)
    return run


def checked(path, sha):
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f"Changed artifact: {path}")
    return path


def rows(run, name):
    name += ".csv"
    path = ROOT / run["artifacts"]["exports"] / name
    with checked(path, run["export_sha256"][name]).open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def build():
    runs = [load(i) for i in ("2", "3a", "3b", "4a", "4b", "4c")]
    a, b, c = runs[3:]
    for i in range(3, 6):
        assert runs[i]["upstream_run_ids"] == [r["run_id"] for r in runs[:i]]
    snapshot = json.loads((PAGES / "aave.json").read_text())
    for r in runs[3:]:
        for old, obs in zip(runs[:3], r["upstream_observations"], strict=True):
            assert all(obs[k] == old[k] for k in ("run_id", "network", "block_number", "block_hash"))
    assert snapshot["blocks"] == [r["block_number"] for r in runs[:3]]
    core = next(m for m in snapshot["markets"] if m["name"] == "core")
    assets = {x["address"]: x for x in core["assets"]}
    coverage = rows(b, "core_coverage_68")
    assert set(assets) == {x["underlying"] for x in coverage}
    path = checked(ROOT / c["artifacts"]["database"], c["database_sha256"])
    db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    assert not db.execute("pragma foreign_key_check").fetchall()
    people = rows(a, "project_map") + [
        x for x in rows(b, "project_repo_delta") if x["delta_kind"] != "repo_link"
    ]
    names = {x["atlas_object_id"]: x["display_name"] for x in people}
    projects = {
        key: dict(name=names[key], parent=parent, formal=formal)
        for key, parent, formal in db.execute("select * from object order by id")
    }
    # Keep catalog-only projects searchable without introducing application edges.
    catalog = {}
    for f in sorted((ROOT / "data/projects").glob("*.yaml")):
        p = yaml.safe_load(f.read_text())
        catalog[p["project_id"]] = p["name"]
    # Only explicit bindings leave the catalog. org:coinbase covers wrapped
    # tokens, separate from the exchange, MPC and wallet project coinbase.
    for p in projects.values():
        if p["formal"]:
            catalog.pop(p["formal"])
    proofs = defaultdict(list)
    for x in rows(b, "asset_proofs"):
        url = x["source_uri"]
        u = urlsplit(url)
        if u.scheme == "https" and not u.username and x["hop"].startswith(("party.", "asset.history", "pt.", "contract.wrapper")):
            if u.hostname != "ethereum-rpc.publicnode.com":
                proofs[x["underlying"]].append(dict(url=url, date=x["observed_at"][:10], evidence=x["evidence_id"]))
    reserves = {}
    for x in coverage:
        addr = x["underlying"]
        assert x["network"] == "eip155:1" and x["asset_status"] == "verified"
        assert assets[addr]["symbol"] == x["symbol"]
        reserves[addr] = dict(roles=[], party=None, feed=None, sources=proofs[addr],
                              base=x["underlyingAsset"] or x["wraps_underlying"],
                              expiry=x["expiry"][:10], sy=x["sy"], yt=x["yt"])
    for x in rows(b, "asset_roles"):
        if x["verification_status"] != "verified" or x["role"] == "underlying_asset":
            continue
        r = reserves[x["underlying"]]
        owner = x["atlas_object_id"] or None
        assert not r["party"] or r["party"] == owner
        assert not owner or owner in projects
        r["party"] = owner
        r["roles"].append(x["role"])
    for addr, feed in db.execute("select underlying, object from exposure where channel='price'"):
        assert projects[feed]["name"] == assets[addr]["price"]
        reserves[addr]["feed"] = feed
    for addr, r in reserves.items():
        assert r["roles"] and bool(r["feed"]) == bool(assets[addr].get("price"))
        assert r["party"] or assets[addr]["symbol"] == "WETH"

    repos = {}
    for key, slug, commit, status in db.execute("select repo,repo_slug,commit_sha,status from repo_scan_status order by repo"):
        repos[key] = dict(name=slug, commit=commit, status=status, owners={}, libs={})
    for owner, key, role in db.execute("select object,repo,repo_role from binding where deploy_match_grade!='unverified' order by object"):
        repos[key]["owners"][owner] = role
    repos = {k: v for k, v in repos.items() if v["owners"]}
    shards = defaultdict(lambda: defaultdict(list))
    for repo, lib, scope in db.execute("select * from repo_scope order by repo,package_purl"):
        repos[repo]["libs"][lib] = scope
        repos[repo]["shard"] = hashlib.sha256(repo.encode()).hexdigest()[:12]
    for repo, lib, manifest, version, kind, scope in db.execute(
        "select distinct repo, package_purl, manifest_path, version, dep_type, scope from repo_dependencies order by 1,2,3,4,5,6"
    ):
        shards[repos[repo]["shard"]][lib].append([manifest, version, kind, scope])
    libs = defaultdict(dict)
    for lib, algo, confidence in db.execute("select package_purl,algo_id,confidence from library_primitives where package_purl in (select package_purl from repo_dependencies) order by 1,2"):
        libs[lib][algo] = confidence
    ids = {k for mapping in libs.values() for k in mapping}
    algorithms = {x["algo_id"]: x["name"] for x in yaml.safe_load((ROOT / "data/algorithms.yaml").read_text()) if x["algo_id"] in ids}
    assert ids == algorithms.keys()
    assert set(libs) == {k for repo in repos.values() for k in repo["libs"]}
    samples = {}
    for x in rows(c, "cross_layer_paths"):
        sample = samples.setdefault(x["sample"], {})
        if x["relation"] == "direct_repository":
            sample.update(owner=x["source"], repo=x["target"])
        elif x["relation"] == "contains_source":
            sample["file"] = x["target"].split("/", 1)[1]
        elif x["relation"] == "records_library":
            sample.update(lib=x["target"], scope=x["scope"])
        elif x["relation"] == "library_supports":
            sample["algo"] = x["target"]
        elif x["relation"] in ("deployment_build", "execution"):
            sample[x["relation"]] = x["status"]
    for label, sample in samples.items():
        symbol, channel = label.split("/")
        (addr,) = [addr for addr, a in assets.items() if a["symbol"] == symbol]
        assert reserves[addr]["feed" if channel == "price" else "party"] == sample["owner"]
        sample["address"] = addr
        assert sample["owner"] in repos[sample["repo"]]["owners"]
        assert sample["algo"] in libs[sample["lib"]]
    db.close()
    return dict(runs=[r["run_id"] for r in runs], projects=projects, catalog=catalog,
                reserves=reserves, repos=repos, libs=libs, algorithms=algorithms, samples=samples), shards


def export(target):
    index, shards = build()
    target.mkdir(parents=True, exist_ok=True)
    for name, data in {**shards, "index": index}.items():
        (target / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    formal = {p["formal"]: k for k, p in index["projects"].items() if p["formal"]}
    (target / "formal.json").write_text(json.dumps(formal, sort_keys=True) + "\n")
    print({k: len(v) for k, v in index.items()}, len(shards), "manifest shards")


if __name__ == "__main__":
    export(PAGES / "atlas-data")
