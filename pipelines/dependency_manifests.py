"""Static manifest parsing. Package IDs omit versions to match the formal library catalog."""
from collections import defaultdict
from configparser import RawConfigParser
import json
import posixpath
import re
import tomllib
from urllib.parse import quote, urlsplit

import yaml


def purl(eco, name):
    return "pkg:" + eco + "/" + quote(name, safe="/._~+-")


def github(value, repo):
    if not isinstance(value, str):
        return None
    url = value.strip().removeprefix("git+")
    if url.startswith(("../", "./")):
        url = "https://github.com/" + posixpath.normpath(posixpath.join(repo, url))
    url = re.sub(r"^git@github\.com:", "https://github.com/", url, flags=re.I)
    u = urlsplit(url)
    if u.hostname and u.hostname.lower() == "github.com":
        parts = u.path.strip("/").split("/")
        if len(parts) >= 2 and all(re.fullmatch(r"[\w.-]+", v) for v in parts[:2]):
            return purl("github", "/".join(parts[:2]).removesuffix(".git").lower())


def modules(body, repo):
    cfg = RawConfigParser(strict=False, allow_no_value=True)
    cfg.read_string(body)
    return {
        cfg.get(s, "path"): github(cfg.get(s, "url", fallback=""), repo)
        for s in cfg.sections()
        if cfg.has_option(s, "path")
    }


def npm_id(name, spec=None):
    if not isinstance(name, str):
        return None
    if isinstance(spec, str):
        if spec.startswith("npm:"):
            name = re.sub(r"@[^@/]*$", "", spec[4:])
        elif re.match(
            r"^(file:|link:|workspace:|git|https?:|github:|patch:|portal:|/|\.\.?/)",
            spec,
        ):
            return None
    if re.fullmatch(r"(?:@[\w.~+-]+/)?[\w.~+-]+", name):
        return purl("npm", name)


def npm_sections(obj):
    for key in (
        "dependencies",
        "optionalDependencies",
        "peerDependencies",
        "devDependencies",
    ):
        for n, v in (obj.get(key) or {}).items():
            yield n, v, int(key == "devDependencies")


def npm_lock(lock, add, edge, repo):
    locations = lock.get("packages")
    if locations is None:
        locations = {}

        def unpack(deps, base):
            for name, info in deps.items():
                path = posixpath.join(base, "node_modules", name)
                locations[path] = {**info, "dependencies": info.get("requires", {})}
                unpack(info.get("dependencies", {}), path)

        unpack(lock.get("dependencies", {}), "")

    def identity(path, entry):
        if entry.get("link"):
            return None
        resolved = entry.get("resolved", "") or ""
        if (
            resolved.startswith(("git", "file:", "link:", "github:"))
            or "codeload.github.com/" in resolved
        ):
            return None
        return npm_id(entry.get("name") or path.rsplit("node_modules/", 1)[-1])

    identities = {
        path: identity(path, e)
        for path, e in locations.items()
        if "node_modules/" in path
    }

    def resolve(parent, name):
        base = parent
        while True:
            if posixpath.basename(base) != "node_modules":
                target = posixpath.join(base, "node_modules", name)
                if target in locations:
                    return target
            if not base:
                return None
            previous, base = base, posixpath.dirname(base)
            if previous == base:
                return None

    workspace_parents = {}
    for path, info in locations.items():
        target = info.get("resolved")
        if (
            info.get("link")
            and target in locations
            and target
            and "node_modules/" not in target
        ):
            declared = (
                locations[target].get("name") or path.rsplit("node_modules/", 1)[-1]
            )
            pkg = npm_id(declared)
            if pkg:
                workspace_parents[target] = (
                    pkg + "?vcs_url=" + quote("https://github.com/" + repo, safe="")
                )
    direct = {
        resolve(base, name)
        for base in ["", *workspace_parents]
        for name, _, _ in npm_sections(locations.get(base, {}))
    }
    for path, child in identities.items():
        if child:
            info = locations[path]
            kind = (
                "direct"
                if path in direct
                else "transitive"
                if "" in locations
                else "unresolved"
            )
            add(child, info.get("version", ""), kind, int(bool(info.get("dev"))))
    for path, parent in (identities | workspace_parents).items():
        if not parent:
            continue
        for name, spec, dev in npm_sections(locations[path]):
            target = resolve(path, name)
            child = identities.get(target)
            if child and not dev:
                edge(parent, child)


