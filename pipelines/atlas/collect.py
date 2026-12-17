"""Collect from repository root. Use --resume RUN_ID for the same immutable snapshot."""

import argparse
import subprocess
import time
from uuid import uuid4
import requests
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from common import (
    ADDR,
    BOOK,
    GETTERS,
    REF,
    ROLES,
    W,
    address,
    constants,
    digest,
    load,
    now,
    reserves,
    rpc_result,
    save,
    words,
)

RPC = [
    "https://ethereum-rpc.publicnode.com",
    "https://eth.drpc.org",
    "https://ethereum.public.blockpi.network/v1/rpc/public",
    "https://eth.llamarpc.com",
]
API = "https://api.github.com/repos/"
CONFIG = "scripts/configs/pools/ethereum.ts"


class ExpiredState(RuntimeError):
    pass


class Collector:
    def __init__(self, rid):
        self.run = W / "runs" / rid
        self.raw = W / "raw" / rid
        self.raw.mkdir(parents=True, exist_ok=True)
        self.path = self.run / "manifest.json"
        self.m = (
            load(self.path)
            if self.path.exists()
            else dict(
                run_id=rid,
                observed_at=now(),
                git_commit=subprocess.check_output(
                    ["git", "rev-parse", "HEAD"], text=True
                ).strip(),
                files={},
                observations={},
                failures={},
            )
        )
        self.session = requests.Session()
        self.github = requests.Session()
        self.github.trust_env = False
        self.checked = set()

    def checkpoint(self):
        save(self.path, self.m)

    def fetch(self, key, url, params=None, session=None):
        path = self.raw / (key + "-" + uuid4().hex[:10] + ".json")
        record = dict(url=url, request=params, observed_at=now())
        s = session or self.session
        try:
            r = s.request(
                "POST" if params else "GET", url, json=params, timeout=(5, 18)
            )
            record.update(status=r.status_code, body=r.text)
        except requests.RequestException as exc:
            record.update(status=0, body=str(exc))
        save(path, record)
        with (self.run / "run.log").open("a") as f:
            print(record["observed_at"], key, record["status"], path, file=f)
        time.sleep(0.12)
        if record["status"] != 200:
            raise ValueError(f'{url}: HTTP {record["status"]}, {path}')
        return record["body"], str(path)

    def file(self, key, url, dest=None):
        if key not in self.m["files"]:
            error = None
            for s in [self.github, self.session]:
                try:
                    body, raw = self.fetch(key, url, session=s)
                    break
                except ValueError as exc:
                    error = exc
            else:
                raise error
            if dest:
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(body.encode())
            p = str(dest or raw)
            self.m["files"][key] = dict(path=p, raw=raw, sha256=digest(p), url=url)
            self.checkpoint()
        f = self.m["files"][key]
        if digest(f["path"]) != f["sha256"]:
            raise ValueError("cache checksum mismatch")
        return Path(f["path"]).read_text() if dest else load(f["raw"])["body"]

    def registry(self):
        repo = json.loads(self.file("book-repo", API + BOOK))
        sha = json.loads(self.file("main", API + BOOK + "/git/ref/heads/main"))[
            "object"
        ]["sha"]
        if not re.fullmatch("[0-9a-f]{40}", sha):
            raise ValueError("invalid commit")
        self.m.update(
            address_book_commit=sha,
            reference_commit=REF,
            reference_equal=sha == REF,
            repo_id=repo["id"],
            owner=repo["owner"]["login"],
        )

        def src(name):
            return self.file(
                Path(name).stem,
                "https://raw.githubusercontent.com/" + BOOK + "/" + sha + "/" + name,
                W / "repos" / BOOK / sha / name,
            )

        config = src(CONFIG)
        markets = {}
        for key, body in re.findall(
            r"export const (\w+): PoolConfig = \{(.*?)\n\};", config, re.S
        ):
            if "v3" not in key.lower() or "chainId: ChainId.mainnet," not in body:
                continue
            name = re.search(r"name: '(\w+)'", body)[1]
            provider = re.search(r"POOL_ADDRESSES_PROVIDER: '(" + ADDR + r")'", body)[
                1
            ].lower()
            lib = "AaveV3" + name
            src("src/" + lib + ".sol")
            f = self.m["files"][lib]
            c = constants(f["path"])
            if c[ROLES[0]] != provider or any(
                c["POOL"] == m["components"]["POOL"]
                or provider == m["components"][ROLES[0]]
                for m in markets.values()
            ):
                raise ValueError("conflicting market identity")
            markets[name] = dict(
                library=lib, source=f["path"], components={k: c[k] for k in ROLES}
            )
        self.m["markets"] = markets
        self.checkpoint()

    def rpc(self, url, key, calls):
        request = [
            dict(jsonrpc="2.0", id=i + 1, method=m, params=p)
            for i, (_, m, p) in enumerate(calls)
        ]
        body, path = self.fetch(key, url, request if len(request) > 1 else request[0])
        response = json.loads(body)
        rows = response if isinstance(response, list) else [response]
        by_id = {r.get("id"): r for r in rows}
        if len(by_id) != len(rows):
            raise ValueError("duplicate RPC ids")
        return [(by_id.get(q["id"], {}), dict(path=path, id=q["id"])) for q in request]

    def check(self, url):
        if url in self.checked:
            return

        def read(method, params):
            ((r, ref),) = self.rpc(url, "anchor", [(method, method, params)])
            return r["result"], ref

        chain, c = read("eth_chainId", [])
        if int(chain, 16) != 1:
            raise ValueError("wrong chain")
        if "block_hash" not in self.m:
            block, b = read("eth_getBlockByNumber", ["finalized", False])
            self.m.update(
                block_hash=block["hash"],
                block_number=int(block["number"], 16),
                finalized=b,
            )
            self.checkpoint()
        block, b = read("eth_getBlockByNumber", [hex(self.m["block_number"]), False])
        if block["hash"] != self.m["block_hash"]:
            raise ValueError("block hash mismatch")
        self.m.setdefault("anchors", {})[url] = [c, b]
        self.checked.add(url)
        self.checkpoint()

    def batch(self, calls):
        obs = self.m["observations"]
        pending = [q for q in calls if q[0] not in obs]
        expired = False
        for url in RPC:
            if not pending:
                break
            try:
                self.check(url)
                tag = dict(blockHash=self.m["block_hash"], requireCanonical=True)
                batch = [(k, m, p + [tag]) for k, m, p in pending]
                results = self.rpc(url, "state", batch)
                for (k, _, _), (r, ref) in zip(batch, results, strict=True):
                    if isinstance(r.get("result"), str) and r["result"] not in (
                        "0x",
                        "0x0",
                    ):
                        obs[k] = ref
                        self.m["failures"].pop(k, None)
                    else:
                        error = r.get("error", "missing/empty result")
                        expired |= any(
                            msg in str(error).lower()
                            for msg in (
                                "historical state",
                                "archive",
                                "state is not available",
                                "state unavailable",
                                "missing trie",
                                "state not available",
                                "state is pruned",
                                "header not found",
                                "historical rpc",
                            )
                        )
                        self.m["failures"][k] = dict(error=error, **ref)
                pending = [q for q in pending if q[0] not in obs]
            except (KeyError, ValueError, TypeError) as exc:
                self.m["failures"].update({k: str(exc) for k, _, _ in pending})
            self.checkpoint()
        if pending and expired:
            raise ExpiredState("fixed-block state unavailable: " + pending[0][0])
        if pending:
            raise RuntimeError("unavailable state: " + pending[0][0])

    def result(self, key):
        ref = self.m["observations"][key]
        return rpc_result(ref)[0]

    def collect(self):
        if (self.run / "sha256.json").exists() and self.m.get("collected"):
            for path, h in load(self.run / "sha256.json").items():
                if digest(path) != h:
                    raise ValueError("sealed input changed: " + path)
            return
        self.registry()
        c = self.m["markets"]["Ethereum"]["components"]
        provider = c[ROLES[0]]

        def call(key, to, data):
            return key, "eth_call", [dict(to=to, data="0x" + data)]

        self.batch([call(k, provider, v) for k, v in GETTERS.items()])
        roots = {k: address(words(self.result(k))[0]) for k in GETTERS}
        self.batch(
            [
                call("reserves", roots["POOL"], "d1946dbc"),
                call("provider", roots["POOL"], "0542975c"),
            ]
        )
        assets = reserves(self.result("reserves"))
        calls = []
        for addr in sorted(set([provider, *roots.values(), *assets])):
            calls.append(("code:" + addr, "eth_getCode", [addr]))
        for a in assets:
            arg = a[2:].zfill(64)
            calls.extend(
                [
                    call("symbol:" + a, a, "95d89b41"),
                    call("decimals:" + a, a, "313ce567"),
                    call("config:" + a, roots["POOL"], "c44b11f7" + arg),
                    call(
                        "tokens:" + a,
                        roots["AAVE_PROTOCOL_DATA_PROVIDER"],
                        "d2493b6c" + arg,
                    ),
                    call("source:" + a, roots["ORACLE"], "92bf2be0" + arg),
                ]
            )
        for i in range(0, len(calls), 12):
            self.batch(calls[i : i + 12])
        self.m["state_complete"] = True
        self.checkpoint()
        from screening import snapshot

        snapshot(self)
        self.m["collected"] = not self.m["failures"]
        self.checkpoint()
        if self.m["collected"]:
            files = [
                *self.raw.glob("*.json"),
                self.path,
                *[Path(f["path"]) for f in self.m["files"].values()],
            ]
            save(
                self.run / "sha256.json",
                {str(p): digest(p) for p in sorted(set(files))},
            )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(__doc__)
    cli.add_argument("--resume")
    opts = cli.parse_args()

    def fresh_id():
        return (
            "aave-step2-"
            + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
            + "-"
            + uuid4().hex[:6]
        )

    rid = opts.resume or fresh_id()
    if opts.resume and not (W / "runs" / rid / "manifest.json").exists():
        cli.error("resume manifest does not exist")
    for attempt in range(2):
        print(rid, flush=True)
        collector = Collector(rid)
        collector.checkpoint()
        try:
            collector.collect()
            if not collector.m.get("collected"):
                raise RuntimeError("repository lookup incomplete; resume this run")
            break
        except Exception as exc:
            save(
                collector.run / "last_failure.json",
                dict(time=now(), error=str(exc), failures=collector.m["failures"]),
            )
            if not isinstance(exc, ExpiredState) or attempt:
                raise
            rid = fresh_id()
