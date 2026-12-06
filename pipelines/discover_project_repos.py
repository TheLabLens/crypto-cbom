"""Discover project components from public GitHub REST evidence; --apply publishes verified results."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import NamedTemporaryFile
import threading
import time
from urllib.parse import quote, urlsplit

import requests
import yaml

from validate import DATA, ROOT

CACHE = DATA / "staging/repo_discovery"
EVIDENCE = DATA / "scans/repository_evidence.jsonl"
RELATIONS = DATA / "scans/repo_relations.jsonl"
API = "https://api.github.com"
NOW = datetime.now(timezone.utc)
CUTOFF = (NOW - timedelta(days=365)).isoformat()[:10]
LOCAL = threading.local()
TOKEN = None
POOL = 6


def atomic(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile("w", dir=path.parent, delete=False, encoding="utf-8") as f:
        tmp = Path(f.name)
        try:
            f.write(content)
            f.close()
            tmp.chmod(path.stat().st_mode & 0o777 if path.exists() else 0o644)
            tmp.replace(path)
        finally:
            tmp.unlink(missing_ok=True)


def api(route):
    path = CACHE / "responses" / (hashlib.sha256(route.encode()).hexdigest() + ".json")
    if path.exists():
        item = json.loads(path.read_bytes())
        if item["checked_at"][:10] == NOW.date().isoformat():
            return item
    if not hasattr(LOCAL, "session"):
        LOCAL.session = requests.Session()
        if TOKEN:
            LOCAL.session.headers["Authorization"] = "Bearer " + TOKEN
    for attempt in range(4):
        try:
            with LOCAL.session.get(API + route, timeout=(15, 45)) as response:
                status = response.status_code
                if status in (403, 429) or status >= 500:
                    if (
                        status == 403
                        and response.headers.get("X-RateLimit-Remaining") == "0"
                    ):
                        raise RuntimeError(
                            "GitHub core quota exhausted; reset "
                            + response.headers.get("X-RateLimit-Reset", "unknown")
                        )
                    response.raise_for_status()
                body = response.json()
                if status not in (200, 404, 410, 409, 451):
                    response.raise_for_status()
                item = dict(
                    route=route,
                    status=status,
                    checked_at=datetime.now(timezone.utc).isoformat(),
                    data=body,
                )
                atomic(path, json.dumps(item, separators=(",", ":")))
                return item
        except (requests.RequestException, ValueError) as exc:
            if attempt == 3:
                raise RuntimeError(f"GitHub GET {route}: {exc}") from exc
            time.sleep(2**attempt)
    raise AssertionError(route)


def fetch_all(routes):
    routes = sorted(set(routes))
    with ThreadPoolExecutor(max_workers=POOL) as pool:
        return dict(zip(routes, pool.map(api, routes)))


def slug(url):
    u = urlsplit(url)
    if u.hostname != "github.com" or not re.fullmatch(r"/[\w.-]+/[\w.-]+/?", u.path):
        raise ValueError(f"Invalid GitHub repo: {url}")
    return u.path.strip("/").removesuffix(".git").lower()


def metadata(full):
    return "/repos/" + full


def listing(org):
    return f"/orgs/{org}/repos?type=public&sort=pushed&direction=desc&per_page=100"


def inputs():
    projects = {}
    for path in sorted((DATA / "projects").glob("*.yaml")):
        doc = yaml.safe_load(path.read_bytes())
        projects[doc["project_id"]] = doc
    return projects


def inventory(projects):
    existing = {
        slug(r["repo_url"]) for p in projects.values() for r in p["repositories"]
    }
    meta = fetch_all(metadata(s) for s in existing)
    owners = defaultdict(set)
    for pid, p in projects.items():
        if p.get("github_org"):
            owners[pid].add(p["github_org"].lower())
        for r in p["repositories"]:
            s = slug(r["repo_url"])
            m = meta[metadata(s)]
            owners[pid].add(s.split("/")[0])
            if m["status"] == 200:
                owners[pid].add(m["data"]["owner"]["login"].lower())
    listings = fetch_all(listing(o) for orgs in owners.values() for o in orgs)
    for org in sorted({o for group in owners.values() for o in group}):
        if listings[listing(org)]["status"] == 404:
            listings[listing(org)] = api(
                f"/users/{org}/repos?type=owner&sort=pushed&direction=desc&per_page=100"
            )
    return meta, owners, listings


def auth():
    token = os.getenv("GH_TOKEN") or os.getenv("GITHUB_TOKEN")
    if not token:
        try:
            token = subprocess.check_output(
                ["gh", "auth", "token"], text=True, stderr=subprocess.DEVNULL
            ).strip()
        except (FileNotFoundError, subprocess.CalledProcessError):
            pass
    return token


# Organizations that publish several products or supply shared rollup software need a narrower scope.
FOCUS = {
    "superseed": "superseed",
    "deri-chain": "deri",
    "xai": r"\bxai\b",
    "zcash-via-near-intents": "vizor|zcash",
    "zkapi": "zkapi",
    "arbitrum-nova": "nova|anytrust|nitro",
    "uniswap-v3": "v3|uniswapx-v3",
    "uniswap-v4": "v4",
    "unichain": "unichain",
    "compound-v3": "comet|compound.iii",
    "compound-v2": "compound.protocol|compound.js|compound.governance|compound.lens",
    "x-layer": "xlayer|x.layer",
    "linea-prover": "gnark|linea|lattice",
    "polygon-zkevm": "zkevm|zk.evm|cdk",
    "polygon": "polygon.pos|bor|heimdall",
    "tbtc": "tbtc|t.btc",
    "keep-network": "keep|random-beacon",
    "opbnb": "opbnb|op.bnb",
    "bsc": "bsc|bnb.smart.chain|bep20|bep.20",
    "cronos-zkevm": "zkevm|zk.evm",
    "ccip": "ccip|cross.chain.interoperability",
    "zkmove": "zkmove|zk.move",
    "starknet": "starknet|stark.net|pathfinder|cairo",
    "tacit": "tacit|erc.?8244",
    "1inch": "wallet|keychain",
    "hashport": "hashport",
    "umbra": "umbra|stealth",
    "zk-email": "zk.?email|dkim|email",
    "zora": "zora|op.stack|superchain",
    "aleph-im": "aleph",
    "figment": "figment|cosmos.omnibus|datahub",
    "aave-v3": r"v3|v 3|aave.sdk$",
    "fraxtal": "fraxtal",
    "privacy-pools-v1": "privacy.pools(?!.*v2)",
    "altlayer": "altlayer|alt.da|avail|restaked.rollup",
    "layerzero-v2": "layerzero|layer.zero|omnichain",
    "hardhat": "hardhat|ethereum.development.runtime",
    "etherfi": "etherfi",
    "xrpl-evm": "evm|xrpl",
    "valida": "valida",
}
EXCLUDE = re.compile(
    r"(?:^|[-_. ])(?:docs?|documentation|wiki|website|homepage|landing|blog|brand|assets|awesome|tutorials?|examples?|demos?|workshop|course|hackathon|template|starter|boilerplate|audit|audits|findings|challenges?|faucet|testnet|devnet|testnets|benchmarks?|explorer|tokenlist|whitepaper|roadmap|proposals|archived)(?:$|[-_. ])|github\.io$|^\.github$|^20\d\d-"
)
TECH = re.compile(
    r"\.(?:go|rs|c|cpp|cc|h|hpp|swift|kt|java|scala|cs|fs|ts|tsx|js|jsx|mjs|py|rb|sol|cairo|move|circom|vy|ml|hs|ex|exs|erl|dart|zig|nim|clar|fc|tact|lean|scrypto|proto)$",
    re.I,
)
NOT_CODE = {
    "HTML",
    "CSS",
    "SCSS",
    "Markdown",
    "Shell",
    "Dockerfile",
    "HCL",
    "Jupyter Notebook",
    "Nix",
    "Makefile",
    "MDX",
    "JSON",
    "YAML",
}
ROLE_RULES = [
    (
        "bridge",
        r"\b(?:bridge|bridges|bridging|relayer|cross.chain.messaging|interchain.messaging|cross.chain.transfer|crosschain.router)\b",
    ),
    (
        "sdk",
        r"\b(?:sdk\w*|client.library|client.libraries|api.client|bindings?|js.api|typescript.library|javascript.library|python.library|client.kit|toolkit)\b",
    ),
    (
        "prover",
        r"\b(?:prover|proving|zkvm|circuits?|groth16|plonk|zero.knowledge.proofs?|recursive.proof|proof.system)\b",
    ),
    (
        "wallet",
        r"\b(?:wallets?|hardware.wallet|keyring|keystore|metamask.extension|seed.phrase)\b",
    ),
    (
        "crypto_core",
        r"\b(?:cryptograph\w*|threshold.sign\w*|bls\w*|secp256k1|elliptic.curve|crypto|cryptography|hash.function|signature.scheme|multi.party.computation|secret.sharing)\b",
    ),
    (
        "consensus_client",
        r"\b(?:consensus.client|consensus.layer.client|beacon.node|beacon.chain.client|beacon.kit|consensus.engine|tendermint|cometbft)\b",
    ),
    (
        "execution_client",
        r"\b(?:execution.client|execution.layer.client|evm.implementation|go.ethereum|geth|erigon|nethermind|besu|op.reth|op.geth)\b",
    ),
    (
        "contracts",
        r"\b(?:contracts?|solidity|onchain.programs?|smartcontracts?|chaincode)\b",
    ),
    (
        "node",
        r"\b(?:full.node|nodes?|blockchain.client|validator.client|blockchain.implementation|rollup.client|chain.daemon|block.producer|block.builder|sequencer|blockchain.engine)\b",
    ),
]
RULES = [(role, re.compile(pattern, re.I)) for role, pattern in ROLE_RULES]


def words(s):
    return re.sub("[-_./]", " ", s or "").lower()


# Reviewed names from the org inventory. A hint never bypasses the live detail,
# project-scope, activity, or source-file checks.
COMPONENTS = {
    "bridge": """
        base/bridge base/withdrawer hop-protocol/hop hyperlane-xyz/hyperlane-monorepo nomad-xyz/monorepo
        smartcontractkit/chainlink-ccip threshold-network/tbtc-v2 wormhole-foundation/wormhole
    """.split(),
    "consensus_client": """
        0xpolygon/heimdall-v2 altheafoundation/cometbft category-labs/monad-bft celestiaorg/celestia-core
        dymensionxyz/dymint hiero-ledger/hiero-consensus-node paritytech/finality-grandpa
    """.split(),
    "contracts": """
        0xbow-io/privacy-pools-core 0xsequence/wallet-contracts butternetwork/butter-core-contracts
        cloakedxyz/clkd-privacy-pools cloakedxyz/clkd-recovery cloakedxyz/clkd-stealth
        encryptedcoins/encoins-core-v2 liskhq/lisk-contracts plumenetwork/contracts risc0/risc0-ethereum
        scopelift/umbra-protocol wrappedbtc/bitcoin-token-smart-contracts
    """.split(),
    "crypto_core": """
        algorand/falcon arkworks-rs/algebra exodusmovement/xpub-converter initia-labs/cometkms
        intersectmbo/mithril mystenlabs/fastcrypto noir-lang/poseidon noir-lang/sha256 pokt-network/smt
        ssvlabs/eth2-key-manager ssvlabs/ssv-dkg ssvlabs/ssv-keys zcash/librustzcash zcash/orchard
        zcash/sapling-crypto
    """.split(),
    "execution_client": """
        0xpolygon/bor berachain/bera-geth berachain/bera-reth bnb-chain/bsc bnb-chain/reth-bsc
        category-labs/monad ethereum-optimism/op-geth fraxfinance/fraxtal-op-geth
        fraxfinance/fraxtal-op-reth gnosischain/go-ethereum morph-l2/go-ethereum nomicfoundation/edr
        scroll-tech/go-ethereum taikoxyz/alethia-reth taikoxyz/taiko-geth
    """.split(),
    "node": """
        aleo-labs-protocol/snarkos algorand/go-algorand base/base bitcoin/bitcoin bnb-chain/opbnb
        burnt-labs/xion ceramicnetwork/js-ceramic ceramicnetwork/rust-ceramic dashpay/platform
        dogecoin/dogecoin dydxprotocol/v4-chain entropy-foundation/aptos-core flare-foundation/go-flare
        hemilabs/hemi-node hemilabs/heminetwork hiero-ledger/hiero-mirror-node hoprnet/blokli
        hoprnet/hoprnet iotaledger/iota iotaledger/wasp lfdt-lineth/lineth-monorepo lightningnetwork/lnd
        livepeer/go-livepeer luxaecosystem/luxa-chain megaeth-labs/stateless-validator namada-net/namada
        noble-assets/noble osmosis-labs/osmosis paritytech/smoldot piratenetwork/pirate
        scroll-tech/rollup-node ssvlabs/ssv stellar/rs-soroban-env streamingfast/firehose-core
        streamingfast/firehose-ethereum tacbuild/tacchain tezos/tezos-mirror ton-blockchain/ton
        tronprotocol/java-tron xrplevm/node xrplevm/xrplevm-cosmovisor
    """.split(),
    "prover": """
        0xeigenlabs/eigen-zkvm composablefi/sp1-tendermint noir-lang/noir powdr-labs/powdr risc0/risc0
        risc0/zirgen taikoxyz/raiko2 taikoxyz/taiko-proofs zcash/halo2 zkemail/zk-email-verify
        zokrates/zokrates
    """.split(),
    "sdk": """
        0xsequence/ethkit aave/aave-sdk aave/aave-v3-aptos-ts-sdk anza-xyz/wallet-standard
        aptos-labs/aptos-ts-sdk berachain/offchain-sdk bitpay/java-bitpay-client
        bitpay/nodejs-bitpay-client bobanetwork/aa-hc-sdk cosmos/cosmos-sdk dymensionxyz/bridge-sdk
        foundry-rs/forge-std foundry-rs/foundry metamask/torus-utils-swift nomicfoundation/hardhat
        nomicfoundation/hardhat-vscode okx/xlayer-toolkit paritytech/polkadot-sdk sigp/enr
        stellar/passkey-kit streamingfast/substreams streamingfast/substreams-rs ton-blockchain/acton
        tronprotocol/tronbox vechain/b32 wormhole-foundation/wormhole-solidity-sdk
        xpladev/wallet-provider
    """.split(),
    "wallet": """
        consenlabs/token-core-monorepo daimo-eth/daimo floating/frame rabbyhub/rabby-mobile
        safe-global/safe-client-gateway safe-global/safe-transaction-service tp-lab/tokenpocket
    """.split(),
}
ROLE_HINT = {full: role for role, names in COMPONENTS.items() for full in names}
REJECTED = set(
    """
    alchemyplatform/ecdsa-node alchemyplatform/smart-wallets-quickstart alt-research/opusdc
    alt-research/safe-wallet-web base/sol2base berachain/guides bnb-chain/greenfield-contracts
    bobanetwork/safe-wallet-web category-labs/monad-services composablefi/cosmos-notifier
    consenlabs/tokenlon-contracts consensys-incorporated/linea-attestation-registry
    consensys-incorporated/linea-token-list crypto-org-chain/chain-main
    dymensionxyz/privy-wallet-sdk ethereum-optimism/actions ethereum/ercs ethereum/spartan-whir
    exodusmovement/hermes-catch-binding-bug flashbots/rpc-endpoint foundry-rs/foundry-toolchain
    fraxfinance/frax-solidity gnosischain/bridge-monitor gnosischain/eez-gnosisbridge-deployment
    haqq-network/raffle-factory hemilabs/fpmm hemilabs/mock-wallet hemilabs/umami-analytics
    hiero-ledger/heka-identity-platform hoprnet/npnft-mint0000r hyperlane-xyz/ethers-rs
    layerzero-labs/greyhound-reference layerzero-labs/openbao layr-labs/circuitbreaker-llm-verifier
    lidofinance/lido-keys-api likecoin/lunie-ng megaeth-labs/hitonepmmpublic
    metamask/contract-metadata mystenlabs/suins-contracts near/create-near-app onflow/fcl-dev-wallet
    paritytech/banana_split pokt-network/wpokt-frontend provenance-io/provwasm-test-tube
    rocket-pool/saturn-fuzz sei-protocol/sei-k8s-controller sigp/xdelta3-rs ssvlabs/beacon-kit
    status-im/nim-stint streamingfast/battlefield-ethereum streamingfast/dummy-blockchain
    tacbuild/dapps taikoxyz/foundry taikoxyz/uniswap-v2 zcash/zips zkemail/relayer-smtp