def cargo_lock(doc, add, edge, repo):
    packages = doc.get("package", [])
    if doc.get("root"):
        packages = [*packages, doc["root"]]
    byname = defaultdict(list)

    def identity(p):
        if p.get("source") in {
            "registry+https://github.com/rust-lang/crates.io-index",
            "sparse+https://index.crates.io/",
        }:
            return purl("cargo", p["name"])
        return None

    for p in packages:
        byname[p["name"]].append(p)
    direct, transitive = set(), set()
    targets = defaultdict(list)
    referenced = set()
    for parent in packages:
        for dep in parent.get("dependencies", []):
            fields = dep.split(" ", 2)
            choices = [
                p
                for p in byname[fields[0]]
                if (len(fields) < 2 or p["version"] == fields[1])
                and (len(fields) < 3 or p.get("source") == fields[2].strip("()"))
            ]
            if len(choices) != 1:
                continue
            child = choices[0]
            referenced.add((child["name"], child["version"], child.get("source")))
            child_id = identity(child)
            if child_id:
                key = (child_id, child["version"])
                if "source" not in parent:
                    direct.add(key)
                else:
                    transitive.add(key)
                targets[
                    (parent["name"], parent["version"], parent.get("source"))
                ].append(child_id)
    for p in packages:
        key = (p["name"], p["version"], p.get("source"))
        parent_id = identity(p)
        origin = p.get("source", "")
        if not parent_id and origin.startswith("git+"):
            source_url = origin[4:].split("#", 1)[0].split("?", 1)[0]
            parent_id = (
                purl("cargo", p["name"]) + "?vcs_url=" + quote(source_url, safe="")
            )
        if not parent_id and not origin and key in referenced:
            parent_id = (
                purl("cargo", p["name"])
                + "?vcs_url="
                + quote("https://github.com/" + repo, safe="")
            )
        if parent_id:
            for child_id in targets[key]:
                edge(parent_id, child_id)
    for p in packages:
        pkg = identity(p)
        if pkg:
            key = (pkg, p["version"])
            add(
                *key,
                "direct"
                if key in direct
                else "transitive"
                if key in transitive
                else "unresolved",
            )


def cargo_toml(doc, workspace, add, repo):
    tables = [doc, *doc.get("target", {}).values()]
    for table in tables:
        for key in (
            "dependencies",
            "dev-dependencies",
            "build-dependencies",
            "dev_dependencies",
            "build_dependencies",
        ):
            for alias, spec in table.get(key, {}).items():
                info = spec if isinstance(spec, dict) else {"version": spec}
                if info.get("workspace"):
                    inherited = workspace.get(alias)
                    if inherited is None:
                        continue
                    info = (
                        inherited
                        if isinstance(inherited, dict)
                        else {"version": inherited}
                    )
                if "git" in info:
                    pkg = github(info["git"], repo)
                elif "path" in info or info.get("registry", "crates-io") != "crates-io":
                    continue
                else:
                    pkg = purl("cargo", info.get("package", alias))
                if pkg:
                    add(
                        pkg,
                        info.get("version") or info.get("rev", ""),
                        "direct",
                        int(key.startswith("dev")),
                    )


def go_mod(body, add):
    block = ""
    replacements = {}
    requirements = []
    for line in body.splitlines():
        code, _, comment = line.partition("//")
        words = [w.strip('"') for w in code.split()]
        if not words:
            continue
        if words == [")"]:
            block = ""
            continue
        if words[-1] == "(":
            block = words[0]
            continue
        kind = block or words.pop(0)
        if kind == "require" and len(words) == 2:
            requirements.append(
                (*words, "transitive" if "indirect" in comment else "direct")
            )
        elif kind == "replace" and "=>" in words:
            n = words.index("=>")
            replacements[tuple(words[:n])] = words[n + 1 :]
    for name, ver, kind in requirements:
        target = replacements.get((name, ver), replacements.get((name,)))
        if target is not None:
            if len(target) != 2:
                continue
            name, ver = target
        add(purl("golang", name), ver, kind)


