import subprocess
from pathlib import Path

import pytest

from cbom.t2 import comment_spans, in_spans, load_rules, scan_snapshot
from cbom.targets import Repo


def masked(text, lang):
    spans = comment_spans(text, lang)
    return [text[a:b] for a, b in spans]


def test_comments_c_like():
    src = 'let a = "// not a comment"; // real\n/* block\n sha256 */ x = 1;'
    assert masked(src, "js") == ["// real", "/* block\n sha256 */"]


def test_comments_rust_lifetimes_do_not_open_strings():
    src = "fn f<'a>(x: &'a str) { sha256(x) } // tail"
    spans = comment_spans(src, "rust")
    assert not in_spans(src.index("sha256"), spans)
    assert in_spans(src.index("tail"), spans)


def test_comments_python():
    src = 'x = hashlib.sha256()  # sha512 here\n"""doc: md5"""\ny = 1'
    assert masked(src, "python") == ["# sha512 here", '"""doc: md5"""']


@pytest.fixture
def snapshot(tmp_path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "Vault.sol").write_text(
        "contract V {\n"
        "  // ecrecover(h, v, r, s) mentioned in a comment only\n"
        "  function f(bytes32 h) public { address a = ecrecover(h, 27, 0, 0); }\n"
        "  uint256 constant P = 21888242871839275222246405745257275088696311157297823662689037894645226208583;\n"
        "}\n"
    )
    (tmp_path / "src" / "notes_test.go").write_text("package x\n// uses ed25519\nvar _ = ed25519.Sign\n")
    if subprocess.run(["rg", "--version"], capture_output=True).returncode:
        pytest.skip("ripgrep not installed")
    return tmp_path


def test_scan_snapshot(snapshot):
    repo = Repo("p", "p/r", "o/r", "0" * 40)
    rows = scan_snapshot(repo, Path(snapshot), load_rules())
    got = {(r["rule_id"], r["tier"], r["scope"], r.get("line")) for r in rows}
    assert ("api.solidity.ecrecover", "T3", "production", 3) in got
    assert ("const.bn254.p", "T3", "production", 4) in got
    assert ("api.ed25519", "T3", "test", 3) in got
    # The comment-only mention on line 2 is kept as unconfirmed T2 evidence.
    assert ("api.solidity.ecrecover", "T2", "production", 2) in got
