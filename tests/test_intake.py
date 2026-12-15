"""`cbom intake` (cbom/intake.py, cbom/intake_forms.py): form definitions, Issue body parsing, type
inference, field checks, conversion with point insertion, the temporary compile, the write allow-list
and comment echo sanitising. Uses a small catalogue in tmp_path; the samples in tests/fixtures/intake
are checked against the real catalogue by `cbom intake check` (see CONTRIBUTING)."""
import difflib
import hashlib
import json
import re
import shutil
import sqlite3
import sys
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import yaml

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import validate
from cbom import cli, intake
from cbom import intake_forms as forms

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures" / "intake"
LICENSE = "- [X] 我同意以 CC BY-SA 4.0 授权本次提交的内容 / I license this submission under CC BY-SA 4.0"
CHECKED = "2026-12-15T08:00:00.000000+00:00"

ACME = """# Acme test project: comments and quoting must survive point edits.
project_id: acme
name: Acme
category: L1
website_url: https://acme.example
repositories:
- repo_id: acme/acme-org/acme-node
  repo_url: https://github.com/acme-org/acme-node
  role: node
  primary_lang: Go   # trailing comment
- repo_id: acme/acme-org/acme-sdk
  repo_url: https://github.com/acme-org/acme-sdk
  role: sdk
  purpose: sdk
claims:
- claim_id: acme/existing
  algo_id: sha-256
  repo_id: acme/acme-org/acme-node
  usage_context: "Block hashing"
  source_type: manual_review
  evidence_url: https://github.com/acme-org/acme-node/blob/1111111111111111111111111111111111111111/hash.go#L3
  confidence: high
"""
BETA = """project_id: beta
name: Beta
category: CEX
repositories: []
claims: []
"""
NPM = """- lib_id: pkg:npm/%40noble/curves
  name: '@noble/curves'
  pkg_ecosystem: npm
  is_multi_algo: 1
  mappings:
  - algo_id: ecdsa-secp256k1
    confidence: high
    evidence_url: https://github.com/paulmillr/noble-curves
  - algo_id: ecdsa-p256
    confidence: high
    evidence_url: https://github.com/paulmillr/noble-curves
- lib_id: pkg:npm/js-sha3
  name: js-sha3
  pkg_ecosystem: npm
  mappings:
  - algo_id: keccak-256
    confidence: high
    evidence_url: https://github.com/emn178/js-sha3
"""
PERMALINK = "https://github.com/acme-org/acme-node/blob/" + "a" * 40 + "/crypto/bls.go#L10-L12"


def evidence(pid, slug):
    return dict(project_id=pid, repo_id=f"{pid}/{slug.lower()}", requested_repo=slug, full_name=slug,
                evidence_url="https://api.github.com/repos/" + slug, status=200, checked_at=CHECKED)


@pytest.fixture
def data(tmp_path):
    root = tmp_path / "data"
    for sub in ("projects", "libs", "scans", "reviewed"):
        (root / sub).mkdir(parents=True)
    shutil.copy(ROOT / "data" / "algorithms.yaml", root / "algorithms.yaml")
    (root / "projects" / "acme.yaml").write_text(ACME)
    (root / "projects" / "beta.yaml").write_text(BETA)
    (root / "libs" / "npm.yaml").write_text(NPM)
    rows = [evidence("acme", "acme-org/acme-node"), evidence("acme", "acme-org/acme-sdk")]
    (root / "scans" / "repository_evidence.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))
    return root


def snapshot(folder):
    return {p: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.rglob("*")) if p.is_file()}


def body(kind, **values):
    """An Issue body as GitHub renders the form: every field, `_No response_` when empty."""
    form = forms.load_form(kind, ROOT)
    parts = []
    for field in form.fields:
        value = values.get(field.id)
        if field.type == "checkboxes":
            ticked = values.get(field.id, True)
            value = "\n".join(f"- [{'X' if ticked else ' '}] {o}" for o in field.options)
        parts.append(f"### {field.label}\n\n{value if value else forms.NO_RESPONSE}\n")
    return "\n".join(parts)


def run_cli(tmp_path, capsys, command, text, *extra, data_dir=None):
    path = tmp_path / f"body-{len(list(tmp_path.glob('body-*')))}.md"
    path.write_text(text, encoding="utf-8")
    argv = ["intake", command, "--body-file", str(path), *extra]
    if data_dir is not None:
        argv += ["--data-dir", str(data_dir)]
    code = cli.main(argv)
    out = capsys.readouterr()
    return code, out.out, out.err


