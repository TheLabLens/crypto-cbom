"""Scan all tracked dependency manifests at a pinned GitHub commit; --cached resumes pinned revisions."""
import argparse
import base64
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import threading
import time
from urllib.parse import quote

import requests
import yaml

from discover_project_repos import auth
from ingest_ecosystems import atomic
from validate import DATA

CACHE = DATA / "staging/dependencies/full"
SCANS = DATA / "scans"
FORMATS = set(
    "Cargo.lock Cargo.toml go.mod go.sum package.json package-lock.json pnpm-lock.yaml yarn.lock .gitmodules foundry.toml remappings.txt".split()
)
LOCAL = threading.local()
TOKEN = None
LOCK = threading.Lock()
NEXT = {}
API = "https://api.github.com"
RAW = "https://raw.githubusercontent.com"


def request(url, *, raw=False, accept=None):
    host = RAW if raw else API
    interval = 0.035 if raw else 0.09
    if not hasattr(LOCAL, "session"):
        LOCAL.session = requests.Session()
    headers = {}
    if TOKEN and not raw:
        headers["Authorization"] = "Bearer " + TOKEN
    if accept:
        headers["Accept"] = accept
    for attempt in range(4):
        with LOCK:
            start = max(time.monotonic(), NEXT.get(host, 0))
            NEXT[host] = start + interval
        time.sleep(max(0, start - time.monotonic()))
        try:
            res = LOCAL.session.get(host + url, headers=headers, timeout=(15, 100))
            if res.status_code == 429 or (
                res.status_code == 403
                and (
                    res.headers.get("Retry-After")
                    or res.headers.get("X-RateLimit-Remaining") == "0"
                )
            ):
                delay = max(
                    int(res.headers.get("Retry-After", 0)),
                    int(res.headers.get("X-RateLimit-Reset", 0)) - time.time(),
                    2**attempt,
                )
                with LOCK:
                    NEXT[host] = max(NEXT[host], time.monotonic() + delay + 1)
            res.raise_for_status()
            return res
        except requests.RequestException as exc:
            if attempt == 3 or (
                exc.response is not None
                and exc.response.status_code in (404, 409, 410, 422, 451)
            ):
                raise
            time.sleep(2**attempt)


def store_json(path, obj):
    with atomic(path) as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def pin(slug, cached):
    path = CACHE / "pins" / (slug + ".json")
    if cached and path.exists():
        return json.loads(path.read_bytes())
    res = request(
        "/repos/" + slug + "/commits/HEAD", accept="application/vnd.github.sha"
    )
    sha = res.text.strip()
    if not re.fullmatch("[0-9a-f]{40}", sha):
        sha = res.json()["sha"]
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Invalid HEAD SHA")
    store_json(path, sha)
    return sha


def manifest_tree(slug, sha):
    path = CACHE / "trees" / slug / (sha + ".json")
    if path.exists():
        return json.loads(path.read_bytes())
    entries = {}

    def walk(rev, prefix=""):
        route = f"/repos/{slug}/git/trees/{rev}"
        tree = request(route + "?recursive=1").json()
        if tree["truncated"]:
            tree = request(route).json()
            if tree["truncated"]:
                raise ValueError("Truncated nonrecursive tree")
            for item in tree["tree"]:
                if item["type"] == "tree":
                    walk(item["sha"], prefix + item["path"] + "/")
        for item in tree["tree"]:
            if item["type"] == "blob" and item["path"].rsplit("/", 1)[-1] in FORMATS:
                entries[prefix + item["path"]] = [item["sha"], item["mode"]]

    walk(sha)
    store_json(path, entries)
    return entries


def blob_path(oid):
    return CACHE / "blobs" / oid[:2] / (oid + ".gz")


def read_blob(slug, sha, path, oid):
    dest = blob_path(oid)
    if not dest.exists():
        try:
            data = request(f"/{slug}/{sha}/{quote(path)}", raw=True).content
            if (
                hashlib.sha1(
                    b"blob " + str(len(data)).encode() + b"\0" + data
                ).hexdigest()
                != oid
            ):
                raise ValueError("Raw hash mismatch")
        except (ValueError, requests.RequestException):
            res = request(f"/repos/{slug}/git/blobs/{oid}").json()
            data = base64.b64decode(res["content"])
        if (
            hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
            != oid
        ):
            raise ValueError("Git blob SHA mismatch")
        with atomic(dest, "wb") as f:
            f.write(gzip.compress(data, compresslevel=1, mtime=0))
    return gzip.decompress(dest.read_bytes()).decode("utf-8-sig")


