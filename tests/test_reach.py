import subprocess

import pytest

from cbom import reach


def git_repo(tmp_path, files):
    for path, text in files.items():
        p = tmp_path / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"], cwd=tmp_path, check=True)
    return tmp_path, set(files)


def test_go_import_graph(tmp_path):
    snap, files = git_repo(tmp_path, {
        "go.mod": "module example.com/m\n",
        "cmd/app/main.go": 'package main\nimport (\n  "fmt"\n  x "example.com/m/crypto/used"\n)\n',
        "crypto/used/a.go": 'package used\nimport "example.com/m/crypto/deep"\n',
        "crypto/deep/b.go": "package deep\n",
        "crypto/orphan/c.go": "package orphan\n",
    })
    units, edges, roots, kind = reach.go_units(snap, files)
    assert kind == "binary" and roots == ["cmd/app"]
    reached = reach._bfs(roots, edges)
    assert {"crypto/used", "crypto/deep"} <= set(reached)
    assert "crypto/orphan" not in reached


def test_rust_crate_graph(tmp_path):
    snap, files = git_repo(tmp_path, {
        "Cargo.toml": '[workspace]\nmembers = ["node", "core", "tool"]\n',
        "node/Cargo.toml": '[package]\nname = "node"\n[dependencies]\ncore = { path = "../core" }\n',
        "node/src/main.rs": "fn main() {}\n",
        "core/Cargo.toml": '[package]\nname = "core"\npublish = false\n',
        "tool/Cargo.toml": '[package]\nname = "tool"\npublish = false\n[dev-dependencies]\ncore = { path = "../core" }\n',
    })
    units, edges, roots, kind = reach.rust_units(snap, files)
    reached = reach._bfs(roots, edges)
    assert kind == "binary"
    assert "core" in reached and "tool" not in reached


@pytest.mark.parametrize("path, unit", [("core/src/lib.rs", "core"), ("node/src/a/b.rs", "node"), ("other/x.rs", None)])
def test_nearest(path, unit):
    assert reach._nearest({"core": 1, "node": 1}, path) == unit


def test_js_cli_and_callback_are_separate():
    from cbom.entry_reach import file_results
    src = b"function run(){\n keccak256(x);\n const later = () => keccak256(y);\n}\nrun();"
    rows = [dict(line=i, rule_id="api.keccak256") for i in (2, 3)]
    result = [v for _, v in file_results("cli.js", src, rows, "package.json#bin")]
    assert result[0]["reachable"] == 1 and result[0]["entry_kind"] == "binary"
    assert result[1]["reachable"] is None


def test_solidity_external_to_private():
    from cbom.entry_reach import file_results
    src = b"contract C { function execute() external { hash(); }\nfunction hash() private { keccak256(x); } }"
    [(row, result)] = file_results("C.sol", src, [dict(line=2, rule_id="api.keccak256")], None)
    assert result["reachable"] == 1 and result["entry_unit"].endswith("#execute")
