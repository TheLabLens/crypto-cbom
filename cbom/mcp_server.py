"""`cbom mcp` and `cbom db download`: a local, read-only MCP server over stdio (design section 8).

Transport: line-delimited JSON-RPC 2.0 on stdin and stdout, one UTF-8 message per line. stdout
carries protocol messages only; logs go to stderr. The database is opened read-only
(`mode=ro`, `PRAGMA query_only = ON`) and checked before stdin is read: without
`meta.schema_version >= 3` and a `project_scores` table the server exits with status 2.
The network is used only by `--download` and `cbom db download`.
This module imports neither the scanners (cbom.scan) nor pipelines/, so it runs from a plain
`pip install` outside a checkout. The tools themselves live in cbom/mcp_tools.py.
"""
import hashlib
import json
import logging
import os
import sqlite3
import sys
import tempfile
from pathlib import Path

from cbom import __version__, mcp_tools

PROTOCOL_VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
DEFAULT_PROTOCOL = "2025-06-18"
MIN_SCHEMA_VERSION = 3
DB_NAME = "crypto_cbom.sqlite"
RELEASE_API = "https://api.github.com/repos/TheLabLens/crypto-cbom/releases/latest"
TIMEOUT = 60
HINT = "run `cbom db download` or `make build-db`"
INSTRUCTIONS = (
    "crypto-cbom: evidence-backed cryptography inventory of Web3 projects, institutions and their open-source "
    "repositories. Use `search` to find ids, then `get_project_report` for a project's grade, scores and "
    "plain-language explanation (lang en or zh). Grades are absolute: B is quantum risk only; C, D and E add "
    "about one, two and four or more standard issues. Read-only; data from the local SQLite database.\n"
    "crypto-cbom：Web3 项目、机构及其开源仓库的密码学清单。先用 `search` 查 ID，再用 `get_project_report` "
    "获取等级、评分和通俗解释（lang 可选 en 或 zh）。等级有固定含义：B 只有量子风险，C、D、E 另有约 1、2、4 个及以上"
    "标准问题。只读，数据来自本地 SQLite 数据库。")
log = logging.getLogger("cbom.mcp")


class DatabaseError(Exception):
    """The database is missing, unreadable, too old, or could not be downloaded (exit status 2)."""


def cache_path() -> Path:
    return Path.home() / ".cache" / "crypto-cbom" / DB_NAME


def locate(db_arg=None):
    """--db PATH (used as given, even if missing), else the first existing of $CBOM_DB,
    dist/crypto_cbom.sqlite in the working directory or a parent, and the user cache."""
    if db_arg:
        return Path(db_arg)
    cwd = Path.cwd()
    candidates = [Path(os.environ["CBOM_DB"])] if os.environ.get("CBOM_DB") else []
    candidates += [folder / "dist" / DB_NAME for folder in (cwd, *cwd.parents)]
    candidates.append(cache_path())
    return next((p for p in candidates if p.is_file()), None)