""".split()
)


def role_for(m, paths=(), seed_category=None):
    if hint := ROLE_HINT.get(m["full_name"].lower()):
        return hint
    name = words(m["name"])
    desc = words(m.get("description"))
    topics = " ".join(words(t) for t in m.get("topics", []))
    roots = {part.lower() for part in paths}
    if re.search(r"\bsdk\b", name):
        return "sdk"
    if m.get("language") in {"Solidity", "Vyper", "Clarity"} and "bridge" not in name:
        return "contracts"
    if "sdk" not in name and ({"app", "x"} <= roots or {"p2p", "consensus"} <= roots):
        return "node"
    if seed_category in {"L1", "L2"}:
        if re.search(r"beacon kit|monad bft", name):
            return "consensus_client"
        if re.search(r"^(go ethereum|nethermind|mega evm|bor|xlayer erigon)$", name):
            return "execution_client"
        if re.search(
            r"^(bitcoin|litecoin|dash|nitro|nearcore|lotus|agave|aptos core|stellar core|zcash|sui|avalanchego|optimism)$",
            name,
        ) or re.search(
            r"reference implementation|blockchain (implementation|nodes?)|full.node|chain node|node binary|implementation of the .* protocol",
            desc,
        ):
            return "node"
    if "wallet" in name and ("adapter" in name or "sdk" in name):
        return "sdk"
    # Names describe the component itself; descriptions often mention its dependencies.
    for field in (name, desc, topics):
        for role, regex in RULES:
            if regex.search(field):
                return role
    if m.get("language") in {"Solidity", "Vyper", "Clarity"}:
        return "contracts"
    roots = {part.lower() for part in paths}
    if roots & {"contracts", "hardhat.config.ts", "foundry.toml", "hardhat.config.js"}:
        return "contracts"
    if roots & {"circuits", "prover"}:
        return "prover"
    if {"app", "x"} <= roots or ({"p2p", "consensus"} <= roots):
        return "node"
    if seed_category in {"L1", "L2"} and re.search(
        r"\b(blockchain|cosmos sdk|rollup node|layer 1)\b", desc
    ):
        return "node"
    return None


def current(m):
    return (
        not m["archived"]
        and not m["disabled"]
        and not m["private"]
        and m["size"] > 0
        and m.get("language")
        and m["language"] not in NOT_CODE
        and m.get("pushed_at", "")[:10] >= CUTOFF
        and not EXCLUDE.search(m["name"].lower())
        and not re.search(
            r"\b(?:mirror only|deprecated|unmaintained|documentation site|marketing website)\b",
            m.get("description") or "",
            re.I,
        )
    )


def tree_route(m):
    return f"/repos/{m['full_name'].lower()}/git/trees/{quote(m['default_branch'], safe='')}"


def structure(m):
    response = api(tree_route(m))
    if response["status"] != 200:
        return [], None, None
    tree = response["data"]["tree"]
    paths = [e["path"] for e in tree]

    def code(entries):
        paths = [
            e["path"]
            for e in entries
            if e["type"] == "blob"
            and TECH.search(e["path"])
            and not re.search(
                r"(?:^|/)(?:__tests__|tests?|examples?|vendor|node_modules|docs|benches|fixtures|scripts|build-config)(?:/|$)|(?:^|/)(?:[.]|vitest|jest|setup[.]py|build[.]rs|example[.])|[.]config[.]|[.]d[.]ts$|_test[.]go$|[.]test[.]|[.]t[.]sol$",
                e["path"],
                re.I,
            )
        ]
        return min(
            paths,
            key=lambda p: (
                not bool(re.search(r"(?:^|/)(?:lib|main|index)[.]", p)),
                p.count("/"),
                len(p),
                p,
            ),
            default=None,
        )

    hit = code(tree)
    if not hit:
        dirs = {e["path"]: e["sha"] for e in tree if e["type"] == "tree"}
        preference = [
            "src",
            "contracts",
            "lib",
            "app",
            "x",
            "cmd",
            "core",
            "pkg",
            "crates",
            "packages",
            "modules",
            "client",
            "node",
            "pallets",
            "programs",
            "circuit",
            "circuits",
            "Sources",
            "android",
            "ios",
        ]
        preference.extend(
            sorted(
                k
                for k in dirs
                if k not in preference
                and re.search(
                    r"node|protocol|ledger|chain|runtime|sdk|consensus|client|wallet|prover|crypto|^hiero|^impl|\.xcodeproj$",
                    k,
                    re.I,
                )
            )
        )
        for key in (k for k in preference if k in dirs):
            subtree = api(
                f"/repos/{m['full_name'].lower()}/git/trees/{dirs[key]}?recursive=1"
            )
            if subtree["status"] == 200 and (child := code(subtree["data"]["tree"])):
                hit = key + "/" + child
                break
    if not hit and 0 < m["size"] < 100_000:
        deep = api(
            f"/repos/{m['full_name'].lower()}/git/trees/{response['data']['sha']}?recursive=1"
        )
        if deep["status"] == 200:
            hit = code(deep["data"]["tree"])
    return paths, hit, response["data"]["sha"]


def catalogs():
    mapped = defaultdict(set)
    with (DATA / "catalog/project_catalog.jsonl").open() as stream:
        for line in stream:
            row = json.loads(line)
            urls = {slug(url) for url in row["known_repos"]}
            for pid in [row["canonical_id"], *row.get("formal_alias_ids", [])]:
                mapped[pid].update(urls)
    return mapped


def in_scope(pid, m, known):
    text = words(m["name"]) + " " + words(m.get("description"))
    if re.search(
        r"(?:^|[_.-])(poc|ops|exporter|metrics|testnode|sandbox|test-utils|ui|dashboard)(?:$|[_.-])",
        m["name"],
        re.I,
    ):
        return False
    if re.search(r"^(ercs|eips|bips|cips|eips.ethereum.org)$", m["name"], re.I):
        return False
    if re.search(
        r"starter (app|kit)|proof of concept|for testing|example implementation|sample (app|project)|documentation (for|of)",
        text,
    ):
        return False
    if (
        pid == "ethereum"
        and m["owner"]["login"].lower() == "sigp"
        and not re.search(r"ethereum|beacon|lighthouse|consensus", text)
    ):
        return False
    if m["full_name"].lower() in REJECTED or re.search(
        r"(?:^|[-_. ])(?:mock|dummy|configs|resources|guides|battlefield|frontend|specs|fuzz|legacy|metadata)(?:$|[-_. ])",
        m["name"],
        re.I,
    ):
        return False
    if pid in FOCUS and not re.search(FOCUS[pid], text, re.I):
        return False
    if (
        m["fork"]
        and m["full_name"].lower() not in ROLE_HINT
        and not re.search(re.escape(words(pid)), text, re.I)
    ):
        return False
    return current(m)


def choose(projects, owners, listings, meta, known):
    # Include high-signal catalog components beyond the org API's 100 most recent pushes.
    extra = set()
    candidates = {}
    for pid in projects:
        items = {}
        for org in owners[pid]:
            listing_data = listings[listing(org)]
            if listing_data["status"] == 200:
                items.update({m["full_name"].lower(): m for m in listing_data["data"]})
        other = [
            s
            for s in known[pid]
            if s.split("/")[0] in owners[pid]
            and s not in items
            and not EXCLUDE.search(s.split("/")[1])
            and any(r.search(words(s.split("/")[1])) for _, r in RULES)
        ]
        extra.update(sorted(other, key=lambda s: (len(s), s))[:3])
        candidates[pid] = items, other
    meta.update(fetch_all(metadata(s) for s in extra if metadata(s) not in meta))
    picks = {}
    for pid, p in projects.items():
        items, other = candidates[pid]
        for s in other:
            r = meta.get(metadata(s))
            if r and r["status"] == 200:
                m = r["data"]
                items[m["full_name"].lower()] = m
        seed = {slug(r["repo_url"]) for r in p["repositories"]}
        for s in list(seed):
            d = meta[metadata(s)]
            if d["status"] == 200:
                seed.add(d["data"]["full_name"].lower())
        ranked = [
            m
            for s, m in items.items()
            if s not in seed and in_scope(pid, m, known[pid]) and role_for(m)
        ]
        ranked.sort(
            key=lambda m: (
                m["full_name"].lower() not in ROLE_HINT,
                m["fork"],
                m["full_name"].lower() not in known[pid],
                -m["stargazers_count"],
                -int(m["pushed_at"][:10].replace("-", "")),
                m["full_name"],
            )
        )
        first, rest, seen_roles = [], [], set()
        for m in ranked:
            role = role_for(m)
            (rest if role in seen_roles else first).append(m["full_name"].lower())
            seen_roles.add(role)
        picks[pid] = (first + rest)[:8]
    return picks


# Independently maintained clients, platform SDKs, and cryptographic engines
# found during the source review. Accept only if the catalog or an official org
# listing independently contains the exact name, plus the same REST/tree checks.
SUPPLEMENTS = [
    line.split()
    for line in """
