"""The bundled site snapshot must work without a server warehouse."""
import json
from pathlib import Path

PAGES = Path(__file__).resolve().parents[1] / "web/src/pages"
BASE = PAGES / "atlas-data"
DATA = json.loads((BASE / "index.json").read_text())


def test_core_and_identities():
    core = next(m for m in json.loads((PAGES / "aave.json").read_text())["markets"] if m["name"] == "core")
    assets = {x["address"]: x["symbol"] for x in core["assets"]}
    rows = DATA["reserves"]
    assert assets.keys() == rows.keys()
    assert {assets[k] for k, r in rows.items() if not r["party"]} == {"WETH"}
    assert len({r["party"] for r in rows.values()} - {None}) == 36
    assert sum(bool(r["feed"]) for r in rows.values()) == 54
    assert sum(bool(r["expiry"] and r["sy"] and r["yt"] and r["base"]) for r in rows.values()) == 16
    for r in rows.values():
        assert r["roles"] and r["sources"]
        assert not r["party"] or r["party"] in DATA["projects"]
        assert r["feed"] in (None, "svc:chainlink-data-feeds")
    formal = json.loads((BASE / "formal.json").read_text())
    projects = {f.stem for f in (PAGES.parents[2] / "data/projects").glob("*.yaml")}
    assert formal.keys() | DATA["catalog"].keys() == projects
    assert not formal.keys() & DATA["catalog"].keys()
    assert all(DATA["projects"][v]["formal"] == k for k, v in formal.items())


def test_coinbase_catalog_is_separate_from_wrapped_tokens():
    assert DATA["catalog"]["coinbase"] == "Coinbase"
    assert DATA["projects"]["org:coinbase"]["formal"] is None
    assert {r["name"] for r in DATA["repos"].values() if "org:coinbase" in r["owners"]} == {
        "coinbase/wrapped-tokens-os"
    }


def test_manifest_scope_and_primitive_closure():
    libs = set()
    for key, r in DATA["repos"].items():
        assert r["owners"] and r["owners"].keys() <= DATA["projects"].keys()
        assert key != "slug:ethena-labs/usde@"
        if not r["libs"]:
            continue
        shard = json.loads((BASE / (r["shard"] + ".json")).read_text())
        assert shard.keys() == r["libs"].keys()
        for lib, records in shard.items():
            scopes = {row[3] for row in records}
            assert r["libs"][lib] == ("mixed" if len(scopes) > 1 else next(iter(scopes)))
            libs.add(lib)
    assert libs == DATA["libs"].keys()
    assert {a for m in DATA["libs"].values() for a in m} == DATA["algorithms"].keys()
    assert (len(libs), len(DATA["algorithms"])) == (407, 84)


def test_samples_preserve_evidence_boundaries():
    for label, s in DATA["samples"].items():
        channel = "feed" if label.endswith("/price") else "party"
        assert DATA["reserves"][s["address"]][channel] == s["owner"]
        assert s["owner"] in DATA["repos"][s["repo"]]["owners"]
        assert s["algo"] in DATA["libs"][s["lib"]]
        assert s["deployment_build"] == "unmatched" and s["execution"] == "unobserved"
