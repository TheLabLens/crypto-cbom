"""Static parsers for Python, JVM, CocoaPods and CMake manifests (pipelines/dependency_manifests.py)."""
import json
import subprocess
from types import SimpleNamespace

import pytest

import manifest_harness as h
import dependency_manifests as dm
import scan_deps

ALIASES = {"openssl": "pkg:github/openssl/openssl", "sodium": "pkg:github/jedisct1/libsodium",
           "libsodium": "pkg:github/jedisct1/libsodium"}
FILES = {
    "requirements.txt": h.fixture("requirements.txt.fixture"),
    "requirements/base.txt": h.fixture("requirements-base.txt.fixture"),
    "requirements/nested.txt": h.fixture("requirements-nested.txt.fixture"),
    "gradle/libs.versions.toml": h.fixture("libs.versions.toml.fixture"),
    "app/build.gradle.kts": h.fixture("build.gradle.kts.fixture"),
    "py/pyproject.toml": h.fixture("poetry-pyproject.toml.fixture"),
    "Pipfile": h.fixture("Pipfile.fixture"),
}


def run(name, file, path=None, files=FILES, aliases=None, repo="acme/demo"):
    records, edges, _, skips = h.collect(
        dm, name, h.fixture(file), repo, path=path or name, read=files.get, aliases=aliases)
    return records, edges, skips


# requirements*.txt

def test_requirements_includes_markers_and_skips():
    records, edges, skips = run("requirements.txt", "requirements.txt.fixture")
    assert records == {
        ("pkg:pypi/cryptography", ">=41.0,<43", "direct", 0),
        ("pkg:pypi/pynacl", "==1.5.0", "direct", 0),
        ("pkg:pypi/eth-account", "~=0.10", "direct", 0),
        ("pkg:github/ofek/coincurve", "", "direct", 0),
        ("pkg:pypi/ecdsa", "==0.18.0", "direct", 0),
        # -r requirements/base.txt, which includes nested.txt and (a cycle) ../requirements.txt
        ("pkg:pypi/pycryptodome", "==3.19.0", "direct", 0),
        ("pkg:pypi/blake3", "", "direct", 0),
    }
    assert edges == set()
    # Missing includes and names outside the manifest tree are partial reads, not errors.
    assert skips == ["include_not_found:missing.txt", "include_not_found:constraints.in"]


def test_requirements_include_inherits_dev():
    records, _, _ = run("requirements-dev.txt", "requirements-dev.txt.fixture")
    assert ("pkg:pypi/pytest", ">=7", "direct", 1) in records
    assert ("pkg:pypi/cryptography", ">=41.0,<43", "direct", 1) in records
    assert {r[3] for r in records} == {1}


def test_requirements_include_depth_limit():
    files = {f"r{i}.txt": f"-r r{i + 1}.txt\npkg{i}\n" for i in range(8)}
    records, _, _, skips = h.collect(dm, "requirements.txt", files["r0.txt"], path="requirements.txt",
                                     read=files.get)
    assert {r[0] for r in records} == {f"pkg:pypi/pkg{i}" for i in range(6)}
    assert skips == ["include_depth_exceeded:r6.txt"]


@pytest.mark.parametrize("path, dev", [
    ("requirements.txt", 0),
    ("requirements-dev.txt", 1),
    ("dev-requirements.txt", 1),
    ("requirements_test.txt", 1),
    ("requirements/test.txt", 1),
    ("requirements/base.txt", 0),
    ("docs/requirements.txt", 1),
    ("requirements-docs.txt", 1),
    ("requirements-prod.txt", 0),
])
def test_requirements_dev_names(path, dev):
    records, _, _, _ = h.collect(dm, path.rsplit("/", 1)[-1], "cryptography\n", path=path)
    assert records == {("pkg:pypi/cryptography", "", "direct", dev)}


# pyproject.toml, setup.cfg, setup.py

def test_pyproject_pep621():
    records, _, _ = run("pyproject.toml", "pyproject-pep621.toml.fixture")
    assert records == {
        ("pkg:pypi/cryptography", ">=42", "direct", 0),
        ("pkg:pypi/pynacl", "", "direct", 0),
        ("pkg:github/ethereum/web3.py", "", "direct", 0),
        ("pkg:pypi/coincurve", ">=18", "direct", 0),
        ("pkg:pypi/pytest", "", "direct", 1),
        ("pkg:pypi/sphinx", "", "direct", 1),
    }  # [build-system].requires is not read


