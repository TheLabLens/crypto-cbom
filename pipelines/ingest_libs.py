"""Build the library review queue. Requires Python 3.11+, PyYAML and curl."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from time import sleep
from urllib.parse import quote, unquote, urlencode

import jsonschema
import yaml

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "staging/libs"
UA = "Crypto-cbom/0.1 (https://github.com/TheLabLens/crypto-cbom)"
CRATES = "https://crates.io/api/v1/crates"
CATEGORIES = ("cryptography", "cryptography::cryptocurrencies")
DEPS = "https://api.deps.dev/v3/systems/CARGO/packages/"


def fetch(url):
    # curl honors the host's TLS/proxy configuration and Retry-After.
    result = subprocess.run(
        ["curl", "--silent", "--show-error", "--fail", "--location",
         "--retry", "3", "--retry-delay", "1", "--max-time", "40",
         "--user-agent", UA, url], capture_output=True, check=False,
    )
    if result.returncode:
        raise RuntimeError(result.stderr.decode().strip())
    return json.loads(result.stdout)


def purl(eco, name):
    if eco in {"golang", "pypi", "npm"}:
        name = name.lower()
    if eco == "pypi":
        name = re.sub(r"[-_.]+", "-", name)
    if eco == "maven":
        group, artifact = name.split(":")
        name = f"{group}/{artifact}"
    return f"pkg:{eco}/{quote(name, safe='/')}"


def existing_ids():
    found = set()
    for path in sorted((DATA / "libs").glob("*.yaml")):
        for row in yaml.safe_load(path.read_text()):
            eco, name = row["lib_id"][4:].split("/", 1)
            name = unquote(name)
            if eco == "maven":
                name = name.replace("/", ":", 1)
            found.add(purl(eco, name))
    return found


def algo_key(label):
    return re.sub(r"[\s_-]+", "", label.casefold())


def algorithm_index():
    index = defaultdict(set)
    for row in yaml.safe_load((DATA / "algorithms.yaml").read_text()):
        for label in (row["algo_id"], row["name"]):
            index[algo_key(label)].add(row["algo_id"])
    return index


def candidate(eco, name):
    return dict(lib_id=purl(eco, name), name=name, pkg_ecosystem=eco,
                mappings=[], needs_review=True)


def cryptodeps(rows, index):
    sha = fetch("https://api.github.com/repos/csnp/cryptodeps/commits/main")["sha"]
    url = f"https://raw.githubusercontent.com/csnp/cryptodeps/{sha}/data/crypto-database.json"
    db = fetch(url)
    for pkg in db["packages"]:
        eco = {"go": "golang", "maven": "maven", "npm": "npm", "pypi": "pypi"}[pkg["ecosystem"]]
        new = candidate(eco, pkg["package"])
        row = rows.setdefault(new["lib_id"], new)
        evidence = dict(method=pkg["analysis"]["method"], version=pkg["version"])
        row.setdefault("cryptodeps", []).append(evidence)
        for tag in pkg["crypto"] or []:
            label = tag["algorithm"]
            matches = index[algo_key(label)]
            mapping = dict(source_label=label, quantum_risk=tag["quantumRisk"],
                           source_confidence=tag["confidence"], source="cryptodeps",
                           source_method=evidence["method"], source_version=pkg["version"])
            if len(matches) == 1:
                mapping["algo_id"] = next(iter(matches))
            mapping["needs_review"] = len(matches) != 1 or evidence["method"] != "verified"
            if mapping not in row["mappings"]:
                row["mappings"].append(mapping)
        row["needs_review"] = not row["mappings"] or any(m["needs_review"] for m in row["mappings"])
    return dict(url=url, version=db["version"], packages=len(db["packages"]))


def crates(rows):
    counts = {}
    for category in CATEGORIES:
        query = "?" + urlencode(dict(category=category, sort="downloads", per_page=100))
        seen = set()
        while query and len(seen) < 200:
            if not query.startswith("?"):
                raise ValueError("Unexpected crates.io pagination link")
            sleep(1.1)
            page = fetch(CRATES + query)
            before = len(seen)
            for crate in page["crates"]:
                name = crate["name"]
                if name in seen:
                    continue
                seen.add(name)
                new = candidate("cargo", name)
                row = rows.setdefault(new["lib_id"], new)
                row.update(downloads=crate["downloads"], repo_url=crate["repository"],
                           description=crate["description"], version=crate["default_version"])
                row.setdefault("category_ranks", {})[category] = len(seen)
                if len(seen) == 200:
                    break
            if before == len(seen) and page["meta"]["total"] > len(seen):
                raise ValueError(f"Pagination stalled in {category}")
            query = page["meta"]["next_page"]
        if len(seen) < min(200, page["meta"]["total"]):
            raise ValueError(f"Incomplete category {category}")
        counts[category] = len(seen)
    return counts


def enrich(row):
    url = DEPS + quote(row["name"], safe="") + "/versions/" + quote(row["version"], safe="")
    info = row["deps_dev"] = {"version_url": url}
    errors = []
    try:
        metadata = fetch(url)
        for link in metadata["links"]:
            if link["label"] == "SOURCE_REPO":
                info["repo_url"] = link["url"]
                if not row["repo_url"]:
                    row["repo_url"] = link["url"]
                break
    except RuntimeError as exc:
        errors.append(str(exc))
    try:
        graph = fetch(url + ":dependencies")
        nodes = graph["nodes"]
        if graph.get("error"):
            raise RuntimeError(graph["error"])
        if not nodes or nodes[0]["relation"] != "SELF":
            raise ValueError("Missing deps.dev graph root")
        dependencies = []
        for edge in graph["edges"]:
            if edge["fromNode"] == 0:
                key = nodes[edge["toNode"]]["versionKey"]
                dependencies.append(dict(lib_id=purl("cargo", key["name"]),
                                         version=key["version"], requirement=edge["requirement"]))
        info["direct_dependencies"] = sorted(dependencies, key=lambda d: tuple(d.values()))
        for node in nodes:
            errors.extend(node.get("errors", []))
    except RuntimeError as exc:
        errors.append(str(exc))
    if errors:
        info["errors"] = errors


MONTHLY_MIN = 10_000
NPM_SEARCH = "https://registry.npmjs.org/-/v1/search"
NPM_QUERIES = ("sha256", "sha-256", "keywords:sha256", "keywords:sha-256", "hmac-sha256")
SHA256 = re.compile(r"(?<![a-z0-9])sha[-_ ]?256(?![a-z0-9])", re.I)


def npm_evidence(rows, index):
    """Tie popularity and the publisher's algorithm label to the same package."""
    ids = index[algo_key("SHA-256")]
    if len(ids) != 1:
        return
    visited = set()
    for query in NPM_QUERIES:
        page = fetch(NPM_SEARCH + "?" + urlencode(dict(text=query, size=250)))
        for hit in page["objects"]:
            pkg = hit["package"]
            name = pkg["name"]
            monthly = hit["downloads"]["monthly"]
            if name in visited or monthly < MONTHLY_MIN:
                continue
            fields = [("name", name), ("description", pkg.get("description", ""))]
            fields.extend(("keyword", k) for k in pkg.get("keywords", []))
            for field, value in fields:
                match = SHA256.search(value)
                if match:
                    break
            else:
                continue
            visited.add(name)
            new = candidate("npm", name)
            row = rows.setdefault(new["lib_id"], new)
            links = pkg["links"]
            row.update(downloads=monthly, version=pkg["version"], description=pkg.get("description"),
                       repo_url=links.get("repository"), needs_review=True)
            row["npm_registry"] = dict(updated=hit["updated"], downloads_period="monthly")
            row["mappings"].append(dict(algo_id=next(iter(ids)), source="npm_registry",
                                        source_label=match.group(), evidence_field=field,
                                        evidence_text=value, evidence_url=links["npm"],
                                        needs_review=True))