def _problem(db):
    """Why this database cannot serve the tools, or None."""
    tables = {name for (name,) in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    version = None
    if "meta" in tables:
        row = db.execute("SELECT value FROM meta WHERE key = 'schema_version'").fetchone()
        try:
            version = int(row[0]) if row else None
        except (TypeError, ValueError):
            version = None
    if version is None or version < MIN_SCHEMA_VERSION or "project_scores" not in tables:
        found = "no schema_version" if version is None else f"schema_version {version}"
        return f"{found}; needs schema_version >= {MIN_SCHEMA_VERSION} and a project_scores table"
    return None


def _connect(path: Path):
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    db.execute("PRAGMA query_only = ON")
    return db


def open_db(path):
    """Open the database read-only and check its version; DatabaseError otherwise."""
    if path is None:
        raise DatabaseError("no database found (looked at --db, $CBOM_DB, dist/crypto_cbom.sqlite in the working "
                            f"directory and its parents, and {cache_path()}); {HINT}")
    path = Path(path)
    if not path.is_file():
        raise DatabaseError(f"{path}: database not found; {HINT}")
    try:
        db = _connect(path)
        problem = _problem(db)
    except sqlite3.DatabaseError as exc:
        raise DatabaseError(f"{path}: not a readable SQLite database ({exc}); {HINT}") from None
    if problem:
        db.close()
        raise DatabaseError(f"{path}: database is too old ({problem}); {HINT}")
    return db


def _expected_sha(sums: str, name: str):
    for line in sums.splitlines():
        parts = line.split()
        if len(parts) == 2 and parts[1].lstrip("*") == name:
            return parts[0].lower()
    return None


def download(dest: Path) -> Path:
    """Fetch crypto_cbom.sqlite from the latest GitHub Release, check it against SHA256SUMS and its
    schema version, then move it atomically to dest. The temporary file is removed on any failure."""
    import requests

    dest = Path(dest)
    try:
        reply = requests.get(RELEASE_API, timeout=TIMEOUT, headers={"Accept": "application/vnd.github+json"})
        reply.raise_for_status()
        release = reply.json()
        tag = release.get("tag_name", "?")
        assets = {a["name"]: a["browser_download_url"] for a in release.get("assets", [])}
        if DB_NAME not in assets or "SHA256SUMS" not in assets:
            raise DatabaseError(f"release {tag} has no {DB_NAME} or SHA256SUMS asset")
        sums = requests.get(assets["SHA256SUMS"], timeout=TIMEOUT)
        sums.raise_for_status()
        expected = _expected_sha(sums.text, DB_NAME)
        if expected is None:
            raise DatabaseError(f"SHA256SUMS of release {tag} has no line for {DB_NAME}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=f".{DB_NAME}.", suffix=".tmp", dir=dest.parent)
        tmp = Path(tmp)
        try:
            digest = hashlib.sha256()
            with os.fdopen(fd, "wb") as out, requests.get(assets[DB_NAME], timeout=TIMEOUT, stream=True) as body:
                body.raise_for_status()
                for chunk in body.iter_content(1 << 20):
                    digest.update(chunk)
                    out.write(chunk)
            if digest.hexdigest() != expected:
                raise DatabaseError(f"{DB_NAME} of release {tag} does not match SHA256SUMS "
                                    f"(got {digest.hexdigest()}, expected {expected})")
            try:
                db = _connect(tmp)
                problem = _problem(db)
                db.close()
            except sqlite3.DatabaseError as exc:
                raise DatabaseError(f"{DB_NAME} of release {tag} is not a readable SQLite database ({exc})") from None
            if problem:
                raise DatabaseError(f"the latest release ({tag}) still ships a v2 database ({problem}); "
                                    "wait for the v3 release or run `make build-db`")
            os.replace(tmp, dest)
        finally:
            tmp.unlink(missing_ok=True)
    except requests.RequestException as exc:
        raise DatabaseError(f"download failed: {exc}") from None
    print(f"cbom: downloaded {DB_NAME} of release {tag} to {dest}", file=sys.stderr)
    return dest


def _result(rid, result):
    return dict(jsonrpc="2.0", id=rid, result=result)


def _error(rid, code, message, data=None):
    error = dict(code=code, message=message)
    if data is not None:
        error["data"] = data
    return dict(jsonrpc="2.0", id=rid, error=error)


class Server:
    """JSON-RPC dispatch for one stdio session; `handle(line)` returns the reply or None."""

    def __init__(self, db):
        self.db = db
        self.initialized = False

    def initialize(self, params):
        requested = params.get("protocolVersion")
        self.initialized = True
        return dict(protocolVersion=requested if requested in PROTOCOL_VERSIONS else DEFAULT_PROTOCOL,
                    capabilities=dict(tools=dict(listChanged=False)),
                    serverInfo=dict(name="crypto-cbom", version=__version__), instructions=INSTRUCTIONS)

    def handle(self, line):
        try:
            msg = json.loads(line)
        except ValueError as exc:
            return _error(None, -32700, "Parse error", dict(message=str(exc)))
        if not isinstance(msg, dict):
            return _error(None, -32600, "Invalid Request")
        if "method" not in msg:
            return None  # a response; this server sends no requests
        rid, method = msg.get("id"), msg["method"]
        if "id" not in msg:
            return None  # notifications (notifications/initialized, cancelled, ...) need no reply
        if msg.get("jsonrpc") != "2.0" or not isinstance(method, str):
            return _error(rid, -32600, "Invalid Request")
        params = msg.get("params")
        params = {} if params is None else params
        try:
            if not isinstance(params, dict):
                raise mcp_tools.InvalidParams(["params"], "params must be an object")
            if method == "initialize":
                return _result(rid, self.initialize(params))
            if method == "ping":
                return _result(rid, {})
            if method not in ("tools/list", "tools/call"):
                return _error(rid, -32601, f"Method not found: {method}")
            if not self.initialized:
                return _error(rid, -32002, "Server not initialized: send initialize first")
            if method == "tools/list":
                return _result(rid, dict(tools=mcp_tools.listing()))
            arguments = params.get("arguments")
            return _result(rid, mcp_tools.call_tool(self.db, params.get("name"), {} if arguments is None else arguments))
        except mcp_tools.InvalidParams as exc:
            return _error(rid, -32602, f"Invalid params: {exc.message}", dict(path=exc.path, message=exc.message))
        except Exception as exc:  # one failed request; the server keeps running
            log.error("%s failed: %s: %s", method, type(exc).__name__, exc, exc_info=log.isEnabledFor(logging.DEBUG))
            return _error(rid, -32603, "Internal error", dict(message=f"{type(exc).__name__}: {exc}"))


def serve(db, stdin, stdout):
    """Read requests from the binary stream stdin until EOF and write replies to stdout."""
    server = Server(db)
    for raw in iter(stdin.readline, b""):
        line = raw.decode("utf-8", errors="replace").strip()
        if not line:
            continue
        reply = server.handle(line)
        if reply is not None:
            stdout.write(json.dumps(reply, ensure_ascii=False).encode("utf-8") + b"\n")
            stdout.flush()


def _logging(level="warning"):
    logging.basicConfig(stream=sys.stderr, level=getattr(logging, level.upper()),
                        format="cbom mcp: %(levelname)s %(message)s")


def run(args):
    """`cbom mcp`: check (or download) the database, then serve stdio until EOF."""
    _logging(args.log_level)
    try:
        path = download(Path(args.db) if args.db else cache_path()) if args.download else locate(args.db)
        db = open_db(path)
    except DatabaseError as exc:
        print(f"cbom mcp: {exc}", file=sys.stderr)
        return 2
    log.info("serving %s (crypto-cbom %s)", path, __version__)
    try:
        serve(db, sys.stdin.buffer, sys.stdout.buffer)
    except KeyboardInterrupt:
        pass
    finally:
        db.close()
    return 0


def run_download(args):
    """`cbom db download [--dest PATH]`."""
    _logging()
    try:
        download(Path(args.dest) if args.dest else cache_path())
    except DatabaseError as exc:
        print(f"cbom db download: {exc}", file=sys.stderr)
        return 2
    return 0
