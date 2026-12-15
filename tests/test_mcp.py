"""MCP server (design section 8, AC-10/AC-11): tools on a small fixture database, protocol errors,
database checks before stdin is read, the release download, and import isolation."""
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest
import requests
from jsonschema import Draft202012Validator

from cbom import mcp_server, mcp_tools

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_SQL = (ROOT / "schema" / "schema.sql").read_text()
SHA = "a" * 40
DECRED = "pkg:golang/github.com/decred/dcrd/dcrec/secp256k1/v4"
COMBINATORS = ("oneOf", "anyOf", "allOf")


def _insert(db, table, **row):
    db.execute(f"INSERT INTO {table} ({', '.join(row)}) VALUES ({', '.join('?' * len(row))})", tuple(row.values()))


def build(path, schema_version="3"):
    """A compiled catalogue in the shape build_db writes: four projects, three libraries, scores."""
    db = sqlite3.connect(path)
    db.executescript(SCHEMA_SQL)
    for aid, name, prim, q in (("ecdsa-secp256k1", "ECDSA (secp256k1)", "Signature", "vulnerable_shor"),
                               ("sha-256", "SHA-256", "Hash", "vulnerable_grover"),
                               ("ml-dsa-65", "ML-DSA-65", "Signature", "quantum_safe")):
        _insert(db, "algorithms", algo_id=aid, name=name, family="ECC", primitive=prim, quantum_status=q,
                ai_math_status="unassessed", math_assumption="ECDLP" if q == "vulnerable_shor" else None,
                risk_tags="shor_vulnerable" if q == "vulnerable_shor" else "")
    for pid, name, cat in (("ethereum", "Ethereum", "L1"), ("solana", "Solana", "L1"), ("coinbase", "Coinbase", "CEX"),
                           ("base", "Base", "L2")):
        _insert(db, "projects", project_id=pid, name=name, category=cat)
    for rid, pid, role, purpose, active in (("ethereum-geth", "ethereum", "execution_client", "node_client", 1),
                                            ("ethereum-old", "ethereum", "other", "other", 0),
                                            ("solana-agave", "solana", "node", "node_client", 1),
                                            ("coinbase-wallet", "coinbase", "wallet", "wallet", 1)):
        _insert(db, "repositories", repo_id=rid, project_id=pid, repo_url=f"https://github.com/x/{rid}", role=role,
                purpose=purpose, is_active=active, primary_lang="Go")
        _insert(db, "scan_snapshots", repo_id=rid, commit_sha=SHA, manifest_count=1, tree_truncated=0)
    for lib, name, eco in ((DECRED, "github.com/decred/dcrd/dcrec/secp256k1/v4", "golang"),
                           ("pkg:cargo/k256", "k256", "cargo"), ("pkg:cargo/sha2", "sha2", "cargo")):
        _insert(db, "crypto_libs", lib_id=lib, name=name, pkg_ecosystem=eco, is_multi_algo=0)
    for lib, algo in ((DECRED, "ecdsa-secp256k1"), ("pkg:cargo/k256", "ecdsa-secp256k1"), ("pkg:cargo/sha2", "sha-256")):
        _insert(db, "lib_algorithm_map", lib_id=lib, algo_id=algo, confidence="high", evidence_url="https://example.org")
    for n, (rid, lib, scope) in enumerate((("ethereum-geth", DECRED, "production"),
                                           ("solana-agave", "pkg:cargo/k256", "production"),
                                           ("solana-agave", "pkg:cargo/sha2", "production"),
                                           ("coinbase-wallet", "pkg:cargo/k256", "dev"))):
        _insert(db, "repo_lib_deps", dep_id=str(n), repo_id=rid, package_purl=lib, version="1.0", dep_type="direct",
                is_dev_dep=int(scope == "dev"), manifest_path="go.mod", scanned_commit_sha=SHA, scope=scope)
    _insert(db, "code_findings", finding_id="f1", repo_id="ethereum-geth", commit_sha=SHA, path="crypto/sha.go", line=10,
            tier="T3", rule_id="sha256", algo_id="sha-256", scope="production", is_vendored=0, confidence="high",
            scanner_version="1")
    _insert(db, "project_algo_claims", claim_id="c1", project_id="ethereum", algo_id="ecdsa-secp256k1",
            usage_context="tx_signature", source_type="official_docs", evidence_url="https://ethereum.org/x",
            confidence="high")
    _insert(db, "onchain_targets", target_id="t1", project_id="solana", chain="solana:mainnet", address="Secp",
            role="program", source_url="https://solana.com/x")
    _insert(db, "onchain_findings", finding_id="o1", project_id="solana", target_id="t1", chain="solana:mainnet",
            address="Secp", address_role="target", block=1, method="native_program", rule_id="secp",
            algo_id="ecdsa-secp256k1", detail="secp256k1 program", confidence="high", scanner_version="1")
    _insert(db, "project_tags", project_id="coinbase", tag="exchange_api")
    _insert(db, "project_affiliations", project_id="base", related_project_id="coinbase", relation="operated_by",
            source_url="https://base.org")
    for pid, status, scope, grade, conf in (("ethereum", "scored", "full", "D", "high"),
                                            ("solana", "scored", "full", "B", "medium"),
                                            ("coinbase", "unscored", "sdk_only", None, "low"),
                                            ("base", "provisional", "full", None, "low")):
        _insert(db, "project_scores", project_id=pid, scoring_version=1, status=status, scope=scope, q=30.0, s=9.6,
                f=19.9, c=80.0, r=49.3, q_exposure=100.0, q_surface=3, grade=grade, confidence=conf, readiness=0,
                corrob=1.0, anchor=1)
    fn = json.dumps([dict(**{"class": "sign"}, zone="node_client", damage=1.0)])
    for pid, dim, rank, code, event, lib, contribution in (
            ("ethereum", "Q", 1, "q.shor_signature", "quantum", None, 21.7),
            ("ethereum", "S", 1, "s.single_lib", DECRED, DECRED, 5.4),
            ("ethereum", "F", 1, "f.legacy", "legacy:sha-1", None, 2.0),
            ("ethereum", "C", 1, "c.no_anchor", "c.no_anchor", None, 10.0),
            ("solana", "S", 1, "s.single_lib_sole", "pkg:cargo/k256", "pkg:cargo/k256", 6.0)):
        _insert(db, "score_factors", project_id=pid, dimension=dim, rank=rank, code=code, event_id=event, lib_id=lib,
                algo_id="ecdsa-secp256k1" if lib else None, algos='["ecdsa-secp256k1"]',
                probability=None if dim == "C" else 0.1, contribution=contribution, functions="[]" if dim == "C" else fn)
    for lang, section, text in (
            ("en", "grade", "Besides the industry-wide quantum risk, it carries about two [[term:standard-issue|standard issues]]."),
            ("en", "stuck", "Signing comes from one library, [[lib:" + DECRED + "|secp256k1]]."),
            ("en", "affected", "Checking signatures."), ("en", "fragile", "Quantum computers."),
            ("en", "certainty", "The evidence is solid."), ("zh", "grade", "除了量子风险，还有约 2 个标准问题。"),
            ("zh", "certainty", "证据充分。")):
        _insert(db, "project_explanations", project_id="ethereum", lang=lang, section=section, position=0, text=text,
                refs="[]")
    for key, value in (("schema_version", schema_version), ("scoring_version", "1"), ("generated_at", "2026-01-01T00:00:00Z"),
                       ("grade_cuts", '{"A": 15.0, "B": 35.6, "C": 45.9, "D": 57.9}'),
                       ("grade_anchors", '{"A": 0.0, "B": 30.0, "C": 41.2, "D": 50.6, "E": 65.1}')):
        _insert(db, "meta", key=key, value=value)
    db.commit()
    db.close()
    return path


