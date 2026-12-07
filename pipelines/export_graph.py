"""Export the static three-layer graph and evaluate the SQL lens catalogue."""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote

import duckdb

ROOT = Path(__file__).resolve().parents[1]
LAYERS = (("projects", "project", "project_id"), ("crypto_libs", "crypto_lib", "lib_id"),
          ("algorithms", "algorithm", "algo_id"))


def rows(db, sql):
    result = db.execute(sql)
    columns = [field[0] for field in result.description]
    return [dict(zip(columns, record)) for record in result.fetchall()]


def read_graph(db):
    graph = {}
    for table, kind, key in LAYERS:
        graph[table] = [dict(row, id=f"{kind}:{row[key]}", type=kind)
                        for row in rows(db, f"SELECT * FROM {table} ORDER BY {key}")]
    repos = defaultdict(list)
    for row in rows(db, "SELECT project_id, repo_url FROM repositories ORDER BY repo_id"):
        repos[row["project_id"]].append(row["repo_url"])
    for node in graph["projects"]:
        node["repositories"] = repos[node["project_id"]]

    edges = []
    def edge(kind, source, target, row):
        edges.append(dict(row, id=len(edges), type=kind, source=source, target=target))

    for row in rows(db, """SELECT r.project_id, r.repo_url, r.default_branch, d.*
                           FROM repo_lib_deps d JOIN repositories r USING (repo_id)
                           ORDER BY d.dep_id"""):
        ref = row["scanned_commit_sha"] or row["default_branch"] or "HEAD"
        url = row["repo_url"].removesuffix(".git").rstrip("/")
        row["evidence_url"] = url
        if row["manifest_path"] and url.startswith("https://github.com/"):
            row["evidence_url"] = f"{url}/blob/{quote(ref)}/{quote(row['manifest_path'])}"
        edge("uses_lib", "project:" + row["project_id"], "crypto_lib:" + row["package_purl"], row)
    for row in rows(db, "SELECT * FROM lib_algorithm_map ORDER BY lib_id, algo_id, module_or_feature"):
        edge("implements_algo", "crypto_lib:" + row["lib_id"], "algorithm:" + row["algo_id"], row)
    for row in rows(db, "SELECT * FROM project_algo_claims ORDER BY claim_id"):
        edge("claims_algo", "project:" + row["project_id"], "algorithm:" + row["algo_id"], row)
    return dict(graph, edges=edges)


def adjacency(edges):
    forward, reverse = defaultdict(list), defaultdict(list)
    for edge in edges:
        forward[edge["source"]].append((edge["target"], edge["id"]))
        reverse[edge["target"]].append((edge["source"], edge["id"]))
    return forward, reverse


def read_lens(db, path, known, indexes):
    sql = path.read_text(encoding="utf-8")
    meta = {}
    for line in sql.splitlines():
        if not line.strip():
            continue
        if not line.lstrip().startswith("--"):
            break
        match = re.fullmatch(r"\s*--\s*(lens_id|title|description|theme):\s*(.+?)\s*", line)
        if match:
            key, value = match.groups()
            if key in meta:
                raise ValueError(f"duplicate metadata: {key}")
            meta[key] = value
    for key in ("lens_id", "title", "description", "theme"):
        if not meta.get(key, "").strip():
            raise ValueError(f"missing header: {key}")
    result = db.execute(sql)
    columns = [field[0] for field in result.description]
    if sorted(columns) != ["node_id", "node_type", "reason"]:
        raise ValueError("expected node_type, node_id, reason")
    seeds = set()
    for record in result.fetchall():
        row = dict(zip(columns, record))
        key = f"{row['node_type']}:{row['node_id']}"
        if key not in known or not isinstance(row["reason"], str) or not row["reason"].strip():
            raise ValueError(f"unknown node or empty reason: {row}")
        seeds.add((key, row["reason"]))
    roots = {key for key, _ in seeds}
    nodes, edges = set(roots), set()
    # Walk each direction independently so shared dependencies do not pull in siblings.
    for index in indexes:
        visited, todo = set(roots), list(roots)
        while todo:
            for neighbor, edge_id in index[todo.pop()]:
                edges.add(edge_id)
                if neighbor not in visited:
                    visited.add(neighbor)
                    todo.append(neighbor)
        nodes.update(visited)
    return dict(meta, sql=sql, seeds=[dict(id=k, reason=r) for k, r in sorted(seeds)],
                nodes=sorted(nodes), edges=sorted(edges))


def export(db_path, lens_dir, output):
    with duckdb.connect(str(db_path), read_only=True) as db:
        graph = read_graph(db)
        indexes = adjacency(graph["edges"])
        known = {node["id"] for table, _, _ in LAYERS for node in graph[table]}
        lenses = []
        for path in sorted(lens_dir.glob("*.sql")):
            try:
                lens = read_lens(db, path, known, indexes)
                if any(other["lens_id"] == lens["lens_id"] for other in lenses):
                    raise ValueError("duplicate lens_id")
                lenses.append(lens)
            except (duckdb.Error, ValueError) as exc:
                raise ValueError(f"{path}: {exc}") from exc
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output) as temp:
        files = []
        for name, data in (("graph", graph), ("lenses", lenses)):
            path = Path(temp) / f"{name}.json"
            path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            files.append(path)
        for path in files:
            path.replace(output / path.name)
    print(f"export-graph: {len(known)} nodes, {len(graph['edges'])} edges, {len(lenses)} lenses")


if __name__ == "__main__":
    from export_layers import export_graph as export_flat_graph

    try:
        export(ROOT / "dist/crypto_cbom.duckdb", ROOT / "queries/lenses", ROOT / "dist/legacy")
        export_flat_graph(ROOT / "dist/crypto_cbom.sqlite")
    except (OSError, ValueError, duckdb.Error) as exc:
        sys.exit(str(exc))
