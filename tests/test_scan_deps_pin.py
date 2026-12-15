"""scan_deps.py --pin-from-scope / --pin-new / --accept-partial and fetch-vs-parse error kinds.

GitHub is replaced by an in-memory fake (scan_deps.request) and HEAD pinning by scan_deps.pin,
so the tests also prove which requests a run makes."""
import base64
import gzip
import hashlib
import json
import sys
from urllib.parse import unquote

import pytest
import requests
import yaml

import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
import discover_unmapped_libs
import scan_deps

OLD_SHA = "1" * 40
HEAD_SHA = "2" * 40
NEW_SHA = "3" * 40
GOOD = "demo/acme/good"
GONE = "demo/acme/gone"


def oid(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()


def http_error(status, url):
    res = requests.Response()
    res.status_code, res.url, res.reason = status, url, "fake"
    return requests.HTTPError(f"{status} for {url}", response=res)


class Response:
    def __init__(self, content=b"", data=None):
        self.content, self._data = content, data
        self.text = content.decode()

    def json(self):
        return self._data


class FakeGitHub:
    """Trees, raw files and blobs of fake repositories at fixed commits."""

    def __init__(self):
        self.files = {}  # slug -> {path: bytes}
        self.heads = {}  # slug -> HEAD sha
        self.broken_trees = set()
        self.broken_blobs = set()  # paths whose raw and blob downloads return 500
        self.calls = []

    def __call__(self, url, *, raw=False, accept=None):
        self.calls.append(url)
        if raw:
            owner, name, sha, path = url.lstrip("/").split("/", 3)
            path = unquote(path)
            if path in self.broken_blobs:
                raise http_error(500, url)
            return Response(self.files[f"{owner}/{name}"][path])
        if "/git/trees/" in url:
            slug = url.split("/repos/", 1)[1].split("/git/", 1)[0]
            if slug in self.broken_trees:
                raise http_error(404, url)
            tree = [dict(path=p, type="blob", sha=oid(d), mode="100644") for p, d in self.files[slug].items()]
            return Response(data=dict(truncated=False, tree=tree))
        if "/git/blobs/" in url:
            slug, blob = url.split("/repos/", 1)[1].split("/git/blobs/")
            for path, data in self.files[slug].items():
                if oid(data) == blob and path not in self.broken_blobs:
                    return Response(data=dict(content=base64.b64encode(data).decode()))
            raise http_error(500, url)
        raise AssertionError("unexpected request " + url)


class Env:
    def __init__(self, tmp_path, monkeypatch):
        self.data = tmp_path / "data"
        self.scans = self.data / "scans"
        for folder in ("scans", "libs", "reviewed", "projects", "kb"):
            (self.data / folder).mkdir(parents=True)
        (self.data / "libs/pypi.yaml").write_text(
            "- lib_id: pkg:pypi/cryptography\n  name: cryptography\n  pkg_ecosystem: pypi\n  mappings: []\n")
        (self.data / "reviewed/reviewed_noncore.tsv").write_text("")
        self.cache = self.data / "staging/dependencies/full"
        monkeypatch.setattr(scan_deps, "DATA", self.data)
        monkeypatch.setattr(scan_deps, "SCANS", self.scans)
        monkeypatch.setattr(scan_deps, "CACHE", self.cache)
        monkeypatch.setattr(discover_unmapped_libs, "DATA", self.data)
        monkeypatch.setattr(scan_deps, "auth", lambda: None)
        self.github = FakeGitHub()
        monkeypatch.setattr(scan_deps, "request", self.github)
        self.pinned = []

        def pin(slug, cached):
            self.pinned.append(slug)
            return self.github.heads[slug]

        monkeypatch.setattr(scan_deps, "pin", pin)
        self.downloads = []
        download = scan_deps.download

        def recording_download(trees, workers):
            self.downloads.append(download(trees, workers))
            return self.downloads[-1]

        monkeypatch.setattr(scan_deps, "download", recording_download)
        self.monkeypatch = monkeypatch

    def project(self, project_id, repos):
        """repos: [(repo_id, slug, is_active)]"""
        doc = dict(project_id=project_id, repositories=[
            dict(repo_id=rid, repo_url="https://github.com/" + slug, **({} if active else {"is_active": 0}))
            for rid, slug, active in repos])
        (self.data / "projects" / f"{project_id}.yaml").write_text(yaml.safe_dump(doc))

    def baseline(self, scope, manifests=(), edges=()):
        (self.scans / "scope.json").write_text(json.dumps(scope))
        (self.scans / "manifests.jsonl").write_text("".join(json.dumps(r) + "\n" for r in manifests))
        (self.scans / "dep_chain_edges.jsonl").write_text("".join(json.dumps(r) + "\n" for r in edges))

    def digest(self):
        return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(self.scans.iterdir())}

    def scope(self):
        return json.loads((self.scans / "scope.json").read_text())

    def rows(self, name="manifests.jsonl"):
        return [json.loads(line) for line in (self.scans / name).read_text().splitlines()]

    def run(self, capsys, *argv):
        self.monkeypatch.setattr(sys, "argv", ["scan_deps.py", *argv, "--workers", "1"])
        message = ""
        try:
            scan_deps.main()
            code = 0
        except SystemExit as exc:
            code = exc.code if isinstance(exc.code, int) else 1
            message = "" if isinstance(exc.code, int) else str(exc.code)
        out = capsys.readouterr()
        return code, out.out, out.err + message


