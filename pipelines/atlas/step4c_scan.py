"""Offline parsing of the indexed snapshots. No scanner cache or project writer."""

from collections import defaultdict
from pathlib import Path
from types import SimpleNamespace
import json
import posixpath
import tomllib

from cbom import entry_reach, t0, t2
from dependency_manifests import modules, npm_id, parse
from step4c_sources import FORMATS, RUN_DIR, sha


def read_source(row):
    slug, commit = row["repo_slug"], row["pinned_commit"]
    index = RUN_DIR / "sources" / (slug.replace("/", "_") + ".json")
    root = Path("warehouse/repos") / slug / commit
    files = json.loads(index.read_bytes())["files"]
    assert all(sha(root / p) == v for p, v in files.items())
    return root, sorted(files)


def scan(row, known):
    slug, commit = row["repo_slug"], row["pinned_commit"]
    root, files = read_source(row)
    repo = SimpleNamespace(repo_id=row["repo_key"], commit=commit, slug=slug)
    paths = [p for p in files if Path(p).name in FORMATS]
    deps, edges, issues = set(), set(), []
    workspace, submodules, packages = {}, {}, {}
    for p in paths:
        directory = Path(p).parent
        try:
            if Path(p).name == ".gitmodules":
                for sub, pkg in modules((root / p).read_text(), slug).items():
                    submodules[directory / sub] = pkg
            elif Path(p).name == "Cargo.toml":
                workspace[directory] = (
                    tomllib.loads((root / p).read_text())
                    .get("workspace", {})
                    .get("dependencies", {})
                )
            elif Path(p).name == "package.json":
                info = json.loads((root / p).read_bytes())
                if isinstance(info, dict) and info.get("name"):
                    packages[directory] = npm_id(info["name"])
        except (ValueError, UnicodeError) as exc:
            issues.append((p, str(exc)))
    for p in paths:

        def add(pkg, ver="", kind="unresolved", dev=None):
            if pkg in known:
                deps.add((p, pkg, str(ver or ""), kind, dev))

        def edge(parent, child):
            if child in known and parent and child != parent:
                edges.add((p, parent, child))

        def remap(line):
            if "=" not in line or line.lstrip().startswith("#"):
                return
            dest = Path(
                posixpath.normpath(str(Path(p).parent / line.split("=", 1)[1].strip()))
            )
            for parent in (dest, *dest.parents):
                if parent in submodules:
                    add(submodules[parent], kind="submodule")
                    return
                if parent in packages and parent != Path(p).parent:
                    add(packages[parent], kind="vendored")
                    return
            if "node_modules/" in str(dest):
                parts = str(dest).rsplit("node_modules/", 1)[1].split("/")
                add(
                    npm_id(
                        "/".join(parts[:2]) if parts[0].startswith("@") else parts[0]
                    ),
                    kind="direct",
                )

        try:
            ws = next((workspace[d] for d in Path(p).parents if workspace.get(d)), {})
            parse(Path(p).name, (root / p).read_text(), slug, add, edge, ws, remap)
        except (ValueError, UnicodeError) as exc:
            issues.append((p, str(exc)))
    findings = list(t0.scan_paths(repo, files, t0.load_rules())) + t2.scan_snapshot(
        repo, root
    )
    return paths, sorted(deps, key=str), sorted(edges), findings, issues


def static_entries(root, findings):
    by_path = defaultdict(list)
    for r in findings:
        if (
            r["tier"] == "T3"
            and r["path"].endswith(".sol")
            and (root / r["path"]).is_file()
        ):
            by_path[r["path"]].append(r)
    for p, group in sorted(by_path.items()):
        yield from entry_reach.file_results(p, (root / p).read_bytes(), group, None)
