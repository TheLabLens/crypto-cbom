"""Two-dimensional taxonomy and catalogue checks in validate.compile_catalogue:
repository purpose, project tags and affiliations, required verification records, code-scan coverage."""
import json
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import validate

ROOT = Path(__file__).resolve().parents[1]
# The four four-meme repositories had no verification record when the allow-list was frozen.
FROZEN_UNVERIFIED = {
    "four-meme/four-meme-community/four-meme-ai",
    "four-meme/four-meme-community/fourmeme-docs",
    "four-meme/four-meme-community/openfour-boost-launchpad",
    "four-meme/four-meme-community/openfour-docs",
}


def project_yaml(pid, category="L2", repos="", extra=""):
    return (f"project_id: {pid}\nname: {pid.title()}\ncategory: {category}\n{extra}"
            f"repositories:{repos or ' []'}\nclaims: []\n")


def repo_yaml(pid, name, role="node", **fields):
    lines = [f"\n- repo_id: {pid}/acme/{name}", f"  repo_url: https://github.com/acme/{name}", f"  role: {role}"]
    lines += [f"  {k}: {v}" for k, v in fields.items()]
    return "\n".join(lines)


def evidence(pid, name, status=200):
    return dict(project_id=pid, repo_id=f"{pid}/acme/{name}", requested_repo=f"acme/{name}", full_name=f"acme/{name}",
                evidence_url=f"https://api.github.com/repos/acme/{name}", status=status,
                checked_at="2026-12-15T00:00:00+00:00")


@pytest.fixture
def data(tmp_path):
    root = tmp_path / "data"
    for sub in ("projects", "libs", "scans", "reviewed"):
        (root / sub).mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", root / "algorithms.yaml")
    return root


