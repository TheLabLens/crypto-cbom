"""AC-18: gzip budget of the exported site data, plus the score fields the explorer reads."""
import json
import sqlite3
from contextlib import closing

import pytest

from cbom import site
from cbom.paths import SQLITE_DB

SUMMARY_MAX = 150 * 1024
SHARD_MEDIAN_MAX = 60 * 1024
LIB_VERSIONS_MAX = 80 * 1024
DEPS_MAX = 160 * 1024
CEX_MAX = 16 * 1024
FUNDERS_MAX = 24 * 1024  # v6 design-5 §6.3


@pytest.mark.skipif(not SQLITE_DB.exists(), reason="needs dist/crypto_cbom.sqlite from make build-db")
def test_exported_data_fits_the_budget(tmp_path):
    site.export(tmp_path, SQLITE_DB)
    sizes = site.gzip_sizes(tmp_path)
    assert sizes["summary"] <= SUMMARY_MAX, sizes
    assert sizes["shard_median"] <= SHARD_MEDIAN_MAX, sizes
    summary = json.loads((tmp_path / "summary.json").read_text())
    assert summary["grading"]["cuts"] and len(summary["single_points"]) <= site.SINGLE_POINTS
    assert all(len(p["score"]) == 10 for p in summary["projects"] if p["score"])
    methodology = json.loads((tmp_path / "methodology.json").read_text())
    onchain = json.loads((tmp_path / "onchain.json").read_text())
    assert len({row["target_id"] for row in onchain}) == summary["counts"]["onchain_targets"]
    assert sum(row["method"] is not None for row in onchain) == summary["counts"]["onchain_findings"]
    assert len({row["project_id"] for row in onchain}) == methodology["onchain_projects"]
    with closing(sqlite3.connect(SQLITE_DB)) as db:
        def count(sql):
            return db.execute(sql).fetchone()[0]

        assert summary["counts"]["confirmed_code_findings"] == count("SELECT COUNT(*) FROM code_findings WHERE tier='T3'")
        assert sum(p["score"][9] for p in summary["projects"] if p["score"]) == count(
            "SELECT COUNT(*) FROM project_scores WHERE readiness = 1")
        assert methodology["onchain_projects"] == count("SELECT COUNT(DISTINCT project_id) FROM onchain_targets")
        assert methodology["source_repos"] == count(
            "SELECT COUNT(DISTINCT repo_id) FROM code_scan_coverage WHERE ',' || tiers || ',' LIKE '%,T2,%'"
        )
        assert methodology["bench"]["label_projects"] == count(
            "SELECT COUNT(DISTINCT project_id) FROM bench_labels WHERE status != 'candidate'"
        )
        assert "T3 minus L4-unreachable" in methodology["bench"]["tracks"]
    assert methodology["scoring"]["constants"]["scoring_version"] == summary["grading"]["scoring_version"]
    assert len(json.loads((tmp_path / "glossary.json").read_text())) >= 40

    # lib-versions.json (FR-12): versions equal the shards, alone flags equal the S scoring rows.
    assert sizes["lib_versions"] <= LIB_VERSIONS_MAX, sizes
    lib_versions = json.loads((tmp_path / "lib-versions.json").read_text())
    libs = {l["id"]: l for l in json.loads((tmp_path / "libs.json").read_text())}
    for lib, users in lib_versions.items():
        assert lib in libs, lib
        for pid, entry in users.items():
            assert isinstance(entry["v"], list) and entry.get("alone", True) is True
            if entry["v"]:
                assert pid in libs[lib]["projects"], (lib, pid)
    for shard in (tmp_path / "project").glob("*.json"):
        pid = shard.stem
        for c in json.loads(shard.read_text())["components"]:
            if c["kind"] == "library" and c["production"] and c["versions"]:
                assert lib_versions[c["id"]][pid]["v"] == c["versions"], (c["id"], pid)
    from collections import defaultdict
    with closing(sqlite3.connect(SQLITE_DB)) as db:
        rows = db.execute("""SELECT lib_id, project_id FROM score_factors
                             WHERE dimension = 'S' AND code IN ('s.single_lib', 's.single_lib_sole')""").fetchall()
    pairs = set(rows)
    flagged = {(lib, pid) for lib, users in lib_versions.items() for pid, e in users.items() if e.get("alone")}
    assert flagged == pairs
    users = defaultdict(set)
    for lib, pid in pairs:
        users[lib].add(pid)
    top = sorted(users.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:site.SINGLE_POINTS]
    assert summary["single_points"] == [dict(lib=lib, n=len(ps), projects=sorted(ps)) for lib, ps in top]

    # deps.json (v6 design-1 §3.4): structure, pairs and kinds against libs.json and the database.
    assert summary["counts"]["alone_libraries"] == len(users)
    assert summary["counts"]["alone_projects"] == len({pid for _, pid in pairs})
    assert sizes["deps"] <= DEPS_MAX, sizes
    assert sizes["cex"] <= CEX_MAX, sizes
    assert sizes["funders"] <= FUNDERS_MAX, sizes
    deps = json.loads((tmp_path / "deps.json").read_text())
    assert deps["version"] == 1
    pkgs, projects, repos = deps["pkgs"], deps["projects"], deps["repos"]
    assert pkgs == sorted(set(pkgs)) and projects == sorted(set(projects)) and repos == sorted(set(repos))
    assert len(deps["repo_project"]) == len(repos) and all(0 <= p < len(projects) for p in deps["repo_project"])
    for l, p, kind in deps["uses"]:
        assert 0 <= l < len(pkgs) and 0 <= p < len(projects) and kind in (0, 1, 2, 3)
    for a, b, rs in deps["edges"]:
        assert 0 <= a < len(pkgs) and 0 <= b < len(pkgs) and rs and all(0 <= r < len(repos) for r in rs)
    for row in deps["alone"]:
        assert 0 <= row[0] < len(pkgs) and 0 <= row[1] < len(projects) and len(row) == 6
    # wraps (v6 design-3 §6.2): recomputed from deps.json edges and libs.json algos.
    from collections import defaultdict as _dd
    wraps = _dd(set)
    for a, b, _ in deps["edges"]:
        parent, child = pkgs[a], pkgs[b]
        if parent in libs and child in libs:
            wraps[parent] |= set(libs[parent]["algos"]) & set(libs[child]["algos"])
    assert {lid: l["wraps"] for lid, l in libs.items()} == {lid: sorted(wraps.get(lid, ())) for lid in libs}
    prod_pairs = {(lib["id"], pid) for lib in libs.values() for pid in lib["projects"]}
    assert {(pkgs[l], projects[p]) for l, p, _ in deps["uses"]} == prod_pairs
    assert {(pkgs[row[0]], projects[row[1]]) for row in deps["alone"]} == pairs
    rank = {"direct": 0, "submodule": 1, "vendored": 1, "transitive": 2, "unresolved": 3}
    with closing(sqlite3.connect(SQLITE_DB)) as db:
        expected = {}
        for lib, pid, dep_type in db.execute("""SELECT d.package_purl, r.project_id, d.dep_type FROM repo_lib_deps d
                                               JOIN repositories r USING (repo_id) WHERE d.scope = 'production'"""):
            expected[(lib, pid)] = min(rank[dep_type], expected.get((lib, pid), 9))
        assert {(pkgs[l], projects[p]): k for l, p, k in deps["uses"]} == expected
        repo_project = dict(db.execute("SELECT repo_id, project_id FROM repositories"))
        assert all(projects[deps["repo_project"][i]] == repo_project[r] for i, r in enumerate(repos))
        import random
        sample = random.Random(6).sample(deps["edges"], min(200, len(deps["edges"])))
        for a, b, rs in sample:
            for r in rs:
                assert db.execute("""SELECT 1 FROM dep_chain_edges e JOIN repo_lib_deps d ON d.repo_id = e.repo_id
                                     AND d.package_purl = e.child_purl AND d.manifest_path = e.manifest_path
                                     AND d.scanned_commit_sha = e.scanned_commit_sha AND d.scope = 'production'
                                     WHERE e.repo_id = ? AND e.parent_purl = ? AND e.child_purl = ?""",
                                  (repos[r], pkgs[a], pkgs[b])).fetchone(), (repos[r], pkgs[a], pkgs[b])


def test_single_points_constant_matches_web():
    """The explorer's SINGLE_POINTS (web/src/data.ts) is the length limit of summary.single_points."""
    import re
    from pathlib import Path

    source = (Path(__file__).resolve().parents[1] / "web" / "src" / "data.ts").read_text(encoding="utf8")
    match = re.search(r"export const SINGLE_POINTS = (\d+)", source)
    assert match, "SINGLE_POINTS not found in web/src/data.ts"
    assert int(match.group(1)) == site.SINGLE_POINTS
