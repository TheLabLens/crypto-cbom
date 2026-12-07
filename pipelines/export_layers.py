"""Command line entry point and graph export for the catalogue."""
import argparse
import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

import build_db
import validate


def export_graph(db_path=None):
    nodes, edges = [], []
    with closing(sqlite3.connect(db_path or ":memory:")) as db:
        if db_path is None:
            validate.compile_catalogue(db)
        db.row_factory = sqlite3.Row
        for table, kind, key in (
            ("projects", "project", "project_id"), ("repositories", "repository", "repo_id"),
            ("crypto_libs", "library", "lib_id"), ("algorithms", "algorithm", "algo_id"),
        ):
            for record in db.execute(f"SELECT * FROM {table} ORDER BY {key}"):
                nodes.append(dict(record, id=f"{kind}:{record[key]}", type=kind))
        for table, relation, start, left, end, right in (
            ("repositories", "has_repository", "project", "project_id", "repository", "repo_id"),
            ("repo_lib_deps", "observed_dependency", "repository", "repo_id", "library", "package_purl"),
            ("lib_algorithm_map", "provides", "library", "lib_id", "algorithm", "algo_id"),
            ("project_algo_claims", "claims", "project", "project_id", "algorithm", "algo_id"),
        ):
            for record in db.execute(f"SELECT * FROM {table} ORDER BY 1, 2, 3"):
                edge = dict(record)
                edge.update({"from": f"{start}:{record[left]}", "to": f"{end}:{record[right]}", "type": relation})
                edges.append(edge)
    dist = validate.ROOT / "dist"
    with TemporaryDirectory(dir=dist) as temp:
        path = Path(temp) / "graph.json"
        path.write_text(json.dumps({"nodes": nodes, "edges": edges}, indent=2, ensure_ascii=False) + "\n")
        path.replace(dist / path.name)
    print("export-graph: OK")


if __name__ == "__main__":
    actions = {"validate": validate.main, "build-db": build_db.main, "export-graph": export_graph}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=actions)
    try:
        actions[parser.parse_args().action]()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