def record(sha, status="complete", manifests=("requirements.txt",), errors=None, reason=None):
    errors = errors or {}
    return dict(sha=sha, manifests=list(manifests), truncated=False, candidates=["pkg:pypi/cryptography"],
                candidate_manifests={"pkg:pypi/cryptography": 1},
                parsed_manifest_count=len(manifests) - len(errors), errors=errors, status=status, reason=reason)


GONE_RECORD = dict(sha=None, manifests=[], truncated=False, candidates=[], candidate_manifests={},
                   parsed_manifest_count=0, errors={}, status="failed", reason="http_404")
GONE_ROW = dict(repo_id=GONE, package_purl="pkg:pypi/cryptography", dep_type="direct",
                manifest_path="requirements.txt", scanned_commit_sha="9" * 40, dep_id="kept")


@pytest.fixture
def env(tmp_path, monkeypatch):
    env = Env(tmp_path, monkeypatch)
    env.project("demo", [(GOOD, "acme/good", True), (GONE, "acme/gone", False)])
    env.github.files["acme/good"] = {"requirements.txt": b"cryptography==42.0.0\n"}
    env.github.heads["acme/good"] = HEAD_SHA
    env.baseline({GOOD: record(OLD_SHA), GONE: GONE_RECORD}, manifests=[GONE_ROW],
                 edges=[dict(repo_id=GONE, parent_purl="a", child_purl="b", manifest_path="x",
                             scanned_commit_sha="9" * 40)])
    return env


def kinds_match(scope):
    return set(scope["errors"]) == set(scope["error_kinds"])


def test_rescan_uses_scope_sha_and_keeps_inactive_records(env, capsys):
    code, out, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 0, err
    assert env.pinned == [] and not any("/commits/" in c for c in env.github.calls)  # no HEAD request
    scope = env.scope()
    assert scope[GOOD]["sha"] == OLD_SHA and scope[GOOD]["status"] == "complete"
    assert scope[GONE] == GONE_RECORD
    rows = env.rows()
    assert GONE_ROW in rows
    assert {r["scanned_commit_sha"] for r in rows if r["repo_id"] == GOOD} == {OLD_SHA}
    assert [r["repo_id"] for r in env.rows("dep_chain_edges.jsonl")] == [GONE]
    assert f"skipped inactive repository: {GONE}" in out
    assert not any("acme/gone" in c for c in env.github.calls)


