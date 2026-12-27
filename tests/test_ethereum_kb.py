"""AC-1: validate.check_ethereum_kb rejects every broken reference in data/kb/ethereum.yaml with path:line."""
import re
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
import yaml

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import validate

ROOT = Path(__file__).resolve().parents[1]
VALID = (Path(__file__).parent / "fixtures" / "ethereum" / "valid.yaml").read_text(encoding="utf-8")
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


@pytest.fixture
def data(tmp_path):
    root = tmp_path / "data"
    for sub in ("projects", "libs", "scans", "reviewed", "kb"):
        (root / sub).mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", root / "algorithms.yaml")
    (root / "libs" / "npm.yaml").write_text(LIBS)
    for pid, cat in (("alpha", "L1"), ("beta", "L2"), ("gamma", "L2")):
        (root / "projects" / f"{pid}.yaml").write_text(
            f"project_id: {pid}\nname: {pid.title()}\ncategory: {cat}\nrepositories: []\nclaims: []\n")
    return root


def run(data, text):
    (data / "kb" / "ethereum.yaml").write_text(text, encoding="utf-8")
    with closing(sqlite3.connect(":memory:")) as db:
        validate.compile_catalogue(db, data)


def error(data, text):
    with pytest.raises(ValueError) as exc:
        run(data, text)
    return str(exc.value)


def line_of(text, needle):
    return next(i for i, line in enumerate(text.splitlines(), 1) if needle in line)


def test_valid_fixture_and_the_real_file_pass(data):
    run(data, VALID)
    real = yaml.safe_load((ROOT / "data" / "kb" / "ethereum.yaml").read_text(encoding="utf-8"))
    assert len(real["concerns"]) >= 20 and all(c["quotes"] for c in real["concerns"])


@pytest.mark.parametrize("old, new, message, needle", [
    ("      - id: alpha\n", "      - id: nosuch\n", "unknown project 'nosuch'", "- id: nosuch"),
    ("    algos: [kzg]\n", "    algos: [kzg, nosuch-algo]\n", "unknown algorithm 'nosuch-algo'", "algos: [kzg, nosuch-algo]"),
    ('    libs: ["pkg:npm/ethers"]\n', '    libs: ["pkg:npm/nosuch"]\n', "unknown library 'pkg:npm/nosuch'", 'libs: ["pkg:npm/nosuch"]'),
    ("    groups: [l2]\n    named:", "    groups: [l2]\n    tags: [nosuch_tag]\n    named:", "unknown tag 'nosuch_tag'", "tags: [nosuch_tag]"),
    ("    libs: [\"pkg:npm/ethers\"]\n    groups: [l2]\n", "    libs: [\"pkg:npm/ethers\"]\n    groups: [l9]\n", "unknown group 'l9'", "groups: [l9]"),
    ("      - post: futures2\n", "      - post: nosuch\n", "unknown post 'nosuch'", "- post: nosuch"),
    ("    post: wallets\n    text: \"Figuring", "    post: nosuch\n    text: \"Figuring", "unknown post 'nosuch'", "post: nosuch"),
    ("2024/10/17/futures2.html", "2024/10/18/futures2.html", "url date differs from date", "2024/10/18/futures2.html"),
    ("    quotes:\n      - post: futures2\n        text: \"We also want to eventually migrate away from KZG to a quantum-resistant, trusted-setup-free alternative.\"\n",
     "    quotes: []\n", "empty quote list", "quotes: []"),
    ("    match: primitives\n    algos: [kzg]\n    libs: [\"pkg:npm/ethers\"]\n", "    match: primitives\n",
     "match primitives needs algos", "match: primitives"),
    ("    match: named\n", "    match: tags\n", "match tags needs tags", "match: tags"),
    ("        evidence_url: https://github.com/acme/alpha\n", "", "include needs why and evidence_url", "why: {zh: 客户端仓库"),
    ("  - pkg:npm/ethers\ngroups", "  - pkg:npm/nosuch-\ngroups", "unknown library prefix 'pkg:npm/nosuch-'", "- pkg:npm/nosuch-"),
    ("    rule: {categories: [L2], signal: any}", "    rule: {categories: [L9], signal: any}", "unknown category 'L9'", "categories: [L9]"),
    ("      - {project: beta, as: Beta, post: wallets}", "      - {project: nosuch, as: Beta, post: wallets}", "unknown project 'nosuch'", "project: nosuch"),
])
def test_rejections_name_the_line(data, old, new, message, needle):
    assert old in VALID, old
    text = VALID.replace(old, new, 1)
    err = error(data, text)
    assert message in err, err
    m = re.match(r"(.+ethereum\.yaml):(\d+): ", err)
    assert m, err
    assert int(m.group(2)) == line_of(text, needle), (err, needle)


def test_uncited_post_and_early_post(data):
    extra = '  - {id: extra, title: "Extra", date: "2024-10-17", url: "https://vitalik.eth.limo/general/2024/10/17/extra.html"}\nconcerns:'
    text = VALID.replace("concerns:", extra, 1)
    assert "uncited post 'extra'" in error(data, text)
    early = VALID.replace('date: "2024-10-17", url: "https://vitalik.eth.limo/general/2024/10/17/futures2.html"',
                          'date: "2021-10-17", url: "https://vitalik.eth.limo/general/2021/10/17/futures2.html"')
    assert "post before 2022" in error(data, early)


def test_schema_errors_carry_the_line(data):
    text = VALID.replace("    match: named\n", "    match: guessed\n")
    err = error(data, text)
    assert re.match(rf".+ethereum\.yaml:{line_of(text, 'match: guessed')}: ", err), err
