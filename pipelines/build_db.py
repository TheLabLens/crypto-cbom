"""Build SQLite and DuckDB from one validated snapshot."""
import sqlite3
import sys
from contextlib import closing
from tempfile import TemporaryDirectory
from pathlib import Path

import duckdb

from validate import ROOT, SCHEMA, compile_catalogue

TABLES = ("projects", "repositories", "algorithms", "crypto_libs", "lib_algorithm_map",
          "repo_lib_deps", "project_algo_claims", "scan_snapshots", "scan_candidates")


def main():
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=dist) as directory:
        sqlite_path = Path(directory) / "crypto_cbom.sqlite"
        duck_path = Path(directory) / "crypto_cbom.duckdb"
        with closing(sqlite3.connect(sqlite_path)) as source, duckdb.connect(str(duck_path)) as target:
            compile_catalogue(source)
            target.execute((SCHEMA / "schema.sql").read_text())
            target.execute("BEGIN")
            for table in TABLES:
                cursor = source.execute(f"SELECT * FROM {table}")
                columns = ", ".join(field[0] for field in cursor.description)
                params = ", ".join("?" for _ in cursor.description)
                while batch := cursor.fetchmany(2048):
                    target.executemany(f"INSERT INTO {table} ({columns}) VALUES ({params})", batch)
            target.execute("COMMIT")
        for artifact in (sqlite_path, duck_path):
            artifact.replace(dist / artifact.name)
    print("build-db: OK (SQLite + DuckDB)")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
