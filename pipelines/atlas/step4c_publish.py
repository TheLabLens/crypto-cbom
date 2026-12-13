"""Check denominators, evidence, traversals and fresh offline replay before publication."""

from collections import defaultdict
import argparse
import csv
import hashlib
import json
from pathlib import Path
import tempfile
import shutil
import subprocess
import importlib.metadata
from step4c import BASE, IDX, S, build, digest, dump, preflight
from step4c_sources import A, EXPORT, RUN, RUN_DIR, rows, save, sha
from step4c_sources import snapshot

REPORT = Path("reports/expansion/atlas-step4c.zh-CN.md")
QUERIES = BASE / "step4c_queries.sql"
EXPORTS = {
    "repo_scan_status": "select r.*, (select count(*) from repo_dependencies d where d.repo=r.repo) dependency_rows,(select count(*) from finding f where f.repo=r.repo) code_hits from repo_scan_status r",
    "repo_dependencies": "select r.repo_key,r.commit_sha,d.*,s.scope repo_purl_scope from repo_dependencies d join repo_scan_status r using(repo) join repo_scope s using(repo,package_purl)",
    "library_primitives": "select * from library_primitives",
    "cross_layer_paths": "select p.*,e.run_id,e.block_number,e.edge_id from cross_layer_paths p join path_evidence e using(evidence)",
    "path_evidence": "select * from path_evidence",
    "scan_gaps": "select * from scan_gaps",
}


def ordered(db, sql):
    n = len(db.execute("select * from (" + sql + ") limit 0").description)
    return db.execute(sql + " order by " + ",".join(str(i + 1) for i in range(n)))


