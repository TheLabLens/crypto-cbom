"""`cbom fetch` and `cbom scan code`: run code-layer tiers over pinned snapshots."""
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

from cbom import fetch, findings, t0, t1, t2, targets

IMPLEMENTED = {"T0", "T1", "T2"}  # T2 always runs the T3 confirmation pass on its own matches


def select(args):
    projects = args.project or (targets.bench_projects() if args.bench else None)
    repos = [r for r in targets.repos(projects) if r.commit]
    if not repos:
        raise ValueError("no repositories with a pinned commit matched the selection")
    return repos


def run_fetch(args):
    repos = select(args)
    results = fetch.fetch_all(repos, workers=args.workers)
    failed = [k for k, v in results.items() if v is None]
    print(f"fetch: {len(results) - len(failed)} of {len(results)} snapshots ready")
    return 1 if failed else 0


def _t2_job(job):
    repo, snapshot, digest = job
    return repo.repo_id, t2.scan_cached(repo, snapshot, t2.load_rules(), digest)


def run_scan(args):
    repos = select(args)
    tiers = {t.strip().upper() for t in args.tiers.split(",")}
    unknown = tiers - IMPLEMENTED - {"T3"}
    if unknown:
        raise ValueError(f"tiers not implemented yet: {', '.join(sorted(unknown))}")
    if "T3" in tiers:
        tiers.add("T2")
    snapshots = fetch.fetch_all(repos, workers=args.workers) if args.fetch else {
        (r.slug, r.commit): fetch.snapshot_dir(r.slug, r.commit) for r in repos
    }
    ready = [(r, snapshots.get((r.slug, r.commit))) for r in repos]
    missing = [r.repo_id for r, s in ready if s is None or not s.exists()]
    ready = [(r, s) for r, s in ready if s is not None and s.exists()]
    rows, stored_tiers = [], set()

    if "T0" in tiers:
        started = time.time()
        rules = t0.load_rules()
        with ThreadPoolExecutor(args.workers) as pool:
            for found in pool.map(lambda rs: list(t0.scan_paths(rs[0], fetch.tracked_files(rs[1]), rules)), ready):
                rows.extend(found)
        stored_tiers.add("T0")
        print(f"T0: {len(ready)} snapshots in {time.time() - started:.0f}s")
    if "T2" in tiers:
        started = time.time()
        digest = t2.kb_hash()
        with ProcessPoolExecutor(args.workers) as pool:
            for _, found in pool.map(_t2_job, [(r, s, digest) for r, s in ready]):
                rows.extend(found)
        stored_tiers |= {"T2", "T3"}
        print(f"T2/T3: {len(ready)} snapshots in {time.time() - started:.0f}s (rules {digest})")

    total = findings.merge(rows, [r.repo_id for r, _ in ready], stored_tiers) if stored_tiers else len(findings.read())
    if stored_tiers:
        # T3 is the confirmation pass of T2, so coverage records the tiers that were requested.
        findings.record_scans([(r.repo_id, r.commit) for r, _ in ready], stored_tiers & {"T0", "T2"})
    if "T1" in tiers:
        # Remote search covers the repositories that have no local snapshot.
        remote = [r for r in repos if r.repo_id in set(missing)]
        started = time.time()
        found, searched, stats = t1.scan(remote, workers=min(args.workers, 3))
        rows.extend(found)
        total = findings.merge(found, sorted(searched), {"T1"})
        print(f"T1: {len(remote)} repositories in {time.time() - started:.0f}s, {stats}")
        missing = []
    print(f"scan: {len(ready)} repositories, {len(rows)} findings from this run, {total} stored")
    if missing:
        print(f"scan: no snapshot for {len(missing)} repositories (run `cbom fetch` first): {', '.join(missing[:10])}")
    return 0
