"""Inventory pinned manifests for every registered repository. Requires authenticated gh.
Cache immutable inventories by commit. Read one shallowest manifest per supported format.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import re
import subprocess
import tomllib
from urllib.parse import quote

import requests
import yaml

from discover_unmapped_libs import classifier
from ingest_ecosystems import atomic
from validate import DATA

CACHE = DATA / "staging/dependencies"
FORMATS = ("go.mod", "Cargo.lock", "package.json", "package-lock.json", "yarn.lock",
           "pnpm-lock.yaml", ".gitmodules")


def packages(name, body):
    if name == "Cargo.lock":
        for p in tomllib.loads(body)["package"]:
            if p.get("source") == "registry+https://github.com/rust-lang/crates.io-index":
                yield "cargo", p["name"], p["version"], "unresolved"
    elif name == "go.mod":
        replacements = set()
        entries = []
        block = ""
        for line in body.splitlines():
            code, _, comment = line.partition("//")
            words = code.split()
            if not words:
                continue
            if words[-1] == "(":
                block = words[0]
            elif words == [")"]:
                block = ""
            else:
                kind = block or words.pop(0)
                if kind == "replace" and words:
                    replacements.add(words[0])
                if kind == "require" and len(words) == 2:
                    entries.append((*words, "transitive" if "indirect" in comment else "direct"))
        for pkg, ver, kind in entries:
            if pkg not in replacements:
                yield "golang", pkg, ver, kind
    elif name == "package.json":
        for pkg, ver in json.loads(body).get("dependencies", {}).items():
            if isinstance(ver, str) and re.fullmatch(r"[v~^<>=*0-9][0-9a-zA-Z.*~^<>= |+-]*", ver):
                yield "npm", pkg, ver, "direct"
    elif name == "package-lock.json":
        lock = json.loads(body)
        for path, p in lock.get("packages", {}).items():
            if "node_modules/" in path and p.get("resolved", "").startswith("https://registry.npmjs.org/"):
                yield "npm", p.get("name", path.rsplit("node_modules/", 1)[1]), p["version"], "unresolved"
        def legacy(deps):
            for pkg, info in deps.items():
                if info.get("resolved", "").startswith("https://registry.npmjs.org/"):
                    yield "npm", pkg, info["version"], "unresolved"
                yield from legacy(info.get("dependencies", {}))
        if "packages" not in lock:
            yield from legacy(lock.get("dependencies", {}))
    elif name == "pnpm-lock.yaml":
        for key in (key for doc in yaml.load_all(body, Loader=yaml.CSafeLoader) if doc
                    for key in doc.get("packages", {})):
            m = re.match(r"^/?(@[^/]+/[^/@]+|[^/@]+)[@/](\d[^(_]*)", key)
            if m:
                yield "npm", *m.groups(), "unresolved"
    elif name == "yarn.lock":
        for entry in re.split(r"\n(?=[^\s#])", body):
            m = re.match(r'["\']?(@[^/]+/[^@]+|[^@\s:]+)@', entry)
            v = re.search(r'\n  version:? ["\']?([\w.+-]+)', entry)
            if m and v and not re.search(r'@(?:file:|workspace:|git|https?:|npm:[^0-9~^*<>=])',entry.splitlines()[0]):
                yield "npm", m[1], v[1], "unresolved"
    elif name == ".gitmodules":
        for repo in re.findall(r"(?im)^\s*url\s*=\s*https://github.com/([^\s]+)", body):
            yield "github", repo.removesuffix(".git").lower(), "", "submodule"


def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", path], timeout=90))


def list_blobs(slug, revision):
    tree = gh(f"repos/{slug}/git/trees/{revision}?recursive=1")
    if not tree.get("truncated"):
        return {r["path"]: r["sha"] for r in tree["tree"] if r["type"] == "blob"}
    # GitHub caps recursive results. Split at subtree boundaries without losing paths.
    root = gh(f"repos/{slug}/git/trees/{revision}")
    if root.get("truncated"):
        raise ValueError(f"truncated non-recursive tree: {slug}@{revision}")
    blobs = {}
    for entry in root["tree"]:
        if entry["type"] == "tree":
            blobs.update({f"{entry['path']}/{path}": sha
                          for path, sha in list_blobs(slug, entry["sha"]).items()})
        elif entry["type"] == "blob":
            blobs[entry["path"]] = entry["sha"]
    return blobs


def inventory(repo):
    slug = repo["repo_url"].split("github.com/")[1]
    sha = gh(f"repos/{slug}/commits/HEAD")["sha"]
    path = CACHE / slug / (sha + ".json")
    if path.exists():
        cached = json.loads(path.read_text())
        if not cached["truncated"]:
            return cached
    blobs = list_blobs(slug, sha)
    paths = [p for p in blobs if not set(p.split("/")[:-1]) & {"vendor", "node_modules", "fixtures", "testdata"}]
    records = []
    manifests = []
    for name in FORMATS:
        choices = [p for p in paths if p.split("/")[-1] == name]
        if not choices:
            continue
        manifest = min(choices, key=lambda p: (p.count("/"), p))
        url = f"https://raw.githubusercontent.com/{slug}/{sha}/{quote(manifest)}"
        try:
            response = requests.get(url, timeout=(12, 60))
            response.raise_for_status()
            body = response.content
        except requests.RequestException:
            blob = blobs[manifest]
            body = subprocess.check_output(["gh", "api", "-H", "Accept: application/vnd.github.raw+json",
                                            f"repos/{slug}/git/blobs/{blob}"], timeout=90)
        manifests.append(manifest)
        for eco, pkg, ver, kind in sorted(set(packages(name, body.decode("utf-8-sig")))):
            records.append([f"pkg:{eco}/{quote(pkg, safe='/._~-+')}", ver, kind, manifest])
    result = dict(sha=sha, manifests=manifests, truncated=False, records=records)
    with atomic(path) as out:
        json.dump(result, out, separators=(",", ":"))
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--all", action="store_true", required=True)
    cli.add_argument("--cached", action="store_true", help="reuse revisions from last successful scan")
    args = cli.parse_args()
    repos = [r for p in sorted((DATA / "projects").glob("*.yaml"))
             for r in yaml.safe_load(p.read_text())["repositories"]]
    index_path = CACHE / "index.json"
    prior = json.loads(index_path.read_text()) if args.cached else {}
    known = {l["lib_id"] for p in (DATA / "libs").glob("*.yaml") for l in yaml.safe_load(p.read_text())}
    def scan(repo):
        rid = repo["repo_id"]
        slug = repo["repo_url"].split("github.com/")[1]
        if args.cached:
            return json.loads((CACHE / slug / (prior[rid] + ".json")).read_text())
        return inventory(repo)
    is_candidate = classifier()
    scope = {}
    with ThreadPoolExecutor(10) as pool:
        futures = [(repo, pool.submit(scan, repo)) for repo in repos]
        index, observations, errors = {}, [], []
        for repo, future in futures:
            rid = repo["repo_id"]
            try:
                result = future.result()
            except Exception as exc:
                errors.append(f"{rid}: {exc}")
                continue
            index[rid] = result["sha"]
            scope[rid] = {k: result[k] for k in ("sha", "manifests", "truncated")}
            scope[rid]["candidates"] = sorted({pkg for pkg, *_ in result["records"] if is_candidate(pkg)})
            for pkg, ver, kind, path in result["records"]:
                if pkg not in known:
                    continue
                obs = dict(repo_id=rid, package_purl=pkg, dep_type=kind, manifest_path=path,
                           scanned_commit_sha=result["sha"])
                if ver:
                    obs["version"] = ver
                obs["dep_id"] = hashlib.sha256(json.dumps(obs, sort_keys=True).encode()).hexdigest()
                observations.append(obs)
    if errors:
        raise SystemExit("\n".join(errors))
    with atomic(index_path) as out:
        json.dump(index, out, indent=2)
    with atomic(DATA / "scans/manifests.jsonl") as out:
        for obs in observations:
            print(json.dumps(obs), file=out)
    with atomic(DATA / "scans/scope.json") as out:
        json.dump(scope, out, indent=2)
    print(f"Scanned {len(index)} repositories, {len(observations)} observations")


if __name__ == "__main__":
    main()