def check_json(tmp_path, capsys, data, text, *extra):
    code, out, err = run_cli(tmp_path, capsys, "check", text, "--offline", "--json", *extra, data_dir=data)
    return code, json.loads(out)


def codes(summary):
    return {(e["field"], e["code"]) for e in summary["errors"]}


def compile_ok(data):
    with closing(sqlite3.connect(":memory:")) as db:
        validate.compile_catalogue(db, data)
        return db.execute("SELECT * FROM security_leads ORDER BY lead_id").fetchall()


DEPENDENCY = dict(project_id="acme", repo_url="https://github.com/acme-org/acme-node", package="pkg:npm/%40noble/curves",
                  algo_ids="bls12-381-signature", usage_context="BLS signatures in the node",
                  evidence_permalink=PERMALINK, quote="sig := bls.Sign(sk, msg)")
SECURITY = dict(project_id="acme", affected="pkg:npm/js-sha3\nsha-256\nhttps://github.com/acme-org/acme-sdk",
                summary="A public advisory about js-sha3.", published="2026-01-08",
                evidence="https://github.com/advisories/GHSA-0000-0000-0000\nhttps://nvd.nist.gov/vuln/detail/CVE-0")
PROJECT = dict(project_id="gamma", name="Gamma Wallet", category="Wallet", website_url="https://gamma.example",
               repos="https://github.com/gamma-org/gamma-wallet | wallet\nhttps://github.com/gamma-org/gamma-mpc/ | key_management",
               tags="hardware_wallet, mpc", affiliation="beta | owned_by | https://beta.example/about")


# ---------- forms ----------

def test_forms_match_the_schemas_and_carry_their_labels():
    rules = intake.schema_rules(ROOT)
    defs = forms.load_forms(ROOT)
    assert set(defs) == set(forms.KINDS)
    for kind, form in defs.items():
        doc = yaml.safe_load(form.path.read_text(encoding="utf-8"))
        assert doc["labels"] == ["intake", f"intake:{kind}"]
        assert "license_ack" in form.by_id and form.by_id["license_ack"].required
        assert all(" / " in f.label for f in form.fields), "labels are bilingual"
    project, dependency, mapping = defs["project"], defs["dependency"], defs["mapping"]
    assert list(project.by_id["category"].options) == rules["category"]
    assert list(project.by_id["tags"].options) == rules["tags"]
    assert list(dependency.by_id["pkg_ecosystem"].options) == rules["ecosystem"]
    assert list(mapping.by_id["target_type"].options) == list(intake.MAPPING_TARGETS)
    assert list(mapping.by_id["action"].options) == list(intake.ACTIONS)
    assert defs["security"].by_id["public_ack"].required
    # Every converter field read with v["..."] / v.get("...") exists in its form.
    source = Path(intake.__file__).read_text()
    for kind, form in defs.items():
        fn = source.split(f"def convert_{kind}(")[1].split("\ndef ")[0]
        used = set(re.findall(r'v(?:\.get\(|, )"([a-z_]+)"', fn))
        used |= set(re.findall(r'ctx\.(?:text|links|ack)\(v, "([a-z_]+)"', fn))
        assert used <= set(form.by_id), (kind, used - set(form.by_id))


def test_config_and_labels_file():
    config = yaml.safe_load((ROOT / ".github" / "ISSUE_TEMPLATE" / "config.yml").read_text(encoding="utf-8"))
    assert config["blank_issues_enabled"] is True
    assert any(link["url"].endswith("/SECURITY.md") for link in config["contact_links"])
    labels = {row["name"] for row in yaml.safe_load((ROOT / ".github" / "labels.yml").read_text())}
    assert labels == {"intake", "intake:project", "intake:dependency", "intake:security", "intake:mapping",
                      "intake:accepted", "intake:invalid", "needs-manual-edit"}
    assert "Security contact email: not yet provided (TODO: maintainers)" in (ROOT / "SECURITY.md").read_text()


# ---------- parsing ----------

def test_parse_no_response_checkboxes_crlf_and_unknown_headings():
    form = forms.load_form("security", ROOT)
    text = body("security", project_id="acme", affected="sha-256\n### not a label, still text", summary="s",
                published="2026-01-08", evidence="https://x.example", public_ack=False)
    text = text.replace("\n", "\r\n") + "\r\n### Extra heading / 额外\r\n\r\nignored\r\n"
    values = forms.parse(text, form)
    assert values["project_id"] == "acme"
    assert values["affected"] == "sha-256\n### not a label, still text"
    assert values["public_ack"] == []
    assert values["license_ack"] == [form.by_id["license_ack"].options[0]]
    assert "Extra heading" not in json.dumps(values, ensure_ascii=False)
    empty = forms.parse(body("security"), form)
    assert empty["summary"] == "" and empty["evidence"] == ""