bitcoin bitcoin-core/secp256k1 crypto_core
dogecoin dogecoinfoundation/libdogecoin sdk
injective injectivelabs/injective-ts sdk
litecoin litecoin-foundation/litewallet-ios wallet
algorand algorand/go-algorand-sdk sdk
aptos aptos-labs/aptos-python-sdk sdk
zcash zcash/orchard crypto_core
zksync-era matter-labs/zksync-airbender prover
noir noir-lang/sha256 crypto_core
stellar stellar/freighter wallet
cosmoshub cosmos/ics23 crypto_core
vechain vechain/veworld-mobile wallet
hedera hiero-ledger/hiero-mirror-node node
near near/near-api-js sdk
solana anza-xyz/solana-sdk sdk
safe safe-global/safe-core-sdk sdk
filecoin filecoin-project/rust-fil-proofs prover
avalanche ava-labs/avalanche-wallet-sdk sdk
flow onflow/flow-go-sdk sdk
arkworks arkworks-rs/poly-commit crypto_core
metamask metamask/metamask-mobile wallet
imtoken consenlabs/imkey-manager wallet
eigencloud layr-labs/eigenda node
arbitrum offchainlabs/arbitrum-sdk sdk
op-mainnet ethereum-optimism/asterisc prover
risc-zero risc0/zirgen prover
the-graph graphprotocol/indexer node
lido lidofinance/dual-governance contracts
yearn-finance yearn/vault-periphery contracts
ssv-network ssvlabs/ssv-dkg crypto_core
tron tronprotocol/tronweb sdk
namada namada-net/masp crypto_core
tezos trilitech/tezos-rust-sdk sdk
""".strip().splitlines()
]


def collect(projects):
    meta, owners, listings = inventory(projects)
    known = catalogs()
    picks = choose(projects, owners, listings, meta, known)
    meta.update(
        fetch_all(
            metadata(s)
            for choices in picks.values()
            for s in choices
            if metadata(s) not in meta
        )
    )
    evidence = {}

    def checked(s, prior=False):
        obs = meta[metadata(s)]
        row = dict(
            requested_repo=s,
            status=obs["status"],
            checked_at=obs["checked_at"],
            evidence_url=API + metadata(s),
        )
        if obs["status"] != 200:
            return row
        m = obs["data"]
        paths, code, tree_sha = (
            structure(m) if prior or current(m) else ([], None, None)
        )
        row.update(
            full_name=m["full_name"],
            archived=m["archived"],
            disabled=m["disabled"],
            private=m["private"],
            size=m["size"],
            pushed_at=m["pushed_at"],
            fork=m["fork"],
            parent=m.get("parent", {}).get("full_name"),
            default_branch=m["default_branch"],
            primary_lang=m["language"],
            stars=m["stargazers_count"],
            root_entries=paths,
            code_path=code,
            tree_sha=tree_sha,
        )
        return row

    def observe(wanted, prior=False):
        slugs = sorted(set(wanted) - evidence.keys())
        with ThreadPoolExecutor(max_workers=POOL) as pool:
            evidence.update(zip(slugs, pool.map(lambda s: checked(s, prior), slugs)))

    existing = {
        slug(r["repo_url"]) for p in projects.values() for r in p["repositories"]
    }
    observe(existing, True)
    print("Existing metadata and structure checked", len(existing), flush=True)
    roles = defaultdict(set)
    used = defaultdict(set)
    links = {}
    for pid, p in projects.items():
        for r in p["repositories"]:
            s = slug(r["repo_url"])
            obs = evidence[s]
            used[pid].add(s)
            if obs["status"] != 200:
                continue
            used[pid].add(obs["full_name"].lower())
            r["default_branch"] = obs["default_branch"]
            r["stars"] = obs["stars"]
            if obs["primary_lang"]:
                r["primary_lang"] = obs["primary_lang"]
            if r["role"] == "other" and (
                obs["code_path"]
                or (
                    obs["size"]
                    and obs["primary_lang"]
                    and obs["full_name"].lower() in ROLE_HINT
                )
            ):
                role = role_for(
                    meta[metadata(s)]["data"], obs["root_entries"], p["category"]
                )
                if role:
                    r["role"] = role
            if r["role"] != "other":
                roles[pid].add(r["role"])
    added = []
    for start in range(0, 8, 2):
        todo = {}
        for pid, p in projects.items():
            if len(p["repositories"]) >= 5 or (
                len(p["repositories"]) >= 4 and len(roles[pid]) >= 2
            ):
                continue
            todo[pid] = picks[pid][start : start + 2]
        observe(s for group in todo.values() for s in group)
        for pid, group in todo.items():
            p = projects[pid]
            for s in group:
                obs = evidence[s]
                if obs["status"] != 200 or not obs.get("code_path"):
                    continue
                m = meta[metadata(s)]["data"]
                full = m["full_name"].lower()
                if full in used[pid] or not in_scope(pid, m, known[pid]):
                    continue
                role = role_for(m, obs["root_entries"])
                if not role or (role in roles[pid] and len(p["repositories"]) >= 2):
                    continue
                r = dict(
                    repo_id=f"{pid}/{full}",
                    repo_url=m["html_url"],
                    role=role,
                    primary_lang=m["language"],
                    default_branch=m["default_branch"],
                    stars=m["stargazers_count"],
                )
                if any(q["repo_id"] == r["repo_id"] for q in p["repositories"]):
                    continue
                p["repositories"].append(r)
                added.append(r["repo_id"])
                used[pid].add(full)
                roles[pid].add(role)
                links[(pid, r["repo_id"])] = s
                if len(p["repositories"]) >= 5 or (
                    len(p["repositories"]) >= 4 and len(roles[pid]) >= 2
                ):
                    break
        print("Candidate round", start // 2 + 1, "added", len(added), flush=True)
    reviewed = []
    for pid, full, role in SUPPLEMENTS:
        if (
            pid not in projects
            or len(projects[pid]["repositories"]) >= 5
            or full in used[pid]
        ):
            continue
        org = full.split("/")[0]
        listing_obs = listings.get(listing(org), {})
        listed = (
            org in owners[pid]
            and listing_obs.get("status") == 200
            and any(m["full_name"].lower() == full for m in listing_obs["data"])
        )
        if listed or full in known[pid]:
            reviewed.append((pid, full, role))
    meta.update(
        fetch_all(metadata(s) for _, s, _ in reviewed if metadata(s) not in meta)
    )
    observe(s for _, s, _ in reviewed)
    for pid, s, role in reviewed:
        m = meta[metadata(s)]["data"]
        if (
            evidence[s]["status"] != 200
            or not current(m)
            or not evidence[s]["code_path"]
        ):
            continue
        full = m["full_name"].lower()
        if full in used[pid] or len(projects[pid]["repositories"]) >= 5:
            continue
        r = dict(
            repo_id=f"{pid}/{full}",
            repo_url=m["html_url"],
            role=role,
            primary_lang=m["language"],
            default_branch=m["default_branch"],
            stars=m["stargazers_count"],
        )
        projects[pid]["repositories"].append(r)
        used[pid].add(full)
        added.append(r["repo_id"])
        links[(pid, r["repo_id"])] = s
    # Resolve parents to local IDs where available, otherwise use the public GitHub URL.
    ids = defaultdict(list)
    records = []
    history = (
        {
            r["repo_id"]: r["discovered_at"]
            for r in (json.loads(line) for line in EVIDENCE.read_text().splitlines())
            if "discovered_at" in r
        }
        if EVIDENCE.exists()
        else {}
    )
    for pid, p in projects.items():
        for r in p["repositories"]:
            s = links.get((pid, r["repo_id"]), slug(r["repo_url"]))
            obs = evidence[s]
            ids[obs.get("full_name", s).lower()].append((pid, r["repo_id"]))
            rec = {k: v for k, v in obs.items() if k != "root_entries"}
            rec.update(project_id=pid, repo_id=r["repo_id"], role=r["role"])
            if r["repo_id"] in added:
                rec["discovered_at"] = obs["checked_at"]
            elif r["repo_id"] in history:
                rec["discovered_at"] = history[r["repo_id"]]
            records.append(rec)
    edges = []
    for rec in records:
        if not rec.get("fork") or not rec.get("parent"):
            continue
        full = rec["parent"].lower()
        local = sorted(
            ids[full], key=lambda pair: (pair[0] != rec["project_id"], pair[1])
        )
        target = local[0][1] if local else "https://github.com/" + full
        edges.append(
            dict(
                source_repo_id=rec["repo_id"],
                target_repo_id=target,
                relation_type="fork_of",
                evidence_url=rec["evidence_url"],
            )
        )
    return records, edges, added


def jsonlines(rows):
    return "".join(
        json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n" for row in rows
    )


def run(apply):
    import fcntl

    global TOKEN
    TOKEN = auth()
    CACHE.mkdir(parents=True, exist_ok=True)
    with (CACHE / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        projects = inputs()
        original = {
            pid: (DATA / "projects" / (pid + ".yaml")).read_text() for pid in projects
        }
        records, edges, added = collect(projects)
        for row in records:
            if row["repo_id"] in added and not (
                row["status"] == 200
                and not row["archived"]
                and row["code_path"]
                and row["pushed_at"][:10] >= CUTOFF
            ):
                raise ValueError(f"Invalid new repository: {row['repo_id']}")
        if apply:
            for pid, p in projects.items():
                path = DATA / "projects" / (pid + ".yaml")
                if path.read_text() != original[pid]:
                    raise RuntimeError(f"Concurrent edit: {path}")
            for pid, p in projects.items():
                if yaml.safe_load(original[pid]) != p:
                    prefix = "".join(
                        line
                        for line in original[pid].splitlines(True)[:1]
                        if line.startswith("#")
                    )
                    atomic(
                        DATA / "projects" / (pid + ".yaml"),
                        prefix + yaml.safe_dump(p, sort_keys=False, allow_unicode=True),
                    )
            atomic(EVIDENCE, jsonlines(records))
            previous = (
                [json.loads(line) for line in RELATIONS.read_text().splitlines()]
                if RELATIONS.exists()
                else []
            )
            atomic(
                RELATIONS,
                jsonlines(
                    edges + [e for e in previous if e["relation_type"] != "fork_of"]
                ),
            )
        counts = Counter(r["status"] for r in records)
        print(
            "Mapping HTTP status:",
            counts,
            "roles:",
            Counter(r["role"] for r in records),
        )
        print(
            "Added:",
            len(added),
            "Forks:",
            len(edges),
            "Multi-role projects:",
            sum(
                len({r["role"] for r in p["repositories"]} - {"other"}) >= 2
                for p in projects.values()
            ),
        )
        atomic(
            CACHE / "last_run.json",
            json.dumps(
                dict(
                    applied=apply,
                    added=added,
                    as_of=NOW.isoformat(),
                    activity_cutoff=CUTOFF,
                ),
                indent=2,
            ),
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    run(parser.parse_args().apply)
