"""Capture supplemental public party registries independently of the sealed RPC manifest."""

import argparse
from collect import Collector
from common import digest, load, save
from trace_collect import optional_file

SOURCES = {
    "pendle-markets": "https://api-v2.pendle.finance/core/v1/markets/all",
    "lido-governance": "https://docs.lido.fi/lido-dao/",
    "ethena": "https://docs.ethena.fi/solution-design/key-addresses",
    "coinbase": "https://www.coinbase.com/cbbtc",
    "rocket": "https://docs.rocketpool.net/overview/contracts-integrations",
    "liquity": "https://docs.liquity.org/liquity-v1/documentation/resources",
    "paxos": "https://www.paxos.com/pyusd",
    "sky": "https://chainlog.sky.money/api/download/latest.json",
}


def collect_sources(rid):
    co = Collector(rid)
    # Independent cache and manifest, so an interrupted download cannot edit RPC evidence.
    co.path = co.run / "party_sources.json"
    co.m = load(co.path) if co.path.exists() else {"files": {}, "failures": {}}
    from trace_collect import inputs

    _, old = inputs()
    sources = {
        **SOURCES,
        "book-tree": "https://api.github.com/repos/aave-dao/aave-address-book/git/trees/"
        + old["address_book_commit"]
        + "?recursive=1",
    }
    for key, url in sources.items():
        if key == "book-tree":
            co.file(key, url)
            co.m["failures"].pop(key, None)
            co.checkpoint()
        elif key not in co.m["failures"]:
            optional_file(co, key, url)
    save(
        co.run / "party_sha256.json",
        {str(p): digest(p) for p in [co.path, *sorted(co.raw.glob("*.json"))]},
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(__doc__)
    cli.add_argument("run_id")
    collect_sources(cli.parse_args().run_id)