def write(data, projects, rows=(), unverified=(), code_scans=None):
    for pid, text in projects.items():
        (data / "projects" / f"{pid}.yaml").write_text(text)
    (data / "scans" / "repository_evidence.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))
    (data / "reviewed" / "unverified_repos.txt").write_text("".join(f"{r}\n" for r in unverified))
    if code_scans is not None:
        (data / "scans" / "code_scans.jsonl").write_text("".join(json.dumps(r) + "\n" for r in code_scans))


def compile_(data):
    db = sqlite3.connect(":memory:")
    validate.compile_catalogue(db, data)
    return db


def error(data):
    with pytest.raises(ValueError) as exc:
        with closing(compile_(data)):
            pass
    return str(exc.value)


def line_of(text, needle):
    return next(i for i, line in enumerate(text.splitlines(), 1) if needle in line)


@pytest.mark.parametrize("row, purpose", [
    (dict(role="node"), "node_client"),
    (dict(role="execution_client"), "node_client"),
    (dict(role="consensus_client"), "node_client"),
    (dict(role="contracts"), "contracts"),
    (dict(role="sdk"), "sdk"),
    (dict(role="wallet"), "wallet"),
    (dict(role="prover"), "proof_system"),
    (dict(role="crypto_core"), "crypto_library"),
    (dict(role="other"), "other"),
    (dict(role="bridge", primary_lang="Solidity"), "contracts"),
    (dict(role="bridge", primary_lang="Move"), "contracts"),
    (dict(role="bridge", primary_lang="Go"), "service"),
    (dict(role="bridge"), "service"),
    (dict(role="crypto_core", purpose="key_management"), "key_management"),
])
def test_derive_purpose(row, purpose):
    assert validate.derive_purpose(row) == purpose


def test_purpose_is_stored_derived_or_explicit(data):
    repos = repo_yaml("base", "node") + repo_yaml("base", "mpc", role="crypto_core", purpose="key_management")
    write(data, {"base": project_yaml("base", repos=repos)}, [evidence("base", "node"), evidence("base", "mpc")])
    with closing(compile_(data)) as db:
        assert dict(db.execute("SELECT repo_id, purpose FROM repositories")) == {
            "base/acme/node": "node_client", "base/acme/mpc": "key_management"}
        assert db.execute("SELECT count(*) FROM repositories WHERE purpose IS NULL").fetchone() == (0,)


def test_affiliation_to_a_later_file_and_tags(data):
    base = project_yaml("base", extra=(
        "tags: [account_abstraction]\n"
        "affiliations:\n- project_id: coinbase\n  relation: operated_by\n  source_url: https://docs.base.org/\n"))
    coinbase = project_yaml("coinbase", category="CEX", extra="tags: [mpc, exchange_api]\n")
    write(data, {"base": base, "coinbase": coinbase})
    with closing(compile_(data)) as db:
        assert db.execute("SELECT * FROM project_affiliations").fetchall() == [
            ("base", "coinbase", "operated_by", "https://docs.base.org/")]
        assert sorted(db.execute("SELECT * FROM project_tags")) == [
            ("base", "account_abstraction"), ("coinbase", "exchange_api"), ("coinbase", "mpc")]
        columns = {r[1] for r in db.execute("PRAGMA table_info(projects)")}
        assert not columns & {"tags", "affiliations"}
        assert db.execute("SELECT category FROM projects WHERE project_id='coinbase'").fetchone() == ("CEX",)


def test_unknown_affiliation_reports_its_own_file_and_line(data):
    base = project_yaml("base", extra=(
        "affiliations:\n- project_id: coinbase\n  relation: operated_by\n  source_url: https://docs.base.org/\n"
        "- project_id: nowhere\n  relation: built_by\n  source_url: https://docs.base.org/x\n"))
    # zeta.yaml sorts last, so the enclosing scope of the project loop points at another file.
    write(data, {"base": base, "coinbase": project_yaml("coinbase", category="CEX"), "zeta": project_yaml("zeta")})
    message = error(data)
    assert message == (f"{data / 'projects' / 'base.yaml'}:{line_of(base, 'nowhere')}: "
                       "affiliations[1].project_id: unknown project 'nowhere'")


@pytest.mark.parametrize("affiliations, expected", [
    ("- project_id: base\n  relation: operated_by\n  source_url: https://a.example/\n",
     "affiliations[0].project_id: must not point at the project itself"),
    ("- project_id: coinbase\n  relation: operated_by\n  source_url: https://a.example/\n"
     "- project_id: coinbase\n  relation: operated_by\n  source_url: https://b.example/\n",
     "affiliations[1].relation: duplicate operated_by link to 'coinbase'"),
])
def test_affiliation_rejections(data, affiliations, expected):
    base = project_yaml("base", extra="affiliations:\n" + affiliations)
    write(data, {"base": base, "coinbase": project_yaml("coinbase", category="CEX")})
    assert error(data).split(": ", 1)[1] == expected


@pytest.mark.parametrize("extra, field", [
    ("affiliations:\n- project_id: coinbase\n  relation: operated_by\n  source_url: http://docs.base.org/\n",
     "affiliations.0.source_url"),
    ("affiliations:\n- project_id: coinbase\n  relation: owns\n  source_url: https://docs.base.org/\n",
     "affiliations.0.relation"),
    ("tags: [hardware-wallet]\n", "tags.0"),
    ("tags: [mpc, mpc]\n", "tags"),
])
def test_schema_rejects_bad_links(data, extra, field):
    write(data, {"base": project_yaml("base", extra=extra), "coinbase": project_yaml("coinbase")})
    assert error(data).split(": ")[1] == field


@pytest.mark.parametrize("text, field", [
    (project_yaml("base", category="Exchange"), "category"),
    (project_yaml("base", repos=repo_yaml("base", "node", purpose="exchange")), "repositories.0.purpose"),
    (project_yaml("base", repos=repo_yaml("base", "node", notes="x" * 301)), "repositories.0.notes"),
])
def test_schema_rejects_bad_enums(data, text, field):
    write(data, {"base": text}, [evidence("base", "node")])
    assert error(data).split(": ")[1] == field


def test_notes_and_new_categories_are_accepted(data):
    repos = repo_yaml("base", "node", notes="Fork kept for the release build")
    write(data, {"base": project_yaml("base", category="Custody", repos=repos)}, [evidence("base", "node")])
    with closing(compile_(data)) as db:
        assert db.execute("SELECT notes FROM repositories").fetchone() == ("Fork kept for the release build",)


def test_repository_without_verification_record(data):
    text = project_yaml("base", repos=repo_yaml("base", "node") + repo_yaml("base", "sdk", role="sdk"))
    write(data, {"base": text}, [evidence("base", "node")])
    assert error(data) == (f"{data / 'projects' / 'base.yaml'}:{line_of(text, 'base/acme/sdk')}: "
                           "repositories[1].repo_id: no verification record in data/scans/repository_evidence.jsonl")
    write(data, {"base": text}, [evidence("base", "node")], unverified=["base/acme/sdk"])
    compile_(data).close()


def test_non_200_record_requires_inactive_flag(data):
    text = project_yaml("base", repos=repo_yaml("base", "gone"))
    write(data, {"base": text}, [evidence("base", "gone", status=404)])
    assert error(data).endswith("repositories[0].repo_id: verification record has HTTP status 404; "
                                "mark the entry is_active: 0")
    write(data, {"base": project_yaml("base", repos=repo_yaml("base", "gone", is_active=0))},
          [evidence("base", "gone", status=404)])
    compile_(data).close()


def test_unverified_allow_list_only_shrinks():
    assert validate.unverified_repos(ROOT / "data") <= FROZEN_UNVERIFIED


def test_code_scans_are_loaded_separately(data):
    text = project_yaml("base", repos=repo_yaml("base", "node"))
    row = dict(repo_id="base/acme/node", commit_sha="a" * 40, tiers="T0,T2", scanned_at="2026-12-15T00:00:00+00:00")
    write(data, {"base": text}, [evidence("base", "node")], code_scans=[row])
    with closing(compile_(data)) as db:
        assert db.execute("SELECT * FROM code_scan_coverage").fetchall() == [tuple(row.values())]
        assert db.execute("SELECT count(*) FROM repo_lib_deps").fetchone() == (0,)
    write(data, {"base": text}, [evidence("base", "node")], code_scans=[dict(row, repo_id="base/acme/other")])
    assert "code_scans.jsonl:1: repo_id: unknown repositories.repo_id 'base/acme/other'" in error(data)
    write(data, {"base": text}, [evidence("base", "node")], code_scans=[dict(row, tiers="T2+T0")])
    assert "code_scans.jsonl:1: tiers:" in error(data)