def projects():
    return [
        (p["project_id"], r)
        for path in sorted((DATA / "projects").glob("*.yaml"))
        for p in [yaml.safe_load(path.read_bytes())]
        for r in p["repositories"]
    ]


def error(exc):
    if isinstance(exc, requests.HTTPError):
        return f"http_{exc.response.status_code}"
    return type(exc).__name__ + ": " + str(exc)[:300]


def prepare(slugs, cached, workers):
    trees = {}

    def one(slug):
        sha = None
        try:
            sha = pin(slug, cached)
            return sha, manifest_tree(slug, sha), None
        except Exception as exc:
            return sha, {}, error(exc)

    with ThreadPoolExecutor(workers) as pool:
        jobs = {pool.submit(one, s): s for s in slugs}
        for n, job in enumerate(as_completed(jobs), 1):
            trees[jobs[job]] = job.result()
            if n % 100 == 0:
                print(f"Inventoried {n}/{len(slugs)}", flush=True)
    return trees


def download(trees, workers):
    refs = {}
    for slug, (sha, entries, _) in trees.items():
        for path, (oid, mode) in entries.items():
            if mode != "120000" and not blob_path(oid).exists():
                refs.setdefault(oid, (slug, sha, path))

    def one(arg):
        oid, (slug, sha, path) = arg
        try:
            read_blob(slug, sha, path, oid)
        except Exception as exc:
            return oid, error(exc)

    errors = {}
    print(
        "Tracked manifest paths",
        sum(len(t[1]) for t in trees.values()),
        "uncached blobs",
        len(refs),
        flush=True,
    )
    with ThreadPoolExecutor(workers) as pool:
        for n, result in enumerate(pool.map(one, refs.items()), 1):
            if result:
                errors[result[0]] = result[1]
            if n % 2000 == 0:
                print(f"Fetched {n}/{len(refs)}", flush=True)
    return errors