def test_active_repo_without_sha_exits_before_requests(env, capsys):
    env.baseline({GOOD: dict(GONE_RECORD), GONE: GONE_RECORD})
    before = env.digest()
    code, _, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 1
    assert f"{GOOD}: scope.json record has no sha" in err
    assert env.digest() == before and env.github.calls == [] and env.pinned == []


def test_new_repo_needs_pin_new(env, capsys):
    env.project("demo", [(GOOD, "acme/good", True), (GONE, "acme/gone", False), ("demo/acme/new", "acme/new", True)])
    env.github.files["acme/new"] = {"pyproject.toml": b'[project]\nname = "n"\ndependencies = ["cryptography"]\n'}
    env.github.heads["acme/new"] = NEW_SHA
    before = env.digest()
    code, _, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 1 and "demo/acme/new: no scope.json record" in err
    assert env.digest() == before and env.github.calls == []
    code, _, err = env.run(capsys, "--all", "--pin-from-scope", "--pin-new")
    assert code == 0, err
    assert env.pinned == ["acme/new"]  # only the new repository is pinned to HEAD
    scope = env.scope()
    assert scope["demo/acme/new"]["sha"] == NEW_SHA and scope[GOOD]["sha"] == OLD_SHA


@pytest.mark.parametrize("argv, message", [
    (["--all", "--pin-new"], "--pin-new requires --pin-from-scope"),
    (["--all", "--accept-partial", GOOD], "--accept-partial requires --pin-from-scope"),
    (["--all", "--pin-from-scope", "--accept-partial", "demo/acme/typo"], "not an active repository"),
    (["--all", "--pin-from-scope", "--accept-partial", GONE], "not an active repository"),
    (["--all", "--pin-from-scope", "--cached"], "cannot be combined with --cached"),
])
def test_argument_errors(env, capsys, argv, message):
    before = env.digest()
    code, _, err = env.run(capsys, *argv)
    assert code == 2 and message in err
    assert env.digest() == before and env.github.calls == []


def test_tree_404_blocks_rescan(env, capsys):
    env.github.broken_trees.add("acme/good")
    before = env.digest()
    code, _, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 1 and f"{GOOD}: complete -> failed: http_404" in err
    assert env.digest() == before
    code, _, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
    assert code == 1 and "accept-partial refused: status=failed" in err
    assert env.digest() == before


def test_partial_that_stays_partial_is_not_worse(env, capsys):
    env.github.files["acme/good"]["foundry.toml"] = b"[profile.default\n"
    env.baseline({GOOD: record(OLD_SHA, "partial", ("foundry.toml", "requirements.txt"),
                               {"foundry.toml": "TOMLDecodeError: x"}, "manifest_read_or_parse_error"),
                  GONE: GONE_RECORD})
    code, out, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
    assert code == 0, err
    assert f"accept-partial unused: {GOOD}" in err
    scope = env.scope()[GOOD]
    assert scope["status"] == "partial" and scope["error_kinds"] == {"foundry.toml": "parse"}


def test_invalid_pyproject_needs_accept_partial(env, capsys):
    env.github.files["acme/good"]["tests/fixtures/bad/pyproject.toml"] = b"[project\nname = 1\n"
    before = env.digest()
    code, _, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 1 and f"{GOOD}: complete -> partial: tests/fixtures/bad/pyproject.toml: TOMLDecodeError" in err
    assert env.digest() == before
    code, out, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
    assert code == 0, err
    assert f"accepted partial: {GOOD} (1 parse errors)" in out
    scope = env.scope()[GOOD]
    assert scope["status"] == "partial" and scope["sha"] == OLD_SHA
    assert scope["error_kinds"] == {"tests/fixtures/bad/pyproject.toml": "parse"} and kinds_match(scope)


