import sqlite3

import pytest

from cbom.cyclonedx import algorithm_properties, build, primitive_of, validator
from cbom.paths import SQLITE_DB


def algo(**kw):
    base = dict(algo_id="x", primitive="Other", family="Other", curve_or_params=None, quantum_status="unknown")
    return {**base, **kw}


def test_primitive_mapping():
    assert primitive_of(algo(algo_id="aes-gcm", primitive="Encryption")) == "ae"
    assert primitive_of(algo(algo_id="chacha20", primitive="Encryption")) == "stream-cipher"
    assert primitive_of(algo(algo_id="aes", primitive="Encryption")) == "block-cipher"
    assert primitive_of(algo(algo_id="ecies", primitive="Encryption")) == "pke"
    assert primitive_of(algo(algo_id="shake256", primitive="Hash")) == "xof"
    assert primitive_of(algo(algo_id="ed25519", primitive="Signature")) == "signature"


def test_quantum_levels():
    assert algorithm_properties(algo(quantum_status="vulnerable_shor"))["nistQuantumSecurityLevel"] == 0
    assert algorithm_properties(algo(algo_id="ml-dsa-65"))["nistQuantumSecurityLevel"] == 3
    assert "nistQuantumSecurityLevel" not in algorithm_properties(algo(algo_id="sha-256"))


@pytest.mark.skipif(not SQLITE_DB.exists(), reason="run make build-db first")
def test_ethereum_bom_validates():
    with sqlite3.connect(SQLITE_DB) as db:
        bom = build(db, "ethereum", "2026-01-01T00:00:00Z")
    errors = list(validator().iter_errors(bom))
    assert not errors, errors[0].message
    kinds = {c["type"] for c in bom["components"]}
    assert kinds == {"library", "cryptographic-asset"}
    refs = {c["bom-ref"] for c in bom["components"]} | {"project:ethereum"}
    for d in bom["dependencies"]:
        assert d["ref"] in refs
        assert set(d.get("dependsOn", [])) <= refs and set(d.get("provides", [])) <= refs
