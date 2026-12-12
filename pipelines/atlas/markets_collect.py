"""Batch market observations. Offline replay uses the same request builder."""

import argparse
import json
import re
from uuid import uuid4
from collect import Collector, ExpiredState
from common import GETTERS, ROLES, W, constants, digest, load, reserves, save, words
from trace_collect import CLONE, SLOTS, as_address, call, inputs, optional_file

DOCS = {
    "pendle": "https://api-v2.pendle.finance/core/v1/1/markets/all?limit=100&skip=0",
    "uni": "https://developers.uniswap.org/docs/protocols/governance/overview",
    "ldo": "https://docs.lido.fi/deployed-contracts/",
}


def snapshot(old, read):
    markets = {}
    for name, entry in old["markets"].items():
        src = constants(entry["source"])
        provider = src[ROLES[0]]

        def queries(items):
            return read([call(name + ":" + role, to, data) for role, to, data in items])

        roots = dict(
            zip(
                GETTERS,
                map(
                    as_address, queries([(r, provider, s) for r, s in GETTERS.items()])
                ),
                strict=True,
            )
        )
        roots[ROLES[0]] = provider
        if not all(roots.values()):
            raise ValueError(name + " missing component")
        back, assets = queries(
            [
                ("provider", roots["POOL"], "0542975c"),
                ("reserves", roots["POOL"], "d1946dbc"),
            ]
        )
        if as_address(back) != provider:
            raise ValueError(name + " pool points to different provider")
        assets = reserves(assets)
        configs = {}
        for start in range(0, len(assets), 6):
            batch = assets[start : start + 6]
            items = []
            for a in batch:
                arg = a[2:].zfill(64)
                items.extend(
                    [
                        (
                            "tokens:" + a,
                            roots["AAVE_PROTOCOL_DATA_PROVIDER"],
                            "d2493b6c" + arg,
                        ),
                        ("source:" + a, roots["ORACLE"], "92bf2be0" + arg),
                    ]
                )
            values = iter(queries(items))
            for a in batch:
                at, _, _ = words(next(values))
                configs[a] = (f"0x{at:040x}", as_address(next(values)))
        markets[name] = (roots, configs)
    addresses = sorted({a for roots, _ in markets.values() for a in roots.values()})
    addresses += sorted(set(markets["Ethereum"][1]) - set(addresses))

    def codes(addrs):
        result = {}
        for i in range(0, len(addrs), 12):
            group = addrs[i : i + 12]
            result.update(
                zip(
                    group,
                    read([("code:" + a, "eth_getCode", [a]) for a in group]),
                    strict=True,
                )
            )
        if any(not bytes.fromhex(v[2:]) for v in result.values()):
            raise ValueError("empty runtime")
        return result

    code = codes(addresses)
    impl = {}
    for a in sorted({a for roots, _ in markets.values() for a in roots.values()}):
        (slot,) = read([("slot:" + a, "eth_getStorageAt", [a, SLOTS["EIP1967"]])])
        clone = CLONE.fullmatch(code[a])
        target = as_address(slot) or ("0x" + clone[1] if clone else None)
        if target:
            impl[a] = target
    codes(sorted(set(impl.values()) - set(addresses)))
    return markets, impl


def collect(co):
    s, old = inputs()
    later = load(W / "runs/step3a.json")
    co.checkpoint()

    def read(calls):
        co.batch(calls)
        return [co.result(key) for key, _, _ in calls]

    markets, _ = snapshot(old, read)
    if co.m["block_number"] <= later["block_number"]:
        raise ValueError("requires a new finalized block")
    for a in sorted({v for roots, _ in markets.values() for v in roots.values()}):
        optional_file(
            co,
            "src-" + a,
            "https://sourcify.dev/server/v2/contract/1/"
            + a
            + "?fields=compilation,runtimeBytecode.onchainBytecode",
        )
    for k, url in DOCS.items():
        optional_file(co, k, url)
    co.m.update(
        collected=True,
        upstream_run_ids=[s["run_id"], later["run_id"]],
        address_book_commit=s["address_book_commit"],
    )
    co.checkpoint()
    save(
        co.run / "sha256.json",
        {str(p): digest(p) for p in [co.path, *sorted(co.raw.glob("*.json"))]},
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(__doc__)
    p.add_argument("--resume")
    arg = p.parse_args()
    if arg.resume and not re.fullmatch("aave-step3b-[0-9a-f]{12}", arg.resume):
        p.error("invalid run ID")
    for attempt in range(2):
        co = Collector(
            arg.resume
            if arg.resume and not attempt
            else "aave-step3b-" + uuid4().hex[:12]
        )
        print(co.run, flush=True)
        if co.m.get("collected"):
            break
        try:
            collect(co)
            break
        except ExpiredState:
            if attempt:
                raise
