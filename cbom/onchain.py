"""On-chain evidence for EVM contracts and Solana programs registered under `onchain:` in project YAML.

EVM: read runtime bytecode (following EIP-1967 proxies), walk the opcodes, and record calls to
precompile addresses, KECCAK256 use, and PUSH32 curve constants. When Sourcify has verified
source, scan it with the T2/T3 rules as well.
Solana: native precompile programs map directly to primitives. For BPF programs, read the
ELF from the program-data account and record imported syscalls, by symbol name (SBPFv1
relocations) or by the murmur3 hash used in static syscall calls.
"""
import base64
import gzip
import hashlib
import json
import os
import re
import struct
import tempfile
import time
import urllib.request
from pathlib import Path

import yaml

from cbom import __version__
from cbom.paths import DATA, cache_dir

KB_FILE = DATA / "kb" / "onchain.yaml"
FINDINGS = DATA / "scans" / "onchain_findings.jsonl"
EVM_RPC = {
    1: os.environ.get("CBOM_RPC_EVM_1", "https://ethereum-rpc.publicnode.com"),
    56: os.environ.get("CBOM_RPC_EVM_56", "https://bsc-rpc.publicnode.com"),
    42161: os.environ.get("CBOM_RPC_EVM_42161", "https://arbitrum-one-rpc.publicnode.com"),
}
SOLANA_RPC = os.environ.get("CBOM_RPC_SOLANA", "https://api.mainnet-beta.solana.com")
EIP1967_IMPL = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"
UPGRADEABLE_LOADER = "BPFLoaderUpgradeab1e11111111111111111111111"
STATICCALL, CALL, KECCAK256, PUSH1, PUSH32 = 0xFA, 0xF1, 0x20, 0x60, 0x7F
TERMINATORS = {0x00, 0x56, 0xF3, 0xFD, 0xFE, 0xFF}  # STOP JUMP RETURN REVERT INVALID SELFDESTRUCT


def _arity():
    """(pops, pushes) for every opcode the stack tracker needs to step over."""
    table = {op: (2, 1) for op in [*range(0x01, 0x08), 0x0A, 0x0B, *range(0x10, 0x15), 0x16, 0x17, 0x18, 0x1A, 0x1B, 0x1C, 0x1D, 0x20]}
    table.update({0x08: (3, 1), 0x09: (3, 1), 0x15: (1, 1), 0x19: (1, 1)})
    table.update({op: (0, 1) for op in [0x30, 0x32, 0x33, 0x34, 0x36, 0x38, 0x3A, 0x3D, *range(0x41, 0x49), 0x4A, 0x58, 0x59, 0x5A, 0x5F]})
    table.update({op: (1, 1) for op in [0x31, 0x35, 0x3B, 0x3F, 0x40, 0x49, 0x51, 0x54, 0x5C]})
    table.update({0x37: (3, 0), 0x39: (3, 0), 0x3C: (4, 0), 0x3E: (3, 0), 0x5E: (3, 0)})
    table.update({0x50: (1, 0), 0x52: (2, 0), 0x53: (2, 0), 0x55: (2, 0), 0x56: (1, 0), 0x57: (2, 0), 0x5D: (2, 0), 0x5B: (0, 0), 0x00: (0, 0)})
    table.update({0xA0 + n: (2 + n, 0) for n in range(5)})
    table.update({0xF0: (3, 1), 0xF1: (7, 1), 0xF2: (7, 1), 0xF3: (2, 0), 0xF4: (6, 1), 0xF5: (4, 1), 0xFA: (6, 1),
                  0xFD: (2, 0), 0xFE: (0, 0), 0xFF: (1, 0)})
    return table


ARITY = _arity()


def call_targets(ops):
    """Yield (pc, opcode, address) for CALL/STATICCALL whose address is a known constant.

    Tracks constants on an abstract stack along straight-line code (including fall-through
    into JUMPDESTs). Values that arrive through a jump are unknown, so some calls are missed.
    """
    stack = []
    for pc, op, value in ops:
        if PUSH1 <= op <= PUSH32 or op == 0x5F:
            stack.append(value if op != 0x5F else 0)
        elif 0x80 <= op <= 0x8F:
            n = op - 0x7F
            stack.append(stack[-n] if len(stack) >= n else None)
        elif 0x90 <= op <= 0x9F:
            n = op - 0x8F
            while len(stack) < n + 1:
                stack.insert(0, None)
            stack[-1], stack[-1 - n] = stack[-1 - n], stack[-1]
        else:
            if op in (STATICCALL, CALL):
                target = stack[-2] if len(stack) >= 2 else None
                if target is not None:
                    yield pc, op, target
            pops, pushes = ARITY.get(op, (0, 0))
            del stack[max(0, len(stack) - pops):]
            stack.extend([None] * pushes)
        if op in TERMINATORS:
            stack = []