def test_pyproject_pep735_groups():
    records, _, _ = run("pyproject.toml", "pyproject-pep735.toml.fixture")
    assert records == {
        ("pkg:pypi/eth-keys", "", "direct", 0),
        ("pkg:pypi/ruff", "", "direct", 1),
        ("pkg:pypi/pytest", "", "direct", 1),
    }


def test_pyproject_poetry_groups():
    records, _, _ = run("pyproject.toml", "pyproject-poetry.toml.fixture")
    assert records == {
        ("pkg:pypi/eth-hash", "^0.5", "direct", 0),
        ("pkg:pypi/pycryptodome", "^3.19", "direct", 0),
        ("pkg:github/acme/fork", "abc123", "direct", 0),
        ("pkg:pypi/bip32", "^3", "direct", 0),
        ("pkg:pypi/pytest", "^7", "direct", 1),
        ("pkg:pypi/black", "", "direct", 1),
        ("pkg:pypi/flake8", ">=6", "direct", 1),
    }  # python and the path dependency are skipped


def test_setup_cfg():
    records, _, _ = run("setup.cfg", "setup.cfg.fixture")
    assert records == {
        ("pkg:pypi/cryptography", ">=3.4", "direct", 0),
        ("pkg:pypi/ecdsa", "", "direct", 0),
        ("pkg:pypi/pytest", "", "direct", 1),
        ("pkg:pypi/coincurve", "", "direct", 0),
        ("pkg:pypi/black", "", "direct", 1),
    }


def test_setup_py_literals_and_module_constants():
    records, _, skips = run("setup.py", "setup-literal.py.fixture")
    assert records == {
        ("pkg:pypi/cryptography", ">=41", "direct", 0),
        ("pkg:pypi/pynacl", "==1.5.0", "direct", 0),
        ("pkg:pypi/pytest", "", "direct", 1),
        ("pkg:pypi/coincurve", "", "direct", 0),
        ("pkg:pypi/hypothesis", "", "direct", 1),
    }
    assert skips == []


def test_setup_py_dynamic_values_are_skipped():
    records, _, skips = run("setup.py", "setup-dynamic.py.fixture")
    assert records == set()
    assert skips == ["dynamic_setup_py:install_requires"]