def test_download_failure_is_never_accepted(env, capsys):
    env.github.files["acme/good"]["pyproject.toml"] = b'[project]\nname = "x"\n'
    env.github.broken_blobs.add("pyproject.toml")
    before = env.digest()
    code, _, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
    assert code == 1 and "accept-partial refused: fetch error: pyproject.toml" in err
    assert oid(b'[project]\nname = "x"\n') in env.downloads[-1]
    assert env.digest() == before


def test_accept_partial_unused_for_complete_repo(env, capsys):
    code, _, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
    assert code == 0 and f"accept-partial unused: {GOOD}" in err


def test_project_scan_of_new_repo_with_invalid_fixture(env, capsys):
    env.project("demo", [(GOOD, "acme/good", True), (GONE, "acme/gone", False), ("demo/acme/new", "acme/new", True)])
    env.github.files["acme/new"] = {"requirements.txt": b"cryptography\n", "fixture/pyproject.toml": b"[x\n"}
    env.github.heads["acme/new"] = NEW_SHA
    before = env.digest()
    code, _, err = env.run(capsys, "--project", "demo", "--pin-from-scope", "--pin-new")
    assert code == 1 and "Incomplete scan" in err
    assert env.digest() == before
    code, out, err = env.run(capsys, "--project", "demo", "--pin-from-scope", "--pin-new",
                             "--accept-partial", "demo/acme/new")
    assert code == 0, err
    assert "accepted partial: demo/acme/new" in out
    scope = env.scope()
    assert scope["demo/acme/new"]["status"] == "partial" and scope[GONE] == GONE_RECORD
    assert GONE_ROW in env.rows()


def test_utf16_requirements_is_a_parse_error_cold_and_warm(env, capsys):
    data = b"\xff\xfe" + "cryptography\n".encode("utf-16-le")
    env.github.files["acme/good"]["sub/requirements.txt"] = data
    before = env.digest()
    code, _, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 1 and "ManifestDecodeError: not UTF-8 at byte" in err
    assert env.digest() == before
    blob = scan_deps.blob_path(oid(data))
    assert blob.exists() and oid(data) not in env.downloads[-1]  # download() never decodes
    blob.unlink()
    results = []
    for _ in range(2):  # first run downloads the blob (cold), second reads it from the cache (warm)
        cached = blob.exists()
        env.baseline({GOOD: record(OLD_SHA), GONE: GONE_RECORD}, manifests=[GONE_ROW])
        code, _, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
        assert code == 0, err
        scope = env.scope()[GOOD]
        assert scope["errors"]["sub/requirements.txt"].startswith("ManifestDecodeError: not UTF-8 at byte")
        assert oid(data) not in env.downloads[-1]
        results.append((cached, scope["error_kinds"]))
    assert [cached for cached, _ in results] == [False, True]
    assert results[0][1] == results[1][1] == {"sub/requirements.txt": "parse"}


def test_prescan_invalid_package_json_is_a_parse_error(env, capsys):
    env.github.files["acme/good"]["test/fixture/package.json"] = b"{invalid"
    code, _, err = env.run(capsys, "--all", "--pin-from-scope")
    assert code == 1 and "test/fixture/package.json: JSONDecodeError" in err
    code, _, err = env.run(capsys, "--all", "--pin-from-scope", "--accept-partial", GOOD)
    assert code == 0, err
    scope = env.scope()[GOOD]
    assert scope["error_kinds"] == {"test/fixture/package.json": "parse"} and kinds_match(scope)


# scan_repo and blob helpers

def scan(env, files, downloads=None, sha=OLD_SHA):
    entries = {p: [oid(d), "100644"] for p, d in files.items()}
    env.github.files["acme/unit"] = files
    return scan_deps.scan_repo("acme/unit", (sha, entries, None), downloads or {},
                               lambda pkg: True, {"pkg:pypi/cryptography"}, {})[0]


