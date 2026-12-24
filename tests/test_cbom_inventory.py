import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_inventory_isolation_and_evidence():
    db = sqlite3.connect(":memory:")
    for path in ("schema/cbom_inventory.sql", "tests/fixtures/cbom_inventory.sql"):
        db.executescript((ROOT / path).read_text())
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    assert set(db.execute("SELECT asset_id FROM contract_cbom")) == {
        ("vault",), ("builtin",), ("keccak-256",)
    }
    expected = {("web",), ("api",), ("viem",), ("pkg:npm/%40noble/hashes@1.8.0",)}
    assert set(db.execute("SELECT asset_id FROM program_cbom")) == expected
    db.execute("UPDATE dependency SET review='verified' WHERE inventory_id='p' AND edge_id='4'")
    assert set(db.execute("SELECT asset_id FROM program_cbom")) == expected | {("keccak-256",)}
    db.execute("DELETE FROM proof WHERE inventory_id='p' AND edge_id='4'")
    db.execute("INSERT INTO dependency VALUES ('p','5','viem','depends_on','web',"
               "'example','unknown','verified','{}')")
    db.execute("INSERT INTO proof VALUES ('p','5','synthetic','test','cycle')")
    assert set(db.execute("SELECT asset_id FROM program_cbom")) == expected
    db.close()
