"""Download pinned source snapshots into the cache.

Each snapshot is a depth-1 fetch of one commit with blobs over 1 MB left on the server, checked
out under <cache>/src/<owner>__<name>/<sha>/. GitHub throughput per connection can be low, so
snapshots are fetched in parallel and stalled transfers are retried.
"""
import shutil
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from cbom.paths import cache_dir

DONE = ".cbom-done"


def snapshot_dir(slug: str, commit: str) -> Path:
    return cache_dir() / "src" / slug.replace("/", "__") / commit


def _git(args, cwd):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)


def fetch_one(slug: str, commit: str, retries: int = 3) -> tuple[str, Path | None, str]:
    target = snapshot_dir(slug, commit)
    if (target / DONE).exists() or (target / ".done").exists():
        return slug, target, "cached"
    error = ""
    for attempt in range(1, retries + 1):
        shutil.rmtree(target, ignore_errors=True)
        target.mkdir(parents=True)
        steps = [
            ["init", "-q", "."],
            ["remote", "add", "origin", f"https://github.com/{slug}.git"],
            ["-c", "protocol.version=2", "-c", "http.lowSpeedLimit=1000", "-c", "http.lowSpeedTime=120",
             "fetch", "-q", "--depth", "1", "--filter=blob:limit=1m", "origin", commit],
            ["-c", "advice.detachedHead=false", "checkout", "-q", "FETCH_HEAD"],
        ]
        for step in steps:
            result = _git(step, target)
            if result.returncode:
                error = (result.stderr or result.stdout).strip()[-300:]
                break
        else:
            (target / DONE).touch()
            return slug, target, "fetched"
        time.sleep(5 * attempt)
    shutil.rmtree(target, ignore_errors=True)
    return slug, None, error or "unknown error"


def fetch_all(repos, workers: int = 24, log=print):
    """Fetch every distinct (slug, commit). Returns {(slug, commit): Path or None}."""
    wanted = sorted({(r.slug, r.commit) for r in repos if r.commit})
    results = {}
    with ThreadPoolExecutor(workers) as pool:
        futures = {pool.submit(fetch_one, slug, commit): (slug, commit) for slug, commit in wanted}
        for n, future in enumerate(as_completed(futures), 1):
            slug, path, status = future.result()
            results[futures[future]] = path
            if path is None:
                log(f"[{n}/{len(wanted)}] FAILED {slug}: {status}")
            elif status == "fetched":
                log(f"[{n}/{len(wanted)}] {slug}")
    return results


def tracked_files(snapshot: Path) -> list[str]:
    """Every path in the pinned tree, including blobs that were not downloaded."""
    result = _git(["ls-tree", "-r", "--name-only", "-z", "HEAD"], snapshot)
    if result.returncode:
        raise OSError(f"git ls-tree failed in {snapshot}: {result.stderr.strip()}")
    return [p for p in result.stdout.split("\0") if p]
