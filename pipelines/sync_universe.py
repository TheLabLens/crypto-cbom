"""Synchronize the six public catalogs. Python 3.11+, requests, duckdb and PyYAML."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import re
import tarfile
import tempfile
import time
import unicodedata
from urllib.parse import urlsplit

import duckdb
import requests
import yaml

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/staging/universe"
RAW = OUT / "raw"
LL, L2, EC, COS, WAL, ZK = SOURCES = (
    "DefiLlama",
    "L2BEAT",
    "Electric Capital",
    "Cosmos Chain Registry",
    "Walletbeat",
    "Awesome ZK",
)
INPUTS = {
    "chains": (LL, "https://api.llama.fi/v2/chains"),
    "protocols": (LL, "https://api.llama.fi/protocols"),
    "l2": (L2, "l2beat/l2beat"),
    "electric": (EC, "electric-capital/open-dev-data"),
    "cosmos": (COS, "cosmos/chain-registry"),
    "wallet": (WAL, "walletbeat/walletbeat"),
    "zk": (ZK, "ventali/awesome-zk"),
}


def utc():
    return datetime.now(timezone.utc).isoformat()


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def fetch(item, refresh):
    key, (source, origin) = item
    folder = RAW / key
    folder.mkdir(parents=True, exist_ok=True)
    index = folder / "latest.json"
    if index.exists() and not refresh:
        meta = json.loads(index.read_text())
        path = RAW / meta["file"]
        if path.exists() and digest(path) == meta["sha256"]:
            return meta
    start = time.monotonic()
    for attempt in range(3):
        try:
            url = origin
            sha = None
            ext = "json"
            if not origin.startswith("https:"):
                r = requests.get(
                    f"https://api.github.com/repos/{origin}/commits/HEAD", timeout=45
                )
                r.raise_for_status()
                sha = r.json()["sha"]
                url = f"https://codeload.github.com/{origin}/tar.gz/{sha}"
                ext = "tgz"
            with requests.get(url, stream=True, timeout=(20, 100)) as r:
                r.raise_for_status()
                with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
                    path = Path(tmp.name)
                    for chunk in r.iter_content(1024 * 1024):
                        tmp.write(chunk)
            h = digest(path)
            dest = folder / f"{h}.{ext}"
            path.replace(dest)
            meta = dict(
                source=source,
                input=origin,
                url=url,
                commit=sha,
                file=str(dest.relative_to(RAW)),
                sha256=h,
                fetched_at=utc(),
                seconds=round(time.monotonic() - start, 2),
            )
            history = folder / (meta["fetched_at"].replace(":", "-") + ".json")
            history.write_text(json.dumps(meta, indent=2))
            scratch = index.with_suffix(".tmp")
            scratch.write_bytes(history.read_bytes())
            scratch.replace(index)
            print(key, dest.stat().st_size, flush=True)
            return meta
        except (requests.RequestException, ValueError, KeyError) as exc:
            if (
                "path" in locals()
                and path.exists()
                and path.parent == folder
                and path.name.startswith("tmp")
            ):
                path.unlink()
            if attempt == 2:
                raise RuntimeError(f"{source} {origin}: {exc}") from exc
            time.sleep(2**attempt)


def snapshots(refresh):
    with ThreadPoolExecutor(max_workers=8) as pool:
        tasks = {k: pool.submit(fetch, (k, v), refresh) for k, v in INPUTS.items()}
        return {k: f.result() for k, f in tasks.items()}


CATEGORIES = (
    "L1",
    "L2",
    "ZK_Privacy",
    "Wallet_MPC",
    "Bridge_DA_Oracle",
    "DeFi_App",
    "Infra_Tooling",
    "Other",
)
L1C, L2C, PRIV, WALLET, BRIDGE, DEFI, INFRA, OTHER = CATEGORIES
GH = re.compile(r"https?://(?:www\.)?github\.com/([\w-]+)(?:/([\w.-]+))?", re.I)


def slug(value):
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "-", value.lower()).strip("-")


def files(path, pattern):
    with tarfile.open(path, "r|gz") as archive:
        for member in archive:
            name = member.name.partition("/")[2]
            if member.isfile() and re.fullmatch(pattern, name):
                yield name, archive.extractfile(member).read().decode("utf-8-sig")


def links(code, field):
    group = re.search(r"\b" + field + r":\s*\[([^\]]*)\]", code)
    return re.findall(r"""['"](https?://[^'"]+)['"]""", group[1]) if group else []


def scalar(code, field, default=None):
    match = re.search(r"\b" + field + r""":\s*(['"])(.*?)\1""", code)
    return match[2] if match else default


def record(
    source,
    key,
    name,
    category,
    *,
    urls=(),
    site=None,
    aliases=(),
    tvl=None,
    kind="",
    retired=False,
):
    orgs, repos = set(), set()
    for url in urls:
        m = GH.match(url or "")
        if m and m[1].lower() not in {
            "orgs",
            "topics",
            "search",
            "features",
            "sponsors",
        }:
            orgs.add(m[1].lower())
            if m[2]:
                repos.add(
                    f'https://github.com/{m[1].lower()}/{m[2].lower().removesuffix(".git")}'
                )
    if site and not site.startswith(("http://", "https://")):
        site = None
    return dict(
        source=source,
        key=key,
        name=name,
        category=category,
        github_orgs=orgs,
        known_repos=repos,
        website_url=site,
        aliases=set(filter(None, aliases)) - {name},
        tvl_usd=tvl,
        kind=kind,
        retired=retired,
    )


def llama(paths):
    chain_names = {slug(x["name"]) for x in json.loads(paths["chains"].read_bytes())}
    for key in ("chains", "protocols"):
        for x in json.loads(paths[key].read_bytes()):
            c = x.get("category")
            kind = "chain" if key == "chains" or c == "Chain" else "protocol"
            if (
                x.get("module") == "dummy.js"
                and c in {"Canonical Bridge", "Chain Bribes"}
                and (slug(x["name"]) in chain_names or x.get("tvl") is None)
            ):
                kind = "chain"
            if c == "CEX":
                kind = "exchange"
            if kind == "chain":
                desc = (x.get("description") or "").lower()
                cat = (
                    L1C if re.search(r"\b(?:layer[ -]?1|l1)\b", desc) else OTHER
                )  # A chain listing alone does not establish its settlement layer.
            elif "Bridge" in c or c == "Oracle":
                cat = BRIDGE
            elif c == "Wallets":
                cat = WALLET
            elif c == "Privacy":
                cat = PRIV
            elif c in {
                "Developer Tools",
                "Block Builders",
                "MEV",
                "DePIN",
                "Security Extension",
                "Bug Bounty",
                "Transaction Execution",
                "Video Infrastructure",
                "Mining Pools",
            }:
                cat = INFRA
            elif c in {
                "Gaming",
                "AI Agents",
                "CEX",
                "Charity Fundraising",
                "Services",
                "Domains",
                "Meme",
                "Foundation",
                "Physical TCG",
                "NFT Marketplace",
                "Decentralized AI",
                "Identity & Reputation",
                "SoFi",
            }:
                cat = OTHER
            else:
                cat = DEFI
            gh = [
                s if "://" in s else "https://github.com/" + s
                for s in x.get("github") or []
            ]
            t = x.get("tvl")
            yield record(
                LL,
                key + "/" + str(x.get("id", x["name"])),
                x["name"],
                cat,
                urls=gh,
                site=x.get("url"),
                aliases=[x.get("slug")],
                kind=kind,
                tvl=t
                if isinstance(t, (int, float)) and math.isfinite(t) and t >= 0
                else None,
            )


def cosmos(path):
    for p, s in files(path, r"(?:[^/]+/)+chain\.json"):
        x = json.loads(s)
        if x.get("network_type") == "mainnet" and not p.startswith("_template/"):
            yield record(
                COS,
                p,
                x.get("pretty_name") or x["chain_name"],
                OTHER
                if p.startswith(
                    (
                        "_non-cosmos/composablepolkadot/",
                        "_non-cosmos/picasso/",
                        "_non-cosmos/rootstock/",
                    )
                )
                else L1C,
                urls=[x.get("codebase", {}).get("git_repo")],
                site=x.get("website"),
                aliases=[x["chain_name"]],
                kind="chain",
                retired=x.get("status") == "killed",
            )


def wallets(path):
    for p, s in files(path, r"data/(?:software|hardware|embedded)-wallets/[^/.]+\.ts"):
        name = scalar(s, "displayName")
        if not name:
            raise ValueError(f"Wallet metadata missing: {p}")
        yield record(
            WAL,
            p,
            name,
            WALLET,
            urls=links(s, "repositories"),
            site=next(iter(links(s, "websites")), None),
            aliases=[scalar(s, "tableName")],
            kind="wallet",
        )


def l2beat(path):
    pattern = r"packages/config/src/(?:projects/[^/_][^/]*/[^/]+\.ts|common/da(?:Layers|Bridges)\.ts)"
    for p, s in files(path, pattern):
        if "/common/" in p:
            for const, name in re.findall(
                r"const (\w+): DaProjectTableValue = \{\s*value: '([^']+)'", s
            ):
                if const in {
                    "GNOSIS_DA",
                    "HYPERLIQUID_DA",
                    "ESPRESSO",
                    "MEMO",
                    "CELESTIA",
                    "AVAIL",
                    "MANTLE_DA",
                    "FRAXTAL_DA",
                    "EIGEN_DA",
                    "NEAR_DA",
                    "POLYGON_POS_DA",
                    "BLOBSTREAM",
                    "VECTOR",
                    "HOTSHOT_LIGHT_CLIENT",
                }:
                    yield record(
                        L2,
                        p + "#" + const,
                        name,
                        BRIDGE,
                        kind="bridge" if p.endswith("daBridges.ts") else "da",
                    )
            continue
        code = re.sub(r"(?m)^\s*//[^\n]*", "", s)
        for decl in re.split(r"(?m)^export const ", code)[1:]:
            head = decl.split("\n", 1)[0]
            if "ScalingProject" in head or re.search(
                r"(?:Layer[23]|\w+(?:L2|L3))\b", head
            ):
                cat, kind = L2C, "chain"
            elif "BaseProject" in head or ": Bridge" in head:
                if "zkCatalogInfo:" in decl or "privacyInfo:" in decl:
                    cat, kind = PRIV, "zk"
                elif re.search(
                    r"interopConfig:|isDaLayer:|daLayer:|daBridge:|: Bridge\b", decl
                ) or p.endswith("/hop.ts"):
                    cat, kind = (
                        (L1C, "chain")
                        if Path(p).stem in {"avalanche", "ethereum"}
                        else (BRIDGE, "bridge")
                    )
                else:
                    continue
            else:
                continue
            ident = scalar(decl, "slug", Path(p).stem)
            name = (
                scalar(decl.split("display:", 1)[-1], "name")
                if cat == L2C
                else scalar(decl, "name")
            )
            if (
                cat == PRIV
                and "prover" in ident.lower()
                and "prover" not in (name or "").lower()
            ):
                name = (name or ident) + " Prover"
            yield record(
                L2,
                p + "#" + head.split(":")[0].split("=")[0].strip(),
                name or ident,
                cat,
                urls=links(decl, "repositories") + [scalar(decl, "nodeSourceLink")],
                site=next(iter(links(decl, "websites")), None),
                aliases=[ident],
                kind=kind,
                retired=bool(re.search(r"isArchived:\s*true|archivedAt:", decl)),
            )


def awesome(path):
    for _, s in files(path, r"README\.md"):
        section = ""
        for i, line in enumerate(s.splitlines(), 1):
            if line.startswith("## "):
                section = line[3:].strip()
            if section not in {
                "Projects",
                "Programming Languages",
                "Programming Libraries",
                "Tools",
                "Auditing and Consulting",
                "Validator Services",
            }:
                continue
            matches = list(GH.finditer(line))
            if not matches:
                continue
            labels = re.findall(r"\[([^\]]+)\]\((https?://[^)]+)\)", line)
            if line.startswith("|"):
                name = line.split("|")[1].strip()
            elif labels:
                name = labels[0][0].split(":")[0].strip()
            else:
                name = matches[0][2] or matches[0][1]
            if name == "Sovereign Labs" and "zkEVM on Risc0" in line:
                name = "Sovereign Labs zkEVM on Risc0"
            if name == "Scaffold-ETH" and "Prove Membership" in line:
                name = "Scaffold-ETH: Prove Membership"
            if "their [gnark library]" in line:
                name = "gnark"
            urls = [m[0] for m in matches]
            yield record(
                ZK,
                str(i),
                name,
                PRIV,
                urls=urls,
                kind="zk",
                site=labels[0][1] if labels and not GH.match(labels[0][1]) else None,
            )


TOKEN = re.compile(
    r"""\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|((?:\\.|[^\s\\])+))"""
)


def electric(path):
    # Replay direct membership only. Reverse membership makes repository renames inexpensive.
    ecosystems, reverse, parents = {}, defaultdict(set), defaultdict(set)
    mutations = files(path, r"migrations/[^/]+")
    last = ""
    for p, s in mutations:
        if p < last:
            raise ValueError("Unexpected migration ordering: " + p)
        last = p
        for line in s.splitlines():
            if not line.strip() or line.lstrip().startswith(("--", "#")):
                continue
            cmd = line[:6]
            args = [
                re.sub(r"\\(.)", r"\1", next(x for x in m.groups() if x is not None))
                for m in TOKEN.finditer(line[6:])
            ]
            a = args[0]
            b = args[1] if len(args) > 1 else None
            if cmd == "ecoadd":
                ecosystems.setdefault(a, set())
            elif cmd == "repadd":
                ecosystems[a].add(b)
                reverse[b].add(a)
            elif cmd == "reprem":
                ecosystems[a].discard(b)
                reverse[b].discard(a)
            elif cmd == "repmov" and a != b:
                for eco in reverse.pop(a, set()):
                    ecosystems[eco].discard(a)
                    ecosystems[eco].add(b)
                    reverse[b].add(eco)
            elif cmd == "ecocon":
                parents[b].add(a)
            elif cmd == "ecodis":
                parents[b].discard(a)
            elif cmd == "ecorem":
                for repo in ecosystems.pop(a):
                    reverse[repo].discard(a)
                parents.pop(a, None)
                for par in parents.values():
                    par.discard(a)
            elif cmd == "ecomov":
                ecosystems[b] = ecosystems.pop(a)
                for repo in ecosystems[b]:
                    reverse[repo].discard(a)
                    reverse[repo].add(b)
                parents[b] = parents.pop(a, set())
                for par in parents.values():
                    if a in par:
                        par.remove(a)
                        par.add(b)
            elif cmd != "repmov":
                raise ValueError(f"{p}: unknown command {cmd}")
    for name, urls in ecosystems.items():
        cat = OTHER
        tags = {x.lower() for x in parents[name]}
        if "evm compatible layer 1s" in tags:
            cat = L1C
        elif tags & {"ethereum l2s", "evm compatible layer 2s", "arbitrum orbit"}:
            cat = L2C
        elif tags & {"wallet (category)"} or re.search(r"\b(wallet|mpc)\b", name, re.I):
            cat = WALLET
        elif tags & {
            "bridges & interoperability (category)",
            "oracles (category)",
            "oracles, data feeds, data providers (category)",
        } or re.search(r"\b(bridge|oracle)\b", name, re.I):
            cat = BRIDGE
        elif "zero knowledge cryptography" in tags or re.search(
            r"\b(zkvm|zero knowledge|zkp)\b", name, re.I
        ):
            cat = PRIV
        elif tags & {
            "multichain infrastructure",
            "rpc service",
            "evm toolkit",
        } or re.search(r"\b(sdk|explorer|tooling|indexer|compiler)\b", name, re.I):
            cat = INFRA
        elif re.search(r"\b(swap|dex|lending|defi)\b", name, re.I):
            cat = DEFI
        yield record(EC, name, name, cat, urls=urls, kind="ecosystem")


def keys(r):
    labels = {r["name"], *r["aliases"]}
    if r["source"] == WAL:
        labels = {
            r["name"]
        }  # Short table labels can also identify exchanges and unrelated chains.
    for label in labels:
        normalized = slug(label).replace("-", "")
        if normalized:
            yield "name", normalized
    site = r["website_url"]
    if site:
        u = urlsplit(site)
        host = (u.hostname or "").lower().removeprefix("www.")
        if host and host not in {
            "x.com",
            "twitter.com",
            "github.com",
            "t.me",
            "medium.com",
            "linktr.ee",
            "discord.gg",
            "docs.google.com",
        }:
            yield "site", host + u.path.rstrip("/")
    # Large ecosystem mappings include third-party applications and forks.
    if r["source"] != EC or len(r["known_repos"]) == 1:
        for repo in r["known_repos"]:
            yield "repo", repo


def compatible(a, b):
    # Electric Capital's Rise dates to 2016. The RISE rollup is a different network.
    if (a["source"] == EC and a["name"] == "Rise" and b["name"] == "RISE") or (
        b["source"] == EC and b["name"] == "Rise" and a["name"] == "RISE"
    ):
        return False
    if a["source"] == b["source"]:
        if a["source"] == ZK:
            return bool(
                a["known_repos"] & b["known_repos"]
                or (not a["known_repos"] and a["github_orgs"] == b["github_orgs"])
            )
        if a["source"] == LL:
            return (
                a["kind"] == b["kind"] == "chain"
                and a["key"].split("/")[0] != b["key"].split("/")[0]
            )
        return False
    if {a["kind"], b["kind"]} & {"exchange"} and {a["kind"], b["kind"]} & {
        "wallet",
        "chain",
        "zk",
        "bridge",
        "da",
    }:
        return False
    if "chain" in (a["kind"], b["kind"]):
        return {a["kind"], b["kind"]} <= {"chain", "ecosystem", "da", "zk", "formal"}
    if {a["category"], b["category"]} == {WALLET, DEFI}:
        return False
    return True


def align(batches):
    groups = []
    index = defaultdict(set)
    for batch in batches:
        freq = Counter(k for row in batch for k in set(keys(row)))

        def priority(row):
            main = ("name", slug(row["name"]).replace("-", ""))
            exact = any(
                any(slug(q["name"]) == slug(row["name"]) for q in groups[i])
                for i in index[main]
            )
            return (not exact, row["key"])

        for row in sorted(batch, key=priority):
            candidates = defaultdict(set)
            for k in set(keys(row)):
                if freq[k] != 1 and row["source"] != ZK:
                    continue
                eligible = {
                    i for i in index[k] if all(compatible(row, q) for q in groups[i])
                }
                if k[0] == "site" and row["kind"] in {"zk", "bridge", "wallet"}:
                    eligible = {
                        i
                        for i in eligible
                        if all(
                            q["category"] in {OTHER, row["category"]} for q in groups[i]
                        )
                    }
                if k[0] == "name":
                    exact = {
                        i
                        for i in eligible
                        if any(slug(q["name"]) == slug(row["name"]) for q in groups[i])
                    }
                    eligible = exact or eligible
                if len(eligible) == 1:
                    candidates[k[0]].update(eligible)
                elif row["source"] == EC and k[0] == "name":
                    # A named chain takes precedence over its namesake protocol or prover.
                    chains = {
                        i
                        for i in eligible
                        if any(q["kind"] == "chain" for q in groups[i])
                    }
                    if len(chains) == 1:
                        candidates[k[0]].update(chains)
            choices = candidates["name"] or (candidates["repo"] | candidates["site"])
            if len(choices) == 1:
                i = next(iter(choices))
            else:
                i = len(groups)
                groups.append([])
            groups[i].append(row)
            for k in keys(row):
                index[k].add(i)
    return groups


def formal_records():
    mapping = {
        "DeFi": DEFI,
        "Bridge": BRIDGE,
        "Infra": INFRA,
        "ZK": PRIV,
        "Wallet": WALLET,
        "Privacy": PRIV,
        "L1": L1C,
        "L2": L2C,
    }
    for f in sorted((ROOT / "data/projects").glob("*.yaml")):
        x = yaml.safe_load(f.read_bytes())
        yield record(
            "formal",
            x["project_id"],
            x["name"],
            mapping.get(x["category"], OTHER),
            urls=[r["repo_url"] for r in x.get("repositories", [])],
            site=x.get("website_url"),
            aliases=[x["project_id"]],
            kind="formal",
        )


def profile(groups):
    # Resolve formal records in the reverse direction, assigning each to at most one candidate.
    index = defaultdict(set)
    for i, g in enumerate(groups):
        for r in g:
            for key in keys(r):
                index[key].add(i)
    matched = defaultdict(list)
    for f in formal_records():
        hits = defaultdict(set)
        for key in keys(f):
            ids = index[key]
            if len(ids) > 1:
                ids = {
                    i
                    for i in ids
                    if any(
                        q["category"] == f["category"]
                        or (q["kind"] == "chain" and f["category"] in {L1C, L2C})
                        for q in groups[i]
                    )
                }
            if len(ids) == 1:
                hits[key[0]].update(ids)
        target = hits["name"] or hits["repo"] or hits["site"]
        if len(target) == 1:
            matched[next(iter(target))].append(f)
    used = set()
    for i, g in enumerate(groups):
        name = g[0]["name"]
        ident = slug(name) or "project"
        if ident in used:
            suffix = hashlib.sha256(
                (g[0]["source"] + "|" + g[0]["key"]).encode()
            ).hexdigest()[:10]
            ident += "-" + suffix
        if ident in used:
            raise ValueError("ID collision: " + ident)
        used.add(ident)
        sources = sorted({r["source"] for r in g})
        repos = sorted(set.union(*(r["known_repos"] for r in g)))
        orgs = sorted(set.union(*(r["github_orgs"] for r in g)))
        cats = [
            r["category"]
            for r in sorted(
                g,
                key=lambda r: {WAL: 0, L2: 1, COS: 2, LL: 3, ZK: 4, EC: 5}[r["source"]],
            )
            if r["category"] != OTHER
        ]
        cat = next(iter(cats), OTHER)
        if any(r["kind"] == "exchange" for r in g):
            cat = OTHER
        if matched[i] and (
            cat == OTHER
            or (cat not in {BRIDGE, PRIV} and any(r["kind"] == "chain" for r in g))
        ):
            cat = matched[i][0]["category"]
        tvl = max((r["tvl_usd"] for r in g if r["tvl_usd"] is not None), default=None)
        retired = any(r["retired"] for r in g)
        tier = "Tier 3"
        if repos and not retired:
            tier = (
                "Tier 1"
                if cat in {L1C, L2C, WALLET, PRIV, BRIDGE, INFRA}
                or (tvl or 0) >= 100_000_000
                else "Tier 2"
            )
        yield dict(
            canonical_id=ident,
            name=name,
            aliases=sorted(
                set.union(*({r["name"]} | r["aliases"] for r in g)) - {name}
            ),
            category=cat,
            website_url=next((r["website_url"] for r in g if r["website_url"]), None),
            github_orgs=orgs,
            known_repos=repos,
            tvl_usd=tvl,
            sources=sources,
            source_count=len(sources),
            already_in_formal=bool(matched[i]),
            formal_ids=sorted(f["key"] for f in matched[i]),
            tier=tier,
            project_repo_evidence=any(
                r["source"] != EC and r["known_repos"] for r in g
            ),
            source_records=[r["source"] + "/" + r["key"] for r in g],
            retired=retired,
        )


def table(headers, rows):
    def line(cells):
        return "| " + " | ".join(str(x).replace("|", "\\|") for x in cells) + " |"

    return "\n".join(
        [line(headers), line(["---"] * len(headers)), *(line(row) for row in rows)]
    )


def publish(folder, rows, manifest, counts):
    rows.sort(key=lambda p: p["canonical_id"])
    output = folder / "universe_projects.jsonl"
    with output.open("w") as f:
        for r in rows:
            f.write(
                json.dumps(
                    r, ensure_ascii=False, separators=(",", ":"), allow_nan=False
                )
                + "\n"
            )
    db = duckdb.connect(str(folder / "universe.duckdb"))
    db.execute(
        "CREATE TABLE universe_projects AS SELECT * FROM read_json_auto(?,format='newline_delimited', sample_size=-1, maximum_object_size=268435456)",
        [str(output)],
    )
    db.execute("ALTER TABLE universe_projects ADD PRIMARY KEY(canonical_id)")
    assert db.execute(
        "SELECT count(*),sum(source_count != len(sources)) FROM universe_projects"
    ).fetchone() == (len(rows), 0)
    db.close()
    rawcounts = Counter(r["source"] for batch in counts.values() for r in batch)
    sources = []
    for src in SOURCES:
        meta = [m for m in manifest.values() if m["source"] == src]
        sources.append(
            [
                src,
                rawcounts[src],
                round(sum(m["seconds"] for m in meta), 2),
                max(m["fetched_at"] for m in meta)[:19],
                "完整",
            ]
        )
    formal = sum(r["already_in_formal"] for r in rows)

    def stats(cat, group):
        n = len(group)
        code = sum(bool(r["known_repos"]) for r in group)
        org = sum(bool(r["github_orgs"]) and not bool(r["known_repos"]) for r in group)
        return [cat, n, code, org, n - code - org, f"{code/n:.1%}" if n else "—"]

    groups = {cat: [r for r in rows if r["category"] == cat] for cat in CATEGORIES}
    tiers = []
    for level in ["Tier 1", "Tier 2", "Tier 3"]:
        sub = [r for r in rows if r["tier"] == level]
        n = sum(r["already_in_formal"] for r in sub)
        tiers.append([level, len(sub), n, len(sub) - n])
    top = []
    for cat, group in groups.items():
        candidates = [
            r for r in group if r["tier"] == "Tier 1" and not r["already_in_formal"]
        ]
        candidates.sort(
            key=lambda r: (
                -r["source_count"],
                -int(r["project_repo_evidence"]),
                -(r["tvl_usd"] or 0),
                -len(r["known_repos"]),
                r["canonical_id"],
            )
        )
        top.append(
            [cat, len(candidates), "、".join(r["name"] for r in candidates[:15]) or "—"]
        )
    shortlist = sum(
        r["tier"] == "Tier 1"
        and not r["already_in_formal"]
        and r["source_count"] >= 2
        and r["project_repo_evidence"]
        for r in rows
    )
    ec_mappings = sum(len(r["known_repos"]) for r in counts["electric"])
    text = [
        "# 六源 Web3 项目池摸底报告",
        "## 来源快照",
        table(["来源", "原始条目", "下载秒数", "完成时间 UTC", "状态"], sources),
        f"DefiLlama 含 {len(counts['chains'])} 条链、{len(counts['protocols'])} 条协议，两接口耗时相加。其余依次计项目配置或具名 DA 条目、迁移重放后的生态、主网 chain.json、钱包产品、带 GitHub 链接的项目条目。Cosmos 含登记的非 Cosmos 主网，排除测试网及模板。Walletbeat 不含模板及单独的钱包合约。Awesome ZK 计入语言、库与工具，排除纯教程和论文。",
        f"Electric Capital 重放得到 {ec_mappings:,} 条规范化后直接生态→GitHub 仓库映射（生态内去重）。",
        "## 去重与正式库覆盖",
        table(
            ["合并前条目", "去重后实体", "命中正式库", "尚未收录"],
            [[sum(rawcounts.values()), len(rows), formal, len(rows) - formal]],
        ),
        "六源混合收录链、协议版本、钱包、工具和上层生态。实体优先按唯一规范化名称或别名匹配，其次按无冲突的具体仓库、完整站点路径匹配。保留同源不同产品、版本与歧义项。TVL 取命中条目的最大单项值，交易所条目的值可能代表储备。source_records 可追溯原始条目，formal_ids 可核对正式库命中。",
        "## 赛道与仓库覆盖",
        table(
            ["赛道", "项目", "有仓库", "仅账号", "无 GitHub 线索", "仓库覆盖率"],
            [*(stats(c, g) for c, g in groups.items()), stats("合计", rows)],
        ),
        "仓库覆盖率按来源明确列出的 GitHub owner/repo 计算。Electric Capital 采用直接生态归属，排除子生态递归展开；账号含仓库 owner，可能为组织或个人。生态内的第三方仓库也会计入。未逐仓检查许可证、可访问性或最近提交。赛道按单一主类计，来源未提供可靠分类的项目进入 Other，仅凭链名无法判断结算层的也进入 Other。",
        "## 分层",
        table(["分层", "项目", "命中正式库", "尚未收录"], tiers),
        "Tier 1 要求有具体仓库，且归入 L1、L2（含 L3 扩容链）、ZK、钱包、桥/DA/预言机、基础设施工具，或 TVL 至少 1 亿美元。Tier 2 为其余有仓库的项目。Tier 3 包含无具体仓库和源中明确标记退役的项目。活跃度资料缺失时不推断停更。",
        f"若首批要求 Tier 1、尚未收录、至少两个来源，且至少一个非 Electric Capital 来源给出具体仓库（project_repo_evidence），共有 {shortlist} 个候选。",
        "## 各赛道尚未收录的 Tier 1 前 15",
        table(["赛道", "符合数", "代表项目（依序）"], top),
        "按来源数、项目级仓库证据、TVL、直接关联仓库数依次降序，再以 canonical_id 排序。少于 15 个的赛道列出全部。",
        "## 复现",
        "默认校验并重用 raw/ 缓存。运行 `.venv/bin/python -B pipelines/sync_universe.py --refresh` 拉取新快照。各输入的 URL、提交、SHA-256 与 UTC 拉取时间见 raw/ 下的 latest.json 和历史清单。数据库表名为 universe_projects。",
    ]
    (folder / "snapshot_manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n"
    )
    (folder / "UNIVERSE_REPORT.md").write_text("\n\n".join(text) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    import fcntl

    with (OUT / ".sync.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        manifest = snapshots(args.refresh)
        paths = {k: RAW / m["file"] for k, m in manifest.items()}
        ll = list(llama(paths))
        batches = {
            "chains": [r for r in ll if r["key"].startswith("chains/")],
            "protocols": [r for r in ll if r["key"].startswith("protocols/")],
        }
        for key, fn in [
            ("l2", l2beat),
            ("cosmos", cosmos),
            ("wallet", wallets),
            ("zk", awesome),
            ("electric", electric),
        ]:
            batches[key] = list(fn(paths[key]))
        if not all(batches.values()):
            raise ValueError(
                "Empty catalog: " + str([k for k, v in batches.items() if not v])
            )
        groups = align(batches.values())
        rows = list(profile(groups))
        if sum(len(r["source_records"]) for r in rows) != sum(
            map(len, batches.values())
        ):
            raise ValueError("Source record reconciliation failed")
        with tempfile.TemporaryDirectory(dir=OUT) as temp:
            folder = Path(temp)
            publish(folder, rows, manifest, batches)
            for path in folder.iterdir():
                path.replace(OUT / path.name)


if __name__ == "__main__":
    main()
