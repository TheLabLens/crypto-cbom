"""AC-2/AC-3/AC-4 (v6 design-4 §6.3): invariants of cex.json, recomputed from the database, summary.json,
libs.json and deps.json."""
import gzip
import json
import sqlite3
from collections import defaultdict
from contextlib import closing

import pytest
import yaml

from cbom import cex
from cbom.articles import PQ_IDS, WEB_PROD
from cbom.paths import DATA, SQLITE_DB

CEX_MAX = 16 * 1024
# Pinned at data 3d8d349 (design-4 AC 4); a data change updates this table and the articles together.
PINNED = dict(members=10, cex=7, custody=3, included=0, repos=47, scanned=42, no_manifest=3, inactive=2,
              exposed=10, with_pq=1, same_function=1, alone_pairs=4, alone_projects=2, claims=25,
              api_projects=5, api_symmetric=3, api_asymmetric=4, threshold_projects=4, threshold_claims=7,
              threshold_catalog=2, reserves_projects=4, reserves_repos=5, chains=120, chains_node=112,
              chains_signing=104, pq_sig_chains=7, pq_sig_stacks=0)


def load(out, name):
    return json.loads((out / name).read_text(encoding="utf-8"))


def test_cex_json_invariants(site_export):
    out = site_export
    raw = (out / "cex.json").read_bytes()
    assert len(gzip.compress(raw, mtime=0)) <= CEX_MAX
    d, summary, libs, deps = json.loads(raw), load(out, "summary.json"), load(out, "libs.json"), load(out, "deps.json")
    kb = yaml.safe_load((DATA / "kb" / "cex.yaml").read_text(encoding="utf-8"))
    assert d["version"] == 1
    projects = {p["id"]: p for p in summary["projects"]}
    algos = summary["algorithms"]
    with closing(sqlite3.connect(SQLITE_DB)) as db:
        # 1. members = (category in scope) | include, all in summary
        cats = kb["scope"]["categories"]
        expected = sorted({p for (p,) in db.execute(
            f"SELECT project_id FROM projects WHERE category IN ({','.join('?' * len(cats))})", cats)}
            | {r["id"] for r in kb["include"]})
        assert [m["id"] for m in d["members"]] == expected
        assert all(m in projects for m in expected)
        q = ",".join("?" * len(expected))
        # 2. repositories and their status buckets
        n_repos = db.execute(f"SELECT COUNT(*) FROM repositories WHERE project_id IN ({q})", expected).fetchone()[0]
        c = d["counts"]
        assert c["repos"] == n_repos == sum(len(m["repos"]) for m in d["members"])
        assert c["scanned"] + c["no_manifest"] + c["inactive"] == c["repos"]
        shard_status = [(r["status"], r["reachable"]) for p in expected for r in load(out, f"project/{p}.json")["repos"]]
        assert c["scanned"] == sum(1 for s, ok in shard_status if ok and s == "complete")
        assert c["inactive"] == sum(1 for _, ok in shard_status if not ok)
        # 3. every member claim once, with its role, quote and URL
        rows = {r[0]: r[1:] for r in db.execute(
            f"SELECT claim_id, verbatim_quote, evidence_url FROM project_algo_claims WHERE project_id IN ({q})", expected)}
        assert sorted(x["id"] for x in d["claims"]) == sorted(rows)
        for x in d["claims"]:
            assert x["role"] == cex.role_of(kb["claim_roles"][x["id"]])[0]
            assert (x["quote"], x["url"]) == rows[x["id"]]
        # 4. schemes and pq_chains from an independent query
        meta = {r[0]: r[1:] for r in db.execute("SELECT algo_id, primitive, quantum_status FROM algorithms")}
        signing = {a for a, (prim, _) in meta.items() if prim in ("Signature", "MPC-TSS")}
        category = dict(db.execute("SELECT project_id, category FROM projects"))
        node = defaultdict(set)
        for p, a in db.execute("""
                SELECT r.project_id, m.algo_id FROM repo_lib_deps d JOIN repositories r USING (repo_id)
                JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
                WHERE d.scope = 'production' AND r.purpose = 'node_client'
                UNION SELECT r.project_id, f.algo_id FROM code_findings f JOIN repositories r USING (repo_id)
                WHERE f.tier IN ('T0', 'T3') AND f.scope = 'production' AND r.purpose = 'node_client'"""):
            if category[p] in ("L1", "L2"):
                node[p].add(a)
        stacks = {p: {algos[i]["id"] for i, m in projects[p]["e"] if m & WEB_PROD} for p in expected}
        want = []
        for a in signing:
            ch = sum(1 for p in node if a in node[p])
            st = sorted(p for p in expected if a in stacks[p])
            if ch or st:
                want.append([a, ch, st])
        want.sort(key=lambda r: (-r[1], -len(r[2]), r[0]))
        assert d["schemes"] == want
        pq_sig = {a for a in signing if a in PQ_IDS}
        assert d["pq_chains"] == [[p, sorted(node[p] & pq_sig)] for p in sorted(node) if node[p] & pq_sig]
    # 5. threshold library use kinds equal deps.json
    pk = {x: i for i, x in enumerate(deps["pkgs"])}
    lib = {l["id"]: l for l in libs}
    for lid, users, kinds, alone, _, _ in d["threshold_libs"]:
        assert set(lib[lid]["algos"]) & {"gg20", "frost"} and users == len(lib[lid]["projects"])
        got = [0, 0, 0, 0]
        for li, _, k in deps["uses"]:
            if li == pk[lid]:
                got[k] += 1
        assert kinds == got
        assert alone == len({row[1] for row in deps["alone"] if row[0] == pk[lid]})
    # 6. summary counts
    assert summary["counts"]["cex_projects"] == c["members"] and summary["counts"]["cex_repos"] == c["repos"]
    # 7. pinned values
    assert c == PINNED