@pytest.fixture(scope="module")
def db_path(tmp_path_factory):
    return build(tmp_path_factory.mktemp("mcp") / "crypto_cbom.sqlite")


@pytest.fixture(scope="module")
def db(db_path):
    conn = mcp_server.open_db(db_path)
    yield conn
    conn.close()


def ok(db, tool, **arguments):
    result = mcp_tools.call_tool(db, tool, arguments)
    assert result["isError"] is False
    data = result["structuredContent"]
    assert json.loads(result["content"][0]["text"]) == data
    errors = list(Draft202012Validator(mcp_tools.BY_NAME[tool]["outputSchema"]).iter_errors(data))
    assert not errors, [e.message for e in errors]
    return data


def not_found(db, tool, **arguments):
    result = mcp_tools.call_tool(db, tool, arguments)
    assert result["isError"] is True
    assert "structuredContent" not in result
    payload = json.loads(result["content"][0]["text"])
    assert payload["error"] == "not_found" and payload["message"] and isinstance(payload["suggestions"], list)
    return payload


def invalid(db, tool, **arguments):
    with pytest.raises(mcp_tools.InvalidParams) as exc:
        mcp_tools.call_tool(db, tool, arguments)
    return exc.value.path


# ---------- tool schemas ----------

def test_tools_list_has_six_flat_object_schemas():
    tools = mcp_tools.listing()
    assert [t["name"] for t in tools] == ["search", "get_project_report", "get_project_scores", "get_primitive_risk",
                                          "get_library", "list_projects"]

    def walk(schema):
        assert not any(k in schema for k in COMBINATORS), schema
        for sub in schema.get("properties", {}).values():
            walk(sub)
        if isinstance(schema.get("items"), dict):
            walk(schema["items"])

    for tool in tools:
        for key in ("inputSchema", "outputSchema"):
            schema = tool[key]
            Draft202012Validator.check_schema(schema)
            assert schema["type"] == "object"
            assert not any(k in schema for k in COMBINATORS), (tool["name"], key)
        assert tool["inputSchema"]["additionalProperties"] is False
        walk(tool["inputSchema"])
        json.dumps(tool)  # serialisable for tools/list


