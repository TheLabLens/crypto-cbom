"""L4 (lightweight): is the code unit holding a confirmed finding reachable from an entry point?

This is unit-level reachability, not a call graph:
- Rust: the workspace crate graph from Cargo.toml (normal and target dependencies, no
  dev-dependencies). Entry points are binary crates (src/main.rs, src/bin/, [[bin]]), cdylib/staticlib crates
  (for example Solana programs) and crates that can be published.
- Go: the package import graph inside the repository's modules (no _test.go files). Entry
  points are `package main` packages.
A repository without any binary is a library; its entry points are its public units (crates
not marked publish = false, Go packages outside internal/), so only code that no public unit
pulls in counts as unreachable. Tests, examples, benches and tooling are never entry points.
"""
import hashlib
import json
import posixpath
import re
import tomllib
from collections import defaultdict, deque
from concurrent.futures import ProcessPoolExecutor

from cbom import __version__, entry_reach, fetch, findings, targets
from cbom.source_ast import GRAMMARS
from pathlib import PurePosixPath
from cbom.paths import DATA
from cbom.scope import classify

OUT = DATA / "scans" / "reach_findings.jsonl"
GO_IMPORT = re.compile(r'^\s*import\s*(?:\(\s*(.*?)\)|((?:\w+\s+)?"[^"]+"))', re.S | re.M)
GO_PATH = re.compile(r'"([^"]+)"')
GO_PKG = re.compile(r"^\s*package\s+(\w+)", re.M)


def _nearest(units, path):
    d = posixpath.dirname(path)
    while True:
        if d in units:
            return d
        if not d:
            return None
        d = posixpath.dirname(d)


def _bfs(roots, edges):
    seen = {r: r for r in roots}
    q = deque(roots)
    while q:
        u = q.popleft()
        for v in edges.get(u, ()):
            if v not in seen:
                seen[v] = seen[u]
                q.append(v)
    return seen


def rust_units(snapshot, files):
    crates = {}
    for f in files:
        if posixpath.basename(f) != "Cargo.toml" or classify(f) != "production":
            continue
        try:
            doc = tomllib.loads((snapshot / f).read_text())
        except (OSError, ValueError):
            continue
        pkg = doc.get("package")
        if not isinstance(pkg, dict) or "name" not in pkg:
            continue
        d = posixpath.dirname(f)
        deps = set()
        tables = [doc.get("dependencies", {})] + [t.get("dependencies", {}) for t in doc.get("target", {}).values() if isinstance(t, dict)]
        for table in tables:
            for key, spec in table.items():
                deps.add(spec.get("package", key) if isinstance(spec, dict) else key)
        has_bin = bool(doc.get("bin")) or f"{d}/src/main.rs".lstrip("/") in files or any(x.startswith(f"{d}/src/bin/".lstrip("/")) for x in files)
        lib_types = set((doc.get("lib") or {}).get("crate-type", []))
        crates[d] = dict(name=pkg["name"], deps=deps, bin=has_bin or bool(lib_types & {"cdylib", "staticlib"}),
                         public=pkg.get("publish", True) is not False and "workspace" not in str(pkg.get("publish", "")))
    by_name = {c["name"]: d for d, c in crates.items()}
    edges = {d: [by_name[n] for n in c["deps"] if n in by_name] for d, c in crates.items()}
    bins = [d for d, c in crates.items() if c["bin"]]
    # Published library crates are entry points for downstream users, even next to binaries.
    roots = bins + [d for d, c in crates.items() if c["public"] and not c["bin"]]
    return crates, edges, roots, "binary" if bins else "library"


def go_units(snapshot, files):
    modules = {}
    for f in files:
        if posixpath.basename(f) == "go.mod" and classify(f) == "production":
            try:
                m = re.search(r"^module\s+(\S+)", (snapshot / f).read_text(), re.M)
            except OSError:
                continue
            if m:
                modules[posixpath.dirname(f)] = m.group(1)
    if not modules:
        return {}, {}, [], "library"
    pkgs, imports = {}, defaultdict(set)
    for f in files:
        if not f.endswith(".go") or f.endswith("_test.go") or classify(f) != "production":
            continue
        mod_dir = _nearest(modules, f)
        if mod_dir is None:
            continue
        try:
            text = (snapshot / f).read_text(errors="replace")
        except OSError:
            continue
        m = GO_PKG.search(text)
        if not m:
            continue
        d = posixpath.dirname(f)
        rel = posixpath.relpath(d, mod_dir) if mod_dir else d
        path = modules[mod_dir] + ("" if rel in (".", "") else "/" + rel)
        pkgs.setdefault(d, dict(path=path, main=False))
        pkgs[d]["main"] |= m.group(1) == "main"
        for block, single in GO_IMPORT.findall(text):
            imports[d].update(GO_PATH.findall(block or single))
    by_path = {p["path"]: d for d, p in pkgs.items()}
    edges = {d: [by_path[i] for i in imports[d] if i in by_path] for d in pkgs}
    mains = [d for d, p in pkgs.items() if p["main"]]
    roots = mains or [d for d, p in pkgs.items() if "/internal" not in f"/{d}"]
    return pkgs, edges, roots, "binary" if mains else "library"