def check_candidates(rows, known, index):
    schema = json.loads((ROOT / "schema/libs.schema.json").read_text())
    pattern = schema["items"]["properties"]["lib_id"]
    ids = set()
    valid_algorithms = set().union(*index.values())
    for row in rows:
        lib_id = row["lib_id"]
        jsonschema.validate(lib_id, pattern)
        eco, path = lib_id[4:].split("/", 1)
        parts = unquote(path).split("/")
        if (lib_id != purl(row["pkg_ecosystem"], row["name"])
                or any(part in {"", ".", ".."} for part in parts)
                or (eco in {"pypi", "cargo"} and len(parts) != 1)
                or (eco == "maven" and len(parts) != 2)
                or (eco == "golang" and len(parts) < 2)
                or (eco == "npm" and len(parts) != (2 if parts[0].startswith("@") else 1))):
            raise ValueError(f"Invalid candidate PURL {lib_id}")
        if lib_id in ids or lib_id in known:
            raise ValueError(f"Duplicate or existing candidate {lib_id}")
        ids.add(lib_id)
        for m in row["mappings"]:
            if "algo_id" in m and m["algo_id"] not in valid_algorithms:
                raise ValueError(f"Unknown algorithm ID on {lib_id}")
    high = sum("npm_registry" in r and r["downloads"] >= MONTHLY_MIN
               and any("algo_id" in m for m in r["mappings"]) for r in rows)
    if len(ids) < 200 or high < 80:
        raise ValueError(f"Coverage below target: {len(ids)} candidates, {high} frequent mapped packages")
    return high