def test_ecosystem_enum_matches_the_library_schema():
    schema = json.loads((ROOT / "schema" / "libs.schema.json").read_text())
    found = []

    def walk(node):
        if isinstance(node, dict):
            if "pkg_ecosystem" in node.get("properties", {}):
                found.append(node["properties"]["pkg_ecosystem"]["enum"])
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(schema)
    assert found and sorted(found[0]) == sorted(mcp_tools.ECOSYSTEMS)


# ---------- tools ----------

def test_search(db):
    data = ok(db, "search", query="sec")
    assert data["results"][0] == dict(kind="primitive", id="ecdsa-secp256k1", name="ECDSA (secp256k1)",
                                      category="Signature", grade=None)
    eth = ok(db, "search", query="ETH")
    assert eth["results"][0]["kind"] == "project" and eth["results"][0]["grade"] == "D"
    assert ok(db, "search", query="256", kinds=["library"], limit=1) == dict(
        results=[dict(kind="library", id="pkg:cargo/k256", name="k256", category="cargo", grade=None)], total=2)
    assert ok(db, "search", query="zzz") == dict(results=[], total=0)
    assert invalid(db, "search", query="") == ["query"]
    assert invalid(db, "search", query="x", limit=0) == ["limit"]
    assert invalid(db, "search", query="x", limit=51) == ["limit"]
    assert invalid(db, "search", query="x", kinds=["chain"]) == ["kinds", 0]
    assert invalid(db, "search") == ["query"]