def test_scan_repo_fetch_500_is_fetch(env):
    env.github.broken_blobs.add("requirements.txt")
    scope = scan(env, {"requirements.txt": b"cryptography\n", "go.mod": b"module x\n"})
    assert scope["status"] == "partial" and scope["error_kinds"] == {"requirements.txt": "fetch"}
    assert scope["errors"]["requirements.txt"] == "FetchError: http_500" and kinds_match(scope)


def test_scan_repo_download_error_is_fetch(env):
    data = b"cryptography\n"
    scope = scan(env, {"requirements.txt": data, "go.mod": b"module x\n"}, {oid(data): "http_502"})
    assert scope["error_kinds"] == {"requirements.txt": "fetch"} and kinds_match(scope)


def test_scan_repo_corrupt_blob_cache_is_fetch(env):
    data = b"cryptography\n"
    path = scan_deps.blob_path(oid(data))
    path.parent.mkdir(parents=True)
    path.write_bytes(gzip.compress(data)[:12])  # truncated gzip
    scope = scan(env, {"requirements.txt": data, "go.mod": b"module x\n"})
    assert scope["error_kinds"] == {"requirements.txt": "fetch"} and kinds_match(scope)
    assert str(path) in scope["errors"]["requirements.txt"]


def test_scan_repo_parse_errors_in_prescan_and_main_loop(env):
    scope = scan(env, {"package.json": b"{", "Cargo.toml": b"[x", "pom.xml": b"<!DOCTYPE x><project/>",
                       "requirements.txt": b"caf\xe9\n", "go.mod": b"module x\n"})
    assert scope["error_kinds"] == dict.fromkeys(["package.json", "Cargo.toml", "pom.xml", "requirements.txt"], "parse")
    assert scope["errors"]["pom.xml"] == "ValueError: doctype_not_supported"
    assert scope["errors"]["requirements.txt"] == "ManifestDecodeError: not UTF-8 at byte 3"
    assert kinds_match(scope)


def test_scan_repo_missing_include_keeps_complete(env):
    scope = scan(env, {"requirements.txt": b"-r missing.txt\n-r constraints.in\ncryptography\n"})
    assert scope["status"] == "complete" and scope["errors"] == {}
    assert scope["skipped"] == {"requirements.txt": "include_not_found:missing.txt; include_not_found:constraints.in"}


def test_scan_repo_include_fetch_failure_is_recorded_on_the_includer(env):
    env.github.broken_blobs.add("requirements/base.txt")
    scope = scan(env, {"requirements.txt": b"-r requirements/base.txt\n", "requirements/base.txt": b"cryptography\n"})
    assert scope["error_kinds"] == {"requirements.txt": "fetch", "requirements/base.txt": "fetch"}


def test_scan_repo_dynamic_setup_py_is_skipped(env):
    scope = scan(env, {"setup.py": b"from setuptools import setup\nsetup(install_requires=open('r').read())\n"})
    assert scope["status"] == "complete" and scope["skipped"] == {"setup.py": "dynamic_setup_py:install_requires"}


def test_decode_manifest():
    assert scan_deps.decode_manifest(b"\xef\xbb\xbfcryptography\n") == "cryptography\n"
    text = "name = \"caf\u00e9\"\n".encode()
    assert scan_deps.decode_manifest(text) == gzip.decompress(gzip.compress(text)).decode("utf-8-sig")
    with pytest.raises(scan_deps.ManifestDecodeError, match="not UTF-8 at byte 3"):
        scan_deps.decode_manifest(b"caf\xe9")
    with pytest.raises(scan_deps.ManifestDecodeError, match="NUL byte at char 1"):
        scan_deps.decode_manifest("requests\n".encode("utf-16-le"))
    with pytest.raises(scan_deps.ManifestDecodeError, match="not UTF-8"):
        scan_deps.decode_manifest(b"\xff\xfe" + "requests\n".encode("utf-16-le"))
