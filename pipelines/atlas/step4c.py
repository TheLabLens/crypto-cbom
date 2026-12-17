"""Build Atlas 4C from read-only local sources; run from checkout root."""

from collections import defaultdict
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import yaml

BASE = Path(__file__).resolve().parent
sys.path[:0] = [str(BASE.parent.parent), str(BASE.parent)]
from cbom.scope import classify
from step4c_scan import read_source, scan, static_entries
from step4c_sources import A, B, RUN, RUN_DIR, EXPORT, rows, save, sha

S = Path("data/scans")
IDX = [
    json.loads(Path(f"warehouse/runs/step{n}.json").read_bytes())
    for n in ("2", "3a", "3b", "4a", "4b")
]
C = Path(IDX[2]["artifacts"]["exports"])
digest = lru_cache(None)(sha)
dump = lambda x: json.dumps(
    x, ensure_ascii=False, sort_keys=True, separators=(",", ":")
)


def preflight():
    refs = {}
    for index in IDX[3:]:
        f = Path(index["artifacts"]["input_checksums"])
        assert sha(f) == index["input_checksums_sha256"]
        refs.update(json.loads(f.read_bytes()))
    checks = {}
    for i, d in enumerate(IDX):
        assert d["status"] == "complete" and d["upstream_run_ids"] == [
            x["run_id"] for x in IDX[:i]
        ]
        path = Path(d["artifacts"]["database"])
        assert sha(path) == (d.get("database_sha256") or refs[str(path)])
        checks[str(path)] = sha(path)
        for f in sorted((Path("warehouse/exports") / d["run_id"]).glob("*.csv")):
            reference = d.get("export_sha256", {}).get(f.name) or refs.get(str(f))
            checks[str(f)] = sha(f)
            if reference:
                assert checks[str(f)] == reference, f
    assert [x["run_id"] for x in IDX[3:]] == [A.name, B.name]
    assert [x["block_number"] for x in IDX[:3]] == [26614526, 26614590, 26614622]
    return checks


# 4A/4B proofs pin files from before the CBOM rescan. Keep their bytes
# separate so current manifests and historical proofs can coexist in one run.
PROOF_REV = "b1556da3b73ec7d103ab04e34ef11fed5921880f"


@lru_cache(None)
def proof_source(path, expected):
    if digest(path) == expected:
        return path
    if not path.is_relative_to("data") or ".." in path.parts:
        raise ValueError(f"Upstream evidence changed: {path}")
    snapshot = RUN_DIR / "upstream" / PROOF_REV / path
    if not snapshot.exists():
        content = subprocess.check_output(["git", "show", f"{PROOF_REV}:{path}"])
        if hashlib.sha256(content).hexdigest() != expected:
            raise ValueError(f"Historical evidence mismatch: {path}")
        snapshot.parent.mkdir(parents=True, exist_ok=True)
        snapshot.write_bytes(content)
    if digest(snapshot) != expected:
        raise ValueError(f"Historical evidence changed: {snapshot}")
    return snapshot