def test_get_project_report(db):
    data = ok(db, "get_project_report", project_id="ethereum")
    scores = data["scores"]
    assert scores["grade"] == "D" and scores["scope"] == "full" and scores["status"] == "scored"
    assert scores["dimensions"] == dict(Q=30.0, S=9.6, F=19.9, C=80.0)
    assert scores["grade_meaning"] == "Besides the industry-wide quantum risk, it carries about two standard issues."
    assert [e["dimension"] for e in scores["events"]] == ["Q", "S", "F"]  # C gaps are not events
    assert data["explanation"]["stuck"] == ["Signing comes from one library, secp256k1."]  # markup rendered as labels
    assert {r["repo_id"]: r["reachable"] for r in data["repositories"]} == {"ethereum-geth": True, "ethereum-old": False}
    assert data["single_points"] == [dict(lib_id=DECRED, code="s.single_lib", algos=["ecdsa-secp256k1"], contribution=5.4)]
    groups = {g["purpose"]: {p["algo_id"]: p["evidence"] for p in g["primitives"]} for g in data["primitives_by_purpose"]}
    assert groups == {"node_client": {"ecdsa-secp256k1": ["dependency"], "sha-256": ["source"]},
                      "project": {"ecdsa-secp256k1": ["claim"]}}
    assert all("links" not in p for g in data["primitives_by_purpose"] for p in g["primitives"])
    assert data["security_leads"] == []
    zh = ok(db, "get_project_report", project_id="ethereum", lang="zh", include_evidence=True)
    assert zh["explanation"]["certainty"] == ["证据充分。"] and zh["scores"]["grade_meaning"].startswith("除了")
    links = {p["algo_id"]: p["links"] for g in zh["primitives_by_purpose"] for p in g["primitives"]}
    assert links["sha-256"] == [f"https://github.com/x/ethereum-geth/blob/{SHA}/crypto/sha.go#L10"]
    solana = ok(db, "get_project_report", project_id="solana")
    assert [g["purpose"] for g in solana["primitives_by_purpose"]] == ["node_client", "onchain"]
    base = ok(db, "get_project_report", project_id="base")
    assert base["affiliations"] == [dict(project="coinbase", relation="operated_by", direction="out",
                                         source_url="https://base.org")]
    assert base["scores"]["grade"] is None and base["scores"]["grade_meaning"] is None
    coinbase = ok(db, "get_project_report", project_id="coinbase")
    assert coinbase["tags"] == ["exchange_api"] and coinbase["scores"]["scope"] == "sdk_only"
    assert coinbase["affiliations"][0]["direction"] == "in"
    assert coinbase["primitives_by_purpose"] == []  # dev-only dependency
    payload = not_found(db, "get_project_report", project_id="etherum")
    assert payload["suggestions"][0] == "ethereum"
    assert invalid(db, "get_project_report", project_id=5) == ["project_id"]
    assert invalid(db, "get_project_report", project_id="ethereum", lang="fr") == ["lang"]
    assert invalid(db, "get_project_report", project_id="ethereum", include_evidence="yes") == ["include_evidence"]
    assert invalid(db, "get_project_report", project_id="ethereum", verbose=True) == ["verbose"]
    assert invalid(db, "get_project_report") == ["project_id"]


def test_get_project_scores(db):
    data = ok(db, "get_project_scores", project_id="ethereum")
    assert data["project_id"] == "ethereum" and data["grade"] == "D" and data["scoring_version"] == 1
    assert [e["event_id"] for e in data["events"]] == ["quantum", DECRED, "legacy:sha-1"]
    assert data["coverage_gaps"] == [dict(code="c.no_anchor", event_id="c.no_anchor", contribution=10.0)]
    assert data["grading"]["cuts"]["D"] == 57.9 and data["grading"]["anchors"]["E"] == 65.1
    assert not_found(db, "get_project_scores", project_id="solan")["suggestions"][0] == "solana"
    assert invalid(db, "get_project_scores", project_id="") == ["project_id"]


def test_get_primitive_risk(db):
    data = ok(db, "get_primitive_risk", algo_id="ecdsa-secp256k1")
    assert data["quantum_status"] == "vulnerable_shor" and data["risk_tags"] == ["shor_vulnerable"]
    assert data["assumptions"] == "ECDLP"
    assert data["project_count"] == 2 and data["by_category"] == {"L1": 2}  # coinbase uses k256 in dev only
    assert [(l["lib_id"], l["projects"]) for l in data["top_libraries"]] == [("pkg:cargo/k256", 1), (DECRED, 1)]
    empty = ok(db, "get_primitive_risk", algo_id="ml-dsa-65")
    assert empty["project_count"] == 0 and empty["top_libraries"] == [] and empty["risk_tags"] == []
    assert "ecdsa-secp256k1" in not_found(db, "get_primitive_risk", algo_id="ecdsa-secp256")["suggestions"]
    assert invalid(db, "get_primitive_risk", algo_id=["x"]) == ["algo_id"]