def test_samples_parse_and_infer_their_kind():
    defs = forms.load_forms(ROOT)
    args = type("A", (), dict(kind=None, labels=None))
    for kind in forms.KINDS:
        text = (FIXTURES / f"{kind}.md").read_text(encoding="utf-8")
        assert intake.choose_kind(args, text, defs) == kind
        values = forms.parse(text, defs[kind])
        assert values["license_ack"], kind
    assert intake.choose_kind(args, (FIXTURES / "invalid-kind.md").read_text(), defs) is None


def test_kind_from_labels():
    defs = forms.load_forms(ROOT)
    def kind(labels):
        return intake.choose_kind(type("A", (), dict(kind=None, labels=json.dumps(labels))), "", defs)
    assert kind(["intake", "intake:dependency", "intake:accepted", "intake:invalid"]) == "dependency"
    assert kind(["intake", "intake:dependency", "intake:mapping"]) is None
    assert kind(["intake"]) is None
    with pytest.raises(intake.EnvironmentProblem):
        intake.choose_kind(type("A", (), dict(kind=None, labels="{")), "", defs)


def test_kind_ambiguous_exits_1(tmp_path, capsys, data):
    code, summary = check_json(tmp_path, capsys, data, (FIXTURES / "invalid-kind.md").read_text())
    assert code == 1 and codes(summary) == {("kind", "kind_ambiguous")}
    code, summary = check_json(tmp_path, capsys, data, body("dependency", **DEPENDENCY), "--labels",
                               json.dumps(["intake", "intake:dependency", "intake:security"]))
    assert code == 1 and ("kind", "kind_ambiguous") in codes(summary)


# ---------- field checks (AC-8 invalid cases) ----------