def _db():
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE projects (project_id TEXT, category TEXT);
        CREATE TABLE algorithms (algo_id TEXT, primitive TEXT, quantum_status TEXT, risk_tags TEXT);
        CREATE TABLE repositories (repo_id TEXT, project_id TEXT, purpose TEXT, is_active INTEGER);
        CREATE TABLE scan_snapshots (repo_id TEXT, scan_status TEXT);
        CREATE TABLE project_algo_claims (claim_id TEXT, project_id TEXT, repo_id TEXT, algo_id TEXT,
            usage_context TEXT, verbatim_quote TEXT, evidence_url TEXT);
        CREATE TABLE repo_lib_deps (repo_id TEXT, package_purl TEXT, scope TEXT);
        CREATE TABLE lib_algorithm_map (lib_id TEXT, algo_id TEXT);
        CREATE TABLE code_findings (repo_id TEXT, algo_id TEXT, tier TEXT, scope TEXT);
        CREATE TABLE project_affiliations (project_id TEXT, relation TEXT, related_project_id TEXT, source_url TEXT);
        CREATE TABLE project_scores (project_id TEXT, readiness INTEGER);
        INSERT INTO projects VALUES ('ex', 'CEX'), ('cu', 'Custody'), ('dx', 'DeFi'), ('ch', 'L1');
        INSERT INTO algorithms VALUES ('hmac', 'MAC', 'vulnerable_grover', ''), ('ecdsa', 'Signature', 'vulnerable_shor', ''),
            ('frost', 'MPC-TSS', 'vulnerable_shor', ''), ('ml-dsa-44', 'Signature', 'quantum_safe', ''),
            ('groth16', 'ZKP', 'vulnerable_shor', 'trusted_setup');
        INSERT INTO repositories VALUES ('ex/api', 'ex', 'sdk', NULL), ('ex/por', 'ex', 'proof_system', NULL),
            ('cu/mpc', 'cu', 'key_management', 0), ('dx/sdk', 'dx', 'sdk', NULL), ('ch/node', 'ch', 'node_client', NULL);
        INSERT INTO scan_snapshots VALUES ('ex/api', 'complete'), ('ex/por', 'complete'), ('dx/sdk', 'no_manifest'),
            ('ch/node', 'complete');
        INSERT INTO project_algo_claims VALUES
            ('ex/api', 'ex', 'ex/api', 'hmac', 'HMAC', 'hmac()', 'https://x/1'),
            ('ex/por', 'ex', 'ex/por', 'groth16', 'Groth16', 'groth16()', 'https://x/2'),
            ('cu/mpc', 'cu', 'cu/mpc', 'ecdsa', 'MPC', 'mpc()', 'https://x/3'),
            ('dx/sign', 'dx', 'dx/sdk', 'ecdsa', 'sign', 'sign()', 'https://x/4');
        INSERT INTO repo_lib_deps VALUES ('ch/node', 'pkg:x/frost', 'production'), ('ex/por', 'pkg:x/g16', 'production');
        INSERT INTO lib_algorithm_map VALUES ('pkg:x/frost', 'frost'), ('pkg:x/g16', 'groth16');
        INSERT INTO code_findings VALUES ('ch/node', 'ml-dsa-44', 'T3', 'production'), ('ch/node', 'ecdsa', 'T1', 'production');
        INSERT INTO project_scores VALUES ('ex', 0), ('cu', 1);
    """)
    return db


KB = dict(checked="2026-12-28", scope=dict(categories=["CEX", "Custody"]),
          include=[dict(id="dx", why=dict(zh="x", en="x"), evidence_url="https://x")],
          claim_roles={"ex/api": "api_auth", "ex/por": "reserves",
                       "cu/mpc": dict(role="threshold", protocol=dict(zh="两方", en="two-party")), "dx/sign": "chain_signing"},
          lib_repos={"pkg:x/frost": "cu/mpc"}, blind_spots=[],
          quotes=[dict(id="q", post="p", topic="threshold", text="x" * 30)])
POSTS = [dict(id="p", title="P", date="2024-01-01", url="https://vitalik.eth.limo/general/2024/01/01/p.html")]
DEPS = dict(pkgs=["pkg:x/frost", "pkg:x/g16"], projects=["ch", "ex"], uses=[[0, 0, 3], [1, 1, 0]], alone=[[1, 1, "groth16", "prove", "proof_system", 2.0]])


def test_build_on_a_tiny_database():
    with closing(_db()) as db:
        masks = {"ex": {"hmac": 1, "groth16": 2}, "cu": {"ecdsa": 1}, "dx": {"ecdsa": 4}}
        d = cex.build(db, KB, POSTS, masks, {"pkg:x/frost": ["ch"], "pkg:x/g16": ["ex"]},
                      {"pkg:x/frost": ["frost"], "pkg:x/g16": ["groth16"]}, DEPS, {})
    c = d["counts"]
    assert [m["id"] for m in d["members"]] == ["cu", "dx", "ex"]
    assert [m["origin"] for m in d["members"]] == ["category", "include", "category"]
    assert (c["repos"], c["scanned"], c["no_manifest"], c["inactive"]) == (4, 2, 1, 1)
    assert {x["id"]: (x["role"], x["protocol"]) for x in d["claims"]} == {
        "ex/api": ("api_auth", None), "ex/por": ("reserves", None), "cu/mpc": ("threshold", {"zh": "两方", "en": "two-party"}),
        "dx/sign": ("chain_signing", None)}
    # dx has ecdsa only as a non-production dependency (bit 4): not a stack
    assert d["schemes"] == [["frost", 1, []], ["ml-dsa-44", 1, []], ["ecdsa", 0, ["cu"]]]
    assert d["pq_chains"] == [["ch", ["ml-dsa-44"]]]
    assert d["threshold_libs"] == [["pkg:x/frost", 1, [0, 0, 0, 1], 0, "cu/mpc", 0]]
    assert sorted(d["repos"]) == ["cu/mpc", "ex/por"] and d["repos"]["ex/por"] == [["groth16", 2]]
    assert (c["api_symmetric"], c["api_asymmetric"], c["threshold_projects"], c["reserves_projects"]) == (1, 0, 1, 1)
    assert (c["exposed"], c["same_function"], c["alone_pairs"], c["pq_sig_chains"], c["pq_sig_stacks"]) == (2, 1, 1, 1, 0)
    assert d["members"][2]["alone"] == [["pkg:x/g16", "groth16", "prove", "proof_system", 2.0]]
    assert [p["id"] for p in d["posts"]] == ["p"]


def test_build_rejects_a_claim_without_a_role():
    kb = dict(KB, claim_roles={k: v for k, v in KB["claim_roles"].items() if k != "dx/sign"})
    with closing(_db()) as db, pytest.raises(ValueError, match="claim dx/sign has no role"):
        cex.build(db, kb, POSTS, {}, {}, {}, DEPS, {})
