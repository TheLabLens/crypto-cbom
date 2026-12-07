"""Command-line entry point: `cbom <command>`."""
import argparse
import sys

from cbom import __version__


def _selection(parser):
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--bench", action="store_true", help="every project that has benchmark labels")
    group.add_argument("--project", action="append", metavar="ID", help="a project id (repeatable)")
    group.add_argument("--all", action="store_true", help="every formal project")
    parser.add_argument("--workers", type=int, default=24, help="parallel downloads or scans")


def main(argv=None):
    parser = argparse.ArgumentParser(prog="cbom", description=__doc__)
    parser.add_argument("--version", action="version", version=f"cbom {__version__}")
    commands = parser.add_subparsers(dest="command", required=True)

    bench = commands.add_parser("bench", help="score detected primitives against the benchmark labels")
    bench.add_argument("--db", help="SQLite database built by `make build-db` (default: dist/crypto_cbom.sqlite)")
    bench.add_argument("--confirmed-only", action="store_true", help="ignore labels still awaiting review")
    bench.add_argument("--tag", default="current", help="name of this run in the report file (e.g. v1-baseline)")
    bench.add_argument("--write", action="store_true", help="write reports/bench/<tag>.{json,md}")

    fetch = commands.add_parser("fetch", help="download pinned source snapshots into the cache ($CBOM_CACHE)")
    _selection(fetch)

    scan = commands.add_parser("scan", help="run scanners and store findings under data/scans/")
    layers = scan.add_subparsers(dest="layer", required=True)
    code = layers.add_parser("code", help="code-layer tiers over pinned snapshots")
    _selection(code)
    code.add_argument("--tiers", default="t0", help="comma-separated tiers to run (implemented: t0, t2; t2 includes the t3 confirmation pass)")
    code.add_argument("--fetch", action="store_true", help="download missing snapshots first")

    onchain = layers.add_parser("onchain", help="EVM bytecode and Solana programs registered under `onchain:`")
    group = onchain.add_mutually_exclusive_group(required=True)
    group.add_argument("--bench", action="store_true", help="benchmark projects")
    group.add_argument("--project", action="append", metavar="ID", help="a project id (repeatable)")
    group.add_argument("--all", action="store_true", help="every project with registered targets")

    export = commands.add_parser("export", help="write derived artifacts")
    targets = export.add_subparsers(dest="target", required=True)
    site = targets.add_parser("site", help="sharded JSON for the explorer (default: web/public/data)")
    site.add_argument("--out", help="output directory")

    args = parser.parse_args(argv)
    try:
        if args.command == "bench":
            from cbom import bench as module
            return module.run(args)
        from cbom import scan as module
        if args.command == "fetch":
            return module.run_fetch(args)
        if args.command == "scan" and args.layer == "code":
            return module.run_scan(args)
        if args.command == "export" and args.target == "site":
            from cbom import site
            return site.run(args)
        if args.command == "scan" and args.layer == "onchain":
            from cbom import onchain
            return onchain.run(args)
    except (OSError, ValueError) as exc:
        print(f"cbom {args.command}: {exc}", file=sys.stderr)
        return 1
    return 0