def load_kb():
    return yaml.safe_load(KB_FILE.read_text())


# --- JSON-RPC with a small on-disk cache ---------------------------------------------------------

def _rpc(url, method, params, cache_key=None):
    path = cache_dir() / "rpc" / (hashlib.sha256(f"{url}|{cache_key}".encode()).hexdigest() + ".json.gz") if cache_key else None
    if path and path.exists():
        return json.loads(gzip.decompress(path.read_bytes()))
    body = json.dumps(dict(jsonrpc="2.0", id=1, method=method, params=params)).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, body, {"content-type": "application/json"})
            reply = json.loads(urllib.request.urlopen(req, timeout=60).read())
            break
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)
    if "error" in reply:
        raise OSError(f"{method} failed: {reply['error']}")
    if path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(gzip.compress(json.dumps(reply["result"]).encode(), mtime=0))
    return reply["result"]


def _get_json(url):
    try:
        return json.loads(urllib.request.urlopen(url, timeout=60).read())
    except Exception:
        return None


# --- EVM -----------------------------------------------------------------------------------------

def disassemble(code: bytes):
    """Yield (pc, opcode, push_value_or_None)."""
    pc = 0
    while pc < len(code):
        op = code[pc]
        if PUSH1 <= op <= PUSH32:
            n = op - PUSH1 + 1
            yield pc, op, int.from_bytes(code[pc + 1: pc + 1 + n], "big")
            pc += 1 + n
        else:
            yield pc, op, None
            pc += 1


def evm_bytecode_findings(code: bytes, kb):
    """Return {(rule_id, algo_id): detail} for one runtime bytecode."""
    precompiles = {int(p["address"]): p for p in kb["evm_precompiles"]}
    constants = {int(c["value"], 16): c for c in kb["evm_push32_constants"]}
    # Solidity's IPFS digest contains byte 0x20 as a length, not a KECCAK opcode.
    # Strip only the exact canonical IPFS + compiler-version CBOR trailer.
    footer = re.search(rb"\xa2\x64ipfs\x58\x22\x12\x20.{32}\x64solc\x43.{3}\x00\x33\Z", code, re.S)
    ops = list(disassemble(code[:footer.start()] if footer else code))
    out = {}
    keccaks = sum(1 for _, op, _ in ops if op == KECCAK256)
    if keccaks:
        out[("evm.opcode.keccak256", "keccak-256")] = f"{keccaks} KECCAK256 opcodes"
    for pc, op, target in call_targets(ops):
        if target in precompiles:
            p = precompiles[target]
            for algo in p["algo_ids"]:
                out.setdefault((f"evm.precompile.{target:#04x}", algo), f"{p['name']} call at pc {pc}")
    for pc, op, value in ops:
        if op == PUSH32 and value in constants:
            c = constants[value]
            for algo in c["algo_ids"]:
                out.setdefault((f"evm.push32.{c['value'][:8]}", algo), f"PUSH32 {c['name']} at pc {pc}")
    return out


def scan_evm(target, kb):
    chain = int(target["chain"].split(":")[1])
    url = EVM_RPC.get(chain)
    if not url:
        raise ValueError(f"no RPC endpoint configured for chain {chain}")
    if int(_rpc(url, "eth_chainId", []), 16) != chain:
        raise ValueError(f"RPC chain ID differs from {chain}")
    block = int(_rpc(url, "eth_blockNumber", []), 16)
    tag = hex(block)
    addresses = [target["address"]]
    slot = _rpc(url, "eth_getStorageAt", [target["address"], EIP1967_IMPL, tag], f"slot|{target['address']}|{block}")
    if int(slot, 16):
        addresses.append("0x" + slot[-40:])
    rows = []
    for address in addresses:
        code_hex = _rpc(url, "eth_getCode", [address, tag], f"code|{address}|{block}")
        code = bytes.fromhex(code_hex[2:])
        if not code:
            raise ValueError(f"no runtime bytecode at {address} at block {block}")
        code_hash = "0x" + hashlib.sha256(code).hexdigest()
        role = "implementation" if address != target["address"] else "target"
        for (rule, algo), detail in sorted(evm_bytecode_findings(code, kb).items()):
            rows.append(_row(target, address, role, block, code_hash, "bytecode", rule, algo, detail, "high"))
        rows += _verified_source(target, chain, address, role, block, code_hash)
    return rows