def pnpm(body, add, edge):
    for doc in yaml.load_all(body, Loader=yaml.CSafeLoader):
        if not isinstance(doc, dict):
            continue
        registry_packages = {}
        for key, meta in (doc.get("packages") or {}).items():
            m = re.fullmatch(
                r"/?(@[^/]+/[^/@]+|[^/@]+)[@/](\d[\w.+-]*)(?:[(_].*)?", str(key)
            )
            if m and (pkg := npm_id(m[1])):
                registry_packages[str(key)] = pkg
                add(pkg, m[2], "unresolved", int((meta or {}).get("dev") is True))
        # v9 stores dependency links in snapshots, with peer contexts in parentheses.
        for locator, snapshot in (doc.get("snapshots") or {}).items():
            parent = registry_packages.get(str(locator).split("(", 1)[0])
            if not parent:
                continue
            for section in ("dependencies", "optionalDependencies"):
                for name, ref in (snapshot or {}).get(section, {}).items():
                    version = str(ref).split("(", 1)[0]
                    child = registry_packages.get(f"{name}@{version}") or registry_packages.get(version)
                    if child:
                        edge(parent, child)
        for imp in (doc.get("importers") or {".": doc}).values():
            for name, v, dev in npm_sections(imp):
                ver = v.get("version", "") if isinstance(v, dict) else v
                if isinstance(ver, str) and (pkg := npm_id(name, ver)):
                    add(pkg, ver, "direct", dev)


def yarn(body, add):
    for entry in re.split(r"\n(?=[^\s#])", body):
        version = re.search(r'(?m)^  version:?\s+["\']?([^\s"\']+)', entry)
        if not version:
            continue
        header = entry.splitlines()[0]
        for selector in header.rstrip(":").split(","):
            m = re.match(r"""["']?(@[^/]+/[^@]+|[^@\s:]+)@(.+)""", selector.strip())
            if m:
                spec = m[2].strip("\"'")
                # Berry uses npm:version for registry locators, npm:pkg@version for aliases.
                if spec.startswith("npm:") and not re.search(r"[^@]@", spec[4:]):
                    spec = spec[4:]
                if pkg := npm_id(m[1], spec):
                    add(pkg, version[1], "unresolved")


def parse(name, body, repo, add, edge, workspace, remap, submodule_parent=True):
    if name == "Cargo.lock":
        cargo_lock(tomllib.loads(body), add, edge, repo)
    elif name == "Cargo.toml":
        cargo_toml(tomllib.loads(body), workspace, add, repo)
    elif name == "go.mod":
        go_mod(body, add)
    elif name == "go.sum":
        for line in body.splitlines():
            parts = line.split()
            if len(parts) == 3 and parts[2].startswith("h1:"):
                add(
                    purl("golang", parts[0]),
                    parts[1].removesuffix("/go.mod"),
                    "unresolved",
                )
    elif name == "package.json":
        doc = json.loads(body)
        if isinstance(doc, dict):
            for n, v, dev in npm_sections(doc):
                if isinstance(v, str) and (pkg := npm_id(n, v)):
                    add(pkg, v, "direct", dev)
    elif name == "package-lock.json":
        npm_lock(json.loads(body), add, edge, repo)
    elif name == "pnpm-lock.yaml":
        pnpm(body, add, edge)
    elif name == "yarn.lock":
        yarn(body, add)
    elif name == ".gitmodules":
        for pkg in modules(body, repo).values():
            if pkg:
                add(pkg, "", "submodule")
                if submodule_parent:
                    edge(purl("github", repo.lower()), pkg)
    elif name == "remappings.txt":
        for line in body.splitlines():
            remap(line)
    elif name == "foundry.toml":
        doc = tomllib.loads(body)
        for config in [doc, *doc.get("profile", {}).values()]:
            for line in config.get("remappings", []):
                remap(line)
        for n, v in doc.get("dependencies", {}).items():
            pkg = github(v.get("git", ""), repo) if isinstance(v, dict) else None
            add(
                pkg or purl("generic", n),
                v.get("version", "") if isinstance(v, dict) else str(v),
                "direct",
            )