def test_setup_py_is_never_executed(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    records, _, _ = run("setup.py", "setup-side-effect.py.fixture")
    assert records == {("pkg:pypi/cryptography", "", "direct", 0)}
    assert not (tmp_path / "pwned").exists()
    assert list(tmp_path.iterdir()) == []


# Python lock files

def test_uv_lock():
    records, edges, _ = run("uv.lock", "uv.lock.fixture")
    assert records == {
        ("pkg:pypi/cryptography", "42.0.5", "direct", 0),
        ("pkg:pypi/coincurve", "19.0.1", "direct", 0),
        ("pkg:pypi/pytest", "8.0.0", "direct", 1),
        ("pkg:pypi/cffi", "1.16.0", "transitive", 0),
        ("pkg:pypi/pycparser", "2.21", "transitive", 0),
        ("pkg:pypi/pluggy", "1.4.0", "transitive", 1),
    }
    root = "pkg:pypi/demo?vcs_url=https%3A%2F%2Fgithub.com%2Facme%2Fdemo"
    assert edges == {
        (root, "pkg:pypi/cryptography"), (root, "pkg:pypi/coincurve"),
        ("pkg:pypi/cryptography", "pkg:pypi/cffi"), ("pkg:pypi/coincurve", "pkg:pypi/cffi"),
        ("pkg:pypi/cffi", "pkg:pypi/pycparser"), ("pkg:pypi/pytest", "pkg:pypi/pluggy"),
    }


def test_poetry_lock_with_pyproject():
    records, edges, skips = run("poetry.lock", "poetry.lock.fixture", "py/poetry.lock")
    assert records == {
        ("pkg:pypi/eth-hash", "0.5.2", "direct", 0),
        ("pkg:pypi/pycryptodome", "3.19.0", "transitive", 0),
        ("pkg:pypi/pytest", "7.4.0", "direct", 1),
        ("pkg:pypi/pluggy", "1.3.0", "transitive", 1),
        ("pkg:pypi/iniconfig", "2.0.0", "transitive", 1),
    }
    assert ("pkg:pypi/eth-hash", "pkg:pypi/pycryptodome") in edges
    assert skips == []


def test_poetry_lock_without_pyproject():
    records, _, skips = run("poetry.lock", "poetry.lock.fixture", "other/poetry.lock")
    assert {r[2] for r in records} == {"unresolved"}
    assert len(records) == 5
    assert skips == ["include_not_found:other/pyproject.toml"]
    legacy, _, _ = run("poetry.lock", "poetry-legacy.lock.fixture", "other/poetry.lock")
    assert legacy == {("pkg:pypi/eth-hash", "0.3.3", "unresolved", 0),
                      ("pkg:pypi/pytest", "6.2.5", "unresolved", 1)}  # category = "dev"


def test_pipfile():
    records, _, _ = run("Pipfile", "Pipfile.fixture")
    assert records == {
        ("pkg:pypi/cryptography", "", "direct", 0),
        ("pkg:pypi/pynacl", "==1.5.0", "direct", 0),
        ("pkg:pypi/pytest", "", "direct", 1),
    }


def test_pipfile_lock_with_pipfile():
    records, _, skips = run("Pipfile.lock", "Pipfile.lock.fixture")
    assert records == {
        ("pkg:pypi/cryptography", "42.0.5", "direct", 0),
        ("pkg:pypi/pynacl", "1.5.0", "direct", 0),
        ("pkg:pypi/cffi", "1.16.0", "transitive", 0),
        ("pkg:pypi/pytest", "8.0.0", "direct", 1),
        ("pkg:pypi/pluggy", "1.4.0", "transitive", 1),
    }
    assert skips == []


def test_pipfile_lock_without_pipfile():
    records, _, skips = run("Pipfile.lock", "Pipfile-second.lock.fixture", "x/Pipfile.lock")
    assert records == {("pkg:pypi/coincurve", "19.0.1", "unresolved", 0),
                       ("pkg:pypi/cffi", "1.16.0", "unresolved", 0)}
    assert skips == ["include_not_found:x/Pipfile"]


# Maven and Gradle

def test_pom():
    records, _, _ = run("pom.xml", "pom.xml.fixture")
    assert records == {
        ("pkg:maven/org.bouncycastle/bcprov-jdk18on", "1.77", "direct", 0),
        ("pkg:maven/org.web3j/crypto", "${web3j.version}", "direct", 0),  # provided is production
        ("pkg:maven/com.example/demo-core", "1.2.0", "direct", 0),
        ("pkg:maven/junit/junit", "4.13.2", "direct", 1),
    }  # dependencyManagement and build/plugins are not dependencies


def test_pom_doctype_is_rejected():
    with pytest.raises(ValueError, match="doctype_not_supported"):
        run("pom.xml", "pom-doctype.xml.fixture")


def test_gradle_groovy_with_version_catalog():
    records, _, skips = run("build.gradle", "build.gradle.fixture")
    assert records == {
        ("pkg:maven/org.bouncycastle/bcprov-jdk18on", "1.77", "direct", 0),
        ("pkg:maven/org.web3j/crypto", "4.10.3", "direct", 0),
        ("pkg:maven/com.google.crypto.tink/tink", "1.12.0", "direct", 0),
        ("pkg:maven/com.nimbusds/nimbus-jose-jwt", "9.37", "direct", 0),
        ("pkg:maven/junit/junit", "4.13.2", "direct", 1),
        ("pkg:maven/com.squareup.leakcanary/leakcanary-android", "2.12", "direct", 1),
    }  # project(), platform(), files(), bundles and commented declarations are skipped
    assert skips == ["include_not_found:gradle/libs.versions.toml#missing.alias"]


def test_gradle_without_version_catalog():
    records, _, skips = run("build.gradle", "build.gradle.fixture", files={})
    assert not any("tink" in r[0] or "nimbus" in r[0] for r in records)
    assert len(records) == 4
    assert skips == ["include_not_found:gradle/libs.versions.toml"]


def test_gradle_kotlin_dsl():
    records, _, _ = run("build.gradle.kts", "build.gradle.kts.fixture", "app/build.gradle.kts")
    assert records == {
        ("pkg:maven/org.bouncycastle/bcpkix-jdk18on", "1.77", "direct", 0),
        ("pkg:maven/io.jsonwebtoken/jjwt-api", "0.12.3", "direct", 0),
        ("pkg:maven/com.google.crypto.tink/tink", "1.12.0", "direct", 1),
    }


def test_gradle_version_catalog_of_a_subdirectory_project():
    files = {"android/gradle/libs.versions.toml": FILES["gradle/libs.versions.toml"]}
    records, _, skips = run("build.gradle.kts", "build.gradle.kts.fixture",
                            "android/app/build.gradle.kts", files=files)
    assert ("pkg:maven/com.google.crypto.tink/tink", "1.12.0", "direct", 1) in records
    assert skips == []
    records, _, skips = run("build.gradle", "build.gradle.fixture", "android/app/build.gradle", files=files)
    assert skips == ["include_not_found:android/gradle/libs.versions.toml#missing.alias"]
    _, _, skips = run("build.gradle", "build.gradle.fixture", "ios/build.gradle", files=files)
    assert skips == ["include_not_found:gradle/libs.versions.toml"]  # not a sibling's catalog


def test_gradle_lockfile_with_build_file():
    records, _, skips = run("gradle.lockfile", "gradle.lockfile.fixture", "app/gradle.lockfile")
    assert records == {
        ("pkg:maven/org.bouncycastle/bcpkix-jdk18on", "1.77", "direct", 0),
        ("pkg:maven/org.bouncycastle/bcprov-jdk18on", "1.77", "transitive", 0),
        ("pkg:maven/org.bouncycastle/bcutil-jdk18on", "1.77", "transitive", 0),
        ("pkg:maven/junit/junit", "4.13.2", "transitive", 1),
        ("pkg:maven/org.hamcrest/hamcrest-core", "1.3", "transitive", 1),
    }
    assert skips == []


def test_gradle_lockfile_prefers_kotlin_build_file():
    files = {"app/build.gradle.kts": FILES["app/build.gradle.kts"],
             "app/build.gradle": "dependencies { implementation 'org.bouncycastle:bcutil-jdk18on:1.77' }\n",
             "gradle/libs.versions.toml": FILES["gradle/libs.versions.toml"]}
    records, _, _ = run("gradle.lockfile", "gradle.lockfile.fixture", "app/gradle.lockfile", files=files)
    kinds = {r[0].rsplit("/", 1)[1]: r[2] for r in records}
    assert kinds["bcpkix-jdk18on"] == "direct" and kinds["bcutil-jdk18on"] == "transitive"


def test_gradle_lockfile_without_build_file():
    records, _, skips = run("gradle.lockfile", "gradle.lockfile.fixture", "lib/gradle.lockfile")
    assert {r[2] for r in records} == {"unresolved"}
    assert len(records) == 5
    assert skips == ["include_not_found:lib/build.gradle"]


# CocoaPods and CMake

def test_podfile_lock():
    records, edges, _ = run("Podfile.lock", "Podfile.lock.fixture")
    assert records == {
        ("pkg:cocoapods/CryptoSwift", "1.8.0", "direct", 0),
        ("pkg:cocoapods/Firebase", "10.0.0", "direct", 0),  # Firebase/Core and Firebase/CoreOnly merge
        ("pkg:cocoapods/FirebaseAnalytics", "10.0.0", "transitive", 0),
        ("pkg:cocoapods/FirebaseCore", "10.0.0", "transitive", 0),
        ("pkg:cocoapods/secp256k1.swift", "0.1.4", "direct", 0),
    }  # LocalKit is a :path pod
    assert edges == {("pkg:cocoapods/Firebase", "pkg:cocoapods/FirebaseAnalytics"),
                     ("pkg:cocoapods/Firebase", "pkg:cocoapods/FirebaseCore")}


def test_cmake():
    records, _, skips = run("CMakeLists.txt", "CMakeLists.txt.fixture", aliases=ALIASES)
    assert records == {
        ("pkg:github/bitcoin-core/secp256k1", "v0.4.1", "direct", 0),  # FetchContent
        ("pkg:github/ethereum/c-kzg-4844", "", "direct", 0),  # ExternalProject URL archive
        ("pkg:github/jedisct1/libsodium", "1.0.19-RELEASE", "direct", 0),  # ExternalProject git
        ("pkg:github/supranational/blst", "0.3.11", "direct", 0),  # CPM gh: short form
        ("pkg:github/fmtlib/fmt", "10.1.1", "direct", 0),  # CPM GITHUB_REPOSITORY
        ("pkg:github/openssl/openssl", "3.0", "direct", 0),  # find_package alias
        ("pkg:github/jedisct1/libsodium", "", "direct", 0),  # pkg_check_modules alias
    }  # ${BLST_REPO}, non-GitHub URLs, unknown find_package names and comments are skipped
    assert skips == []
    assert not any("commented" in r[0] for r in records)


def test_cmake_without_aliases_ignores_find_package():
    records, _, _ = run("CMakeLists.txt", "CMakeLists.txt.fixture")
    assert not any(r[0] == "pkg:github/openssl/openssl" for r in records)


def test_version_catalog_has_no_records():
    records, _, _ = run("libs.versions.toml", "libs.versions.toml.fixture", "gradle/libs.versions.toml")
    assert records == set()


# Manifest rules, cache keys and backwards compatibility

@pytest.mark.parametrize("path, expected", [
    ("requirements.txt", True), ("requirements-dev.txt", True), ("dev-requirements.txt", True),
    ("requirements/test.txt", True), ("a/requirements/base.txt", True), ("requirements.in", False),
    ("constraints.txt", False), ("notes.txt", False), ("pyproject.toml", True), ("setup.cfg", True),
    ("setup.py", True), ("uv.lock", True), ("poetry.lock", True), ("Pipfile", True),
    ("Pipfile.lock", True), ("pom.xml", True), ("build.gradle", True), ("build.gradle.kts", True),
    ("gradle.lockfile", True), ("gradle/libs.versions.toml", True), ("ios/Podfile.lock", True),
    ("Podfile", False), ("x.podspec", False), ("settings.gradle", False), ("CMakeLists.txt", True),
    ("Makefile", False), ("Cargo.toml", True), ("remappings.txt", True),
])
def test_is_manifest(path, expected):
    assert dm.is_manifest(path) is expected


def test_rules_digest_keys_tree_cache(tmp_path, monkeypatch):
    assert len(dm.RULES_DIGEST) == 12
    monkeypatch.setattr(scan_deps, "CACHE", tmp_path)
    assert scan_deps.tree_path("acme/demo", "a" * 40) == (
        tmp_path / "trees" / dm.RULES_DIGEST / "acme/demo" / ("a" * 40 + ".json"))


def test_seed_deps_writes_the_tree_scan_deps_reads(tmp_path, monkeypatch):
    from cbom import seed_deps

    snap = tmp_path / "snap"
    (snap / "requirements").mkdir(parents=True)
    (snap / "requirements" / "test.txt").write_text("pytest\n")
    (snap / "pom.xml").write_text(h.fixture("pom.xml.fixture"))
    (snap / "README.md").write_text("not a manifest\n")
    git = ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
    subprocess.run(["git", "init", "-q", str(snap)], check=True)
    subprocess.run([*git, "add", "-A"], cwd=snap, check=True)
    subprocess.run([*git, "commit", "-q", "-m", "fixture"], cwd=snap, check=True)
    commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=snap, capture_output=True, text=True,
                            check=True).stdout.strip()
    cache = tmp_path / "cache"
    monkeypatch.setattr(seed_deps, "CACHE", cache)
    monkeypatch.setattr(scan_deps, "CACHE", cache)
    monkeypatch.setattr(seed_deps.fetch, "snapshot_dir", lambda slug, sha: snap)

    def offline(*args, **kwargs):
        raise AssertionError("manifest_tree must come from the seeded cache")

    monkeypatch.setattr(scan_deps, "request", offline)
    assert seed_deps.seed(SimpleNamespace(slug="Acme/Demo", commit=commit))[0] == 1
    entries = scan_deps.manifest_tree("acme/demo", commit)
    assert sorted(entries) == ["pom.xml", "requirements/test.txt"]
    assert scan_deps.tree_path("acme/demo", commit).is_file()


def test_existing_formats_unchanged():
    """Golden outputs were produced by the pre-R2 parser (commit 2b38f35) on the same fixtures."""
    golden = json.loads((h.FIXTURES / "existing-golden.json").read_text())
    assert set(golden) == set(h.EXISTING)
    for name, file in h.EXISTING.items():
        body = h.fixture("existing/" + file)
        legacy = h.golden_form(*h.collect(dm, name, body, legacy=True)[:3])
        assert legacy == golden[name], name
        extended = h.golden_form(*h.collect(dm, name, body, path=name, read=FILES.get,
                                            aliases=ALIASES)[:3])
        assert extended == golden[name], name
