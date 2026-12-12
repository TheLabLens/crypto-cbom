"""Generate address-scoped leads. Role labels below are hypotheses for review."""

import csv
import yaml
import re
import json
from pathlib import Path
from common import BOOK, book_assets, constants, digest, load, reserves, save, symbol

# Applied only after joining the underlying address to a pinned registry constant.
# These labels describe the product, and do not establish production ownership.
LEADS = [
    ("wstETH", "lido", "wrapped LST"),
    ("LDO", "lido", "governance"),
    ("USDC EURC cirBTC", "Circle", "issuer"),
    ("USDT XAUt", "Tether", "issuer"),
    ("cbETH", "Coinbase", "LST"),
    ("cbBTC", "Coinbase", "wrapped BTC"),
    ("WBTC", "WBTC", "wrapped BTC"),
    ("WETH", "WETH", "wrapped ETH"),
    ("DAI USDS", "Sky", "issuer"),
    ("sDAI", "Sky", "savings share"),
    ("MKR", "MakerDAO", "governance"),
    ("LINK", "Chainlink", "network utility"),
    ("AAVE", "aave-v3", "governance"),
    ("GHO", "aave-v3", "issuer"),
    ("rETH", "rocket-pool", "LST"),
    ("RPL", "rocket-pool", "protocol token"),
    ("LUSD", "Liquity", "issuer"),
    ("CRV", "Curve", "governance"),
    ("crvUSD", "Curve", "issuer"),
    ("SNX", "Synthetix", "protocol token"),
    ("BAL", "Balancer", "governance"),
    ("UNI", "Uniswap", "governance"),
    ("ENS", "ENS", "governance"),
    ("ONE_INCH", "1inch", "governance"),
    ("FRAX", "Frax", "issuer"),
    ("FXS", "Frax", "governance"),
    ("STG", "Stargate", "protocol token"),
    ("KNC", "Kyber", "governance"),
    ("PYUSD USDG", "Paxos", "issuer"),
    ("weETH", "ether.fi", "wrapped LRT"),
    ("osETH", "StakeWise", "LST"),
    ("USDe USDtb", "Ethena", "protocol dollar"),
    ("ETHx", "Stader", "LST"),
    ("sUSDe", "Ethena", "yield share"),
    ("tBTC", "Threshold", "wrapped BTC"),
    ("rsETH", "Kelp", "LRT"),
    ("LBTC", "Lombard", "BTC staking token"),
    ("RLUSD", "Ripple", "issuer"),
    ("eUSDe", "Ethereal", "vault share"),
    ("ezETH", "Renzo", "LRT"),
    ("syrupUSDT", "maple", "vault share"),
]


