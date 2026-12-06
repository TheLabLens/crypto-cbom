"""Promote a quota-limited cohort. Dry-run by default, --apply creates YAMLs exclusively."""
import argparse
import json
import os
from collections import defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory

import yaml

import sync_universe as universe
from export_catalog import PROJECTS, STAGE, UNIVERSE, read_rows

QUOTAS = {"L1": (35, "L1"), "L2": (15, "L2"), "ZK_Privacy": (25, "ZK"),
          "Wallet_MPC": (18, "Wallet"), "Bridge_DA_Oracle": (18, "Bridge"),
          "Infra_Tooling": (16, "Infra"), "DeFi_App": (7, "DeFi")}
MARKER = "# universe core cohort: "
# Ecosystem membership alone does not identify a project's implementation. These
# reviewed representatives must ALSO appear in that project's current known_repos.
REVIEWED = dict(line.split() for line in """
katana katana-network/specialk
megaeth megaeth-labs/mega-evm
opbnb bnb-chain/opbnb
plume-mainnet plumenetwork/contracts
cronos-zkevm cronos-labs/cronos-zkevm
zkbob zkbob/zkbob-contracts
sherpa-cash sherpa-cash/sherpa-relayer
shadecash shadecash/shade-core
encoins encryptedcoins/encoins-core-v2
status status-im/status-go
hopr hoprnet/hoprnet
zk-email zkemail/zk-email-verify
light-protocol lightprotocol/light-protocol
pirate-chain piratenetwork/pirate
eigen-network 0xeigenlabs/eigen-zkvm
powdr-labs powdr-labs/powdr
arkworks arkworks-rs/groth16
exodus-movement exodusmovement/wallet-aggregator-sdk
bitpay bitpay/wallet
1inch 1inch/wallet-core
sequence 0xsequence/wallet-contracts
tokenpocket-94ac05886e tp-lab/tokenpocket
unstoppable-wallet horizontalsystems/unstoppable-wallet-android
keystonehq keystonehq/keystone3-firmware
onekey onekeyhq/app-monorepo
wbtc wrappedbtc/bitcoin-token-smart-contracts
pumpbtc pumpbtc/pumpbtc-contract
iotube iotubeproject/iotube-contracts
hashport limechain/hashport-contracts
rosen-bridge rosen-bridge/contract
wanchain wanchain/bridge-contract
keep-network threshold-network/keep-core
pepeteam-bridge crypto-pepe/bridge-evm-contracts
meson mesonfi/meson-contracts-solidity
supra entropy-foundation/supra-client
boringdao boringdao/boringdao-bridge
anetabtc anetabtc/aneta_wrapping
gasp gasp-xyz/gasp-monorepo
composable-finance composablefi/composable-ibc
everrise everrise-ecosystem/contracts-public
relaychain relaychain/chainbridge-solidity
xy-finance xy-finance/xy-protocol
butter-network butternetwork/butter-core-contracts
hardhat nomicfoundation/hardhat
foundry foundry-rs/foundry
code-423n4 code-423n4/contracts
lit-protocol lit-protocol/js-sdk
streaming-fast streamingfast/substreams
livepeer livepeer/go-livepeer
flashbots flashbots/mev-boost
xp-network xp-network/bridge-interface
alchemy alchemyplatform/alchemy-sdk-js
reclaim-protocol reclaimprotocol/attestor-core
ceramic-network ceramicnetwork/js-ceramic
spruce spruceid/ssi
altlayer alt-research/avail-alt-da-server
figment figment-networks/cosmos-omnibus
mywish mywishplatform/contracts
sentio-xyz sentioxyz/sentio-sdk
aleph-im aleph-im/aleph-vm
maple maple-labs/pool-v2
kelp kelp-dao/lrt-rseth
liquid-collective liquid-collective/liquid-collective-protocol
convex-finance convex-eth/platform
symbiotic symbioticfi/core
yearn-finance yearn/yearn-vaults-v3
curvance curvance/curvance-cantinacompetition
""".strip().splitlines())


def direct_evidence():
    manifest = json.loads((STAGE / "snapshot_manifest.json").read_text())
    paths = {k: universe.RAW / m["file"] for k, m in manifest.items()}
    feeds = [universe.llama(paths), universe.l2beat(paths["l2"]), universe.cosmos(paths["cosmos"]),
             universe.wallets(paths["wallet"]), universe.awesome(paths["zk"])]
    return {f"{r['source']}/{r['key']}": r["known_repos"] for feed in feeds for r in feed}


def rank(row):
    corroborated = row["source_count"] >= 2 and row["project_repo_evidence"]
    tvl = row["tvl_usd"] or 0
    return -int(corroborated), -tvl, -len(row["known_repos"]), row["canonical_id"]


def main(apply):
    taken = set()
    cohort = defaultdict(list)
    existing_sites = defaultdict(set)
    for path in PROJECTS.glob("*.yaml"):
        text = path.read_text()
        project = yaml.safe_load(text)
        taken.add(project["project_id"])
        site = project.get("website_url", "").rstrip("/")
        if site:
            existing_sites[site].update(r["repo_url"].lower().rstrip("/") for r in project["repositories"])
        if text.startswith(MARKER):
            cohort[text.splitlines()[0][len(MARKER):]].append(project["name"])

    candidates = defaultdict(list)
    for row in read_rows(UNIVERSE):
        if (row["category"] in QUOTAS and row["tier"] == "Tier 1" and not row["retired"]
                and not row["already_in_formal"] and not taken.intersection(row["formal_ids"])
                and row["canonical_id"] not in taken):
            candidates[row["category"]].append(row)

    direct = direct_evidence()
    pending = []
    for category, (quota, formal_category) in QUOTAS.items():
        for row in sorted(candidates[category], key=rank):
            if len(cohort[category]) >= quota:
                break
            pid = row["canonical_id"]
            # Babylon Genesis shares Babylon Protocol's formal node repository.
            if pid == "babylon-genesis" and "babylon-protocol" in taken:
                continue
            urls = set().union(*(direct.get(k, set()) for k in row["source_records"]))
            if pid in REVIEWED:
                urls.add("https://github.com/" + REVIEWED[pid])
            urls.intersection_update(row["known_repos"])
            if not urls:
                continue
            site = (row["website_url"] or "").rstrip("/")
            if site and urls <= existing_sites[site]:
                continue
            project = dict(project_id=pid, name=row["name"], category=formal_category)
            if site:
                project["website_url"] = row["website_url"]
            project["repositories"] = [
                dict(repo_id=f"{pid}/{url.split('github.com/')[1]}", repo_url=url, role="other")
                for url in sorted(urls)]
            project["claims"] = []
            pending.append((category, project))
            cohort[category].append(row["name"])
        if len(cohort[category]) != quota:
            raise ValueError(f"{category}: selected {len(cohort[category])}, expected {quota}")

    if apply:
        # Publish complete files without overwriting an existing name, even on a racing run.
        with TemporaryDirectory(dir=PROJECTS) as directory:
            for category, project in pending:
                path = Path(directory) / (project["project_id"] + ".yaml")
                path.write_text(MARKER + category + "\n" + yaml.safe_dump(
                    project, sort_keys=False, allow_unicode=True))
            for path in sorted(Path(directory).glob("*.yaml")):
                os.link(path, PROJECTS / path.name)
    for cat in QUOTAS:
        print(f"{cat} ({len(cohort[cat])}): " + ", ".join(cohort[cat]))
    print(f"{'Created' if apply else 'Would create'} {len(pending)} YAMLs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    main(parser.parse_args().apply)
