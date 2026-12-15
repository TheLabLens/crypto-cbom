"""cbom.yamledit: point insertion and replacement keep every other byte of the file."""
from pathlib import Path

import pytest
import yaml

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
from cbom import yamledit
from validate import location_map

ROOT = Path(__file__).resolve().parents[1]
REPO = dict(repo_id="demo/acme/new", repo_url="https://github.com/acme/new", role="sdk", purpose="sdk",
            primary_lang="Python", default_branch="main")
TEXT = """# header comment
project_id: demo
name: Demo
repositories:
- repo_id: demo/acme/one
  repo_url: https://github.com/acme/one
  role: node   # trailing comment
  notes: A long note that the dumper wrapped
    onto a second line.

# comment before claims
claims: []
website_url: https://demo.example
"""


def test_append_keeps_other_bytes():
    new = yamledit.append_item(TEXT, ("repositories",), REPO, location_map)
    head, tail = TEXT.split("\n# comment before claims")
    assert new.startswith(head.rstrip("\n") + "\n- repo_id: demo/acme/new\n")
    assert new.endswith("\n\n# comment before claims" + tail)
    assert yaml.safe_load(new)["repositories"][-1] == REPO
    assert new.replace("".join(f"{line}\n" for line in yaml.safe_dump([REPO], sort_keys=False).splitlines()), "") == TEXT


def test_append_to_empty_flow_sequence():
    new = yamledit.append_item(TEXT, ("claims",), dict(claim_id="demo/x", algo_id="sha-256"), location_map)
    assert new == TEXT.replace("claims: []\n", "claims:\n- claim_id: demo/x\n  algo_id: sha-256\n")


def test_append_to_nested_indented_sequence():
    text = "- lib_id: pkg:pypi/x\n  mappings:\n    - algo_id: aes\n      confidence: high\n- lib_id: pkg:pypi/y\n"
    new = yamledit.append_item(text, (0, "mappings"), dict(algo_id="sha-256", confidence="low"), location_map)
    assert new == text.replace("high\n", "high\n    - algo_id: sha-256\n      confidence: low\n")


def test_append_at_end_of_file_without_newline():
    text = "claims: []\nrepositories:\n- repo_id: a\n  role: sdk"
    new = yamledit.append_item(text, ("repositories",), dict(repo_id="b"), location_map)
    assert new == "claims: []\nrepositories:\n- repo_id: a\n  role: sdk\n- repo_id: b\n"


def test_set_field_inserts_after_key_and_replaces():
    new = yamledit.set_field(TEXT, ("repositories", 0), "purpose", "key_management", location_map, after="role")
    assert new == TEXT.replace("# trailing comment\n", "# trailing comment\n  purpose: key_management\n")
    again = yamledit.set_field(new, ("repositories", 0), "purpose", "wallet", location_map)
    assert again == TEXT.replace("# trailing comment\n", "# trailing comment\n  purpose: wallet\n")
    top = yamledit.set_field(TEXT, (), "name", "Demo: renamed", location_map)
    assert top == TEXT.replace("name: Demo\n", "name: 'Demo: renamed'\n")


def test_set_field_appends_at_end_of_mapping():
    new = yamledit.set_field(TEXT, ("repositories", 0), "is_active", 0, location_map)
    assert new == TEXT.replace("second line.\n", "second line.\n  is_active: 0\n")


def test_rejections(monkeypatch):
    with pytest.raises(ValueError, match="not a sequence"):
        yamledit.append_item(TEXT, ("name",), REPO, location_map)
    with pytest.raises(ValueError, match="one-line scalar"):
        yamledit.set_field(TEXT, ("repositories", 0), "notes", "short", location_map)
    with pytest.raises(ValueError, match="duplicate key"):
        yamledit.append_item(TEXT + "name: again\n", ("repositories",), REPO, location_map)
    monkeypatch.setattr(yamledit, "_dump", lambda data, indent: [" " * indent + "- repo_id: wrong\n"])
    with pytest.raises(ValueError, match="re-parse"):
        yamledit.append_item(TEXT, ("repositories",), REPO, location_map)


@pytest.mark.parametrize("path", sorted((ROOT / "data" / "projects").glob("*.yaml")), ids=lambda p: p.stem)
def test_every_project_file_accepts_an_appended_repository(path):
    text = path.read_text()
    new = yamledit.append_item(text, ("repositories",), REPO, location_map)
    data = yaml.safe_load(text)
    if data["repositories"]:
        cut = new.index("- repo_id: demo/acme/new\n")
        assert new[:cut] == text[:cut]
        assert new[cut:].split("\n", 6)[-1] == text[cut:]
        old = data["repositories"][0].get("purpose")
        first = yamledit.set_field(text, ("repositories", 0), "purpose", "other", location_map, after="role")
        assert yaml.safe_load(first)["repositories"][0]["purpose"] == "other"
        # An existing value is replaced in place; a missing one becomes one new line.
        assert len(first) == len(text) + (len("other") - len(old) if old else len("  purpose: other\n"))
