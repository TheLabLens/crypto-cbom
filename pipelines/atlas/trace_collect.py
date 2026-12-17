"""Collect bounded read-only Core dependency observations from repository root."""

import argparse
import os
import re
from uuid import uuid4

from Crypto.Hash import keccak
from collect import Collector, ExpiredState, RPC
from common import (
    ROLES,
    W,
    ZERO,
    address,
    digest,
    load,
    reserves,
    save,
    words,
)

STEP2 = W / "runs/step2.json"
SLOTS = {
    "EIP1967": "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
    "ZeppelinOS": "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3",
}
FEEDS = (
    "ASSET_TO_USD_AGGREGATOR",
    "BASE_TO_USD_AGGREGATOR",
    "RATIO_PROVIDER",
    "STETH",
    "aggregator",
)
WRAPPERS = ("asset", "stETH")
CLONE = re.compile(
    r"0x363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3"
)
DOCS = {
    "chainlink": "https://reference-data-directory.vercel.app/feeds-mainnet.json",
    "chainlink_docs": "https://docs.chain.link/data-feeds/price-feeds/addresses?network=ethereum",
    "circle_eurc": "https://developers.circle.com/stablecoins/eurc-contract-addresses.md",
    "lido": "https://docs.lido.fi/deployed-contracts/",
    "circle": "https://developers.circle.com/stablecoins/usdc-contract-addresses.md",
}


def keccak_hex(data):
    return keccak.new(digest_bits=256, data=data).hexdigest()


def selector(name):
    return keccak_hex((name + "()").encode())[:8]


def as_address(value):
    if value and re.fullmatch(r"0x0{24}[a-f0-9]{40}", value):
        a = address(words(value)[0])
        if a != ZERO:
            return a


def call(key, to, data):
    return key, "eth_call", [dict(to=to, data="0x" + data)]


def batches(co, calls):
    """Keep EVM reverts as negative observations. Retry transport errors on other endpoints."""
    for i in range(0, len(calls), 12):
        pending = [
            q
            for q in calls[i : i + 12]
            if q[0] not in co.m["observations"]
            and q[0] not in co.m.setdefault("negative", {})
        ]
        expired = False
        for url in RPC:
            if not pending:
                break
            try:
                co.check(url)
                tag = dict(blockHash=co.m["block_hash"], requireCanonical=True)
                results = co.rpc(
                    url, "trace", [(k, m, p + [tag]) for k, m, p in pending]
                )
            except (KeyError, ValueError, TypeError):
                continue
            retry = []
            for q, (r, ref) in zip(pending, results, strict=True):
                key = q[0]
                if isinstance(r.get("result"), str):
                    co.m["observations"][key] = ref
                elif "revert" in str(r.get("error")).lower():
                    co.m["negative"][key] = ref
                else:
                    expired |= "archive" in str(r).lower() or "pruned" in str(r).lower()
                    retry.append(q)
            pending = retry
            co.checkpoint()
        if pending and expired:
            raise ExpiredState("pinned block unavailable")
        if pending:
            raise RuntimeError(
                "RPC requests unavailable: " + str([q[0] for q in pending])
            )


def inputs():
    s = load(STEP2)
    for path, checksum in load(s["artifacts"]["checksums"]).items():
        if digest(path) != checksum:
            raise ValueError("upstream checksum mismatch: " + path)
    return s, load(s["artifacts"]["manifest"])