def test_get_library_argument_combinations(db):
    by_id = ok(db, "get_library", lib_id="pkg:cargo/k256")
    assert ok(db, "get_library", name="K256", ecosystem="cargo") == by_id
    assert by_id["library"]["ecosystem"] == "cargo" and by_id["mappings"][0]["algo_id"] == "ecdsa-secp256k1"
    assert [(d["project_id"], d["production"]) for d in by_id["dependents"]] == [("solana", True), ("coinbase", False)]
    assert by_id["single_point_for"] == [dict(project_id="solana", code="s.single_lib_sole", algos=["ecdsa-secp256k1"],
                                              contribution=6.0)]
    for args in ({}, dict(name="k256"), dict(ecosystem="cargo"),
                 dict(lib_id="pkg:cargo/k256", name="k256", ecosystem="cargo"), dict(lib_id="pkg:cargo/k256", name="k256")):
        with pytest.raises(mcp_tools.InvalidParams) as exc:
            mcp_tools.call_tool(db, "get_library", args)
        assert exc.value.path == ["lib_id"] and exc.value.message == "give either lib_id, or name and ecosystem"
    assert "pkg:cargo/k256" in not_found(db, "get_library", lib_id="pkg:cargo/k25")["suggestions"]
    assert not_found(db, "get_library", name="sha3", ecosystem="cargo")["suggestions"] == ["sha2"]
    assert invalid(db, "get_library", name="k256", ecosystem="hex") == ["ecosystem"]
    assert invalid(db, "get_library", lib_id="x" * 301) == ["lib_id"]


def test_list_projects(db):
    assert ok(db, "list_projects")["total"] == 4
    assert [p["project_id"] for p in ok(db, "list_projects", category="L1")["projects"]] == ["ethereum", "solana"]
    assert [p["project_id"] for p in ok(db, "list_projects", purpose="wallet")["projects"]] == ["coinbase"]
    assert ok(db, "list_projects", tag="exchange_api")["projects"][0]["tags"] == ["exchange_api"]
    assert [p["project_id"] for p in ok(db, "list_projects", grade="B")["projects"]] == ["solana"]
    assert [p["project_id"] for p in ok(db, "list_projects", scope="sdk_only")["projects"]] == ["coinbase"]
    page = ok(db, "list_projects", limit=1, offset=1)
    assert page["total"] == 4 and page["offset"] == 1 and [p["project_id"] for p in page["projects"]] == ["coinbase"]
    assert invalid(db, "list_projects", limit=201) == ["limit"]
    assert invalid(db, "list_projects", offset=-1) == ["offset"]
    assert invalid(db, "list_projects", grade="F") == ["grade"]
    assert invalid(db, "list_projects", limit=True) == ["limit"]


def test_unknown_tool_is_invalid_params(db):
    with pytest.raises(mcp_tools.InvalidParams) as exc:
        mcp_tools.call_tool(db, "get_weather", {})
    assert exc.value.path == ["name"]


# ---------- protocol ----------

def rpc(server, method, params=None, rid=1):
    msg = dict(jsonrpc="2.0", method=method, id=rid)
    if params is not None:
        msg["params"] = params
    return server.handle(json.dumps(msg))


def test_protocol_errors_and_negotiation(db):
    server = mcp_server.Server(db)
    assert server.handle("{not json")["error"]["code"] == -32700
    assert server.handle("[]")["error"]["code"] == -32600
    assert rpc(server, "tools/list")["error"]["code"] == -32002  # before initialize
    assert rpc(server, "ping")["result"] == {}
    init = rpc(server, "initialize", dict(protocolVersion="2025-03-26", capabilities={}))["result"]
    assert init["protocolVersion"] == "2025-03-26" and init["serverInfo"]["name"] == "crypto-cbom"
    assert init["capabilities"] == {"tools": {"listChanged": False}} and init["instructions"]
    assert rpc(server, "initialize", dict(protocolVersion="1999-01-01"))["result"]["protocolVersion"] == "2025-06-18"
    assert server.handle(json.dumps(dict(jsonrpc="2.0", method="notifications/initialized"))) is None
    assert len(rpc(server, "tools/list")["result"]["tools"]) == 6
    assert rpc(server, "resources/list")["error"]["code"] == -32601
    unknown = rpc(server, "tools/call", dict(name="nope", arguments={}))["error"]
    assert unknown["code"] == -32602 and unknown["data"]["path"] == ["name"]
    typed = rpc(server, "tools/call", dict(name="get_project_report", arguments=dict(project_id=1)))["error"]
    assert typed["code"] == -32602 and typed["data"]["path"] == ["project_id"]
    either = rpc(server, "tools/call", dict(name="get_library", arguments={}))["error"]
    assert either["code"] == -32602 and either["data"] == dict(path=["lib_id"], message="give either lib_id, or name and ecosystem")
    missing = rpc(server, "tools/call", dict(name="get_project_report", arguments=dict(project_id="etherum")), rid=7)
    assert missing["id"] == 7 and missing["result"]["isError"] is True and "structuredContent" not in missing["result"]
    assert json.loads(missing["result"]["content"][0]["text"])["suggestions"][0] == "ethereum"
    found = rpc(server, "tools/call", dict(name="get_project_report", arguments=dict(project_id="ethereum")))["result"]
    assert found["isError"] is False and found["structuredContent"]["scores"]["grade"] == "D"
    assert rpc(server, "tools/call", "x")["error"]["code"] == -32602