def _verified_source(target, chain, address, role, block, code_hash):
    """Scan Sourcify-verified sources with the T2/T3 rules (production scope only)."""
    from cbom import t2
    from cbom.targets import Repo

    info = _get_json(f"https://sourcify.dev/server/v2/contract/{chain}/{address}?fields=sources,compilation.name")
    if not info or not info.get("sources"):
        return []
    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for name, src in info["sources"].items():
            dest = root / name.lstrip("/").replace("..", "_")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(src.get("content", ""))
        repo = Repo(target["project_id"], "onchain", "sourcify", "0" * 40)
        seen = set()
        for f in t2.scan_snapshot(repo, root):
            if f["tier"] != "T3" or f["scope"] != "production" or (f["rule_id"], f["algo_id"]) in seen:
                continue
            seen.add((f["rule_id"], f["algo_id"]))
            detail = f"{f['path']}:{f.get('line')} {f.get('snippet', '')}"[:200]
            rows.append(_row(target, address, role, block, code_hash, "verified_source", f["rule_id"], f["algo_id"],
                             detail, f["confidence"]))
    return rows


# --- Solana --------------------------------------------------------------------------------------

def murmur3_32(data: bytes, seed: int = 0) -> int:
    c1, c2, h = 0xCC9E2D51, 0x1B873593, seed
    n = len(data) // 4
    for (k,) in struct.iter_unpack("<I", data[: n * 4]):
        k = (k * c1) & 0xFFFFFFFF
        k = ((k << 15) | (k >> 17)) & 0xFFFFFFFF
        k = (k * c2) & 0xFFFFFFFF
        h ^= k
        h = ((h << 13) | (h >> 19)) & 0xFFFFFFFF
        h = (h * 5 + 0xE6546B64) & 0xFFFFFFFF
    tail, k = data[n * 4:], 0
    for i, b in enumerate(tail):
        k |= b << (8 * i)
    if tail:
        k = (k * c1) & 0xFFFFFFFF
        k = ((k << 15) | (k >> 17)) & 0xFFFFFFFF
        k = (k * c2) & 0xFFFFFFFF
        h ^= k
    h ^= len(data)
    h ^= h >> 16
    h = (h * 0x85EBCA6B) & 0xFFFFFFFF
    h ^= h >> 13
    h = (h * 0xC2B2AE35) & 0xFFFFFFFF
    h ^= h >> 16
    return h


def _b58decode(s: str) -> bytes:
    alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    n = 0
    for ch in s:
        n = n * 58 + alphabet.index(ch)
    raw = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return b"\0" * (len(s) - len(s.lstrip("1"))) + raw


def _b58encode(b: bytes) -> str:
    alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    n, out = int.from_bytes(b, "big"), ""
    while n:
        n, r = divmod(n, 58)
        out = alphabet[r] + out
    return "1" * (len(b) - len(b.lstrip(b"\0"))) + out


def elf_syscalls(elf: bytes, names):
    """Return the subset of syscall names an SBF ELF imports, by symbol string or call hash."""
    found = {name for name in names if name.encode() + b"\0" in elf}
    hashes = {murmur3_32(name.encode()): name for name in names}
    if elf[:4] == b"\x7fELF":
        shoff, = struct.unpack_from("<Q", elf, 0x28)
        shentsize, shnum = struct.unpack_from("<HH", elf, 0x3A)
        for i in range(shnum):
            base = shoff + i * shentsize
            if base + 64 > len(elf):
                break
            sh_type, sh_flags = struct.unpack_from("<IQ", elf, base + 4)
            sh_offset, sh_size = struct.unpack_from("<QQ", elf, base + 0x18)
            if sh_type == 1 and sh_flags & 0x4:  # PROGBITS + EXECINSTR
                text = elf[sh_offset: sh_offset + sh_size]
                for off in range(0, len(text) - 7, 8):
                    if text[off] in (0x85, 0x95) and (text[off + 1] >> 4) == 0:  # call imm (v1) or syscall (v3)
                        imm, = struct.unpack_from("<I", text, off + 4)
                        if imm in hashes:
                            found.add(hashes[imm])
    return found