def build(dbfile):
    db = sqlite3.connect(dbfile)
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript((BASE / "schema_step4c.sql").read_text())

    def put(table, *v):
        db.execute(f"INSERT INTO {table} VALUES ({','.join('?' for _ in v)})", v)

    def ev(file, loc, run=RUN, block=None, edge=None):
        loc = str(loc)
        key = hashlib.sha256(
            dump([str(file), loc, run, edge, block]).encode()
        ).hexdigest()[:32]
        db.execute(
            "INSERT OR IGNORE INTO path_evidence VALUES (?,?,?,?,?,?,?)",
            (key, str(file), digest(Path(file)), loc, run, block, edge),
        )
        return key

    def proof(file, r):
        path = proof_source(Path(r["raw_path"]), r["sha256"])
        block = r.get("block_number") or next(
            (d["block_number"] for d in IDX[:3] if d["run_id"] == r["run_id"]), None
        )
        return ev(path, r["locator"], r["run_id"], block, r["edge_id"])

    for a in yaml.safe_load(Path("data/algorithms.yaml").read_bytes()):
        put("algorithm", a["algo_id"])
    known = set()
    for file in sorted(Path("data/libs").glob("*.yaml")):
        for lib in yaml.safe_load(file.read_bytes()):
            p = lib["lib_id"]
            known.add(p)
            for j, m in enumerate(lib.get("mappings", [])):
                put(
                    "library_primitives",
                    p,
                    m["algo_id"],
                    m.get("confidence"),
                    ev(file, f"{p}/mappings/{j}", "CBOM"),
                )
    objects = {r["atlas_object_id"]: r for r in rows(A / "project_map.csv")}
    delta = rows(B / "project_repo_delta.csv")
    for r in delta:
        if not r["repo_key"]:
            objects[r["atlas_object_id"]] = r
    for oid, r in objects.items():
        put(
            "object", oid, r["parent_object_id"] or None, r["formal_project_id"] or None
        )
    maps = rows(A / "repo_map.csv")
    mappings = [(A / "repo_map.csv", r) for r in maps] + [
        (B / "project_repo_delta.csv", r) for r in delta if r["repo_key"]
    ]
    repo_rows = {}
    ids = {}
    for f, r in mappings:
        repo = r["repo_key"] + "@" + r["pinned_commit"]
        repo_rows.setdefault(repo, r)
        if r["cbom_repo_id"]:
            ids[r["cbom_repo_id"]] = repo
    scopes = json.loads((S / "scope.json").read_bytes())
    filefind = defaultdict(list)
    evidence_for = {}

    def dep(repo, p, pkg, version, kind, dev, e):
        path_scope = classify(p, False)
        scope = (
            "dev_only"
            if dev == 1 or path_scope != "production"
            else "confirmed_non_dev" if dev == 0 else "unknown_dev_flag"
        )
        db.execute(
            "INSERT INTO repo_dependencies VALUES (?,?,?,?,?,?,?,?,?)",
            (repo, p, pkg, version or "", kind, dev, path_scope, scope, e),
        )

    def finding(repo, r, e):
        put(
            "finding",
            repo,
            r["path"],
            r.get("line"),
            r["tier"],
            r["rule_id"],
            r["algo_id"],
            r["scope"],
            r["confidence"],
            r["is_vendored"],
            e,
        )
        evidence_for[r["finding_id"]] = e
        filefind[repo].append(r)

    for repo, r in repo_rows.items():
        action = r["scan_action"]
        paths = []
        status = "deferred"
        result = None
        if action == "reuse_existing_scan":
            s = scopes[r["cbom_repo_id"]]
            assert s["sha"] == r["pinned_commit"]
            paths, status = s["manifests"], s["status"]
        if action == "targeted_rescan":
            result = scan(r, known)
            paths = result[0]
            status = "partial" if result[-1] else "complete" if paths else "no_manifest"
        put(
            "repo_scan_status",
            repo,
            r["repo_key"],
            r["pinned_commit"],
            r["repo_slug"],
            int(r["in_cohort_35"]),
            int(r["in_main_7"]),
            int(r["in_cohort_35"] == "0"),
            action,
            status,
            dump(paths),
        )
        if action == "defer":
            put("scan_gaps", repo, "defer", r["scan_action_reason"])
        if result:
            root, _ = read_source(r)
            for p, pkg, v, k, flag in result[1]:
                dep(repo, p, pkg, v, k, flag, ev(root / p, dump([pkg, v, k, flag])))
            for p, parent, child in result[2]:
                put(
                    "dependency_edge",
                    repo,
                    p,
                    parent,
                    child,
                    ev(root / p, dump([parent, child])),
                )
            for rec in result[3]:
                finding(
                    repo,
                    rec,
                    ev(
                        root / rec["path"],
                        dump([rec["finding_id"], rec.get("line"), rec["rule_id"]]),
                    ),
                )
            for p, msg in sorted(set(result[-1])):
                put("scan_gaps", repo, "parse_error", p + " " + msg)
    for f, r in mappings:
        repo = r["repo_key"] + "@" + r["pinned_commit"]
        put(
            "binding",
            r["atlas_object_id"],
            repo,
            r["deploy_match_grade"],
            r["repo_role"],
            ev(f, r["atlas_object_id"] + "/" + r["repo_key"], f.parent.name),
        )
    projects = {key.split("/")[0] for key in ids}
    for project in sorted(projects):
        f = Path("data/projects") / (project + ".yaml")
        for c in yaml.safe_load(f.read_bytes()).get("claims", []):
            put(
                "project_fact",
                project,
                "project_algo_claims",
                c["algo_id"],
                ev(f, c["claim_id"], "CBOM"),
            )
    for name in (
        "manifests",
        "dep_chain_edges",
        "code_findings",
        "reach_findings",
        "onchain_findings",
    ):
        f = S / (name + ".jsonl")
        for i, line in enumerate(f.open(), 1):
            r = json.loads(line)
            if name == "onchain_findings":
                if r["project_id"] in projects:
                    put(
                        "project_fact",
                        r["project_id"],
                        name,
                        r["algo_id"],
                        ev(f, i, "CBOM", r.get("block")),
                    )
                continue
            repo = ids.get(r["repo_id"])
            if not repo:
                continue
            primary = repo_rows[repo]
            assert (r.get("scanned_commit_sha") or r["commit_sha"]) == primary[
                "pinned_commit"
            ]
            if primary["cbom_repo_id"] != r["repo_id"]:
                continue
            e = ev(f, i, "CBOM")
            if name == "manifests":
                dep(
                    repo,
                    r["manifest_path"],
                    r["package_purl"],
                    r.get("version"),
                    r["dep_type"],
                    r.get("is_dev_dep"),
                    e,
                )
            elif name == "dep_chain_edges":
                put(
                    "dependency_edge",
                    repo,
                    r["manifest_path"],
                    r["parent_purl"],
                    r["child_purl"],
                    e,
                )
            elif name == "code_findings":
                finding(repo, r, e)
            else:
                put(
                    "reach",
                    evidence_for[r["code_finding_id"]],
                    r["method"],
                    r["reachable"],
                    r.get("entry_unit"),
                    e,
                )
    for repo, r in repo_rows.items():
        if (
            r["scan_action"] == "targeted_rescan"
            or r["repo_slug"] == "lidofinance/core"
        ):
            root, _ = read_source(r)
            for finding_row, reach in static_entries(root, filefind[repo]):
                put(
                    "reach",
                    evidence_for[finding_row["finding_id"]],
                    reach["method"],
                    reach["reachable"],
                    reach.get("entry_unit"),
                    ev(
                        root / finding_row["path"], "entry/" + finding_row["finding_id"]
                    ),
                )
        if r["scan_action"] != "defer":
            if not db.execute(
                "select 1 from repo_dependencies where repo=? limit 1", (repo,)
            ).fetchone():
                put("scan_gaps", repo, "no_mapped_library", "已归档清单内无登记库观测")
            if r["scan_action"] == "reuse_existing_scan" and any(
                x["path"].endswith((".sol", ".js", ".ts", ".tsx", ".jsx"))
                for x in filefind[repo]
            ):
                detail = (
                    "仅核查 Lido 定点合约，其余 Solidity/JS 文件未补做入口分析"
                    if r["repo_slug"] == "lidofinance/core"
                    else "本轮复用扫描，Solidity/JS 入口未补扫"
                )
                put("scan_gaps", repo, "reachability_unscanned", detail)
            if r["deploy_match_grade"] not in (
                "exact_bytecode",
                "verified_source_match",
            ):
                put("scan_gaps", repo, "build_unmatched", r["deploy_match_grade"])
            put("scan_gaps", repo, "execution_unobserved", "无交易轨迹")
            if not db.execute(
                "select 1 from reach join finding on finding.evidence=reach.finding where repo=? and reachable=1 limit 1",
                (repo,),
            ).fetchone():
                put("scan_gaps", repo, "no_entry_witness", "已交付证据中无正向入口见证")
    from step4c_paths import paths

    paths(db, put, ev, proof)
    db.commit()
    return db
