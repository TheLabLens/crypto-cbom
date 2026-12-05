"""Collect public project metadata. Run with Python 3.11+; --refresh replaces cached inputs."""
import argparse
from collections import Counter, defaultdict
from contextlib import contextmanager
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import tarfile
from tempfile import NamedTemporaryFile
import tomllib
import unicodedata
from urllib.parse import urlsplit

import requests
from jsonschema import FormatChecker

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT / "data/staging/ecosystems"
CACHE = STAGE / "cache"
LL, EVM, L2, EC = "defillama", "ethereum_lists", "l2beat", "electric_capital"
INPUTS = {
    "chains.json": "https://api.llama.fi/v2/chains",
    "protocols.json": "https://api.llama.fi/protocols",
    "evm.json": "https://chainid.network/chains.json",
    "l2beat.tgz": "https://codeload.github.com/l2beat/l2beat/tar.gz/refs/heads/main",
    "l2-config.tgz": "https://api.github.com/repos/l2beat/l2beat/tarball/3ee6642c3a84ae3f768904c53e413726f4fd0bcc",
    "electric-toml.tgz": "https://codeload.github.com/electric-capital/open-dev-data/tar.gz/refs/tags/1.2.1",
}
CHECK = FormatChecker()


@contextmanager
def atomic(path, mode="w"):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode, dir=path.parent, delete=False) as tmp:
        try:
            yield tmp
            tmp.close()
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def fetch(name, url, refresh=False):
    path = CACHE / name
    if refresh or not path.exists():
        with requests.get(url, stream=True, timeout=(10, 120)) as response:
            response.raise_for_status()
            response.raw.decode_content = True
            with atomic(path, "wb") as out:
                shutil.copyfileobj(response.raw, out)
    return path


