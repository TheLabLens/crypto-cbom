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
    code.add_argument("--tiers", default="t0", help="comma-separated tiers: t0 paths, t1 remote search (repos without snapshots), t2 local match with t3 confirmation")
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
    cdx = targets.add_parser("cyclonedx", help="CycloneDX 1.6 CBOM per project, validated against the official schema")
    cdx.add_argument("--project", action="append", metavar="ID", help="a project id (repeatable; default all)")
    cdx.add_argument("--out", help="output directory (default: dist/cyclonedx)")

    layers.add_parser("seed-deps", help="seed the manifest scanner cache from local snapshots (no network)")
    reach = layers.add_parser("reach", help="L4: entry-point reachability of confirmed Rust, Go, Solidity and JS/TS findings")
    _selection(reach)

    kb = commands.add_parser("kb", help="long-tail library mapping: propose, review, promote")
    kb_cmd = kb.add_subparsers(dest="kb_command", required=True)
    kb_cmd.add_parser("candidates", help="propose primitives for unmapped crypto packages from registry metadata")
    kb_cmd.add_parser("promote", help="write accepted rows of data/reviewed/kb_decisions.tsv into data/libs/")

    mcp = commands.add_parser("mcp", help="local read-only MCP server on stdio: project reports, scores, primitives, libraries")
    mcp.add_argument("--db", metavar="PATH", help="SQLite database (default: $CBOM_DB, else dist/crypto_cbom.sqlite in the "
                     "working directory or a parent, else ~/.cache/crypto-cbom/crypto_cbom.sqlite)")
    mcp.add_argument("--download", action="store_true",
                     help="first download the database of the latest GitHub Release (to --db if given, else the cache path)")
    mcp.add_argument("--log-level", choices=("warning", "info", "debug"), default="warning", help="stderr log level")
    db = commands.add_parser("db", help="the released SQLite database")
    db_cmd = db.add_subparsers(dest="db_command", required=True)
    download = db_cmd.add_parser("download", help="download crypto_cbom.sqlite from the latest GitHub Release and check its SHA-256")
    download.add_argument("--dest", metavar="PATH", help="target file (default: ~/.cache/crypto-cbom/crypto_cbom.sqlite)")
    intake = commands.add_parser("intake", help="check or apply a lead submitted through an intake Issue form "
                                                "(only in a crypto-cbom checkout)")
    intake_cmd = intake.add_subparsers(dest="intake_command", required=True)
    for name, text in (("check", "parse, check, convert in a temporary data copy and compile it; never writes data/"),
                       ("apply", "the same checks, then write the converted lead into data/ (or --data-dir)")):
        sub = intake_cmd.add_parser(name, help=text)
        sub.add_argument("--body-file", required=True, metavar="FILE", help="the Issue body (Markdown)")
        if name == "apply":
            sub.add_argument("--issue", required=True, type=int, metavar="N", help="Issue number used in generated ids")
        kind = sub.add_mutually_exclusive_group()
        kind.add_argument("--kind", choices=("project", "dependency", "security", "mapping"), help="the lead type")
        kind.add_argument("--labels", metavar="JSON", help="JSON list of the Issue labels; the type comes from the "
                          "single intake:<kind> label (default: inferred from the body headings)")
        sub.add_argument("--offline", action="store_true", help="skip the GitHub API checks of repositories")
        sub.add_argument("--dry-run", action="store_true", help="print the unified diff of the draft"
                         + ("" if name == "check" else " and write nothing"))
        if name == "check":
            sub.add_argument("--report", metavar="FILE", help="also write the Markdown report to FILE")
        sub.add_argument("--json", action="store_true", help="print a JSON summary instead of the Markdown report")
        sub.add_argument("--data-dir", metavar="DIR", help="catalogue data directory (default: data/ of the checkout)")
    args = parser.parse_args(argv)
    try:
        if args.command == "bench":
            from cbom import bench as module
            return module.run(args)
        # The MCP server and the database download must not import the scanners (cbom.scan).
        if args.command == "mcp":
            from cbom import mcp_server
            return mcp_server.run(args)
        if args.command == "db":
            from cbom import mcp_server
            return mcp_server.run_download(args)
        if args.command == "intake":
            from cbom import intake
            return intake.run(args)
        from cbom import scan as module
        if args.command == "fetch":
            return module.run_fetch(args)
        if args.command == "scan" and args.layer == "code":
            return module.run_scan(args)
        if args.command == "kb":
            from cbom import kb as module
            return module.candidates(args) if args.kb_command == "candidates" else module.promote(args)
        if args.command == "export" and args.target == "cyclonedx":
            from cbom import cyclonedx
            return cyclonedx.run(args)
        if args.command == "export" and args.target == "site":
            from cbom import site
            return site.run(args)
        if args.command == "scan" and args.layer == "seed-deps":
            from cbom import seed_deps
            return seed_deps.run(args)
        if args.command == "scan" and args.layer == "reach":
            from cbom import reach as module
            return module.run(args)
        if args.command == "scan" and args.layer == "onchain":
            from cbom import onchain
            return onchain.run(args)
    except (OSError, ValueError) as exc:
        print(f"cbom {args.command}: {exc}", file=sys.stderr)
        return 1
    return 0