def scan_repo(slug, tree, downloads, candidate, known):
    from dependency_manifests import modules, npm_id, parse
    import posixpath
    import tomllib

    sha, entries, tree_error = tree
    scope = dict(
        sha=sha,
        manifests=sorted(entries),
        truncated=bool(tree_error and "truncat" in tree_error.lower()),
        candidates=[],
        candidate_manifests={},
        parsed_manifest_count=0,
        errors={},
    )
    if tree_error:
        scope.update(status="failed", reason=tree_error)
        return scope, [], []
    issues = scope["errors"]

    def body(path):
        seen = set()
        while path in entries:
            oid, mode = entries[path]
            if path in seen:
                raise ValueError("Symlink cycle")
            seen.add(path)
            if oid in downloads:
                raise ValueError(downloads[oid])
            text = read_blob(slug, sha, path, oid)
            if mode != "120000":
                return text
            path = posixpath.normpath(posixpath.join(posixpath.dirname(path), text))
        raise ValueError(
            "Symlink target is outside tracked manifest inventory: " + path
        )

    workspaces = {}
    submodules = {}
    workspace_roots = {}
    npm_roots = {}
    for path in entries:
        name = posixpath.basename(path)
        directory = posixpath.dirname(path)
        try:
            if name == "Cargo.toml":
                doc = tomllib.loads(body(path))
                if isinstance(doc.get("package", {}).get("workspace"), str):
                    workspace_roots[path] = posixpath.normpath(
                        posixpath.join(directory, doc["package"]["workspace"])
                    )
                if "workspace" in doc:
                    workspaces[directory] = doc["workspace"].get("dependencies", {})
            elif name == "package.json":
                package = json.loads(body(path))
                if isinstance(package, dict) and isinstance(package.get("name"), str):
                    npm_roots[directory] = npm_id(package["name"])
            elif name == ".gitmodules":
                for sub, pkg in modules(body(path), slug).items():
                    if pkg:
                        submodules[
                            posixpath.normpath(posixpath.join(directory, sub))
                        ] = pkg
        except Exception as exc:
            issues[path] = error(exc)

    hits = Counter()
    records = []
    edges = []
    for path in sorted(entries):
        if path in issues:
            continue
        observed = set()
        local_records = set()
        local_edges = set()

        def add(pkg, ver="", kind="unresolved", dev=None):
            if not candidate(pkg):
                return
            observed.add(pkg)
            if pkg in known:
                local_records.add((pkg, str(ver or ""), kind, dev))

        def edge(parent, child):
            if candidate(child) and parent != child:
                local_edges.add((parent, child, path))

        directory = posixpath.dirname(path)

        def remap(line):
            if (
                not isinstance(line, str)
                or "=" not in line
                or line.lstrip().startswith("#")
            ):
                return
            dest = posixpath.normpath(
                posixpath.join(directory, line.split("=", 1)[1].strip())
            )
            for base in [dest, *map(str, PurePosixPath(dest).parents)]:
                if base in submodules:
                    add(submodules[base], "", "submodule")
                    return
                if base != directory and npm_roots.get(base):
                    add(npm_roots[base], "", "vendored")
                    return
            if "node_modules/" in dest:
                parts = dest.rsplit("node_modules/", 1)[1].split("/")
                n = "/".join(parts[:2]) if parts[0].startswith("@") else parts[0]
                if pkg := npm_id(n):
                    add(pkg, "", "direct")

        try:
            workspace = next(
                (
                    workspaces[str(p) if str(p) != "." else ""]
                    for p in PurePosixPath(path).parents
                    if (str(p) if str(p) != "." else "") in workspaces
                ),
                {},
            )
            if path in workspace_roots:
                workspace = workspaces.get(workspace_roots[path], {})
            module_parent = submodules.get(directory)
            parent_repo = (
                module_parent.removeprefix("pkg:github/") if module_parent else slug
            )
            parse(
                posixpath.basename(path),
                body(path),
                parent_repo,
                add,
                edge,
                workspace,
                remap,
                submodule_parent=(path == ".gitmodules" or bool(module_parent)),
            )
        except Exception as exc:
            issues[path] = error(exc)
            continue
        hits.update(observed)
        scope["parsed_manifest_count"] += 1
        records.extend(
            (pkg, ver, kind, dev, path) for pkg, ver, kind, dev in local_records
        )
        edges.extend(local_edges)
    scope["candidates"] = sorted(hits)
    scope["candidate_manifests"] = dict(sorted(hits.items()))
    if issues:
        scope.update(
            status="partial" if scope["parsed_manifest_count"] else "failed",
            reason="manifest_read_or_parse_error",
        )
    elif not entries:
        scope.update(
            status="no_manifest", reason="no_supported_manifest_in_pinned_tree"
        )
    else:
        scope.update(status="complete", reason=None if records else "no_mapped_library")
    return (
        scope,
        sorted(records, key=lambda r: (r[-1], r[0], r[1], r[2], str(r[3]))),
        sorted(edges),
    )


