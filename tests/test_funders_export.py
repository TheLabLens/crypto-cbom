"""AC-2..5 (v6 design-5 §6.3): funders.json invariants on the real export, and funders.build on a tiny database."""
import gzip
import json
import sqlite3
import statistics
from collections import Counter, defaultdict
from contextlib import closing

import pytest

from cbom import funders
from cbom.articles import WEB_PROD
from cbom.paths import SQLITE_DB

FUNDERS_MAX = 24 * 1024
PINNED = dict(libs=75, pairs=291, s_points=1891.6, s_points_shor=1729.2, s_pairs_shor=259, s_share_shor=91.4,
              top10_points=931.7, top10_share=49.3, top10_go=5, prod_pairs=15082, prod_pairs_shor=6347,
              prod_share_shor=42.1, pq_libs=7, directions=10, directions_measured=7, open_questions=5, events=662,
              dropped_s=2, dropped_f=11, graded=266, q_ceiling=214, spearman=0.56, with_repo_url=33, upstream_known=1)


@pytest.fixture(scope="module")
def doc(site_export):
    read = lambda name: json.loads((site_export / name).read_text(encoding="utf-8"))
    return dict(f=read("funders.json"), summary=read("summary.json"), deps=read("deps.json"), libs=read("libs.json"),
                size=len(gzip.compress((site_export / "funders.json").read_bytes(), mtime=0)))


def test_pinned_counts(doc):
    f = doc["f"]
    assert f["version"] == 1
    assert f["counts"] == PINNED
    assert doc["summary"]["counts"]["fund_directions"] == f["counts"]["directions"]
    assert doc["summary"]["counts"]["fund_top10_share"] == f["counts"]["top10_share"]
    assert doc["size"] <= FUNDERS_MAX


def test_libraries_equal_the_alone_rows(doc):
    f, deps = doc["f"], doc["deps"]
    pkgs = deps["pkgs"]
    alone, points = defaultdict(set), defaultdict(float)
    for row in deps["alone"]:
        alone[pkgs[row[0]]].add(row[1])
        points[pkgs[row[0]]] += row[5]
    assert {r[0] for r in f["libs"]} == set(alone)
    for r in f["libs"]:
        assert r[2] == len(alone[r[0]])
        assert r[1] == round(points[r[0]], 1)
    assert abs(f["counts"]["s_points"] - sum(r[1] for r in f["libs"])) < 0.05
    assert f["counts"]["pairs"] == len(deps["alone"])
    assert f["libs"] == sorted(f["libs"], key=lambda r: (-r[1], r[0]))
    top = f["libs"][0]
    assert top[:5] == ["pkg:golang/github.com/ChainSafe/go-schnorrkel", 139.5, 18, 20, 1]


def test_directions_match_sql_and_summary(doc):
    f, s = doc["f"], doc["summary"]
    with closing(sqlite3.connect(SQLITE_DB)) as db:
        rows = db.execute("""SELECT project_id, event_id, contribution FROM score_factors
                             WHERE dimension IN ('Q', 'F') AND code != 'f.pq_watch'""").fetchall()
        meta = dict(db.execute("SELECT key, value FROM meta"))
    assert f["counts"]["events"] == len(rows)
    dirs = {d["id"]: d for d in f["directions"]}
    import yaml
    from cbom.paths import DATA
    kb = yaml.safe_load((DATA / "kb" / "funders.yaml").read_text(encoding="utf-8"))
    hit = defaultdict(list)
    for pid, event, c in rows:
        ids = [d["id"] for d in kb["directions"] if any(funders.matches(event, p) for p in d["events"])]
        assert len(ids) == 1, (event, ids)
        hit[ids[0]].append((pid, event, round(c, 1)))
    algo_index = {a["id"]: i for i, a in enumerate(s["algorithms"])}
    for d in kb["directions"]:
        out = dirs[d["id"]]
        idx = {algo_index[a] for a in d["algos"]}
        assert out["prod"] == sum(1 for p in s["projects"] if any(i in idx and m & WEB_PROD for i, m in p["e"]))
        if d["events"]:
            assert out["events"] == len({r[0] for r in hit[d["id"]]})
            assert out["points"] == round(sum(r[2] for r in hit[d["id"]]), 1)
            per = Counter(r[1] for r in hit[d["id"]])
            assert {e: n for e, n, _ in out["by_event"]} == dict(per)
        else:
            assert out["events"] is None and out["points"] is None and not hit[d["id"]]
    ts = dirs["transparent-setup"]
    assert ts["by_event"] == [["setup:kzg", 74, 206.3], ["setup:groth16", 34, 129.7]]
    assert ts["cats"][:3] == [["L1", 39], ["L2", 25], ["ZK", 11]] and ts["prod"] == 148
    assert len(f["open_questions"]) == 5
    assert json.loads(meta["dropped_events"]) == {"Q": 0, "S": 2, "F": 11}
    assert (f["counts"]["dropped_s"], f["counts"]["dropped_f"]) == (2, 11)