def trace(co, s, old):
    c = old["markets"]["Ethereum"]["components"]
    provider = c[ROLES[0]]
    co.batch([call("ORACLE", provider, "fca513a8"), call("POOL", provider, "026b1d5f")])
    oracle = as_address(co.result("ORACLE"))
    co.batch([call("reserves", as_address(co.result("POOL")), "d1946dbc")])
    assets = reserves(co.result("reserves"))
    batches(
        co, [call("source:" + a, oracle, "92bf2be0" + a[2:].zfill(64)) for a in assets]
    )
    feeds = {as_address(co.result("source:" + a)) for a in assets}
    if None in feeds:
        raise ValueError("missing source")
    pending = set(assets) | feeds
    special = {
        x[k]
        for x in s["next_inputs"]["samples"].values()
        for k in ("underlying", "price_source")
    }
    visited = set()

    def val(key):
        return co.result(key) if key in co.m["observations"] else None

    while pending:
        nodes = sorted(pending, key=lambda a: (a not in special, a))
        batches(co, [("code:" + a, "eth_getCode", [a]) for a in nodes])
        calls = []
        for a in nodes:
            code = val("code:" + a)
            for name, slot in SLOTS.items():
                if name == "EIP1967" or a in special or slot[2:] in code:
                    calls.append((name + ":" + a, "eth_getStorageAt", [a, slot]))
            names = set((*FEEDS, *WRAPPERS, "implementation", "description"))
            for name in sorted(names):
                if selector(name) in code or (a in assets and name == "asset"):
                    calls.append(call(name + ":" + a, a, selector(name)))
        batches(co, calls)
        visited.update(nodes)
        pending = set()
        for a in nodes:
            clone = CLONE.fullmatch(val("code:" + a))
            children = {
                as_address(val(n + ":" + a))
                for n in (*FEEDS, *WRAPPERS, "implementation", *SLOTS)
            }
            if clone:
                children.add("0x" + clone[1])
            children.discard(None)
            if a in special:
                special.update(children)
            pending.update(children - visited)
        if len(visited | pending) > 700:
            raise ValueError("unexpected traversal size")
    co.m["visited"] = sorted(visited)
    for key, url in DOCS.items():
        optional_file(co, key, url)
    for a in sorted(visited, key=lambda a: (a not in special, a)):
        fields = "compilation,runtimeBytecode.onchainBytecode,abi"
        if a in special or a in feeds:
            fields += ",sources"
        optional_file(
            co,
            "src-" + a,
            "https://sourcify.dev/server/v2/contract/1/" + a + "?fields=" + fields,
        )
    co.m.update(
        collected=True,
        upstream=s["run_id"],
        etherscan_key_configured=bool(os.getenv("ETHERSCAN_API_KEY")),
    )
    co.checkpoint()
    save(
        co.run / "sha256.json",
        {str(p): digest(p) for p in [co.path, *sorted(co.raw.glob("*.json"))]},
    )


def optional_file(co, key, url):
    if key in co.m["files"]:
        return
    for _ in range(2):
        try:
            _, p = co.fetch(key, url)
            co.m["files"][key] = dict(path=p, raw=p, sha256=digest(p), url=url)
            co.m["failures"].pop(key, None)
            co.checkpoint()
            return
        except ValueError as e:
            co.m["failures"][key] = str(e)
            if "HTTP 404" in str(e):
                break
    co.checkpoint()


def main():
    parser = argparse.ArgumentParser(__doc__)
    parser.add_argument("--resume")
    opts = parser.parse_args()
    s, old = inputs()
    if opts.resume and (
        not opts.resume.startswith("aave-step3a-")
        or not re.fullmatch("[a-zA-Z0-9-]+", opts.resume)
        or not (W / "runs" / opts.resume / "manifest.json").is_file()
    ):
        parser.error("unknown Step 3A run")
    co = Collector(opts.resume or "aave-step3a-" + uuid4().hex[:12])
    if co.m.get("collected"):
        for path, checksum in load(co.run / "sha256.json").items():
            if digest(path) != checksum:
                raise ValueError("changed sealed input: " + path)
        print(co.run, flush=True)
        return
    if "block_hash" not in co.m:
        co.m.update(block_hash=s["block_hash"], block_number=s["block_number"])
    co.checkpoint()
    try:
        co.batch(
            [
                call(
                    "ORACLE",
                    old["markets"]["Ethereum"]["components"][ROLES[0]],
                    "fca513a8",
                )
            ]
        )
    except ExpiredState:
        probe = co.run
        co = Collector("aave-step3a-" + uuid4().hex[:12])
        co.m["expired_probe"] = str(probe)
        co.checkpoint()
    print(co.run, flush=True)
    try:
        trace(co, s, old)
    except ExpiredState:
        previous = co.run
        co = Collector("aave-step3a-" + uuid4().hex[:12])
        co.m["expired_probe"] = str(previous)
        co.checkpoint()
        print(co.run, flush=True)
        trace(co, s, old)


if __name__ == "__main__":
    main()
