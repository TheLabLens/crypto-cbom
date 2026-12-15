"""pipelines/add_repos.py against recorded GitHub API responses (discover_project_repos.api is replaced)."""
import hashlib
import json
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
import yaml

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import add_repos
import discover_project_repos as drp
import validate

ROOT = Path(__file__).resolve().parents[1]
CHECKED = "2026-12-15T08:00:00.000000+00:00"
LEDGER = """project_id: ledger
name: Ledger
category: Wallet
tags: [hardware_wallet]
repositories: []
claims: []
"""


def meta(full, **extra):
    data = dict(full_name=full, archived=False, disabled=False, private=False, size=100, pushed_at="2026-12-01T00:00:00Z",
                fork=False, default_branch="main", language="C", stargazers_count=5)
    return dict(route=drp.metadata(full), status=200, checked_at=CHECKED, data=dict(data, **extra))


@pytest.fixture
def env(tmp_path, monkeypatch):
    data = tmp_path / "data"
    for sub in ("projects", "libs", "scans", "reviewed"):
        (data / sub).mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", data / "algorithms.yaml")
    (data / "projects" / "ledger.yaml").write_text(LEDGER)
    (data / "scans" / "repository_evidence.jsonl").write_text("")
    responses = {}
    monkeypatch.setattr(drp, "TOKEN", "test")
    monkeypatch.setattr(drp, "api", lambda route: responses.get(route) or dict(route=route, status=404,
                                                                             checked_at=CHECKED, data={}))
    monkeypatch.setattr(drp, "structure", lambda m: ([], "src/main.c", "f" * 40))

    def run(*args):
        return add_repos.run(["--project", "ledger", *args], data_dir=data)
    return data, responses, run


def snapshot(data):
    return {p: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(data.rglob("*")) if p.is_file()}


def evidence_rows(data):
    return [json.loads(line) for line in (data / "scans" / "repository_evidence.jsonl").read_text().splitlines()]


def test_case_only_difference_uses_the_canonical_name(env):
    data, responses, run = env
    responses["/repos/ledgerhq/app-ethereum"] = meta("LedgerHQ/app-ethereum")
    assert run("--repo", "https://github.com/ledgerhq/app-ethereum=wallet") == 0
    repo = yaml.safe_load((data / "projects" / "ledger.yaml").read_text())["repositories"]
    assert repo == [dict(repo_id="ledger/ledgerhq/app-ethereum", repo_url="https://github.com/LedgerHQ/app-ethereum",
                         role="wallet", purpose="wallet", primary_lang="C", default_branch="main")]
    [row] = evidence_rows(data)
    assert row["requested_repo"] == row["full_name"] == "LedgerHQ/app-ethereum"
    assert row["evidence_url"] == "https://api.github.com/repos/LedgerHQ/app-ethereum"
    assert row["repo_id"] == "ledger/ledgerhq/app-ethereum"
    assert row["checked_at"] == row["discovered_at"] == CHECKED
    assert list(row) == sorted(add_repos.FIELDS)
    assert (row["status"], row["code_path"], row["tree_sha"], row["role"]) == (200, "src/main.c", "f" * 40, "wallet")
    with closing(sqlite3.connect(":memory:")) as db:
        validate.compile_catalogue(db, data)
        assert db.execute("SELECT purpose FROM repositories").fetchone() == ("wallet",)


def test_renamed_and_missing_repositories_are_refused(env, capsys):
    data, responses, run = env
    responses["/repos/ledgerhq/app-bitcoin-new"] = meta("LedgerHQ/app-bitcoin")
    before = snapshot(data)
    assert run("--repo", "https://github.com/LedgerHQ/app-bitcoin-new=wallet",
               "--repo", "https://github.com/LedgerHQ/gone=wallet") == 1
    err = capsys.readouterr().err
    assert "ledgerhq/app-bitcoin-new: renamed to LedgerHQ/app-bitcoin" in err
    assert "ledgerhq/gone: GitHub API returned HTTP 404" in err
    assert snapshot(data) == before


def test_archived_needs_flag_and_is_registered_inactive(env, capsys):
    data, responses, run = env
    responses["/repos/okx/threshold-lib"] = meta("okx/threshold-lib", archived=True, language="Go")
    before = snapshot(data)
    assert run("--repo", "https://github.com/okx/threshold-lib=key_management") == 1
    assert "archived; pass --allow-archived" in capsys.readouterr().err
    assert snapshot(data) == before
    assert run("--repo", "https://github.com/okx/threshold-lib=key_management", "--allow-archived") == 0
    [repo] = yaml.safe_load((data / "projects" / "ledger.yaml").read_text())["repositories"]
    assert (repo["is_active"], repo["role"], repo["purpose"]) == (0, "other", "key_management")


def test_fork_needs_reason_and_writes_relation(env, capsys):
    data, responses, run = env
    responses["/repos/ledgerhq/app-solana"] = meta("LedgerHQ/app-solana", fork=True,
                                                   parent=dict(full_name="solana-labs/ledger-app-solana"))
    before = snapshot(data)
    assert run("--repo", "https://github.com/LedgerHQ/app-solana=wallet") == 1
    assert "fork of solana-labs/ledger-app-solana; pass --fork-reason" in capsys.readouterr().err
    assert snapshot(data) == before
    assert run("--repo", "https://github.com/LedgerHQ/app-solana=wallet",
               "--fork-reason", "https://github.com/LedgerHQ/app-solana=Ledger ships the Solana app from this fork.") == 0
    [repo] = yaml.safe_load((data / "projects" / "ledger.yaml").read_text())["repositories"]
    assert repo["notes"] == "Ledger ships the Solana app from this fork."
    [relation] = [json.loads(line) for line in (data / "scans" / "repo_relations.jsonl").read_text().splitlines()]
    assert relation == dict(evidence_url="https://api.github.com/repos/LedgerHQ/app-solana", relation_type="fork_of",
                            source_repo_id="ledger/ledgerhq/app-solana",
                            target_repo_id="https://github.com/solana-labs/ledger-app-solana")


def test_duplicate_is_skipped(env, capsys):
    data, responses, run = env
    responses["/repos/trezor/trezor-firmware"] = meta("trezor/trezor-firmware")
    assert run("--repo", "https://github.com/trezor/trezor-firmware=wallet") == 0
    after = snapshot(data)
    assert run("--repo", "https://github.com/trezor/trezor-firmware=wallet") == 0
    assert "ledger/trezor/trezor-firmware: already registered, skipped" in capsys.readouterr().out
    assert snapshot(data) == after
    assert len(evidence_rows(data)) == 1


def test_compile_failure_rolls_back(env, monkeypatch, capsys):
    data, responses, run = env
    responses["/repos/trezor/trezord-go"] = meta("trezor/trezord-go", language="Go")
    before = snapshot(data)

    def broken(db, data_dir):
        raise ValueError("boom")
    monkeypatch.setattr(validate, "compile_catalogue", broken)
    assert run("--repo", "https://github.com/trezor/trezord-go=service") == 1
    assert "all writes rolled back: boom" in capsys.readouterr().err
    assert snapshot(data) == before


def test_unknown_purpose_and_quota(env, monkeypatch, capsys):
    data, responses, run = env
    assert run("--repo", "https://github.com/trezor/trezord-go=daemon") == 1
    assert "unknown purpose 'daemon'" in capsys.readouterr().err

    def exhausted(route):
        raise RuntimeError("GitHub core quota exhausted; reset 0")
    monkeypatch.setattr(drp, "api", exhausted)
    assert run("--repo", "https://github.com/trezor/trezord-go=service") == 2
