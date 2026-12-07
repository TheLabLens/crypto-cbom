"""Command-line entry point: `cbom <command>`."""
import argparse
import sys

from cbom import __version__


def main(argv=None):
    parser = argparse.ArgumentParser(prog="cbom", description=__doc__)
    parser.add_argument("--version", action="version", version=f"cbom {__version__}")
    commands = parser.add_subparsers(dest="command", required=True)

    bench = commands.add_parser("bench", help="score detected primitives against the benchmark labels")
    bench.add_argument("--db", help="SQLite database built by `make build-db` (default: dist/crypto_cbom.sqlite)")
    bench.add_argument("--confirmed-only", action="store_true", help="ignore labels still awaiting review")
    bench.add_argument("--tag", default="current", help="name of this run in the report file (e.g. v1-baseline)")
    bench.add_argument("--write", action="store_true", help="write reports/bench/<tag>.{json,md}")

    args = parser.parse_args(argv)
    try:
        if args.command == "bench":
            from cbom import bench as module
            return module.run(args)
    except (OSError, ValueError) as exc:
        print(f"cbom {args.command}: {exc}", file=sys.stderr)
        return 1
    return 0
