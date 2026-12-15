"""Build SQLite and DuckDB from one validated snapshot."""
import json
import sqlite3
import sys
from contextlib import closing
from tempfile import TemporaryDirectory
from pathlib import Path

import duckdb

from export_catalog import CATALOG, FIELDS, LISTS, read_rows
from validate import ROOT, SCHEMA, compile_catalogue

TABLES = ("projects", "repositories", "algorithms", "crypto_libs", "lib_algorithm_map",
          "repo_lib_deps", "project_algo_claims", "scan_snapshots", "scan_candidates",
          "project_catalog", "repo_relations", "dep_chain_edges", "bench_labels", "code_findings", "onchain_targets", "onchain_findings", "reach_findings",
          "project_tags", "project_affiliations", "code_scan_coverage")


def load_project_catalog(source):
    formal = {row[0] for row in source.execute("SELECT project_id FROM projects")}
    params = ", ".join("?" for _ in FIELDS)
    sql = f"INSERT INTO project_catalog ({', '.join(FIELDS)}) VALUES ({params})"
    with source:
        for row in read_rows(CATALOG):
            ids = {row["canonical_id"], *row.get("formal_alias_ids", [])}
            row["in_formal_cbom"] = int(bool(formal & ids))
            for field in LISTS:
                row[field] = json.dumps(row[field], ensure_ascii=False, separators=(",", ":"))
            source.execute(sql, [row[key] for key in FIELDS])


def main():
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=dist) as directory:
        sqlite_path = Path(directory) / "crypto_cbom.sqlite"
        duck_path = Path(directory) / "crypto_cbom.duckdb"
        with closing(sqlite3.connect(sqlite_path)) as source, duckdb.connect(str(duck_path)) as target:
            compile_catalogue(source)
            load_project_catalog(source)
            target.execute((SCHEMA / "schema.sql").read_text())
            target.execute("BEGIN")
            for table in TABLES:
                cursor = source.execute(f"SELECT * FROM {table}")
                fields = [field[0] for field in cursor.description]
                columns = ", ".join(fields)
                if table in {"repo_lib_deps","scan_candidates","dep_chain_edges","code_findings","reach_findings"}:
                    # Bulk-load the already-validated SQLite rows with explicit types.
                    bulk = Path(directory) / f"{table}.jsonl"
                    with bulk.open("w", encoding="utf-8") as out:
                        for row in cursor:
                            out.write(json.dumps(dict(zip(fields,row)),separators=(",",":")) + "\n")
                    if bulk.stat().st_size:
                        types = {r[1]: "INTEGER" if r[2] == "INTEGER" else "VARCHAR"
                                 for r in source.execute(f"PRAGMA table_info({table})")}
                        target.execute(f"INSERT INTO {table} ({columns}) SELECT {columns} "
                                       f"FROM read_json(?,format='newline_delimited',columns={types!r})",
                                       [str(bulk)])
                    continue
                params = ", ".join("?" for _ in cursor.description)
                while batch := cursor.fetchmany(2048):
                    target.executemany(f"INSERT INTO {table} ({columns}) VALUES ({params})", batch)
            # Check the catalogue metadata used by both graph exporters before publishing.
            fields = "SELECT algo_id, ai_math_status, risk_tags FROM algorithms ORDER BY algo_id"
            if source.execute(fields).fetchall() != target.execute(fields).fetchall():
                raise ValueError("SQLite and DuckDB algorithm metadata differ")
            target.execute("COMMIT")
        for artifact in (sqlite_path, duck_path):
            artifact.replace(dist / artifact.name)
    print("build-db: OK (SQLite + DuckDB)")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