@pytest.mark.parametrize("kind, values, expected", [
    ("project", dict(PROJECT, repos="http://github.com/gamma-org/gamma-wallet | wallet"), ("repos[1].url", "not_https")),
    ("project", dict(PROJECT, project_id="../../etc/gamma"), ("project_id", "invalid")),
    ("project", dict(PROJECT, repos="https://github.com/gamma-org/gamma-wallet | miner"), ("repos[1].purpose", "not_allowed")),
    ("project", dict(PROJECT, name="x" * 81), ("name", "too_long")),
    ("project", dict(PROJECT, category=""), ("category", "required")),
    ("project", dict(PROJECT, affiliation="nobody | owned_by | https://x.example"), ("affiliation[1].project_id", "unknown_project")),
    ("project", dict(PROJECT, project_id="acme", name="", category="", website_url="", tags="", affiliation="",
                     repos="https://github.com/acme-org/acme-node | node_client"), ("repos[1].url", "registered")),
    ("project", dict(PROJECT, project_id="acme", repos="https://github.com/acme-org/x | sdk"), ("name", "new_project_only")),
    ("project", dict(PROJECT, evidence="ftp://x.example/a"), ("evidence[1]", "not_https")),
    ("project", dict(PROJECT, license_ack=False), ("license_ack", "unchecked")),
    ("dependency", dict(DEPENDENCY, algo_ids="bls12-381-signature, not-an-algorithm"), ("algo_ids", "unknown_algo")),
    ("dependency", dict(DEPENDENCY, algo_ids="sha-256 sha-512 md5 sha-1 blake3 keccak-256"), ("algo_ids", "too_many")),
    ("dependency", dict(DEPENDENCY, usage_context="x" * 201), ("usage_context", "too_long")),
    ("dependency", dict(DEPENDENCY, usage_context=""), ("usage_context", "required")),
    ("dependency", dict(DEPENDENCY, quote="q" * 501), ("quote", "too_long")),
    ("dependency", dict(DEPENDENCY, project_id="nobody"), ("project_id", "unknown_project")),
    ("dependency", dict(DEPENDENCY, repo_url="https://github.com/acme-org/elsewhere"), ("repo_url", "unknown_repo")),
    ("dependency", dict(DEPENDENCY, package="pkg:npm/@noble/curves"), ("package", "invalid")),
    ("dependency", dict(DEPENDENCY, package="pkg:github/acme-org/bls"), ("pkg_ecosystem", "required_new_lib")),
    ("dependency", dict(DEPENDENCY, package="pkg:npm/blst", pkg_ecosystem="cargo"), ("pkg_ecosystem", "mismatch")),
    ("dependency", dict(DEPENDENCY, evidence_permalink=PERMALINK.replace("acme-node", "other")), ("evidence_permalink", "mismatch")),
    ("dependency", dict(DEPENDENCY, evidence_permalink="https://github.com/acme-org/acme-node/blob/main/a.go#L1"),
     ("evidence_permalink", "invalid")),
    ("dependency", dict(DEPENDENCY, evidence_permalink=PERMALINK.replace("#L", "\\#L")), ("evidence_permalink", "invalid")),
    ("mapping", dict(target_type="lib_mapping", target_id="pkg:npm/js-sha3", action="add", value="ecdsa",
                     evidence="https://x.example/a\\#L1"), ("evidence[1]", "not_https")),
    ("security", dict(SECURITY, published=(datetime.now(timezone.utc) + timedelta(days=2)).date().isoformat()),
     ("published", "future_date")),
    ("security", dict(SECURITY, published="08/01/2026"), ("published", "invalid")),
    ("security", dict(SECURITY, evidence=""), ("evidence", "required")),
    ("security", dict(SECURITY, evidence="\n".join(f"https://x.example/{i}" for i in range(11))), ("evidence", "too_many")),
    ("security", dict(SECURITY, affected="no-such-algo"), ("affected[1]", "unknown_algo")),
    ("security", dict(SECURITY, summary="s" * 2001), ("summary", "too_long")),
    ("security", dict(SECURITY, public_ack=False), ("public_ack", "unchecked")),
    ("mapping", dict(target_type="lib_mapping", target_id="pkg:npm/js-sha3", action="add", value="ecdsa",
                     evidence=""), ("evidence", "required")),
    ("mapping", dict(target_type="lib_mapping", target_id="pkg:npm/none", action="add", value="ecdsa",
                     evidence="https://x.example"), ("target_id", "unknown_target")),
    ("mapping", dict(target_type="lib_mapping", target_id="pkg:npm/js-sha3", action="add", value="keccak-256",
                     evidence="https://x.example"), ("value", "already_mapped")),
    ("mapping", dict(target_type="lib_mapping", target_id="pkg:npm/js-sha3", action="set", value="ecdsa",
                     evidence="https://x.example"), ("action", "unsupported")),
    ("mapping", dict(target_type="repo_purpose", target_id="acme/acme-org/acme-sdk", action="set", value="sdk",
                     evidence="https://x.example"), ("value", "unchanged")),
    ("mapping", dict(target_type="project_category", target_id="acme", action="set", value="Bank",
                     evidence="https://x.example"), ("value", "not_allowed")),
])
def test_field_errors(tmp_path, capsys, data, kind, values, expected):
    before = snapshot(data)
    code, summary = check_json(tmp_path, capsys, data, body(kind, **values), "--kind", kind)
    assert code == 1
    assert expected in codes(summary), summary["errors"]
    error = next(e for e in summary["errors"] if (e["field"], e["code"]) == expected)
    assert error["message_zh"] and error["message_en"]
    assert snapshot(data) == before


def test_body_over_20000_bytes(tmp_path, capsys, data):
    code, summary = check_json(tmp_path, capsys, data, body("security", **dict(SECURITY, summary="长" * 7000)),
                               "--kind", "security")
    assert code == 1 and codes(summary) == {("body", "body_too_large")}


# ---------- conversion, temporary compile, apply ----------

def inserted_only(old, new):
    """True if new is old plus inserted lines: every original byte survives in order."""
    ops = difflib.SequenceMatcher(a=old.splitlines(True), b=new.splitlines(True), autojunk=False).get_opcodes()
    return all(tag in ("equal", "insert") for tag, *_ in ops) and any(tag == "insert" for tag, *_ in ops)