def export(db, folder):
    folder.mkdir(parents=True, exist_ok=True)
    hashes = {}
    for name, q in EXPORTS.items():
        cursor = ordered(db, q)
        f = folder / (name + ".csv")
        with f.open("w", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow([c[0] for c in cursor.description])
            writer.writerows(cursor)
        hashes[f.name] = sha(f)
    shutil.copyfile(QUERIES, folder / "queries.sql")
    return hashes


def audit(db):
    assert db.execute("pragma foreign_keys").fetchone() == (1,)
    assert not db.execute("pragma foreign_key_check").fetchall()
    assert db.execute("pragma integrity_check").fetchone() == ("ok",)
    q = QUERIES.read_text()
    queries = [s.strip() for s in q.split(";") if s.strip()]
    results = [db.execute(s).fetchall() for s in queries]
    assert results[-1] == [(75, 80)] and ("all", "PURL", 53, 82, 47, 88) in results[2]
    cohort = rows(A / "repo_map.csv")
    for col, n in [("in_cohort_35", 35), ("in_main_7", 7)]:
        actual = set(
            db.execute("select repo_key,commit_sha from repo_scan_status where " + col)
        )
        assert (
            actual
            == {(r["repo_key"], r["pinned_commit"]) for r in cohort if r[col] == "1"}
            and len(actual) == n
        )
    assert db.execute(
        "select count(*) from repo_scan_status where in_cohort_35 and status='complete'"
    ).fetchone() == (33,)
    assert (1, 31, 314, 75) in results[1]
    assert db.execute(
        "select count(*) from repo_scan_status where scan_action='targeted_rescan' and status='complete'"
    ).fetchone() == (9,)
    assert db.execute(
        "select count(*) from repo_scan_status where status='deferred'"
    ).fetchone() == (10,)
    assert db.execute("select count(*) from asset").fetchone() == (68,)
    assert db.execute(
        "select count(distinct sample) from cross_layer_paths where relation='entry_calls' and status='reachable'"
    ).fetchone() == (3,)
    assert db.execute(
        "select count(*) from repo_dependencies join repo_scan_status using(repo) where in_cohort_35 and scope='unknown_dev_flag'"
    ).fetchone() == (1780,)
    assert not db.execute(
        "select 1 from repo_dependencies group by repo,manifest_path,package_purl,version,dep_type,is_dev_dep having count(*)>1 limit 1"
    ).fetchone()
    zero_samples = {
        "lidofinance/diffyscan": 2,
        "Layr-Labs/curvesma.sh": 30,
        "Uniswap/v4-periphery": 23,
        "morpho-org/morpho-blue": 14,
    }
    for slug, expected in zero_samples.items():
        assert db.execute(
            "select count(*) from finding join repo_scan_status using(repo) where repo_slug=?",
            (slug,),
        ).fetchone() == (expected,)
    assert set(
        db.execute(
            "select distinct method from reach join finding on finding.evidence=reach.finding join repo_scan_status using(repo) join path_evidence p on p.evidence=reach.evidence where in_cohort_35 and p.run_id='CBOM'"
        )
    ) == {("cargo-crate-graph",), ("go-import-graph",)}
    tables = {}
    references = []
    for (table,) in db.execute(
        "select name from sqlite_master where type='table' order by name"
    ):
        info = db.execute(f"pragma table_info({table})").fetchall()
        key = ",".join(r[1] for r in info if r[5])
        assert not db.execute(
            f"select 1 from {table} group by {key} having count(*)>1 limit 1"
        ).fetchone()
        for fk in db.execute(f"pragma foreign_key_list({table})"):
            if fk[2] == "path_evidence":
                references.append(f"select {fk[3]} from {table}")
        h = hashlib.sha256()
        count = 0
        for r in ordered(db, "select * from " + table):
            h.update((dump(r) + "\n").encode())
            count += 1
        tables[table] = dict(rows=count, sha256=h.hexdigest())
    assert not db.execute(
        "select evidence from path_evidence except select * from ("
        + " union ".join(references)
        + ") limit 1"
    ).fetchone()
    for f, h in db.execute("select distinct source_file,sha256 from path_evidence"):
        assert digest(Path(f)) == h
    # Traverse from reserves independently through direct and one-generation bindings.
    rev = set(
        db.execute(
            "select signal,repo,object,association,channel,underlying,strict from reverse_exposure"
        )
    )
    forward = set()
    byrepo = defaultdict(list)
    for sig, repo, _, strict in db.execute(
        "select signal,repo,all_scope,strict from reverse_signal"
    ):
        byrepo[repo].append((sig, strict))
    bindings = list(db.execute("select object,repo from binding"))
    parents = dict(db.execute("select id,parent from object"))
    for addr, channel, obj in db.execute(
        "select underlying,channel,object from exposure"
    ):
        for owner, repo in bindings:
            association = (
                "direct"
                if obj == owner
                else (
                    "child_repository"
                    if parents[owner] == obj
                    else "parent_repository" if parents[obj] == owner else None
                )
            )
            if association and (channel != "price" or association == "direct"):
                forward.update(
                    (s, repo, obj, association, channel, addr, strict)
                    for s, strict in byrepo[repo]
                )
    assert rev == forward and len(rev) > 0
    assert not db.execute(
        "select 1 from reverse_exposure join repo_scan_status using(repo) where channel='price' and repo_slug like '%ccip%'"
    ).fetchone()
    return dict(
        foreign_keys=0,
        duplicate_keys=0,
        dangling_evidence=0,
        reverse_forward_rows=len(rev),
        tables=tables,
    )


def run():
    cli = argparse.ArgumentParser()
    cli.add_argument("--replay", type=Path, help="new empty offline output directory")
    cli.add_argument("--collect", action="store_true")
    args = cli.parse_args()
    checks = preflight()
    verified = BASE / "step4c_upstream.json"
    assert checks == json.loads(verified.read_bytes())
    if args.collect:
        for r in rows(A / "repo_map.csv"):
            if (
                r["scan_action"] == "targeted_rescan"
                or r["repo_slug"] == "lidofinance/core"
            ):
                snapshot(r)
    if args.replay:
        args.replay.mkdir(parents=True, exist_ok=True)
        assert not any(args.replay.iterdir()), "replay directory must be empty"
        db = build(args.replay / "step4c.sqlite")
        qa = audit(db)
        qa["csv_sha256"] = export(db, args.replay / "exports")
        db.close()
        original = json.loads((RUN_DIR / "qa.json").read_bytes())
        assert all(qa[k] == original[k] for k in qa)
        save(args.replay / "qa.json", qa)
        return
    with tempfile.TemporaryDirectory(dir=RUN_DIR) as tmp:
        stage = Path(tmp)
        db = build(stage / "step4c.sqlite")
        qa = audit(db)
        qa["csv_sha256"] = export(db, stage / "exports")
        replay = build(stage / "replay.sqlite")
        assert audit(replay) == {k: v for k, v in qa.items() if k != "csv_sha256"}
        assert export(replay, stage / "replay") == qa["csv_sha256"]
        replay.close()
        qa["replay"] = "passed"
        for p, h in db.execute("select distinct source_file,sha256 from path_evidence"):
            checks[p] = h
        for p in [
            S / "scope.json",
            Path("data/algorithms.yaml"),
            *Path("data/kb").glob("*.yaml"),
            *RUN_DIR.glob("sources/*.json"),
            *Path("warehouse/runs").glob("step[234]*.json"),
        ]:
            if p.name != "step4c.json":
                checks[str(p)] = sha(p)
        for (project,) in db.execute(
            "select distinct formal from object where formal is not null"
        ):
            project_file = Path("data/projects") / (project + ".yaml")
            if project_file.is_file():
                checks[str(project_file)] = sha(project_file)
        for p in RUN_DIR.glob("sources/*.json"):
            j = json.loads(p.read_bytes())
            slug = j["url"].split("github.com/")[1].split("/tar.gz/")[0]
            root = Path("warehouse/repos") / slug / j["url"].split("/")[-1]
            checks.update({str(root / k): v for k, v in j["files"].items()})
        code = {
            str(p.relative_to(Path.cwd())): sha(p)
            for p in sorted(
                [
                    *BASE.glob("step4c*"),
                    BASE / "schema_step4c.sql",
                    BASE.parent / "dependency_manifests.py",
                    *(Path.cwd() / "cbom").glob("*.py"),
                ]
            )
            if p.is_file()
        }
        from step4c_report import report

        report(db, qa, stage / "report.md", stage)
        db.close()
        EXPORT.mkdir(exist_ok=True, parents=True)
        for p in (stage / "exports").iterdir():
            p.replace(EXPORT / p.name)
        (stage / "step4c.sqlite").replace(RUN_DIR / "step4c.sqlite")
        (stage / "report.md").replace(REPORT)
        save(RUN_DIR / "qa.json", qa)
        save(RUN_DIR / "input_sha256.json", checks)
        artifacts = dict(
            database=str(RUN_DIR / "step4c.sqlite"),
            exports=str(EXPORT),
            report=str(REPORT),
            qa=str(RUN_DIR / "qa.json"),
            input_checksums=str(RUN_DIR / "input_sha256.json"),
            manifest=str(RUN_DIR / "manifest.json"),
            queries=str(EXPORT / "queries.sql"),
        )
        manifest = dict(
            status="complete",
            step="4c",
            run_id=RUN,
            network=None,
            block_number=None,
            block_hash=None,
            upstream_run_ids=[x["run_id"] for x in IDX],
            upstream_observations=IDX[-1]["upstream_observations"],
            git_commit=subprocess.check_output(
                ["git", "rev-parse", "HEAD"], text=True
            ).strip(),
            artifacts=artifacts,
            pipeline_sha256=code,
            database_sha256=sha(RUN_DIR / "step4c.sqlite"),
            export_sha256=qa["csv_sha256"],
            report_sha256=sha(REPORT),
            input_checksums_sha256=sha(RUN_DIR / "input_sha256.json"),
            qa_sha256=sha(RUN_DIR / "qa.json"),
            qa={k: v for k, v in qa.items() if k not in ("tables", "csv_sha256")},
            packages={
                n: importlib.metadata.version(n)
                for n in [
                    "PyYAML",
                    "tree-sitter",
                    "tree-sitter-solidity",
                    "tree-sitter-typescript",
                    "tree-sitter-javascript",
                ]
            },
            gaps={"deferred": 10, "transaction_traces": 0},
        )
        save(RUN_DIR / "manifest.json", manifest)
        save(Path("warehouse/runs/step4c.json"), manifest)


if __name__ == "__main__":
    run()
