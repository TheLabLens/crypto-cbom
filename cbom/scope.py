"""Classify where a piece of evidence lives: production code, tests, docs, build tooling, or dev-only.

The rules only look at the repository-relative path (plus the dev flag that manifests record), so
they apply the same way to manifest records, source findings and file-path rules.
"""
import re

SCOPES = ("production", "dev", "test", "docs", "build")

_DIR = r"(?:^|/)(?:{})(?:/|$)"
TEST = re.compile(
    _DIR.format(
        r"tests?|__tests__|[\w.-]+[-_]tests?|tests?[-_][\w.-]+|spec|specs|testdata|test-data|testing"
        r"|fixtures?|mocks?|__mocks__|__fixtures__|e2e|cypress|playwright|integration"
    )
    + r"|_test\.go$|\.t\.sol$|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|/)test_[^/]*\.py$|_test\.py$"
    + r"|Tests?\.(?:swift|kt|java)$|(?:^|/)Test[A-Z]\w*\.(?:swift|kt|java)$|(?:^|/)conftest\.py$"
    + r"|(?:^|/)[\w-]*test[-_]?util(?:s|ities)?[\w-]*\.\w+$|(?:^|/)_testing/|(?:^|/)testutils?/",
    re.I,
)
DOCS = re.compile(
    _DIR.format(r"docs?|documentation|website|site|examples?|demos?|tutorials?|book|storybook|stories")
    + r"|\.stories\.[jt]sx?$",
    re.I,
)
BUILD = re.compile(
    _DIR.format(r"scripts?|tools?|tooling|benches|benchmarks?|xtask|ci|\.github|\.circleci|deploy|deployments?")
    + r"|(?:^|/)build\.rs$|(?:^|/)bench[_-][^/]*\.(?:c|cc|cpp|rs|go)$|(?:^|/)(?:hardhat|foundry|truffle)[\w.-]*\.(?:config\.)?[cm]?[jt]s$",
    re.I,
)
VENDORED = re.compile(
    _DIR.format(
        r"vendor|vendored|third[-_]party|external|extern|deps|submodules?"
        # Well-known C/C++ crypto libraries that projects copy into their tree under their own name
        r"|trezor-crypto|libsecp256k1|blst|c-kzg-4844|libsodium|ed25519-donna|mcl|herumi"
    ),
    re.I,
)


def classify(path: str, is_dev: bool = False) -> str:
    """Return one of SCOPES. Tests win over docs, docs over build, and any of them over dev."""
    path = path or ""
    if TEST.search(path):
        return "test"
    if DOCS.search(path):
        return "docs"
    if BUILD.search(path):
        return "build"
    if is_dev:
        return "dev"
    return "production"


def is_vendored(path: str, dep_type: str = "") -> bool:
    return dep_type in {"submodule", "vendored"} or bool(VENDORED.search(path or ""))