def snapshot(co):
    m = co.m
    c = constants(m["markets"]["Ethereum"]["source"])
    names = book_assets(c)
    formal = {}
    targets = {}
    inputs = {}
    for path in sorted(Path("data/projects").glob("*.yaml")):
        inputs[str(path)] = digest(path)
        p = yaml.safe_load(path.read_text())
        formal[p["project_id"]] = p
        for t in p.get("onchain", []):
            if t["chain"] in ("eip155:1", "evm:1"):
                targets.setdefault(t["address"].lower(), []).append(
                    dict(project=p["project_id"], **t)
                )
    cat = Path("data/catalog/project_catalog.jsonl")
    catalog = {x["canonical_id"]: x for x in map(json.loads, cat.open())}
    repo_file = Path("reports/expansion/repositories-2026-12-12.csv")
    repo_list = None
    if repo_file.exists():
        with repo_file.open() as stream:
            repo_list = {r["github_slug"].lower() for r in csv.DictReader(stream)}
    eco = Path("reports/expansion/web3-ecosystems-2026-12-06.csv")
    products = []
    if eco.exists():
        with eco.open(encoding="utf-8-sig") as stream:
            products = [
                r for r in csv.DictReader(stream) if r["网络原名"].lower() == "ethereum"
            ]
    for p in [cat, repo_file, eco]:
        if p.exists():
            inputs[str(p)] = digest(p)
    leads = {
        name: (party, role) for keys, party, role in LEADS for name in keys.split()
    }
    repos = {}

    def register(slug, party, use, legacy=None):
        record = repos.setdefault(
            slug,
            dict(
                party=party,
                use=use,
                cbom_repo_id=legacy,
                listed=slug.lower() in repo_list if repo_list is not None else None,
            ),
        )
        return "https://github.com/" + slug

    register(BOOK, "aave-v3", "official address registry")
    register("aave-dao/aave-price-feeds", "aave-v3", "price adapter research")
    register("aave-dao/aave-v3-origin", "aave-v3", "deployment research")
    source_path = Path(m["markets"]["Ethereum"]["source"])
    lines = {
        match[1]: n
        for n, line in enumerate(source_path.read_text().splitlines(), 1)
        if (match := re.search(r"constant (\w+)_UNDERLYING\b", line))
    }
    rows = []
    for addr in reserves(co.result("reserves")):
        label = names.get(addr, "")
        party, role = leads.get(
            label,
            ("Pendle", "principal token") if label.startswith("PT_") else (None, None),
        )
        exact = targets.get(addr, [])
        if len(exact) == 1:
            party = exact[0]["project"]
        slug = (party or "").lower()
        # Formal project reuse is explicit. Product-family matches alone stay unlinked.
        project = slug if slug in formal else None
        candidate = slug if slug in catalog else None
        links = []
        if project:
            for r in formal[project].get("repositories", []):
                if r["role"] == "contracts" and r["repo_url"].split("/")[-1] not in {
                    "diffyscan",
                    "dual-governance",
                }:
                    links.append(
                        register(
                            r["repo_url"].split("github.com/")[-1],
                            project,
                            r["role"],
                            r["repo_id"],
                        )
                    )
        if candidate and not links:
            shortlist = [
                u
                for u in catalog[slug]["known_repos"]
                if re.search(r"/(?:[^/]*contracts|[^/]*protocol|[^/]*core)$", u, re.I)
            ]
            shortlist = [
                u
                for u in shortlist
                if not any(
                    x in u
                    for x in (
                        "commerce-onchain",
                        "fraxtal-contracts",
                        "eigenlayer-contracts",
                    )
                )
            ]
            if shortlist:
                url = shortlist[0]
                links.append(
                    register(
                        url.split("github.com/")[-1],
                        party,
                        "candidate directory / contracts",
                    )
                )
        product_links = [
            p["来源链接"]
            for p in products
            if slug and (p["协议或产品"].lower() == slug or p["DefiLlama_slug"] == slug)
        ]
        rows.append(
            dict(
                underlying=addr,
                registry_label=label,
                symbol=symbol(co.result("symbol:" + addr)),
                party=party,
                kind="organization" if party == "Circle" else None,
                role=role,
                project_id=project,
                canonical_id=candidate,
                matched_targets=exact,
                ecosystem_leads=product_links,
                repositories=links,
                registry_uri=(
                    "https://github.com/"
                    + BOOK
                    + "/blob/"
                    + m["address_book_commit"]
                    + "/src/AaveV3Ethereum.sol#L"
                    + str(lines[label])
                    if label
                    else None
                ),
                status="candidate" if party else "unresolved",
                reason=(
                    "Exact CBOM target; specific role requires issuer or protocol evidence"
                    if exact
                    else (
                        "Address book identifies the listed asset; independent party/role evidence pending"
                        if party
                        else "No specific attribution established for this underlying address"
                    )
                ),
            )
        )
    for slug, row in repos.items():
        key = "repo-" + slug.replace("/", "_")
        try:
            meta = json.loads(
                co.file(
                    "book-repo" if slug == BOOK else key,
                    "https://api.github.com/repos/" + slug,
                )
            )
            row.update(
                github_id=meta["id"],
                owner=meta["owner"]["login"],
                full_name=meta["full_name"],
                observed_at=load(
                    m["files"]["book-repo" if slug == BOOK else key]["raw"]
                )["observed_at"],
            )
            m["failures"].pop(key, None)
        except ValueError as exc:
            m["failures"][key] = str(exc)
    p = co.raw / "screening.json"
    save(p, dict(rows=rows, repos=repos, inputs=inputs))
    m["screening"] = dict(path=str(p), sha256=digest(p))
    co.checkpoint()
