"""`cbom fetch` and `cbom scan code`: run code-layer tiers over pinned snapshots."""
from concurrent.futures import ThreadPoolExecutor

from cbom import fetch, findings, t0, targets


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


def run_scan(args):
    repos = select(args)
    tiers = [t.upper() for t in args.tiers.split(",")]
    unknown = set(tiers) - {"T0"}
    if unknown:
        raise ValueError(f"tiers not implemented yet: {', '.join(sorted(unknown))}")
    snapshots = fetch.fetch_all(repos, workers=args.workers) if args.fetch else {
        (r.slug, r.commit): fetch.snapshot_dir(r.slug, r.commit) for r in repos
    }
    rules = t0.load_rules()

    def one(repo):
        snap = snapshots.get((repo.slug, repo.commit))
        if snap is None or not snap.exists():
            return repo, None
        return repo, list(t0.scan_paths(repo, fetch.tracked_files(snap), rules))

    rows, scanned, missing = [], [], []
    with ThreadPoolExecutor(args.workers) as pool:
        for repo, found in pool.map(one, repos):
            if found is None:
                missing.append(repo.repo_id)
                continue
            scanned.append(repo.repo_id)
            rows.extend(found)
    total = findings.merge(rows, scanned, tiers)
    print(f"scan: {len(scanned)} repositories, {len(rows)} new findings, {total} stored")
    if missing:
        print(f"scan: no snapshot for {len(missing)} repositories (run `cbom fetch` first): {', '.join(missing[:10])}")
    return 0
