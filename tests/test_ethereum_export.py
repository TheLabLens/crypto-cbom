"""AC-2/AC-3: invariants of ethereum.json (v6 design-2 §4.4), recomputed from summary.json and libs.json."""
import gzip
import json

import yaml

from cbom.paths import DATA

ETH_MAX = 48 * 1024
PRODUCTION = 2 | 8 | 16 | 32


def load(out, name):
    return json.loads((out / name).read_text(encoding="utf-8"))


def test_ethereum_json_invariants(site_export):
    out = site_export
    raw = (out / "ethereum.json").read_bytes()
    assert len(gzip.compress(raw, mtime=0)) <= ETH_MAX
    eth, summary, libs = json.loads(raw), load(out, "summary.json"), load(out, "libs.json")
    kb = yaml.safe_load((DATA / "kb" / "ethereum.yaml").read_text(encoding="utf-8"))
    assert eth["version"] == 1
    projects = {p["id"]: p for p in summary["projects"]}
    algo_ids = [a["id"] for a in summary["algorithms"]]
    tags = summary["taxonomy"]["tags"]
    prod = {pid: {algo_ids[i] for i, m in p["e"] if m & PRODUCTION} for pid, p in projects.items()}
    lib_users = {l["id"]: set(l["projects"]) for l in libs}
    ptags = {pid: {tags[i] for i in p["tags"]} for pid, p in projects.items()}

    # 2. members exist, groups are disjoint, counts agree with summary
    member = {}
    for g in eth["groups"]:
        for pid, signals in g["members"]:
            assert pid in projects and pid not in member, pid
            assert set(signals) <= {"evm1", "stack", "role"}
            member[pid] = g["id"]
    section = [g["id"] for g in eth["groups"] if g["section"]]
    members = {p for p, g in member.items() if g in section}
    assert eth["counts"]["members"] == len(members) == summary["counts"]["eth_projects"]
    assert eth["counts"]["concerns"] == len(kb["concerns"]) == summary["counts"]["eth_concerns"]
    assert eth["counts"]["posts"] == len(kb["posts"]) == summary["counts"]["eth_posts"]
    # Every explicit include is a member of its group; every exclude is not.
    for g in kb["groups"]:
        for row in g.get("include", []):
            assert member.get(row["id"]) == g["id"], row["id"]
        for row in g.get("exclude", []):
            assert member.get(row["id"]) != g["id"], row["id"]

    # 3-5. every match recomputed
    for c in eth["concerns"]:
        scope = {p for p, g in member.items() if g in (c["groups"] or section)}
        algos, clibs = set(c["algos"]), set(c["libs"])
        named = {n["project"] for n in c["named"]}

        def hit(p):
            if c["match"] == "group":
                return p in scope
            if c["match"] == "named":
                return p in named
            if c["match"] == "tags":
                return bool(ptags[p] & set(c["tags"]))
            return bool(prod[p] & algos) or any(p in lib_users.get(l, ()) for l in clibs) or p in named

        got = {row[0]: row for row in c["projects"]}
        assert set(got) == {p for p in scope if hit(p)}, c["id"]
        for pid, m_algos, m_libs in c["projects"]:
            assert set(m_algos) <= algos and set(m_algos) <= prod[pid], (c["id"], pid)
            assert set(m_libs) <= clibs and all(pid in lib_users[l] for l in m_libs), (c["id"], pid)
        assert c["outside"] == sum(1 for p in projects if p not in scope and hit(p)), c["id"]
        # 6. library rows
        for lib, users, alone in c["libraries"]:
            assert lib in lib_users, lib
            assert 0 <= alone <= users <= len(c["projects"]), (c["id"], lib)
            assert users == len(lib_users[lib] & set(got)), (c["id"], lib)

    # 7. every quote and question cites a known post, every post is cited
    posts = {p["id"] for p in eth["posts"]}
    cited = {q["post"] for c in eth["concerns"] for q in c["quotes"]} | {q["post"] for q in eth["open_questions"]}
    assert cited == posts
    assert all(c["quotes"] for c in eth["concerns"])
    for lib, per, alone in eth["shared_libs"]:
        assert sum(per.values()) == len(lib_users[lib] & members) and alone <= sum(per.values()), lib