def slug(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


def website(value):
    try:
        if value and CHECK.conforms(value, "uri") and urlsplit(value).scheme in ("http", "https"):
            if urlsplit(value).hostname and not urlsplit(value).username:
                return value
    except ValueError:
        pass
    return ""


def github(value):
    """Return normalized owner and optional repository, stripping tree/blob paths."""
    if not website(value) or urlsplit(value).hostname.lower() != "github.com":
        return "", ""
    parts = urlsplit(value).path.strip("/").lower().split("/")
    owner = parts[0]
    if not re.fullmatch("[a-z0-9][a-z0-9-]*", owner) or owner in {"orgs", "topics", "search", "features"}:
        return "", ""
    repo = parts[1].removesuffix(".git") if len(parts) > 1 else ""
    if not re.fullmatch(r"[a-z0-9._-]+", repo) or repo in {".", ".."}:
        repo = ""
    return owner, f"https://github.com/{owner}/{repo}" if repo else ""


def row(pid, name, category, source, **fields):
    return dict(project_id=pid, name=name, category=category, sources=[source],
                github_orgs=[], repositories={}, **fields)


def add_repo(p, url, source, core):
    r = p["repositories"].setdefault(url, {"repo_url": url, "sources": [], "core": False})
    if source not in r["sources"]:
        r["sources"].append(source)
    r["core"] |= core


def read_api(name):
    items = json.loads((CACHE / name).read_bytes())
    if not isinstance(items, list) or not items:
        raise ValueError(f"empty or unexpected response: {name}")
    return items


def tvl(item):
    value = item.get("tvl")
    return value if isinstance(value, (float, int)) and math.isfinite(value) and value >= 0 else 0


def llama_rows():
    chains = sorted(read_api("chains.json"), key=tvl, reverse=True)
    aliases = defaultdict(list)
    for x in chains:
        if x.get("chainId") is not None:
            aliases[str(x["chainId"])].append(x["name"])
    for rank, x in enumerate(chains, 1):
        names = aliases.get(str(x.get("chainId")), [x["name"]])
        if names[0] != x["name"]:
            continue
        yield row(slug(x["name"]), x["name"], "L1", LL, chain_id=x.get("chainId"),
                  kind="chain", aliases=names[1:], tvl_usd=tvl(x), core_chain=rank <= 30)
    for x in read_api("protocols.json"):
        category = x.get("category") or "Other"
        mapped = {"Bridge": "Bridge", "Wallet": "Wallet", "Privacy": "Privacy",
                  "CEX": "Other", "Oracle": "Infra"}.get(category, "DeFi")
        p = row(slug(x["slug"]), x["name"], mapped, LL, kind="protocol",
                website_url=website(x.get("url")), tvl_usd=tvl(x), source_category=category)
        for org in x.get("github") or []:
            owner, repo = github(org if "://" in org else "https://github.com/" + org)
            if owner:
                p["github_orgs"].append(owner)
            if repo:
                add_repo(p, repo, LL, True)
        yield p


def ethereum_rows():
    for x in read_api("evm.json"):
        parent = x.get("parent") or {}
        yield row(slug(x["name"]) or f'evm-{x["chainId"]}', x["name"],
                  "L2" if parent.get("type") == "L2" else "Other", EVM,
                  website_url=website(x.get("infoURL")), kind="chain", chain_id=x["chainId"],
                  parent_chain=parent.get("chain"), parent_type=parent.get("type"))


def members(filename, pattern):
    with tarfile.open(CACHE / filename, "r|gz") as archive:
        for item in archive:
            match = re.search(pattern, item.name)
            if match and item.isfile():
                yield match[1], archive.extractfile(item).read().decode()


def literals(text, key):
    group = re.search(r"\b" + key + r"\s*:\s*\[([^\]]*)\]", text)
    return re.findall(r"""['"]([^'"]+)['"]""", group[1]) if group else []


def l2_rows(filename):
    for folder, code in members(filename, r"/packages/config/src/projects/([^/_][^/]*)/[^/]+\.ts$"):
        code = re.sub(r"(?m)^\s*//[^\n]*", "", code)
        if not re.search(r"export const \w+\s*:", code):
            continue
        if re.search(r"export const \w+: (?:ScalingProject|Layer2|Layer3)\b", code):
            kind, category = "chain", "L2"
        elif "zkCatalogInfo:" in code:
            kind, category = "zk", "ZK"
        elif re.search(r"\b(?:isDaLayer|daLayer|isDaBridge):", code) and "ScalingProject" not in code:
            kind, category = "da", "Infra"
        elif re.search(r":\s*Bridge\s*=|interopConfig:", code):
            kind, category = "bridge", "Bridge"
        elif "ScalingProject" in code or "Layer2" in code or "Layer3" in code:
            kind, category = "chain", "L2"
        else:
            continue
        # Restrict scalar and link reads to the exported project, excluding imports/helpers.
        body = code.split("export const", 1)[1]
        name = re.search(r"""\bname:\s*['"]([^'"\n]+)['"]""", body)
        ident = re.search(r"""\bslug:\s*['"]([^'"]+)['"]""", body)
        pid = slug(ident[1] if ident else folder)
        sites = list(filter(None, map(website, literals(body, "websites"))))
        docs = list(filter(None, map(website, literals(body, "documentation"))))
        keywords = set(literals(body, "stacks"))
        keywords.update(re.findall(r"ZK_CATALOG_TAGS\.([\w.]+)", body))
        for term in ("Groth16", "PLONK", "Halo2", "STARK", "SNARK", "Arbitrum Orbit", "OP Stack", "ZK Stack"):
            if re.search(r"\b" + term + r"\b", body, re.I):
                keywords.add(term)
        chain = re.search(r"chainConfig:\s*\{[^}]*?\bchainId:\s*(\d[\d_]*)", body)
        if not chain and re.search(r"chainConfig:\s*\{[^}]*?\bchainId,", body):
            chain = re.search(r"const chainId = (\d[\d_]*)", code)
        p = row(pid, name[1] if name else folder, category, L2, kind=kind, l2beat_kind=kind, l2beat_snapshot=filename,
                chain_id=int(chain[1]) if chain and kind in {"chain", "da"} else None, website_url=next(iter(sites), ""),
                docs_url=next(iter(docs), ""), documentation=docs, technology_keywords=sorted(keywords))
        for link in literals(body, "repositories"):
            owner, repo = github(link)
            if owner and not repo:
                p["github_orgs"].append(owner)
            if repo:
                add_repo(p, repo, L2, True)
        yield p


def identity_keys(p):
    yield "slug", p["project_id"]
    yield "name", slug(p["name"]).removesuffix("-mainnet")
    for alias in p.get("aliases", []):
        yield "slug", slug(alias)
    if p.get("chain_id") is not None:
        yield "chain", str(p["chain_id"])
    if p.get("website_url"):
        host = urlsplit(p["website_url"]).hostname.lower().removeprefix("www.")
        if host not in {"github.com", "x.com", "twitter.com", "medium.com", "t.me", "linktr.ee", "discord.gg"}:
            yield "domain", host
    for org in p["github_orgs"]:
        yield "org", org


def compatible(p, q):
    if p["kind"] == q["kind"] == "chain":
        # Networks with different explicit versions or test status must remain separate.
        version = r"\b(?:v[0-9]+|testnet|devnet|sepolia|goerli)\b"
        if re.findall(version, p["name"].lower()) != re.findall(version, q["name"].lower()):
            return False
    if p.get("chain_id") is not None and q.get("chain_id") is not None:
        return str(p["chain_id"]) == str(q["chain_id"])
    if "chain" in (p["kind"], q["kind"]):
        return {p["kind"], q["kind"]} <= {"chain", "da"}
    return True


def integrate(projects, rows):
    """Use unique cross-feed keys. Shared hosts/orgs within either feed are ambiguous."""
    index = defaultdict(set)
    for pid, p in projects.items():
        for key in identity_keys(p):
            index[key].add(pid)
    counts = Counter(key for q in rows for key in set(identity_keys(q)))
    for q in rows:
        matches = defaultdict(set)
        for key in identity_keys(q):
            if counts[key] == 1 and len(index[key]) == 1:
                pid = next(iter(index[key]))
                if compatible(projects[pid], q):
                    matches[key[0]].add(pid)
        strong = matches["chain"] or matches["slug"] or matches["name"]
        choices = strong or (matches["domain"] | matches["org"])
        if len(choices) != 1:
            pid = q["project_id"] or slug(q["name"]) or "project"
            base = pid
            if pid in projects:
                pid = f"{base}-{q.get('chain_id') or q['kind']}"
            i = 2
            while pid in projects:
                pid = f"{base}-{i}"
                i += 1
            q["project_id"] = pid
            projects[pid] = q
            continue
        p = projects[next(iter(choices))]
        p["sources"] = sorted(set(p["sources"] + q["sources"]))
        p["github_orgs"] = sorted(set(p["github_orgs"] + q["github_orgs"]))
        for r in q["repositories"].values():
            for source in r["sources"]:
                add_repo(p, r["repo_url"], source, r["core"])
        for field, value in q.items():
            if value and not p.get(field):
                p[field] = value
        if EVM in q["sources"] and q.get("website_url"):
            p["info_url"] = q["website_url"]
        if (L2 in q["sources"] and (q["kind"] != "da" or p["kind"] != "chain")) or q["category"] == "L2":
            p["category"] = q["category"]


def enrich_ec(projects):
    index = defaultdict(set)
    for pid, p in projects.items():
        for key in identity_keys(p):
            index[key].add(pid)
    for _, raw in members("electric-toml.tgz", r"/data/ecosystems/[^/]+/([^/]+)\.toml$"):
        eco = tomllib.loads(raw)
        title = slug(eco["title"])
        orgs = {github(u)[0] for u in eco.get("github_organizations", [])} - {""}
        matches = index["slug", title]
        if not matches:
            matches = set().union(*(index["org", o] for o in orgs if len(index["org", o]) == 1))
        if len(matches) != 1:
            continue
        p = projects[next(iter(matches))]
        p["sources"] = sorted(set(p["sources"] + [EC]))
        p["github_orgs"] = sorted(set(p["github_orgs"]) | orgs)
        for item in eco.get("repo", []):
            if item.get("missing"):
                continue
            owner, url = github(item["url"])
            if not url:
                continue
            protocol = "protocol" in {t.lower() for t in item.get("tags", [])}
            if owner in p["github_orgs"] or protocol or url in p["repositories"]:
                core = protocol or (url.rsplit("/", 1)[1] == title and (owner == title or orgs == {owner}))
                add_repo(p, url, EC, core)


def score(p):
    stars = max((r.get("stars", 0) for r in p["repositories"].values()), default=0)
    return round(4 * math.log10(1 + p.get("tvl_usd", 0)) + 2 * math.log10(1 + stars)
                 + 12 * (L2 in p["sources"]) + 12 * bool(p.get("core_chain")), 5)


def star_sample(projects, by_repo, budget, refresh):
    # Round-robin across ranked projects, one evidenced core repository per project.
    seen = set()
    for p in sorted(projects.values(), key=lambda p: (-score(p), p["project_id"])):
        urls = sorted(u for u, r in p["repositories"].items() if r["core"])
        if not urls or len(seen) >= budget:
            continue
        url = urls[0]
        if url in seen:
            continue
        seen.add(url)
        repo = url.removeprefix("https://github.com/")
        marker = CACHE / "unavailable" / (repo + ".json")
        if marker.exists() and not refresh:
            continue
        try:
            fetch(f"stars/{repo}.json", "https://api.github.com/repos/" + repo, refresh)
        except requests.HTTPError as exc:
            if exc.response.status_code in (403, 429):
                break
            if exc.response.status_code not in (404, 410, 451):
                raise
            with atomic(marker) as out:
                json.dump({"status": exc.response.status_code}, out)
        else:
            marker.unlink(missing_ok=True)
    for file in (CACHE / "stars").glob("*/*.json"):
        repo = json.loads(file.read_bytes())
        url = "https://github.com/" + file.relative_to(CACHE / "stars").as_posix()[:-5]
        for p in by_repo.get(url, []):
            p["repositories"][url]["stars"] = repo["stargazers_count"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh", action="store_true")
    mode.add_argument("--offline", action="store_true", help="require cached feeds and use only cached star counts")
    parser.add_argument("--star-budget", type=int, default=30)
    args = parser.parse_args()
    for name, url in INPUTS.items():
        if args.offline and not (CACHE / name).is_file():
            parser.error(f"offline cache missing {name}")
        fetch(name, url, args.refresh)
    projects = {}
    integrate(projects, list(llama_rows()))
    integrate(projects, list(ethereum_rows()))
    l2 = {p["project_id"]: p for p in l2_rows("l2beat.tgz")}
    # The current tree retired some DA/bridge configs or moved their display links.
    for p in l2_rows("l2-config.tgz"):
        if p["kind"] in {"bridge", "da"}:
            current = l2.setdefault(p["project_id"], p)
            if not current.get("website_url") and p.get("website_url") and current["kind"] == p["kind"]:
                for field in ("website_url", "docs_url", "documentation", "github_orgs", "repositories"):
                    if not current.get(field):
                        current[field] = p[field]
                current["l2beat_link_snapshot"] = "l2-config.tgz"
    integrate(projects, list(l2.values()))
    enrich_ec(projects)
    by_repo = defaultdict(list)
    for p in projects.values():
        for url in p["repositories"]:
            by_repo[url].append(p)
    star_sample(projects, by_repo, 0 if args.offline else args.star_budget, args.refresh)
    starred = {u for p in projects.values() for u, r in p["repositories"].items() if "stars" in r}
    for p in projects.values():
        p["priority_score"] = score(p)
        p["github_orgs"] = sorted(set(p["github_orgs"]))
        p["repositories"] = sorted(p["repositories"].values(), key=lambda r: r["repo_url"])
        for key in list(p):
            if p[key] is None or p[key] == "":
                del p[key]
    ranked = sorted(projects.values(), key=lambda p: (-p["priority_score"], p["project_id"]))
    stats = {}
    for src in (LL, EVM, L2, EC):
        group = [p for p in ranked if src in p["sources"]]
        urls = {r["repo_url"] for p in group for r in p["repositories"] if src in r["sources"]}
        stats[src] = {"projects": len(group), "unique_repositories": len(urls)}
        if not group:
            raise ValueError(f"no candidates from {src}")
    if len(ranked) < 300 or len(by_repo) < 1000:
        raise ValueError("coverage below 300 projects / 1,000 unique repositories")
    for name, rows in [("merged_candidates", ranked), ("top_100", ranked[:100])]:
        with atomic(STAGE / (name + ".jsonl")) as out:
            for p in rows:
                print(json.dumps(p, ensure_ascii=False, allow_nan=False), file=out)
    report = dict(projects=len(ranked), unique_repositories=len(by_repo), top_100=100,
                  by_source=stats, repositories_with_stars=len(starred),
                  score_formula="4*log10(1+TVL_USD) + 2*log10(1+max_known_repo_stars) + 12*L2BEAT + 12*top30_chain_by_TVL",
                  core_repositories=len({r["repo_url"] for p in ranked for r in p["repositories"] if r["core"]}),
                  inputs={k: {"url": v, "sha256": hashlib.sha256((CACHE/k).read_bytes()).hexdigest()}
                          for k, v in INPUTS.items()})
    with atomic(STAGE / "coverage.json") as out:
        print(json.dumps(report, indent=2), file=out)
    print(json.dumps(stats))


if __name__ == "__main__":
    main()
