import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_package_history():
    db = sqlite3.connect(":memory:")
    for path in ("schema/cbom_inventory.sql", "schema/cbom_history.sql",
                 "tests/fixtures/cbom_history.sql"):
        db.executescript((ROOT / path).read_text())
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    query = "SELECT change_kind,old_version,new_version FROM package_changes"
    assert db.execute(query).fetchall() == [('version_changed', 'v0.3.11', 'v0.3.14')]
    db.execute("UPDATE inventory SET status='failed' WHERE id='i2'")
    assert db.execute(query).fetchall() == [('unknown', 'v0.3.11', None)]
    db.execute("UPDATE inventory SET status='complete',scanner='v2' WHERE id='i2'")
    assert db.execute(query).fetchone()[0] == 'unknown'
    db.execute("UPDATE inventory SET scanner='v2'")
    db.execute("UPDATE dependency SET review='candidate' WHERE inventory_id='i2'")
    assert db.execute(query).fetchone()[0] == 'unknown'
    db.execute("UPDATE dependency SET review='verified'")
    db.execute("DELETE FROM package_fact WHERE inventory_id='i2'")
    db.execute("UPDATE coverage SET result='partial' WHERE inventory_id='i2'")
    assert db.execute(query).fetchone()[0] == 'unknown'
    db.execute("UPDATE coverage SET result='zero' WHERE inventory_id='i2'")
    assert db.execute(query).fetchone()[0] == 'removed'
    db.execute("UPDATE observation SET seq=3 WHERE seq=2")
    assert not db.execute(query).fetchall()
    db.close()