def analyse(job):
    repo, snapshot, rows = job
    files = set(fetch.tracked_files(snapshot))
    out = []
    for lang, ext, build in (("rust", ".rs", rust_units), ("go", ".go", go_units)):
        mine = [r for r in rows if r["path"].endswith(ext)]
        if not mine:
            continue
        units, edges, roots, kind = build(snapshot, files)
        reached = _bfs(roots, edges)
        for r in mine:
            unit = _nearest(units, r["path"]) if lang == "rust" else (posixpath.dirname(r["path"]) if posixpath.dirname(r["path"]) in units else None)
            if unit is None:
                continue
            root = reached.get(unit)
            row = dict(code_finding_id=r["finding_id"], repo_id=repo.repo_id, commit_sha=r["commit_sha"],
                       method="cargo-crate-graph" if lang == "rust" else "go-import-graph",
                       unit=unit or ".", reachable=int(root is not None), entry_kind=kind,
                       scanner_version=__version__)
            if root is not None:
                row["entry_unit"] = root or "."
            row["finding_id"] = hashlib.sha256(json.dumps([row["code_finding_id"], row["method"]]).encode()).hexdigest()
            out.append(row)
    scripts = defaultdict(list)
    for row in rows:
        if PurePosixPath(row["path"]).suffix in GRAMMARS:
            scripts[row["path"]].append(row)
    entries = entry_reach.cli_files(snapshot, files) if scripts else {}
    if scripts:
        entries.update(entry_reach.reviewed_cli_entries(repo, files))
    for path, matches in sorted(scripts.items()):
        for r, result in entry_reach.file_results(path, (snapshot / path).read_bytes(), matches, entries.get(path)):
            row = dict(code_finding_id=r["finding_id"], repo_id=repo.repo_id, commit_sha=repo.commit,
                       scanner_version=__version__, **result)
            row["finding_id"] = hashlib.sha256(json.dumps([row["code_finding_id"], row["method"]]).encode()).hexdigest()
            out.append(row)
    return out


def run(args):
    projects = args.project or (targets.bench_projects() if args.bench else None)
    repos = [r for r in targets.repos(projects) if r.commit]
    by_repo = defaultdict(list)
    for f in findings.read():
        if f["tier"] == "T3" and (f["scope"] == "production" or PurePosixPath(f["path"]).suffix in GRAMMARS):
            by_repo[f["repo_id"]].append(f)
    jobs = []
    for r in repos:
        snap = fetch.snapshot_dir(r.slug, r.commit)
        if snap.exists():
            jobs.append((r, snap, [f for f in by_repo[r.repo_id] if f["commit_sha"] == r.commit]))
    rows = []
    with ProcessPoolExecutor(args.workers) as pool:
        for got in pool.map(analyse, jobs):
            rows.extend(got)
    done = {r.repo_id for r, _, _ in jobs}
    kept = [json.loads(l) for l in OUT.read_text().splitlines()] if OUT.exists() else []
    kept = [k for k in kept if k["repo_id"] not in done]
    merged = sorted({r["finding_id"]: r for r in kept + rows}.values(), key=lambda r: (r["repo_id"], r["unit"], r["code_finding_id"]))
    OUT.write_text("".join(json.dumps(r, separators=(",", ":")) + "\n" for r in merged))
    reach = sum(r["reachable"] == 1 for r in rows)
    unknown = sum(r["reachable"] is None for r in rows)
    print(f"reach: {len(jobs)} repositories, {len(rows)} findings analysed, {reach} reachable, {len(rows) - reach - unknown} unreachable, {unknown} unresolved")
    return 0
