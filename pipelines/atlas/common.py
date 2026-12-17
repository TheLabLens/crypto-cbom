"""Shared evidence store and strictly sized Ethereum return-value readers."""

import hashlib
import json
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

W = Path("warehouse")
BASE = Path("pipelines/atlas")
NET = "eip155:1"
BOOK = "aave-dao/aave-address-book"
REF = "6aa961b07362da6dfe70fee4b6c9e6b0b066c499"
ROLES = [
    "POOL_ADDRESSES_PROVIDER",
    "POOL",
    "POOL_CONFIGURATOR",
    "ORACLE",
    "AAVE_PROTOCOL_DATA_PROVIDER",
]
GETTERS = dict(
    zip(ROLES[1:], ["026b1d5f", "631adfca", "fca513a8", "e860accb"], strict=True)
)
ADDR = r"0x[0-9a-fA-F]{40}"
ZERO = "0x" + "0" * 40


def now():
    return datetime.now(timezone.utc).isoformat()


def save(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n")
    tmp.replace(path)


def load(path):
    return json.loads(Path(path).read_text())


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def db(path):
    cx = sqlite3.connect(path)
    cx.execute("PRAGMA foreign_keys=ON")
    cx.row_factory = sqlite3.Row
    return cx


def words(value):
    raw = bytes.fromhex(value.removeprefix("0x"))
    if len(raw) % 32:
        raise ValueError("unaligned ABI data")
    return [int.from_bytes(raw[i : i + 32]) for i in range(0, len(raw), 32)]


def address(word):
    if word >= 2**160:
        raise ValueError("invalid ABI address padding")
    return f"0x{word:040x}"


def reserves(value):
    off, size, *items = words(value)
    if (
        off != 32
        or size != len(items)
        or len(set(items)) != size
        or 0 in items
        or not size
    ):
        raise ValueError("invalid reserve list")
    return [address(v) for v in items]


def symbol(value):
    raw = bytes.fromhex(value[2:])
    if len(raw) == 32:
        return raw.rstrip(b"\0").decode()
    off, size, *_ = words(value)
    if off != 32 or len(raw) != 64 + 32 * ((size + 31) // 32):
        raise ValueError("invalid ABI string")
    return raw[64 : 64 + size].decode()


def constants(path):
    return {
        k: v.lower()
        for k, v in re.findall(
            r"constant\s+(\w+)\s*=\s*(?:\w+\()?(" + ADDR + r")\)?;",
            Path(path).read_text(),
        )
    }


def book_assets(c):
    return {
        v: k.removesuffix("_UNDERLYING")
        for k, v in c.items()
        if k.endswith("_UNDERLYING")
    }


def rpc_result(ref):
    rec = load(ref["path"])

    def select(rows):
        return next(
            r
            for r in (rows if isinstance(rows, list) else [rows])
            if r["id"] == ref["id"]
        )

    return select(json.loads(rec["body"]))["result"], select(rec["request"]), rec["url"]