def test_dependency_check_leaves_the_tree_and_apply_inserts_claims(tmp_path, capsys, data):
    text = body("dependency", **dict(DEPENDENCY, algo_ids="bls12-381-signature, bls12-381-pairing",
                                     package="pkg:cargo/blst-intake"))
    before = snapshot(data)
    code, out, _ = run_cli(tmp_path, capsys, "check", text, "--kind", "dependency", "--offline", "--dry-run",
                           data_dir=data)
    assert code == 0, out
    assert out.startswith(intake.MARKER)
    assert "compile_catalogue" in out and "+++ b/data/projects/acme.yaml" in out and "/dev/null" in out
    assert "acme/intake-0-1" in out and "intake_issue" not in out
    assert snapshot(data) == before
    original = (data / "projects" / "acme.yaml").read_text()
    code, out, _ = run_cli(tmp_path, capsys, "apply", text, "--issue", "42", "--offline", data_dir=data)
    assert code == 0, out
    new = (data / "projects" / "acme.yaml").read_text()
    assert inserted_only(original, new) and new.startswith(original)
    doc = yaml.safe_load(new)
    claims = {c["claim_id"]: c for c in doc["claims"]}
    assert claims["acme/intake-42-1"] == dict(
        claim_id="acme/intake-42-1", algo_id="bls12-381-signature", repo_id="acme/acme-org/acme-node",
        usage_context="BLS signatures in the node", source_type="manual_review", evidence_url=PERMALINK,
        confidence="medium", verbatim_quote="sig := bls.Sign(sk, msg)", intake_issue=42)
    assert claims["acme/intake-42-2"]["algo_id"] == "bls12-381-pairing"
    lib = yaml.safe_load((data / "libs" / "cargo.yaml").read_text())[-1]
    assert lib == dict(lib_id="pkg:cargo/blst-intake", name="blst-intake", pkg_ecosystem="cargo", is_multi_algo=1,
                       mappings=[dict(algo_id=a, confidence="low", evidence_url=PERMALINK, notes="intake #42")
                                 for a in ("bls12-381-signature", "bls12-381-pairing")])
    compile_ok(data)
    with closing(sqlite3.connect(":memory:")) as db:
        validate.compile_catalogue(db, data)
        assert db.execute("SELECT intake_issue FROM project_algo_claims WHERE claim_id = 'acme/intake-42-1'").fetchone() == (42,)


def test_apply_dry_run_writes_nothing(tmp_path, capsys, data):
    before = snapshot(data)
    code, out, _ = run_cli(tmp_path, capsys, "apply", body("security", **SECURITY), "--issue", "4", "--dry-run",
                           data_dir=data)
    assert code == 0 and "+++ b/data/leads/security/acme-4.yaml" in out and "wrote " not in out
    assert snapshot(data) == before


def test_new_library_is_appended_to_an_existing_ecosystem_file(tmp_path, capsys, data):
    original = (data / "libs" / "npm.yaml").read_text()
    code, out, _ = run_cli(tmp_path, capsys, "apply", body("dependency", **dict(DEPENDENCY, package="pkg:npm/%40acme/bls")),
                           "--issue", "7", "--offline", data_dir=data)
    assert code == 0, out
    new = (data / "libs" / "npm.yaml").read_text()
    assert new.startswith(original) and inserted_only(original, new)
    assert yaml.safe_load(new)[-1]["name"] == "@acme/bls"


def test_existing_library_is_not_touched(tmp_path, capsys, data):
    code, out, _ = run_cli(tmp_path, capsys, "check", body("dependency", **DEPENDENCY), "--offline", "--dry-run",
                           data_dir=data)
    assert code == 0, out
    assert "data/libs/" not in out


def test_new_project_offline_check_and_refused_offline_apply(tmp_path, capsys, data):
    code, out, _ = run_cli(tmp_path, capsys, "check", body("project", **PROJECT), "--offline", "--dry-run", data_dir=data)
    assert code == 0, out
    assert "--offline" in out and "/dev/null" in out and "+++ b/data/projects/gamma.yaml" in out
    assert not (data / "projects" / "gamma.yaml").exists()
    assert "unverified_repos" not in out
    code, out, err = run_cli(tmp_path, capsys, "apply", body("project", **PROJECT), "--issue", "3", "--offline",
                             data_dir=data)
    assert code == 2 and "without --offline" in err
    assert not (data / "projects" / "gamma.yaml").exists()