def test_internal_error_keeps_the_server_running(db, monkeypatch, caplog):
    server = mcp_server.Server(db)
    rpc(server, "initialize", {})

    def broken(db, args):
        raise sqlite3.OperationalError("disk I/O error")

    monkeypatch.setitem(mcp_tools.BY_NAME["search"], "handler", broken)
    reply = rpc(server, "tools/call", dict(name="search", arguments=dict(query="x")))
    assert reply["error"]["code"] == -32603 and "disk I/O error" in reply["error"]["data"]["message"]
    assert any(r.levelname == "ERROR" for r in caplog.records)
    monkeypatch.undo()
    assert rpc(server, "tools/call", dict(name="search", arguments=dict(query="eth")))["result"]["isError"] is False


def test_database_is_read_only(db):
    with pytest.raises(sqlite3.OperationalError):
        db.execute("CREATE TABLE scratch (a)")


def test_locate_order(tmp_path, monkeypatch):
    repo = tmp_path / "repo"
    nested = repo / "a" / "b"
    nested.mkdir(parents=True)
    (repo / "dist").mkdir()
    in_repo = build(repo / "dist" / "crypto_cbom.sqlite")
    monkeypatch.setenv("HOME", str(tmp_path / "home"))
    monkeypatch.delenv("CBOM_DB", raising=False)
    monkeypatch.chdir(nested)
    assert mcp_server.locate(None) == in_repo
    assert mcp_server.locate("elsewhere.sqlite") == Path("elsewhere.sqlite")
    env_db = build(tmp_path / "env.sqlite")
    monkeypatch.setenv("CBOM_DB", str(env_db))
    assert mcp_server.locate(None) == env_db
    monkeypatch.setenv("CBOM_DB", str(tmp_path / "missing.sqlite"))
    assert mcp_server.locate(None) == in_repo
    monkeypatch.chdir(tmp_path)
    assert mcp_server.locate(None) is None
    cached = tmp_path / "home" / ".cache" / "crypto-cbom" / "crypto_cbom.sqlite"
    cached.parent.mkdir(parents=True)
    build(cached)
    assert mcp_server.locate(None) == cached


# ---------- startup checks (subprocess; stdin stays open and unwritten) ----------

