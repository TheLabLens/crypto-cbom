"""Validate catalogue documents and compile them into the relational schema."""
import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator, FormatChecker
from yaml.nodes import MappingNode, SequenceNode

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SCHEMA = ROOT / "schema"


def location_map(node, path, marks, parts=(), parents=frozenset()):
    if node in parents:
        raise ValueError(f"{path}:{node.start_mark.line + 1}: recursive YAML alias")
    marks[parts] = node.start_mark.line + 1
    if isinstance(node, MappingNode):
        pairs = []
        seen = set()
        for key, value in node.value:
            if key.tag != "tag:yaml.org,2002:str" or key.value in seen:
                raise ValueError(f"{path}:{key.start_mark.line + 1}: invalid or duplicate key {key.value!r}")
            seen.add(key.value)
            pairs.append((key.value, value))
    elif isinstance(node, SequenceNode):
        pairs = enumerate(node.value)
    else:
        return
    for key, child in pairs:
        location_map(child, path, marks, parts + (key,), parents | {node})


def read_yaml(path):
    marks = {(): 1}
    loader = yaml.SafeLoader(path.read_text(encoding="utf-8"))
    try:
        node = loader.get_single_node()
        if node is None:
            return None, marks
        location_map(node, path, marks)
        return loader.construct_document(node), marks
    except yaml.MarkedYAMLError as exc:
        raise ValueError(f"{path}:{exc.problem_mark.line + 1}: {exc.problem}") from exc
    finally:
        loader.dispose()


def check(checker, data, marks, path):
    error = next(checker.iter_errors(data), None)
    if error:
        parts = tuple(error.absolute_path)
        if error.validator == "additionalProperties":
            extra = next(k for k in error.instance if k not in error.schema["properties"])
            parts += (extra,)
        line = marks.get(parts, marks[()])
        raise ValueError(f"{path}:{line}: {'.'.join(map(str, parts)) or '$'}: {error.message}")


def insert(db, table, row, path, marks, parts):
    cols = ", ".join(row)
    params = ", ".join("?" for _ in row)
    try:
        db.execute(f"INSERT INTO {table} ({cols}) VALUES ({params})", tuple(row.values()))
    except sqlite3.IntegrityError as exc:
        field = str(exc).split(": ")[-1].split(", ")[0].split(".")[-1]
        raise ValueError(f"{path}:{marks.get(parts + (field,), marks[parts])}: {table}: {exc}") from exc


def compile_catalogue(db, data_dir=DATA):
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript((SCHEMA / "schema.sql").read_text())
    checks = {}
    for kind in ("algorithms", "libs", "project", "scan"):
        schema = json.loads((SCHEMA / f"{kind}.schema.json").read_text())
        Draft202012Validator.check_schema(schema)
        checks[kind] = Draft202012Validator(schema, format_checker=FormatChecker())

    def require(condition, field, message):
        if not condition:
            raise ValueError(f"{path}:{marks.get(parts + (field,), marks[parts])}: {field}: {message}")

    def reference(table, column, field, row):
        value = row[field]
        found = db.execute(f"SELECT 1 FROM {table} WHERE {column} = ?", (value,)).fetchone()
        require(found, field, f"unknown {table}.{column} {value!r}")

    path = data_dir / "algorithms.yaml"
    algorithms, marks = read_yaml(path)
    check(checks["algorithms"], algorithms, marks, path)
    for i, row in enumerate(algorithms):
        if isinstance(row.get("risk_tags"), list):
            row["risk_tags"] = json.dumps(row["risk_tags"], ensure_ascii=False)
        insert(db, "algorithms", row, path, marks, (i,))

    for path in sorted((data_dir / "libs").glob("*.yaml")):
        libs, marks = read_yaml(path)
        check(checks["libs"], libs, marks, path)
        if path.stem not in checks["libs"].schema["items"]["properties"]["pkg_ecosystem"]["enum"]:
            raise ValueError(f"{path}:1: unknown ecosystem filename")
        for i, lib in enumerate(libs):
            parts = (i,)
            require(lib["pkg_ecosystem"] == path.stem, "pkg_ecosystem", "must match filename")
            mappings = lib.pop("mappings")
            insert(db, "crypto_libs", lib, path, marks, parts)
            for j, row in enumerate(mappings):
                parts = (i, "mappings", j)
                reference("algorithms", "algo_id", "algo_id", row)
                insert(db, "lib_algorithm_map", dict(row, lib_id=lib["lib_id"]), path, marks, parts)

    for path in sorted((data_dir / "projects").glob("*.yaml")):
        project, marks = read_yaml(path)
        check(checks["project"], project, marks, path)
        parts = ()
        pid = project["project_id"]
        require(pid == path.stem, "project_id", "must match filename")
        repos, claims = project.pop("repositories"), project.pop("claims")
        insert(db, "projects", project, path, marks, parts)
        repo_ids = {r["repo_id"] for r in repos}
        for i, row in enumerate(repos):
            insert(db, "repositories", dict(row, project_id=pid), path, marks, ("repositories", i))
        for i, row in enumerate(claims):
            parts = ("claims", i)
            require("repo_id" not in row or row["repo_id"] in repo_ids, "repo_id", "outside this project")
            reference("algorithms", "algo_id", "algo_id", row)
            insert(db, "project_algo_claims", dict(row, project_id=pid), path, marks, parts)

    for path in sorted((data_dir / "scans").glob("*.jsonl")):
        with path.open(encoding="utf-8") as lines:
            for number, line in enumerate(lines, 1):
                parts, marks = (), {(): number}
                try:
                    row = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"{path}:{number}: {exc.msg}") from exc
                check(checks["scan"], row, marks, path)
                reference("repositories", "repo_id", "repo_id", row)
                reference("crypto_libs", "lib_id", "package_purl", row)
                insert(db, "repo_lib_deps", row, path, marks, parts)
    scope = data_dir / "scans/scope.json"
    if scope.exists():
        for rid, info in json.loads(scope.read_text()).items():
            try:
                db.execute("INSERT INTO scan_snapshots VALUES (?, ?, ?, ?)",
                           (rid, info["sha"], len(info["manifests"]), int(info["truncated"])))
                db.executemany("INSERT INTO scan_candidates VALUES (?, ?)",
                               ((rid, pkg) for pkg in info["candidates"]))
            except sqlite3.IntegrityError as exc:
                raise ValueError(f"{scope}: {rid}: {exc}") from exc
        inconsistent = db.execute("""
            SELECT d.dep_id FROM repo_lib_deps d JOIN scan_snapshots s USING(repo_id)
            LEFT JOIN scan_candidates c ON c.repo_id=d.repo_id AND c.package_purl=d.package_purl
            WHERE d.scanned_commit_sha=s.commit_sha AND c.repo_id IS NULL LIMIT 1
        """).fetchone()
        if inconsistent:
            raise ValueError(f"{scope}: missing candidate for dependency {inconsistent[0]}")
    db.commit()


def main():
    with closing(sqlite3.connect(":memory:")) as db:
        compile_catalogue(db)
    print("validate: OK")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