def scan_solana(target, kb):
    program = target["address"]
    native = {p["program_id"]: p for p in kb["solana_native_programs"]}
    slot = _rpc(SOLANA_RPC, "getSlot", [])
    if program in native:
        p = native[program]
        return [_row(target, program, "target", slot, None, "native_program", f"solana.native.{program[:12]}", algo,
                     p["name"], "high") for algo in p["algo_ids"]]
    info = _rpc(SOLANA_RPC, "getAccountInfo", [program, {"encoding": "base64"}], f"acct|{program}|{slot // 100000}")
    value = info and info.get("value")
    if not value:
        raise OSError(f"program {program} not found")
    data = base64.b64decode(value["data"][0])
    if value["owner"] == UPGRADEABLE_LOADER:
        programdata = _b58encode(data[4:36])
        pd = _rpc(SOLANA_RPC, "getAccountInfo", [programdata, {"encoding": "base64"}], f"acct|{programdata}|{slot // 100000}")
        elf = base64.b64decode(pd["value"]["data"][0])[45:]
    else:
        elf = data
    code_hash = "0x" + hashlib.sha256(elf.rstrip(b"\0")).hexdigest()
    names = {s["name"]: s for s in kb["solana_syscalls"]}
    rows = []
    for name in sorted(elf_syscalls(elf, names)):
        for algo in names[name]["algo_ids"]:
            rows.append(_row(target, program, "target", slot, code_hash, "syscall", f"solana.syscall.{name}", algo,
                             f"imports {name}", "high"))
    for pid, p in native.items():
        if _b58decode(pid).rjust(32, b"\0") in elf:
            for algo in p["algo_ids"]:
                rows.append(_row(target, program, "target", slot, code_hash, "native_program_ref",
                                 f"solana.native-ref.{pid[:12]}", algo, f"references {p['name']}", "medium"))
    return rows


# --- records -------------------------------------------------------------------------------------

def _row(target, address, role, block, code_hash, method, rule, algo, detail, confidence):
    row = dict(project_id=target["project_id"], target_id=target["target_id"], chain=target["chain"],
               address=address, address_role=role, block=int(block), code_sha256=code_hash, method=method,
               rule_id=rule, algo_id=algo, detail=detail[:200], confidence=confidence, scanner_version=__version__)
    key = json.dumps([row[k] for k in ("target_id", "address", "method", "rule_id", "algo_id")])
    return {"finding_id": hashlib.sha256(key.encode()).hexdigest(), **{k: v for k, v in row.items() if v is not None}}


def targets_for(projects=None):
    out = []
    for path in sorted((DATA / "projects").glob("*.yaml")):
        if projects and path.stem not in projects:
            continue
        doc = yaml.safe_load(path.read_text())
        for t in doc.get("onchain", []):
            out.append(dict(t, project_id=doc["project_id"]))
    return out


def run(args):
    from cbom import targets as tg
    projects = args.project or (tg.bench_projects() if args.bench else None)
    kb = load_kb()
    selected = targets_for(projects)
    if not selected:
        raise ValueError("no onchain targets registered for the selection")
    rows, failed = [], []
    for t in selected:
        try:
            got = scan_evm(t, kb) if t["chain"].startswith("evm:") else scan_solana(t, kb)
            rows += got
            print(f"{t['target_id']}: {len({r['algo_id'] for r in got})} primitives, {len(got)} findings")
        except Exception as exc:  # keep scanning other targets; report at the end
            failed.append(f"{t['target_id']}: {exc}")
    scanned = {t["target_id"] for t in selected} - {f.split(":")[0] for f in failed}
    kept = []
    if FINDINGS.exists():
        kept = [json.loads(l) for l in FINDINGS.read_text().splitlines() if l.strip()]
        kept = [r for r in kept if r["target_id"] not in scanned]
    merged = sorted({r["finding_id"]: r for r in kept + rows}.values(),
                    key=lambda r: (r["project_id"], r["target_id"], r["address_role"], r["method"], r["rule_id"], r["algo_id"]))
    FINDINGS.write_text("".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in merged))
    print(f"onchain: {len(scanned)} targets scanned, {len(merged)} findings stored")
    for f in failed:
        print("FAILED", f)
    return 1 if failed else 0