def _start(tmp_path, *args):
    env = {k: v for k, v in os.environ.items() if k != "CBOM_DB"}
    env["HOME"] = str(tmp_path)
    return subprocess.Popen([sys.executable, "-m", "cbom", "mcp", *args], cwd=tmp_path, env=env,
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def _exits_before_stdin(proc):
    try:
        code = proc.wait(timeout=30)  # a server reading stdin would block here: nothing is ever written
    except subprocess.TimeoutExpired:
        proc.kill()
        pytest.fail("server waited for stdin instead of exiting")
    out, err = proc.communicate()
    proc.stdin.close()
    assert out == b""
    return code, err.decode()


def test_missing_database_exits_2_before_reading_stdin(tmp_path):
    code, err = _exits_before_stdin(_start(tmp_path, "--db", str(tmp_path / "none.sqlite")))
    assert code == 2 and "database not found" in err and "cbom db download" in err
    code, err = _exits_before_stdin(_start(tmp_path))
    assert code == 2 and "no database found" in err


@pytest.mark.parametrize("damage", ["schema_version_2", "no_meta", "no_project_scores", "not_sqlite"])
def test_old_database_exits_2_before_reading_stdin(tmp_path, damage):
    path = tmp_path / "old.sqlite"
    if damage == "schema_version_2":
        build(path, schema_version="2")
    elif damage == "no_meta":
        sqlite3.connect(path).executescript("CREATE TABLE projects (project_id TEXT);")
    elif damage == "no_project_scores":
        build(path)
        with sqlite3.connect(path) as conn:
            conn.execute("DROP TABLE project_scores")
    else:
        path.write_text("not a database")
    code, err = _exits_before_stdin(_start(tmp_path, "--db", str(path)))
    assert code == 2 and ("too old" in err or "not a readable SQLite database" in err) and "make build-db" in err


def test_session_over_stdio(db_path, tmp_path):
    msgs = [dict(jsonrpc="2.0", id=1, method="initialize", params=dict(protocolVersion="2025-06-18")),
            dict(jsonrpc="2.0", method="notifications/initialized"),
            dict(jsonrpc="2.0", id=2, method="tools/call",
                 params=dict(name="get_project_report", arguments=dict(project_id="ethereum", lang="zh")))]
    proc = _start(tmp_path, "--db", str(db_path))
    out, err = proc.communicate("".join(json.dumps(m, ensure_ascii=False) + "\n" for m in msgs).encode(), timeout=30)
    assert proc.returncode == 0, err
    replies = [json.loads(line) for line in out.decode().splitlines()]
    assert [r["id"] for r in replies] == [1, 2]  # nothing for the notification, nothing but JSON-RPC on stdout
    assert replies[1]["result"]["structuredContent"]["explanation"]["grade"] == ["除了量子风险，还有约 2 个标准问题。"]


# ---------- download ----------

class _Reply:
    def __init__(self, body=b"", data=None):
        self.body, self.data = body, data

    def raise_for_status(self):
        pass

    def json(self):
        return self.data

    @property
    def text(self):
        return self.body.decode()

    def iter_content(self, size):
        yield self.body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _release(monkeypatch, body, digest):
    replies = {
        mcp_server.RELEASE_API: _Reply(data=dict(tag_name="cbom-test", assets=[
            dict(name="crypto_cbom.sqlite", browser_download_url="https://dl/db"),
            dict(name="SHA256SUMS", browser_download_url="https://dl/sums")])),
        "https://dl/sums": _Reply(f"{digest}  crypto_cbom.duckdb\n{digest}  crypto_cbom.sqlite\n".encode()),
        "https://dl/db": _Reply(body)}
    monkeypatch.setattr(requests, "get", lambda url, **kwargs: replies[url])


def test_download_checks_sha256_and_schema_version(tmp_path, monkeypatch):
    good = build(tmp_path / "v3.sqlite").read_bytes()
    dest = tmp_path / "cache" / "crypto_cbom.sqlite"
    _release(monkeypatch, good, hashlib.sha256(good).hexdigest())
    assert mcp_server.download(dest) == dest and dest.read_bytes() == good
    mcp_server.open_db(dest).close()
    dest.unlink()

    _release(monkeypatch, good, "0" * 64)
    with pytest.raises(mcp_server.DatabaseError, match="does not match SHA256SUMS"):
        mcp_server.download(dest)
    assert list(dest.parent.iterdir()) == []

    old = build(tmp_path / "v2.sqlite", schema_version="2").read_bytes()
    _release(monkeypatch, old, hashlib.sha256(old).hexdigest())
    with pytest.raises(mcp_server.DatabaseError, match="still ships a v2 database"):
        mcp_server.download(dest)
    assert list(dest.parent.iterdir()) == []


def test_download_network_error(tmp_path, monkeypatch):
    def fail(url, **kwargs):
        raise requests.ConnectionError("offline")

    monkeypatch.setattr(requests, "get", fail)
    with pytest.raises(mcp_server.DatabaseError, match="download failed"):
        mcp_server.download(tmp_path / "x.sqlite")


# ---------- import isolation ----------

def test_mcp_does_not_import_scanners_or_pipelines(db_path, tmp_path):
    code = ("import sys\n"
            "from cbom import cli\n"
            f"rc = cli.main(['mcp', '--db', {str(db_path)!r}])\n"
            "bad = [m for m in ('validate', 'build_db', 'scan_deps', 'cbom.scan', 'cbom.t0', 'cbom.t2', 'cbom.fetch')"
            " if m in sys.modules]\n"
            "assert rc == 0 and not bad, (rc, bad)\n")
    proc = subprocess.run([sys.executable, "-c", code], cwd=tmp_path, stdin=subprocess.DEVNULL, capture_output=True,
                          timeout=60)
    assert proc.returncode == 0, proc.stderr.decode()
