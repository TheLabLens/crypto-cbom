"""AC-1 (v6 design-4): validate.check_cex_kb rejects every broken reference in data/kb/cex.yaml with path:line."""
import re
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import validate

ROOT = Path(__file__).resolve().parents[1]
ETH = (Path(__file__).parent / "fixtures" / "ethereum" / "valid.yaml").read_text(encoding="utf-8")
LIBS = """- lib_id: pkg:npm/ethers
  name: ethers
  pkg_ecosystem: npm
  mappings:
  - {algo_id: keccak-256, confidence: high, evidence_url: "https://www.npmjs.com/package/ethers"}
- lib_id: pkg:npm/%40noble/curves
  name: '@noble/curves'
  pkg_ecosystem: npm
  mappings:
  - {algo_id: ecdsa-secp256k1, confidence: high, evidence_url: "https://www.npmjs.com/package/@noble/curves"}
"""
CLAIM = """- claim_id: {cid}
  algo_id: {algo}
  repo_id: {repo}
  usage_context: Test claim.
  source_type: manual_review
  evidence_url: https://github.com/acme/x/blob/abc/x.py#L1
  verbatim_quote: x()
  confidence: high
"""
VALID = """checked: "2026-12-28"
scope: {categories: [CEX, Custody]}
include:
  - id: dex
    why: {zh: 交易所, en: Exchange}
    evidence_url: https://github.com/acme/dex
claim_roles:
  ex/api-hmac: api_auth
  cust/mpc:
    role: threshold
    protocol: {zh: 两方 ECDSA, en: two-party ECDSA}
  dex/sign: chain_signing
lib_repos:
  pkg:npm/ethers: cust/acme/mpc
blind_spots:
  - id: gap
    repo: cust/acme/mpc
    url: https://github.com/acme/mpc
    text: {zh: 目录里没有, en: Not in the catalogue}
quotes:
  - id: one
    post: wallets
    topic: threshold
    text: "one practical challenge with zk-email specifically is that it depends on DKIM signatures"
"""


@pytest.fixture
def data(tmp_path):
    root = tmp_path / "data"
    for sub in ("projects", "libs", "scans", "reviewed", "kb"):
        (root / sub).mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", root / "algorithms.yaml")
    (root / "libs" / "npm.yaml").write_text(LIBS)
    (root / "kb" / "ethereum.yaml").write_text(ETH, encoding="utf-8")
    (root / "reviewed" / "unverified_repos.txt").write_text("cust/acme/mpc\nex/acme/api\ndex/acme/sdk\n")
    for pid, cat in (("alpha", "L1"), ("beta", "L2"), ("gamma", "L2")):
        (root / "projects" / f"{pid}.yaml").write_text(
            f"project_id: {pid}\nname: {pid.title()}\ncategory: {cat}\nrepositories: []\nclaims: []\n")
    for pid, cat, repo, claims in (("ex", "CEX", "api", [("ex/api-hmac", "hmac")]),
                                   ("cust", "Custody", "mpc", [("cust/mpc", "ecdsa")]),
                                   ("dex", "DeFi", "sdk", [("dex/sign", "ecdsa-secp256k1")]),
                                   ("other", "DeFi", None, [])):
        text = f"project_id: {pid}\nname: {pid.title()}\ncategory: {cat}\n"
        rid = f"{pid}/acme/{repo}"
        text += (f"repositories:\n- repo_id: {rid}\n  repo_url: https://github.com/acme/{repo}\n  role: sdk\n"
                 if repo else "repositories: []\n")
        text += "claims:\n" + "".join(CLAIM.format(cid=c, algo=a, repo=rid) for c, a in claims) if claims else "claims: []\n"
        (root / "projects" / f"{pid}.yaml").write_text(text)
    return root


def run(data, text):
    (data / "kb" / "cex.yaml").write_text(text, encoding="utf-8")
    with closing(sqlite3.connect(":memory:")) as db:
        validate.compile_catalogue(db, data)


def error(data, text):
    with pytest.raises(ValueError) as exc:
        run(data, text)
    return str(exc.value)


def line_of(text, needle):
    return next(i for i, line in enumerate(text.splitlines(), 1) if needle in line)