def main():
    from functools import lru_cache
    from tempfile import TemporaryDirectory
    from discover_unmapped_libs import classifier

    global TOKEN
    cli = argparse.ArgumentParser(description=__doc__)
    selection = cli.add_mutually_exclusive_group(required=True)
    selection.add_argument("--all", action="store_true")
    selection.add_argument("--project", metavar="ID", help="refresh one formal project's snapshot")
    cli.add_argument(
        "--cached",
        action="store_true",
        help="resume cached commit pins; missing pins are resolved online",
    )
    cli.add_argument(
        "--workers", type=int, default=16, choices=range(1, 33), metavar="1..32"
    )
    args = cli.parse_args()
    TOKEN = auth()
    repos = defaultdict(list)
    for project_id, repo in projects():
        if args.project and project_id != args.project:
            continue
        repos[repo["repo_url"].split("github.com/")[1].lower()].append(repo["repo_id"])
    if args.project and not repos:
        cli.error(f"no repositories for project {args.project!r}")
    trees = prepare(sorted(repos), args.cached, args.workers)
    downloads = download(trees, args.workers)
    candidate = lru_cache(maxsize=131072)(classifier())
    known = {
        l["lib_id"]
        for p in (DATA / "libs").glob("*.yaml")
        for l in yaml.safe_load(p.read_bytes())
    }
    # Immutable commit and parser/catalog fingerprints make parsed checkpoints reusable
    # across interruptions without masking changed classification rules or partial failures.
    fingerprint = hashlib.sha256()
    for file in [
        Path(__file__),
        Path(__file__).with_name("dependency_manifests.py"),
        Path(__file__).with_name("discover_unmapped_libs.py"),
        *sorted((DATA / "libs").glob("*.yaml")),
        DATA / "reviewed/reviewed_noncore.tsv",
        DATA / "staging/libs/candidate_libs.yaml",
    ]:
        if file.exists():
            fingerprint.update(file.read_bytes())
    revision = fingerprint.hexdigest()
    scopes = {}
    with TemporaryDirectory(dir=SCANS) as tmp:
        folder = Path(tmp)
        with (folder / "manifests.jsonl").open("w") as mf, (
            folder / "dep_chain_edges.jsonl"
        ).open("w") as ef:
            if args.project:
                selected = {rid for ids in repos.values() for rid in ids}
                for output in (mf, ef):
                    previous = SCANS / Path(output.name).name
                    if previous.exists():
                        with previous.open() as source:
                            for line in source:
                                if json.loads(line)["repo_id"] not in selected:
                                    output.write(line)
            for n, slug in enumerate(sorted(repos), 1):
                sha = trees[slug][0]
                checkpoint = (
                    CACHE / "parsed" / revision / slug / (str(sha) + ".json.gz")
                )
                if sha and not trees[slug][2] and checkpoint.exists():
                    scope, records, edges = json.loads(
                        gzip.decompress(checkpoint.read_bytes())
                    )
                else:
                    scope, records, edges = scan_repo(
                        slug, trees[slug], downloads, candidate, known
                    )
                    if scope["status"] in {"complete", "no_manifest"}:
                        with atomic(checkpoint, "wb") as f:
                            f.write(
                                gzip.compress(
                                    json.dumps(
                                        [scope, records, edges], separators=(",", ":")
                                    ).encode(),
                                    compresslevel=1,
                                    mtime=0,
                                )
                            )
                for rid in sorted(repos[slug]):
                    scopes[rid] = scope
                    sha = scope["sha"]
                    for pkg, ver, kind, dev, path in records:
                        obs = dict(
                            repo_id=rid,
                            package_purl=pkg,
                            dep_type=kind,
                            manifest_path=path,
                            scanned_commit_sha=sha,
                        )
                        if ver:
                            obs["version"] = ver
                        if dev is not None:
                            obs["is_dev_dep"] = dev
                        obs["dep_id"] = hashlib.sha256(
                            json.dumps(obs, sort_keys=True).encode()
                        ).hexdigest()
                        mf.write(json.dumps(obs, separators=(",", ":")) + "\n")
                    for parent, child, path in edges:
                        ef.write(
                            json.dumps(
                                dict(
                                    repo_id=rid,
                                    parent_purl=parent,
                                    child_purl=child,
                                    manifest_path=path,
                                    scanned_commit_sha=sha,
                                ),
                                separators=(",", ":"),
                            )
                            + "\n"
                        )
                if n % 100 == 0:
                    print(f"Parsed {n}/{len(repos)} repositories", flush=True)
        if args.project:
            failures = {rid: s for rid, s in scopes.items() if s["status"] in {"partial", "failed"}}
            if failures:
                raise SystemExit(f"Incomplete scan: {failures}")
        previous_scope = SCANS / "scope.json"
        prior = json.loads(previous_scope.read_bytes()) if args.project and previous_scope.exists() else {}
        store_json(folder / "scope.json", prior | scopes)
        for path in folder.iterdir():
            path.replace(SCANS / path.name)
    print("scan:", dict(Counter(s["status"] for s in scopes.values())))


if __name__ == "__main__":
    import fcntl

    CACHE.mkdir(parents=True, exist_ok=True)
    with (CACHE / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        main()