def sort_key(row):
    return row["pkg_ecosystem"], -row.get("downloads", -1), row["lib_id"]


def summary(rows, meta):
    tags = [m for r in rows for m in r["mappings"] if m["source"] == "cryptodeps"]
    enriched = [r["deps_dev"] for r in rows if "deps_dev" in r]
    counts = Counter(r["pkg_ecosystem"] for r in rows)
    upstream = meta["cryptodeps"]
    categories = meta["crates_io"]
    return f"""# 密码学库候选审核

采集时间 {meta['collected_at']}。按无版本 PURL 合并来源，排除正式库中的 {meta['existing_excluded']} 项后，保留 **{len(rows)}** 个候选。

| 生态 | 候选库 |
| --- | ---: |
""" + "".join(f"| {eco} | {count} |\n" for eco, count in sorted(counts.items())) + f"""
## 验收结果

- {len(rows)}/{len(rows)} 个新增 PURL 通过仓库语法、生态路径、唯一性及差集检查（100%）。
- **{meta['high_frequency_mapped']} 个不同的高频 npm 包**同时具备月下载量 ≥ {MONTHLY_MIN:,} 和现有算法 ID 初映射。每包只计一次，搜索排名及累计下载量均不计入此指标。

## 来源与覆盖

- [CryptoDeps {upstream['version']}]({upstream['url']}) 提供 {upstream['packages']} 条包记录。量子风险与置信度均为上游判断。
- [crates.io](https://crates.io/categories/cryptography) 两个分类各自按累计下载量取前 200，分别取得 {categories[CATEGORIES[0]]} 和 {categories[CATEGORIES[1]]} 项。重叠条目保留两个名次，缺少下载量的生态按 PURL 排序。
- [npm 注册表](https://registry.npmjs.org/) 搜索 SHA-256 的名称变体，每个查询取前 250 项。命中记录保存月下载量、版本、字段原文及包链接。包发布者提供的关键词也可触发初映射，需人工核实实际用途。
- [deps.dev v3](https://docs.deps.dev/api/v3/) 查询下载量最高的 {len(enriched)} 个新增 crate 的默认版本。取得 {sum('repo_url' in d for d in enriched)} 个源码链接、{sum(len(d.get('direct_dependencies', [])) for d in enriched)} 条根包直接依赖边。含请求或解析图上游错误的包有 {sum('errors' in d for d in enriched)} 个，详情见各条目的 `deps_dev.errors`。

## 审核口径

CryptoDeps 共 {len(tags)} 条算法标签，其中 {sum('algo_id' in m for m in tags)} 条匹配现有算法 ID，{sum('algo_id' not in m for m in tags)} 条待对齐。匹配仅接受去除空格、短横线和下划线后唯一相等的名称或 ID。推断标签即使匹配也标为待审。仅有分类信息的 crate 留空映射，依赖边不作为算法实现证据。

{sum(r['needs_review'] for r in rows)} 个库带有 `needs_review: true`。审核时核实包身份、具体版本及实现证据，再提取正式库字段。Maven 使用 `pkg:maven/group/artifact`，正式库 schema 当前尚未接纳该生态。

运行 `python pipelines/ingest_libs.py --deps-top {meta['deps_top']}` 可按相同口径刷新暂存结果。
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deps-top", type=int, default=20, help="Enrich the N most downloaded new crates")
    args = parser.parse_args()
    if args.deps_top < 0:
        parser.error("--deps-top must be nonnegative")
    known = existing_ids()
    rows = {}
    index = algorithm_index()
    source = cryptodeps(rows, index)
    categories = crates(rows)
    npm_evidence(rows, index)
    candidates = sorted((r for k, r in rows.items() if k not in known), key=sort_key)
    high = check_candidates(candidates, known, index)
    cargo = [r for r in candidates if r["pkg_ecosystem"] == "cargo"]
    for row in cargo[:args.deps_top]:
        enrich(row)
    meta = dict(collected_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                cryptodeps=source, crates_io=categories, deps_top=args.deps_top,
                npm_search=dict(url=NPM_SEARCH, queries=list(NPM_QUERIES), min_monthly=MONTHLY_MIN),
                high_frequency_mapped=high,
                existing_excluded=len(rows.keys() & known))
    OUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=OUT) as tmp:
        dest = Path(tmp)
        with (dest / "candidate_libs.yaml").open("w", encoding="utf-8") as stream:
            yaml.safe_dump(dict(metadata=meta, candidates=candidates), stream,
                           sort_keys=False, allow_unicode=True)
        (dest / "SUMMARY.md").write_text(summary(candidates, meta), encoding="utf-8")
        for file in dest.iterdir():
            file.replace(OUT / file.name)


if __name__ == "__main__":
    main()