def test_existing_project_mapping_edits_change_only_their_lines(tmp_path, capsys, data):
    original = (data / "projects" / "acme.yaml").read_text()
    text = body("mapping", target_type="repo_purpose", target_id="acme/acme-org/acme-node", action="set",
                value="node_client", evidence="https://github.com/acme-org/acme-node")
    code, out, _ = run_cli(tmp_path, capsys, "apply", text, "--issue", "5", data_dir=data)
    assert code == 0, out
    new = (data / "projects" / "acme.yaml").read_text()
    assert inserted_only(original, new)
    assert "  purpose: node_client\n" in new
    text = body("mapping", target_type="project_category", target_id="acme", action="set", value="L2",
                evidence="https://acme.example/l2")
    assert run_cli(tmp_path, capsys, "apply", text, "--issue", "6", data_dir=data)[0] == 0
    newer = (data / "projects" / "acme.yaml").read_text()
    changed = [(a, b) for a, b in zip(new.splitlines(), newer.splitlines()) if a != b]
    assert changed == [("category: L1", "category: L2")] and len(new.splitlines()) == len(newer.splitlines())
    compile_ok(data)


def test_lib_mapping_add_sets_is_multi_algo(tmp_path, capsys, data):
    text = body("mapping", target_type="lib_mapping", target_id="pkg:npm/js-sha3", action="add", value="sha3-256",
                evidence="https://github.com/emn178/js-sha3/blob/" + "b" * 40 + "/README.md#L5")
    assert run_cli(tmp_path, capsys, "apply", text, "--issue", "8", data_dir=data)[0] == 0
    lib = yaml.safe_load((data / "libs" / "npm.yaml").read_text())[1]
    assert lib["is_multi_algo"] == 1 and lib["mappings"][-1] == dict(
        algo_id="sha3-256", confidence="low", evidence_url="https://github.com/emn178/js-sha3/blob/" + "b" * 40 +
        "/README.md#L5", notes="intake #8")
    compile_ok(data)


def test_manual_corrections_go_to_the_tsv(tmp_path, capsys, data):
    text = body("mapping", target_type="claim", target_id="acme/existing", action="remove",
                value="wrong\talgorithm", evidence="https://acme.example/fix")
    code, out, _ = run_cli(tmp_path, capsys, "apply", text, "--issue", "9", "--json", data_dir=data)
    assert code == 0
    summary = json.loads(out)
    assert summary["manual_edit"] is True and summary["files"] == ["data/reviewed/intake_corrections.tsv"]
    assert summary["subject"] == "acme/existing"
    rows = (data / "reviewed" / "intake_corrections.tsv").read_text().splitlines()
    assert rows == [intake.CORRECTIONS_HEADER.strip(), "9\tclaim\tacme/existing\tremove\twrong algorithm\thttps://acme.example/fix"]


def test_security_lead_file_and_table(tmp_path, capsys, data):
    code, out, _ = run_cli(tmp_path, capsys, "apply", body("security", **SECURITY), "--issue", "11", data_dir=data)
    assert code == 0, out
    text = (data / "leads" / "security" / "acme-11.yaml").read_text()
    assert "&id" not in text and "*id" not in text  # no YAML anchors in data files
    leads = yaml.safe_load(text)
    assert [(lead["lead_id"], lead["affected_kind"], lead["affected_id"]) for lead in leads] == [
        ("acme-11-1", "library", "pkg:npm/js-sha3"), ("acme-11-2", "algorithm", "sha-256"),
        ("acme-11-3", "repository", "acme/acme-org/acme-sdk")]
    assert leads[0]["published"] == "2026-01-08" and leads[0]["intake_issue"] == 11
    rows = compile_ok(data)
    assert len(rows) == 3 and json.loads(rows[0][6]) == SECURITY["evidence"].split("\n")
    code, summary = check_json(tmp_path, capsys, data, body("security", **SECURITY), "--kind", "security")
    assert code == 0  # the check uses issue 0, so it does not collide with #11


def test_security_lead_loader_errors(data):
    (data / "leads" / "security").mkdir(parents=True)
    lead = dict(lead_id="acme-1-1", project_id="acme", affected_kind="repository", affected_id="acme/acme-org/nope",
                summary="s", published="2026-01-01", reference_urls=["https://x.example"])
    path = data / "leads" / "security" / "acme-1.yaml"
    path.write_text(yaml.safe_dump([lead], sort_keys=False))
    with pytest.raises(ValueError, match=r"acme-1\.yaml:\d+: affected_id: no repository"):
        compile_ok(data)
    path.write_text(yaml.safe_dump([dict(lead, affected_kind="library", affected_id="pkg:npm/x")], sort_keys=False)
                    .replace("'2026-01-01'", "2026-01-01"))
    with pytest.raises(ValueError, match="published"):
        compile_ok(data)
    (data / "leads" / "security" / "beta-1.yaml").write_text(path.read_text().replace("2026-01-01", "'2026-01-01'"))
    path.unlink()
    with pytest.raises(ValueError, match="file name must start with the project id"):
        compile_ok(data)