def test_grades_recomputed(doc):
    f, s, libs = doc["f"], doc["summary"], doc["libs"]
    graded = [p for p in s["projects"] if p.get("score") and p["score"][5] is not None]
    users = Counter(pid for l in libs for pid in l["projects"])
    for gi, row in enumerate(f["grades"]):
        ps = [p for p in graded if p["score"][5] == gi]
        assert row[1] == len(ps)
        assert row[2] == statistics.median([len(p["e"]) for p in ps])
        assert row[3] == statistics.median([users[p["id"]] for p in ps])
        assert row[4] == statistics.median([p["repos"] for p in ps])
    assert sum(r[1] for r in f["grades"]) == f["counts"]["graded"]
    assert sum(sum(v) for v in f["grade_cats"].values()) == f["counts"]["graded"]
    assert [r[:5] for r in f["grades"]] == [["A", 14, 24, 11, 1], ["B", 78, 32, 34.5, 2], ["C", 64, 39, 48, 2],
                                            ["D", 67, 48, 70, 3], ["E", 43, 48, 78, 3]]
    assert f["grade_cats"]["L1"] == [1, 16, 11, 29, 22]


# ---- funders.build on a tiny database -----------------------------------------------------------------------
KB = dict(checked="2026-12-28", open_questions=[], gaps=[],
          directions=[dict(id="setup", kind="research", title={}, question={}, gap={}, events=["setup:"], algos=["kzg"]),
                      dict(id="pq", kind="migration", title={}, question={}, gap={}, events=["quantum"], algos=["ecdsa"]),
                      dict(id="none", kind="research", title={}, question={}, gap={}, events=[], algos=["stark"])])
SUMMARY = dict(
    taxonomy=dict(categories=["L1", "L2"]),
    algorithms=[dict(id="ecdsa", quantum="vulnerable_shor"), dict(id="kzg", quantum="vulnerable_shor"),
                dict(id="stark", quantum="unknown"), dict(id="sha", quantum="vulnerable_grover")],
    projects=[dict(id="a", category="L1", repos=1, e=[[0, 2], [1, 2]], score=[40.0, 30, 10, 5, 0, 3, 0, 0, 2, 0]),
              dict(id="b", category="L2", repos=2, e=[[2, 2], [3, 4]], score=[10.0, 0, 5, 0, 0, 0, 0, 0, 0, 0])])
LIBS = [dict(id="pkg:npm/x", repo="https://github.com/acme/x", algos=["ecdsa"], projects=["a", "b"]),
        dict(id="pkg:golang/y", repo=None, algos=["sha"], projects=["b"])]
DEPS = dict(pkgs=["pkg:golang/y", "pkg:npm/x"], projects=["a", "b"], uses=[[0, 1, 3], [1, 0, 0], [1, 1, 2]], alone=[])