def test_valid_fixture_passes(data):
    run(data, VALID)


@pytest.mark.parametrize("old, new, message, needle", [
    ("  - id: dex\n", "  - id: nosuch\n", "unknown project 'nosuch'", "- id: nosuch"),
    ("    repo: cust/acme/mpc\n", "    repo: cust/acme/nosuch\n", "unknown repository 'cust/acme/nosuch'", "repo: cust/acme/nosuch"),
    ("  pkg:npm/ethers: cust/acme/mpc\n", "  pkg:npm/nosuch: cust/acme/mpc\n", "unknown library 'pkg:npm/nosuch'", "pkg:npm/nosuch:"),
    ("  pkg:npm/ethers: cust/acme/mpc\n", "  pkg:npm/ethers: cust/acme/zz\n", "unknown repository 'cust/acme/zz'", "pkg:npm/ethers: cust/acme/zz"),
    ("    post: wallets\n", "    post: nosuch\n", "unknown post 'nosuch'", "post: nosuch"),
    ("scope: {categories: [CEX, Custody]}", "scope: {categories: [CEX, Vault]}", "unknown category 'Vault'", "scope:"),
    ("    evidence_url: https://github.com/acme/dex\n", "", "'evidence_url' is a required property", "- id: dex"),
    ("    why: {zh: 交易所, en: Exchange}\n", "    why: {zh: 交易所}\n", "'en' is a required property", "why: {zh: 交易所}"),
    ("  dex/sign: chain_signing\n", "", "claim 'dex/sign' of 'dex' has no role", "ex/api-hmac: api_auth"),
    ("  dex/sign: chain_signing\n", "  dex/sign: chain_signing\n  other/x: api_auth\n",
     "claim 'other/x' is not a claim of a section member", "other/x: api_auth"),
    ("  ex/api-hmac: api_auth\n", "  ex/api-hmac: guessing\n", "is not valid under any of the given schemas", "ex/api-hmac: guessing"),
    ("    role: threshold\n", "    role: api_auth\n", "protocol is only allowed for role threshold", "protocol: {zh: 两方 ECDSA"),
])
def test_rejections_name_the_line(data, old, new, message, needle):
    assert old in VALID, old
    text = VALID.replace(old, new, 1)
    err = error(data, text)
    assert message in err, err
    m = re.match(r"(.+cex\.yaml):(\d+): ", err)
    assert m, err
    assert int(m.group(2)) == line_of(text, needle), (err, needle)


def test_blind_spot_outside_the_members(data):
    text = VALID.replace("    repo: cust/acme/mpc\n", "    repo: alpha/x\n", 1)
    (data / "projects" / "alpha.yaml").write_text(
        "project_id: alpha\nname: Alpha\ncategory: L1\nrepositories:\n- repo_id: alpha/x\n"
        "  repo_url: https://github.com/acme/x\n  role: sdk\nclaims: []\n")
    (data / "reviewed" / "unverified_repos.txt").write_text("cust/acme/mpc\nex/acme/api\ndex/acme/sdk\nalpha/x\n")
    err = error(data, text)
    assert "repository 'alpha/x' is not a member's" in err and f"cex.yaml:{line_of(text, 'repo: alpha/x')}:" in err


@pytest.mark.parametrize("text, message", [
    ('"too short"', "is too short"),
    ('"' + "x" * 801 + '"', "is too long"),
])
def test_quote_length(data, text, message):
    bad = VALID.replace('"one practical challenge with zk-email specifically is that it depends on DKIM signatures"', text)
    err = error(data, bad)
    assert message in err and f"cex.yaml:{line_of(bad, '    text: ' + text[:10])}:" in err, err


def test_the_real_file_names_every_member_claim():
    import yaml
    kb = yaml.safe_load((ROOT / "data" / "kb" / "cex.yaml").read_text(encoding="utf-8"))
    roles = {validate.CEX_ROLES.index(v if isinstance(v, str) else v["role"]) for v in kb["claim_roles"].values()}
    assert roles <= set(range(len(validate.CEX_ROLES)))
    assert all(v["role"] == "threshold" for v in kb["claim_roles"].values() if isinstance(v, dict) and "protocol" in v)
