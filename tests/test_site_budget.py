"""AC-18: gzip budget of the exported site data, plus the score fields the explorer reads."""
import json

import pytest

from cbom import site
from cbom.paths import SQLITE_DB

SUMMARY_MAX = 150 * 1024
SHARD_MEDIAN_MAX = 60 * 1024
LIB_VERSIONS_MAX = 80 * 1024


@pytest.mark.skipif(not SQLITE_DB.exists(), reason="needs dist/crypto_cbom.sqlite from make build-db")
def test_exported_data_fits_the_budget(tmp_path):
    site.export(tmp_path, SQLITE_DB)
    sizes = site.gzip_sizes(tmp_path)
    assert sizes["summary"] <= SUMMARY_MAX, sizes
    assert sizes["shard_median"] <= SHARD_MEDIAN_MAX, sizes
    summary = json.loads((tmp_path / "summary.json").read_text())
    assert summary["grading"]["cuts"] and len(summary["single_points"]) <= site.SINGLE_POINTS
    assert all(len(p["score"]) == 9 for p in summary["projects"])
    methodology = json.loads((tmp_path / "methodology.json").read_text())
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
    import sqlite3
    from collections import defaultdict
    with sqlite3.connect(SQLITE_DB) as db:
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


def test_single_points_constant_matches_web():
    """The explorer's SINGLE_POINTS (web/src/data.ts) is the length limit of summary.single_points."""
    import re
    from pathlib import Path

    source = (Path(__file__).resolve().parents[1] / "web" / "src" / "data.ts").read_text(encoding="utf8")
    match = re.search(r"export const SINGLE_POINTS = (\d+)", source)
    assert match, "SINGLE_POINTS not found in web/src/data.ts"
    assert int(match.group(1)) == site.SINGLE_POINTS
