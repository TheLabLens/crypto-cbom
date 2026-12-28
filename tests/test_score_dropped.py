"""AC-5 (v6 design-5 R3): score_all counts the events beyond max_event_rows that are not stored as factor rows."""
import manifest_harness  # noqa: F401  (puts pipelines/ on sys.path)
from cbom import score
from score_harness import CONFIG, Catalogue

ALGOS = ["ecdsa-secp256k1", "ed25519", "ecdsa-p256", "rsa", "bip340", "x25519"]


def test_events_beyond_the_cap_are_counted():
    cat = Catalogue()
    cat.project("p")
    rid = cat.repo("p", "node", "node_client")
    for algo in ALGOS:
        cat.dep(rid, cat.lib(f"pkg:cargo/{algo}", [algo]))
        cat.finding(rid, algo)
    cat.project("q")
    rid = cat.repo("q", "node", "node_client")
    cat.dep(rid, cat.lib("pkg:cargo/k256", ["ecdsa-secp256k1"]))
    cat.finding(rid, "ecdsa-secp256k1")
    rows = score.score_all(cat.db, CONFIG)
    stored = [f for f in rows.factors if f[1] == "S" and f[3] in ("s.single_lib", "s.single_lib_sole")]
    assert CONFIG["max_event_rows"] == 5
    assert sum(1 for f in stored if f[0] == "p") == 5 and sum(1 for f in stored if f[0] == "q") == 1
    assert rows.meta["dropped_events"] == {"Q": 0, "S": 1, "F": 0}
