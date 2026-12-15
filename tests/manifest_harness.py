"""Shared helpers for the dependency manifest tests (not a test module)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures" / "manifests"
if str(ROOT / "pipelines") not in sys.path:
    sys.path.insert(0, str(ROOT / "pipelines"))

# Existing formats: manifest name -> fixture file under fixtures/manifests/existing/.
EXISTING = {
    "Cargo.toml": "Cargo.toml.fixture",
    "Cargo.lock": "Cargo.lock.fixture",
    "go.mod": "go.mod.fixture",
    "go.sum": "go.sum.fixture",
    "package.json": "package.json.fixture",
    "package-lock.json": "package-lock.json.fixture",
    "pnpm-lock.yaml": "pnpm-lock.yaml.fixture",
    "yarn.lock": "yarn.lock.fixture",
    ".gitmodules": "gitmodules.fixture",
    "foundry.toml": "foundry.toml.fixture",
    "remappings.txt": "remappings.txt.fixture",
}


def fixture(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


def collect(module, name, body, repo="acme/demo", legacy=False, **kwargs):
    """Run module.parse and return its records, edges, remap lines and skip reasons.

    legacy=True calls parse() with the pre-R2 positional signature only."""
    records, edges, remaps, skips = set(), set(), [], []

    def add(pkg, ver="", kind="unresolved", dev=None):
        records.add((pkg, str(ver or ""), kind, dev))

    def edge(parent, child):
        edges.add((parent, child))

    if not legacy:
        kwargs.setdefault("skip", skips.append)
    module.parse(name, body, repo, add, edge, {}, remaps.append, **kwargs)
    return records, edges, remaps, skips


def golden_form(records, edges, remaps):
    return {
        "records": sorted(map(list, records), key=json.dumps),
        "edges": sorted(map(list, edges)),
        "remaps": remaps,
    }