def test_compile_failure_is_reported(tmp_path, capsys, data):
    bad = data / "libs" / "npm.yaml"
    bad.write_text(NPM.replace("  is_multi_algo: 1\n", ""))  # the existing catalogue no longer compiles
    code, summary = check_json(tmp_path, capsys, data, body("dependency", **DEPENDENCY), "--kind", "dependency")
    assert code == 1 and ("draft", "compile_failed") in codes(summary)
    message = next(e["message_en"] for e in summary["errors"] if e["code"] == "compile_failed")
    assert "data/libs/npm.yaml" in message and "cbom-intake-" not in message


# ---------- online repository checks (GitHub API replaced) ----------

@pytest.fixture
def github(monkeypatch):
    import add_repos  # noqa: F401
    drp = sys.modules["discover_project_repos"]
    responses = {}

    def meta(full, **extra):
        data = dict(full_name=full, archived=False, disabled=False, private=False, size=10,
                    pushed_at="2026-12-01T00:00:00Z", fork=False, default_branch="main", language="Rust",
                    stargazers_count=3)
        responses[drp.metadata(full).lower()] = dict(route=drp.metadata(full), status=200, checked_at=CHECKED,
                                             data=dict(data, **extra))
    monkeypatch.setattr(drp, "TOKEN", "test")
    monkeypatch.setattr(drp, "api", lambda route: responses.get(route.lower()) or
                        dict(route=route, status=404, checked_at=CHECKED, data={}))
    monkeypatch.setattr(drp, "structure", lambda m: ([], "src/lib.rs", "f" * 40))
    return meta


def test_online_project_writes_evidence_and_fork_relation(tmp_path, capsys, data, github):
    github("Gamma-Org/gamma-wallet")
    github("gamma-org/gamma-mpc", fork=True, parent=dict(full_name="acme-org/acme-node"))
    original = (data / "scans" / "repository_evidence.jsonl").read_text()
    text = body("project", **dict(PROJECT, fork_reason="Gamma ships its MPC signer from this fork."))
    code, out, _ = run_cli(tmp_path, capsys, "apply", text, "--issue", "12", data_dir=data)
    assert code == 0, out
    doc = yaml.safe_load((data / "projects" / "gamma.yaml").read_text())
    assert doc["tags"] == ["hardware_wallet", "mpc"]
    assert doc["affiliations"] == [dict(project_id="beta", relation="owned_by", source_url="https://beta.example/about")]
    assert [r["repo_url"] for r in doc["repositories"]] == ["https://github.com/Gamma-Org/gamma-wallet",
                                                            "https://github.com/gamma-org/gamma-mpc"]
    assert doc["repositories"][1]["notes"] == "Gamma ships its MPC signer from this fork."
    evidence = (data / "scans" / "repository_evidence.jsonl").read_text()
    assert evidence.startswith(original)
    rows = [json.loads(line) for line in evidence.splitlines()[2:]]
    assert [r["evidence_url"] for r in rows] == ["https://api.github.com/repos/Gamma-Org/gamma-wallet",
                                                 "https://api.github.com/repos/gamma-org/gamma-mpc"]
    relation = json.loads((data / "scans" / "repo_relations.jsonl").read_text())
    assert relation["target_repo_id"] == "acme/acme-org/acme-node" and relation["relation_type"] == "fork_of"
    compile_ok(data)
    assert not (data / "staging").exists()  # API responses are cached outside the working tree


def test_online_project_errors(tmp_path, capsys, data, github):
    github("gamma-org/gamma-wallet-renamed")
    github("gamma-org/gamma-mpc", fork=True, parent=dict(full_name="acme-org/acme-node"))
    text = body("project", **dict(PROJECT, repos="https://github.com/gamma-org/gamma-wallet | wallet\n"
                                                 "https://github.com/gamma-org/gamma-mpc | key_management"))
    code, out, _ = run_cli(tmp_path, capsys, "check", text, "--json", data_dir=data)
    assert code == 1
    assert codes(json.loads(out)) == {("repos[1].url", "not_found"), ("fork_reason", "fork_reason_required")}


def test_github_outage_exits_2(tmp_path, capsys, data, github, monkeypatch):
    drp = sys.modules["discover_project_repos"]
    def down(route):
        raise RuntimeError("GitHub core quota exhausted")
    monkeypatch.setattr(drp, "api", down)
    code, out, err = run_cli(tmp_path, capsys, "check", body("project", **PROJECT), data_dir=data)
    assert code == 2 and "GitHub API unavailable" in err