def tiny_db(extra=()):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE score_factors (project_id, dimension, rank, code, event_id, algo_id, lib_id, algos, "
               "probability, contribution, functions)")
    db.execute("CREATE TABLE repositories (repo_id, repo_url)")
    db.execute("INSERT INTO repositories VALUES ('a/x', 'https://github.com/acme/x')")
    rows = [("a", "S", 1, "s.single_lib", "pkg:npm/x", "ecdsa", "pkg:npm/x", '["ecdsa"]', 0.5, 3.04, '[{"class":"sign"}]'),
            ("b", "S", 1, "s.single_lib_sole", "pkg:golang/y", "sha", "pkg:golang/y", '["sha"]', 0.5, 1.26, '[{"class":"hash"}]'),
            ("a", "Q", 1, "q.shor_signature", "quantum", None, None, '["ecdsa"]', 0.3, 20.0, "[]"),
            ("a", "F", 1, "f.trusted_setup", "setup:kzg", "kzg", None, '["kzg"]', 0.1, 2.06, "[]"),
            ("a", "F", 2, "f.pq_watch", "pq:ml-kem", None, None, "[]", 0, 0, "[]"), *extra]
    db.executemany("INSERT INTO score_factors VALUES (?,?,?,?,?,?,?,?,?,?,?)", rows)
    return db


def test_build_on_a_tiny_database():
    meta = dict(scoring_constants=json.dumps(dict(lambda_quantum=0.3, max_event_rows=5)),
                dropped_events=json.dumps(dict(Q=0, S=1, F=0)))
    out = funders.build(tiny_db(), KB, {}, {}, SUMMARY, LIBS, DEPS, {}, meta)
    assert out["libs"] == [["pkg:npm/x", 3.0, 1, 2, 1, ["ecdsa"], ["sign"], 1, None],
                           ["pkg:golang/y", 1.3, 1, 1, 0, ["sha"], ["hash"], 0, None]]
    c = out["counts"]
    assert (c["s_points"], c["s_points_shor"], c["s_share_shor"], c["events"], c["dropped_s"]) == (4.3, 3.0, 69.8, 2, 1)
    assert (c["with_repo_url"], c["upstream_known"], c["prod_pairs"], c["prod_pairs_shor"]) == (1, 1, 3, 2)
    d = {x["id"]: x for x in out["directions"]}
    assert (d["setup"]["events"], d["setup"]["points"], d["setup"]["prod"]) == (1, 2.1, 1)
    assert (d["none"]["events"], d["none"]["points"], d["none"]["projects"]) == (None, None, [["b", None]])
    assert out["grades"][0][:2] == ["A", 1] and out["grades"][3][:2] == ["D", 1]
    assert out["grade_cats"] == {"L1": [0, 0, 0, 1, 0], "L2": [1, 0, 0, 0, 0]}
    assert c["q_ceiling"] == 1


def test_build_fails_on_an_unmatched_event():
    db = tiny_db([("b", "F", 1, "f.legacy", "legacy:md5", "md5", None, '["md5"]', 0.3, 4.0, "[]")])
    with pytest.raises(ValueError, match="event legacy:md5 matches no direction"):
        funders.build(db, KB, {}, {}, SUMMARY, LIBS, DEPS, {}, {})


def test_build_fails_on_an_event_in_two_directions():
    kb = dict(KB, directions=[*KB["directions"], dict(id="dup", kind="research", title={}, question={}, gap={},
                                                       events=["setup:kzg"], algos=["kzg"])])
    with pytest.raises(ValueError, match="event setup:kzg matches setup and dup"):
        funders.build(tiny_db(), kb, {}, {}, SUMMARY, LIBS, DEPS, {}, {})
def test_build_fails_on_an_unknown_open_question():
    kb = dict(KB, open_questions=["no-such-question"])
    meta = dict(scoring_constants=json.dumps(dict(lambda_quantum=0.3, max_event_rows=5)),
                dropped_events=json.dumps(dict(Q=0, S=1, F=0)))
    with pytest.raises(ValueError, match="unknown open question no-such-question"):
        funders.build(tiny_db(), kb, {}, {}, SUMMARY, LIBS, DEPS, {}, meta)
def test_spearman_uses_average_ranks():
    assert funders.spearman([1, 2, 3], [1, 2, 3]) == pytest.approx(1.0)
    assert funders.spearman([1, 2, 3], [3, 2, 1]) == pytest.approx(-1.0)
    assert funders.spearman([1, 1, 2], [1, 2, 3]) == pytest.approx(0.866, abs=0.001)
