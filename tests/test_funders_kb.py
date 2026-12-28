"""AC-1 (v6 design-5): validate.check_funders_kb rejects every broken reference in data/kb/funders.yaml with path:line."""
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
"""
VALID = """checked: "2026-12-28"
directions:
  - id: transparent-setup
    kind: research
    title: {zh: 无需可信设置, en: Without a trusted setup}
    question: {zh: 能否替换 KZG？, en: "Can KZG be replaced?"}
    events: ["setup:"]
    algos: [kzg, groth16]
    quotes:
      - post: futures2
        text: "We also want to eventually migrate away from KZG to a quantum-resistant, trusted-setup-free alternative."
    links:
      - {page: ethereum, query: {tab: concerns, concern: kzg-replacement}}
    gap: {zh: 看不到仪式, en: No ceremony data}
  - id: pq-signatures
    kind: migration
    title: {zh: 签名迁移, en: Signature migration}
    question: {zh: 怎样迁移？, en: "How to migrate?"}
    events: ["quantum"]
    algos: [ecdsa-secp256k1]
    links:
      - {page: quantum}
    gap: {zh: 看不到账户方案, en: No account schemes}
open_questions: [pir]
gaps:
  - id: maintainers
    text: {zh: 没有维护者数据, en: No maintainer data}
"""


@pytest.fixture
def data(tmp_path):
    root = tmp_path / "data"
    for sub in ("projects", "libs", "scans", "reviewed", "kb"):
        (root / sub).mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", root / "algorithms.yaml")
    (root / "libs" / "npm.yaml").write_text(LIBS)
    (root / "kb" / "ethereum.yaml").write_text(ETH, encoding="utf-8")
    for pid, cat in (("alpha", "L1"), ("beta", "L2"), ("gamma", "L2")):
        (root / "projects" / f"{pid}.yaml").write_text(
            f"project_id: {pid}\nname: {pid.title()}\ncategory: {cat}\nrepositories: []\nclaims: []\n")
    return root


def run(data, text):
    (data / "kb" / "funders.yaml").write_text(text, encoding="utf-8")
    with closing(sqlite3.connect(":memory:")) as db:
        validate.compile_catalogue(db, data)


def line_of(text, needle):
    return next(i for i, line in enumerate(text.splitlines(), 1) if needle in line)


def test_valid_fixture_passes(data):
    run(data, VALID)


@pytest.mark.parametrize("old, new, message, needle", [
    ("    algos: [kzg, groth16]\n", "    algos: [kzg, nosuch]\n", "unknown algorithm 'nosuch'", "algos: [kzg, nosuch]"),
    ("concern: kzg-replacement}", "concern: nosuch}", "unknown concern 'nosuch'", "concern: nosuch}"),
    ("open_questions: [pir]", "open_questions: [nosuch]", "unknown open question 'nosuch'", "open_questions:"),
    ("      - {page: quantum}\n", "      - {page: nosuch}\n", "unknown page 'nosuch'", "{page: nosuch}"),
    ("  - id: pq-signatures\n", "  - id: transparent-setup\n", "duplicate direction 'transparent-setup'",
     "  - id: transparent-setup\n    kind: migration"),
    ("    kind: migration\n", "    kind: investment\n", "kind must be one of research, migration, engineering",
     "kind: investment"),
    ('    events: ["quantum"]\n', '    events: ["tvl:top"]\n', "event 'tvl:top' is not quantum", 'events: ["tvl:top"]'),
    ("trusted-setup-free alternative.\"", "trusted-setup-free alternative soon.\"",
     "quote of post 'futures2' is not in ethereum.yaml or cex.yaml", "alternative soon."),
    ("    links:\n      - {page: quantum}\n", "", "direction 'pq-signatures' needs a quote or a link", "  - id: pq-signatures"),
])
def test_rejections_name_the_line(data, old, new, message, needle):
    assert old in VALID, old
    text = VALID.replace(old, new, 1)
    with pytest.raises(ValueError) as exc:
        run(data, text)
    err = str(exc.value)
    assert message in err, err
    m = re.match(r"(.+funders\.yaml):(\d+): ", err)
    assert m, err
    if "\n" in needle:
        first = needle.split("\n")[0]
        want = next(i for i, line in enumerate(text.splitlines(), 1)
                    if line == first and text.splitlines()[i].strip() == needle.split("\n")[1].strip())
    else:
        want = line_of(text, needle)
    assert int(m.group(2)) == want, (err, needle)


def test_the_real_file_validates_against_the_real_kbs():
    import yaml
    kb = yaml.safe_load((ROOT / "data" / "kb" / "funders.yaml").read_text(encoding="utf-8"))
    assert [d["id"] for d in kb["directions"]][:3] == ["pq-signatures", "pairing-security", "transparent-setup"]
    assert all(d["kind"] in validate.FUND_KINDS for d in kb["directions"])