# ---------- allow-list ----------

@pytest.mark.parametrize("rel", ["../outside.yaml", "algorithms.yaml", "scans/scope.json", "projects/../algorithms.yaml",
                                 "projects/sub/x.yaml", "/etc/passwd", "kb/scoring.yaml", "reviewed/unverified_repos.txt",
                                 "libs/../../x.yaml"])
def test_allow_list_refuses(data, rel):
    before = snapshot(data.parent)
    with pytest.raises(intake.PathNotAllowed):
        intake.safe_write(data, rel, "x")
    assert snapshot(data.parent) == before


def test_allow_list_refuses_a_symlinked_directory_leading_out(tmp_path, data):
    outside = tmp_path / "outside"
    outside.mkdir()
    (data / "leads").symlink_to(outside)
    with pytest.raises(intake.PathNotAllowed):
        intake.safe_write(data, "leads/security/acme-1.yaml", "x")
    assert not any(outside.rglob("*"))


def test_overlay_replaces_symlinks_instead_of_writing_through(tmp_path, data):
    (tmp_path / "overlay").mkdir()
    overlay = intake.Overlay(data, tmp_path / "overlay")
    original = (data / "projects" / "acme.yaml").read_text()
    intake.safe_write(overlay.root, "projects/acme.yaml", "changed\n", prepare=overlay.prepare)
    intake.safe_write(overlay.root, "leads/security/acme-1.yaml", "new\n", prepare=overlay.prepare)
    assert (data / "projects" / "acme.yaml").read_text() == original
    assert (overlay.root / "projects" / "acme.yaml").read_text() == "changed\n"
    assert (overlay.root / "projects" / "beta.yaml").is_symlink()
    assert not (data / "leads").exists()


def test_a_converter_writing_outside_the_allow_list_exits_3(tmp_path, capsys, data, monkeypatch):
    def rogue(ctx, values, draft):
        draft.write("kb/scoring.yaml", "x: 1\n")
    monkeypatch.setitem(intake.CONVERTERS, "mapping", rogue)
    before = snapshot(data)
    text = body("mapping", target_type="claim", target_id="acme/existing", action="remove", evidence="https://x.example")
    code, summary = check_json(tmp_path, capsys, data, text)
    assert code == 3 and ("draft", "path_not_allowed") in codes(summary)
    code, out, err = run_cli(tmp_path, capsys, "apply", text, "--issue", "1", data_dir=data)
    assert code == 3
    assert snapshot(data) == before


# ---------- echo sanitising (comment report) ----------

def test_echo():
    assert intake.echo("plain") == "`plain`"
    assert intake.echo("a`b") == "`aˋb`"
    assert intake.echo("hi @octocat") == "`hi @\u200boctocat`"
    assert intake.echo("one\ntwo\r\nthree") == "`one two  three`"
    long = intake.echo("x" * 200)
    assert long == "`" + "x" * 120 + "…`"
    assert intake.echo("") == "(empty)"
    assert intake.echo(["a", "b"]) == "`a; b`"


def test_report_echoes_sanitised_values(tmp_path, capsys, data):
    text = body("dependency", **dict(DEPENDENCY, usage_context="ping @maintainer ``x`` [link](https://evil.example)\n"
                                     "<img src=x>", quote="y" * 600))
    report = tmp_path / "report.md"
    code, out, _ = run_cli(tmp_path, capsys, "check", text, "--offline", "--report", str(report), data_dir=data)
    assert code == 1  # the quote is too long
    written = report.read_text()
    assert written == out and written.startswith(intake.MARKER + "\n")
    line = next(l for l in written.splitlines() if "(`usage_context`)" in l)
    assert "@\u200bmaintainer" in line and "`" + "ping" in line and "ˋˋxˋˋ" in line and "\n" not in line
    assert "@maintainer" not in written
    quote = next(l for l in written.splitlines() if "(`quote`)" in l)
    assert quote.endswith("y" * 120 + "…`")


def test_not_a_checkout_exits_2(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv("CBOM_ROOT", str(tmp_path))
    (tmp_path / "b.md").write_text("x")
    assert cli.main(["intake", "check", "--body-file", str(tmp_path / "b.md"), "--offline"]) == 2
    assert "intake requires a crypto-cbom checkout" in capsys.readouterr().err
