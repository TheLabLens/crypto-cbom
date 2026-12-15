"""Seed the manifest-scanner cache (pipelines/scan_deps.py) from local snapshots.

The dependency scanner normally lists trees and downloads manifests through the GitHub API.
When pinned snapshots already exist under $CBOM_CACHE/src, this writes the commit pin, the
manifest tree and every manifest blob into data/staging/dependencies/full so that
`python pipelines/scan_deps.py --all --cached` re-parses the same commits without network
access. Blobs over 1 MB were not downloaded with the snapshot; the scanner fetches those.
"""
import gzip
import hashlib
import json
import subprocess
import sys

from cbom import fetch, targets
from cbom.paths import DATA, PipelineUnavailable, load_pipeline

CACHE = DATA / "staging" / "dependencies" / "full"


def _write(path, data: bytes):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def seed(repo):
    # Same manifest rules and tree cache key as pipelines/scan_deps.py.
    rules = load_pipeline("dependency_manifests")
    snap = fetch.snapshot_dir(repo.slug, repo.commit)
    if not snap.exists():
        return 0, 0
    slug = repo.slug.lower()
    out = subprocess.run(["git", "ls-tree", "-r", "-z", "HEAD"], cwd=snap, capture_output=True, text=True, check=True).stdout
    entries, blobs = {}, 0
    for rec in filter(None, out.split("\0")):
        meta, path = rec.split("\t", 1)
        mode, kind, oid = meta.split()
        if kind != "blob" or not rules.is_manifest(path):
            continue
        entries[path] = [oid, mode]
        dest = CACHE / "blobs" / oid[:2] / f"{oid}.gz"
        if dest.exists():
            continue
        f = snap / path
        if mode == "120000" or not f.is_file():
            continue  # symlinks and blobs left on the server are resolved by the scanner
        data = f.read_bytes()
        if hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() != oid:
            continue
        _write(dest, gzip.compress(data, compresslevel=1, mtime=0))
        blobs += 1
    _write(CACHE / "pins" / f"{slug}.json", json.dumps(repo.commit).encode())
    _write(CACHE / "trees" / rules.RULES_DIGEST / slug / f"{repo.commit}.json",
           json.dumps(entries, separators=(",", ":")).encode())
    return 1, blobs


def run(args):
    try:
        load_pipeline("dependency_manifests")
    except PipelineUnavailable as exc:
        print(f"seed deps: {exc}", file=sys.stderr)
        return 2
    repos = {r.slug.lower(): r for r in targets.repos() if r.commit}
    seeded = blobs = 0
    for r in repos.values():
        s, b = seed(r)
        seeded += s
        blobs += b
    print(f"seed deps: {seeded} of {len(repos)} repositories seeded from snapshots, {blobs} manifest blobs written")
    return 0
