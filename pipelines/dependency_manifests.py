"""Static manifest parsing. Package IDs omit versions to match the formal library catalog.

Manifests come from untrusted repositories: they are only read with tomllib, json, yaml,
ElementTree, ast and regular expressions, never executed."""
import ast
from collections import Counter, defaultdict
from configparser import RawConfigParser
import hashlib
import json
import posixpath
import re
import tomllib
from urllib.parse import quote, urlsplit
import xml.etree.ElementTree as ET

import yaml

MANIFEST_NAMES = frozenset(
    "Cargo.lock Cargo.toml go.mod go.sum package.json package-lock.json pnpm-lock.yaml yarn.lock .gitmodules "
    "foundry.toml remappings.txt pyproject.toml setup.cfg setup.py uv.lock poetry.lock Pipfile Pipfile.lock "
    "pom.xml build.gradle build.gradle.kts gradle.lockfile libs.versions.toml Podfile.lock CMakeLists.txt".split()
)
# requirements*.txt, *requirements.txt and requirements/*.txt
MANIFEST_PATTERNS = (
    r"(?:^|/)requirements[^/]*\.txt",
    r"(?:^|/)[^/]*requirements\.txt",
    r"(?:^|/)requirements/[^/]+\.txt",
)
REQUIREMENTS = re.compile("(?:" + "|".join(MANIFEST_PATTERNS) + r")\Z")
# Cached manifest trees are filtered by these rules, so their cache key changes with them.
RULES_DIGEST = hashlib.sha256(
    "\n".join(sorted(MANIFEST_NAMES) + sorted(MANIFEST_PATTERNS)).encode()
).hexdigest()[:12]
DEV_NAMES = re.compile(r"dev|devel|develop|test|tests|testing|lint|docs?|typing|ci|bench|benchmark|examples?")


def is_manifest(path):
    return posixpath.basename(path) in MANIFEST_NAMES or bool(REQUIREMENTS.search(path))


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


def dev_name(*names):
    return any(
        DEV_NAMES.fullmatch(part)
        for name in names
        for part in re.split(r"[-_.]", name.lower())
    )


def pypi_id(name):
    """PEP 503 normalised name."""
    return purl("pypi", re.sub(r"[-_.]+", "-", name).lower())


def maven_id(group, artifact):
    return purl("maven", group + "/" + artifact)


def cocoapods_id(name):
    return purl("cocoapods", name)


def _dict(value):
    return value if isinstance(value, dict) else {}


def _list(value):
    return value if isinstance(value, list) else []


def github_ref(url, repo):
    """GitHub package of a VCS URL that may carry @ref, #fragment or ?query parts."""
    if not isinstance(url, str):
        return None
    url = url.strip().split("#", 1)[0].split("?", 1)[0]
    url = re.sub(r"(github\.com[/:][^/@\s]+/[^/@\s]+)@.*", r"\1", url, flags=re.I)
    return github(url, repo)


PEP508 = re.compile(r"\s*([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)\s*(?:\[[^\]]*\])?\s*(.*)", re.S)


def requirement(text, repo):
    """(package id, version specifier) of one PEP 508 requirement, or None."""
    if not isinstance(text, str):
        return None
    m = PEP508.fullmatch(text)
    if not m:
        return None
    name, rest = m[1], m[2].strip()
    if rest.startswith("@"):
        pkg = github_ref(rest[1:].split(";", 1)[0].strip(), repo)
        return (pkg, "") if pkg else None
    spec = re.sub(r"\s+", "", rest.split(";", 1)[0]).strip("()")
    return pypi_id(name), spec


def requirements(body, path, repo, add, read, skip, dev, depth=0, seen=frozenset()):
    seen = seen | {path}
    for line in re.sub(r"\\\r?\n", "", body).splitlines():
        line = re.sub(r"(?:^|\s)#.*", "", line).strip()
        if not line:
            continue
        if not line.startswith("-"):
            line = re.split(r"\s+--?[A-Za-z]", line, maxsplit=1)[0]  # per-requirement options such as --hash
        if line.startswith("-"):
            m = re.fullmatch(r"(?:-r\s*|--requirement(?:\s*=\s*|\s+))(\S+)", line)
            if not m:
                continue  # -c, -e and index options
            target = posixpath.normpath(posixpath.join(posixpath.dirname(path), m[1]))
            if target in seen:
                continue
            if depth >= 5:
                skip("include_depth_exceeded:" + target)
                continue
            text = read(target)
            if text is None:
                skip("include_not_found:" + target)
                continue
            # Included requirements are recorded under the including manifest, with its dev flag.
            requirements(text, target, repo, add, read, skip, dev, depth + 1, seen)
        elif re.match(r"(?:\.{0,2}/|~|file:|[A-Za-z]:[\\/])", line):
            continue  # local paths
        elif re.match(r"(?:git\+|[A-Za-z][\w+.-]*://)", line):
            if pkg := github_ref(line, repo):
                add(pkg, "", "direct", dev)
        elif req := requirement(line, repo):
            add(*req, "direct", dev)


def poetry_requirements(table, dev, repo):
    for name, spec in _dict(table).items():
        if name.lower() == "python":
            continue
        for item in spec if isinstance(spec, list) else [spec]:
            if isinstance(item, str):
                yield pypi_id(name), "" if item == "*" else item, dev
            elif isinstance(item, dict):
                if "git" in item:
                    if pkg := github_ref(item["git"], repo):
                        yield pkg, str(item.get("rev") or item.get("tag") or item.get("ref") or item.get("branch") or ""), dev
                elif not {"path", "url", "file"} & set(item):
                    ver = item.get("version", "")
                    yield pypi_id(name), "" if ver == "*" else str(ver), dev
            break


def pyproject_requirements(doc, repo):
    project = _dict(doc.get("project"))
    for req in _list(project.get("dependencies")):
        if r := requirement(req, repo):
            yield *r, 0
    for extra, reqs in _dict(project.get("optional-dependencies")).items():
        for req in _list(reqs):
            if r := requirement(req, repo):
                yield *r, int(dev_name(extra))
    for reqs in _dict(doc.get("dependency-groups")).values():
        for req in _list(reqs):
            if r := requirement(req, repo):
                yield *r, 1
    tool = _dict(doc.get("tool"))
    poetry = _dict(tool.get("poetry"))
    yield from poetry_requirements(poetry.get("dependencies"), 0, repo)
    for group, info in _dict(poetry.get("group")).items():
        yield from poetry_requirements(_dict(info).get("dependencies"), int(group != "main"), repo)
    yield from poetry_requirements(poetry.get("dev-dependencies"), 1, repo)
    for reqs in _dict(_dict(tool.get("pdm")).get("dev-dependencies")).values():
        for req in _list(reqs):
            if r := requirement(req, repo):
                yield *r, 1


def declared(rows):
    """Declared package -> 0 when any declaration is a production one, else 1."""
    out = {}
    for pkg, _, dev in rows:
        out[pkg] = min(out.get(pkg, 1), dev)
    return out


def reach(start, children):
    seen, stack = set(), list(start)
    while stack:
        node = stack.pop()
        if node not in seen:
            seen.add(node)
            stack.extend(children.get(node, ()))
    return seen


def setup_cfg(body, repo, add, skip):
    cfg = RawConfigParser(strict=False, allow_no_value=True)
    cfg.read_string(body)

    def lines(section, key):
        value = cfg.get(section, key, fallback=None)
        if value is None:
            return []
        if value.strip().startswith(("file:", "attr:")):
            skip(f"dynamic_value:{section}.{key}")
            return []
        return value.splitlines()

    rows = [(line, 0) for line in lines("options", "install_requires")]
    rows += [(line, 1) for line in lines("options", "tests_require")]
    if cfg.has_section("options.extras_require"):
        for extra in cfg.options("options.extras_require"):
            rows += [(line, int(dev_name(extra.split(":", 1)[0]))) for line in lines("options.extras_require", extra)]
    for line, dev in rows:
        if r := requirement(line.strip(), repo):
            add(*r, "direct", dev)


def setup_py(body, repo, add, skip):
    """Literal setup() keywords only; the file is parsed with ast and never executed."""
    tree = ast.parse(body)
    writes = Counter()
    for node in ast.walk(tree):
        if isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
            for target in node.targets if isinstance(node, ast.Assign) else [node.target]:
                for name in ast.walk(target):
                    if isinstance(name, ast.Name):
                        writes[name.id] += 1
        elif (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute)
              and isinstance(node.func.value, ast.Name)):
            if node.func.attr in {"append", "extend", "insert", "update", "remove", "pop", "clear", "setdefault"}:
                writes[node.func.value.id] += 2  # REQUIRES.append(...) makes the value dynamic
    constants = {}
    for node in tree.body:
        if (isinstance(node, (ast.Assign, ast.AnnAssign)) and node.value is not None
                and len(targets := node.targets if isinstance(node, ast.Assign) else [node.target]) == 1
                and isinstance(targets[0], ast.Name) and writes[targets[0].id] == 1):
            constants[targets[0].id] = node.value

    def literal(node):
        if isinstance(node, ast.Name):
            node = constants.get(node.id, node)
        return ast.literal_eval(node)

    rows = []
    for call in ast.walk(tree):
        if not isinstance(call, ast.Call):
            continue
        f = call.func
        if not ((isinstance(f, ast.Name) and f.id == "setup") or (
                isinstance(f, ast.Attribute) and f.attr == "setup"
                and isinstance(f.value, ast.Name) and f.value.id == "setuptools")):
            continue
        for kw in call.keywords:
            if kw.arg is None:
                skip("dynamic_setup_py:**kwargs")
                return
            if kw.arg not in {"install_requires", "extras_require", "tests_require"}:
                continue
            try:
                value = literal(kw.value)
            except (ValueError, TypeError, SyntaxError, MemoryError, RecursionError):
                skip("dynamic_setup_py:" + kw.arg)
                return
            groups = value.items() if kw.arg == "extras_require" and isinstance(value, dict) else [(None, value)]
            if kw.arg == "extras_require" and not isinstance(value, dict):
                skip("dynamic_setup_py:" + kw.arg)
                return
            for extra, reqs in groups:
                reqs = reqs.splitlines() if isinstance(reqs, str) else reqs
                if not isinstance(reqs, (list, tuple)) or not all(isinstance(r, str) for r in reqs):
                    skip("dynamic_setup_py:" + kw.arg)
                    return
                dev = 1 if kw.arg == "tests_require" else int(dev_name(str(extra).split(":", 1)[0])) if extra else 0
                rows += [(r, dev) for r in reqs]
    for line, dev in rows:
        if r := requirement(line.strip(), repo):
            add(*r, "direct", dev)


def uv_lock(doc, add, edge, repo):
    packages = [p for p in _list(doc.get("package")) if isinstance(p, dict) and isinstance(p.get("name"), str)]

    def key(p):
        return p["name"], str(p.get("version", "")), json.dumps(p.get("source"), sort_keys=True)

    def identity(p):
        source = _dict(p.get("source"))
        if "registry" in source:
            return pypi_id(p["name"])
        if "git" in source:
            return github_ref(source["git"], repo)

    bykey = {key(p): p for p in packages}
    byname = defaultdict(list)
    for p in packages:
        byname[pypi_id(p["name"])].append(p)

    def targets(deps):
        out = []
        for dep in deps:
            if not isinstance(dep, dict) or not isinstance(dep.get("name"), str):
                continue
            found = byname.get(pypi_id(dep["name"]), [])
            if "version" in dep:
                found = [p for p in found if str(p.get("version", "")) == str(dep["version"])]
            if "source" in dep:
                found = [p for p in found if p.get("source") == dep["source"]]
            out += [key(p) for p in found]
        return out

    def runtime(p):
        deps = list(_list(p.get("dependencies")))
        for extra in _dict(p.get("optional-dependencies")).values():
            deps += _list(extra)
        return targets(deps)

    children = {key(p): runtime(p) for p in packages}
    roots = {key(p) for p in packages if {"editable", "virtual"} & set(_dict(p.get("source")))}
    prod_direct = {k for r in roots for k in children[r]}
    dev_direct = {k for r in roots for group in _dict(bykey[r].get("dev-dependencies")).values()
                  for k in targets(_list(group))}
    prod = reach(prod_direct, {k: v for k, v in children.items() if k not in roots})
    devs = reach(dev_direct, {k: v for k, v in children.items() if k not in roots})
    for k, p in bykey.items():
        parent = identity(p)
        if not parent and k in roots:
            parent = pypi_id(p["name"]) + "?vcs_url=" + quote("https://github.com/" + repo, safe="")
        for child in children[k] if parent else ():
            if child_id := identity(bykey[child]):
                edge(parent, child_id)
        if k in roots or not (pkg := identity(p)):
            continue
        kind = "direct" if k in prod_direct | dev_direct else "transitive" if roots else "unresolved"
        add(pkg, str(p.get("version", "")), kind, int(k in devs and k not in prod))


def poetry_lock(doc, add, edge, repo, manifest):
    packages = [p for p in _list(doc.get("package")) if isinstance(p, dict) and isinstance(p.get("name"), str)]

    def identity(p):
        source = _dict(p.get("source"))
        if source.get("type") == "git":
            return github_ref(source.get("url"), repo)
        if source.get("type") in {"directory", "file", "url"}:
            return None
        return pypi_id(p["name"])

    ids = {pypi_id(p["name"]): p for p in packages}
    children = {
        name: [pypi_id(d) for d in _dict(p.get("dependencies")) if pypi_id(d) in ids]
        for name, p in ids.items()
    }
    for name, kids in children.items():
        parent = identity(ids[name])
        for kid in kids:
            child = identity(ids[kid])
            if parent and child:
                edge(parent, child)
    prod = devs = set()
    if manifest is not None:
        prod = reach([p for p, d in manifest.items() if not d and p in ids], children)
        devs = reach([p for p, d in manifest.items() if d and p in ids], children)
    for name, p in ids.items():
        if not (pkg := identity(p)):
            continue
        kind = "unresolved" if manifest is None else "direct" if name in manifest else "transitive"
        dev = int(p.get("category") == "dev" or (name in devs and name not in prod))
        add(pkg, str(p.get("version", "")), kind, dev)


def pipfile_requirements(doc, repo):
    for section, dev in (("packages", 0), ("dev-packages", 1)):
        yield from poetry_requirements(_dict(doc.get(section)), dev, repo)


def pipfile_lock(doc, add, repo, manifest):
    for section, dev in (("default", 0), ("develop", 1)):
        for name, info in _dict(doc.get(section)).items():
            info = _dict(info)
            if "git" in info:
                pkg = github_ref(info["git"], repo)
                ver = str(info.get("ref", ""))
            elif {"path", "file"} & set(info):
                continue
            else:
                pkg, ver = pypi_id(name), str(info.get("version", "")).removeprefix("==")
            if pkg:
                kind = "unresolved" if manifest is None else "direct" if pypi_id(name) in manifest else "transitive"
                add(pkg, ver, kind, dev)


def pom(body, add):
    if re.search(r"<!DOCTYPE", body, re.I):
        raise ValueError("doctype_not_supported")
    root = ET.fromstring(body)
    for element in root.iter():
        if isinstance(element.tag, str) and "}" in element.tag:
            element.tag = element.tag.split("}", 1)[1]
    if root.tag != "project":
        return
    props = {c.tag: (c.text or "").strip() for c in root.findall("properties/*") if isinstance(c.tag, str)}
    version = (root.findtext("version") or "").strip()
    if version:
        props.setdefault("project.version", version)

    def value(text):
        return re.sub(r"\$\{([^}]+)\}", lambda m: props.get(m[1], m[0]), (text or "").strip())

    for dep in root.findall("dependencies/dependency"):
        group, artifact = value(dep.findtext("groupId")), value(dep.findtext("artifactId"))
        if group and artifact:
            add(maven_id(group, artifact), value(dep.findtext("version")), "direct",
                int(value(dep.findtext("scope")) == "test"))


STRINGS = r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\''
GRADLE_CONF = (
    r"(?:test|androidTest|debug)(?:Implementation|Api|Compile|CompileOnly|RuntimeOnly|Runtime|Kapt|Ksp|AnnotationProcessor)"
    r"|implementation|api|compile|compileOnly|runtimeOnly|runtime|kapt|ksp|annotationProcessor"
)
GRADLE_DECL = re.compile(
    rf"(?<![\w.])({GRADLE_CONF})\b\s*\(?\s*(?:(['\"])([^'\"\n]*)\2|(group\s*[:=][^)\n]*)|libs\.([\w.]+))"
)
CATALOG = "gradle/libs.versions.toml"


def strip_comments(text, comment, strings=STRINGS):
    return re.sub(
        f"{strings}|{comment}",
        lambda m: m[0] if m[0][0] in "\"'" else " ",
        text,
        flags=re.S,
    )


def catalog_entry(entry, versions):
    if isinstance(entry, str):
        parts = entry.split(":")
        return (*parts[:2], parts[2] if len(parts) > 2 else "") if len(parts) >= 2 else None
    entry = _dict(entry)
    if isinstance(entry.get("module"), str) and ":" in entry["module"]:
        group, artifact = entry["module"].split(":", 1)
    elif isinstance(entry.get("group"), str) and isinstance(entry.get("name"), str):
        group, artifact = entry["group"], entry["name"]
    else:
        return None
    version = entry.get("version", "")
    if isinstance(version, dict):
        version = versions.get(version["ref"], "") if "ref" in version else version
    if isinstance(version, dict):
        version = version.get("strictly") or version.get("require") or version.get("prefer") or ""
    return group, artifact, str(version)


def gradle_decls(body, read, skip, path=""):
    """(group, artifact, version, configuration) declared in a Gradle build file.

    libs.x.y references use the nearest gradle/libs.versions.toml at or above the build
    file's directory: Gradle reads it from the root project, which may be a subdirectory."""
    catalog = []

    def lookup(alias):
        if not catalog:
            directory = posixpath.dirname(path)
            while True:
                where = posixpath.join(directory, CATALOG)
                if (text := read(where)) is not None or not directory:
                    break
                directory = posixpath.dirname(directory)
            if text is None:
                catalog.append((CATALOG, None))
            else:
                doc = tomllib.loads(text)
                versions = _dict(doc.get("versions"))
                catalog.append((where, {
                    re.sub(r"[-_.]", ".", name).lower(): catalog_entry(entry, versions)
                    for name, entry in _dict(doc.get("libraries")).items()
                }))
        where, entries = catalog[0]
        if entries is None:
            skip("include_not_found:" + where)
            return None
        found = entries.get(re.sub(r"[-_.]", ".", alias).lower())
        if not found:
            skip(f"include_not_found:{where}#{alias}")
        return found

    out = []
    for m in GRADLE_DECL.finditer(strip_comments(body, r"/\*.*?\*/|//[^\n]*")):
        conf, string, named, alias = m[1], m[3], m[4], m[5]
        if string is not None:
            parts = string.split("@", 1)[0].split(":")
            if len(parts) >= 2 and all(re.fullmatch(r"[\w.-]+", p) for p in parts[:2]):
                out.append((parts[0], parts[1], parts[2] if len(parts) > 2 else "", conf))
        elif named is not None:
            fields = dict(re.findall(r"\b(group|name|version)\s*[:=]\s*['\"]([^'\"]*)['\"]", named))
            if fields.get("group") and fields.get("name"):
                out.append((fields["group"], fields["name"], fields.get("version", ""), conf))
        elif not alias.startswith(("bundles.", "plugins.", "versions.")):
            if found := lookup(alias.removesuffix(".get")):
                out.append((*found, conf))
    return out


def gradle_dev(conf):
    return conf.startswith(("test", "androidTest", "debug"))


def gradle_lock(body, path, add, read, skip):
    directory = posixpath.dirname(path)
    build = None
    for name in ("build.gradle.kts", "build.gradle"):
        if (build := read(posixpath.join(directory, name))) is not None:
            break
    if build is None:
        skip("include_not_found:" + posixpath.join(directory, "build.gradle"))
        manifest = None
    else:
        manifest = {(g, a) for g, a, _, _ in gradle_decls(build, read, skip, path)}
    for line in body.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        coords, confs = line.split("=", 1)
        parts = coords.split(":")
        if len(parts) < 3 or coords == "empty":
            continue
        confs = [c.strip() for c in confs.split(",") if c.strip()]
        kind = "unresolved" if manifest is None else "direct" if tuple(parts[:2]) in manifest else "transitive"
        add(maven_id(*parts[:2]), parts[2], kind, int(bool(confs) and all(map(gradle_dev, confs))))


def podfile_lock(body, add, edge):
    doc = yaml.load(body, Loader=yaml.CSafeLoader)
    if not isinstance(doc, dict):
        return

    def split(entry):
        m = re.fullmatch(r"\s*([^\s(]+)\s*(?:\((.*)\))?\s*", str(entry))
        return (m[1].split("/", 1)[0], (m[2] or "").strip()) if m else (None, "")

    local = {
        name.split("/", 1)[0]
        for name, source in _dict(doc.get("EXTERNAL SOURCES")).items()
        if isinstance(source, dict) and ":path" in source
    }
    direct = {split(d)[0] for d in _list(doc.get("DEPENDENCIES"))}
    pods, links = {}, set()
    for item in _list(doc.get("PODS")):
        for head, deps in (item.items() if isinstance(item, dict) else [(item, [])]):
            name, version = split(head)
            if not name:
                continue
            pods.setdefault(name, version)
            for dep in _list(deps):
                child = split(dep)[0]
                if child and child != name:
                    links.add((name, child))
    for name, version in pods.items():
        if name not in local:
            add(cocoapods_id(name), version, "direct" if name in direct else "transitive", 0)
    for parent, child in sorted(links):
        if parent not in local and child not in local and child in pods:
            edge(cocoapods_id(parent), cocoapods_id(child))


CMAKE_CALL = re.compile(
    r"(?<![\w])(FetchContent_Declare|ExternalProject_Add|CPMAddPackage|find_package|pkg_check_modules)\s*\(([^()]*)\)",
    re.I,
)
PKG_CONFIG_OPTIONS = {"REQUIRED", "QUIET", "IMPORTED_TARGET", "GLOBAL", "NO_CMAKE_PATH", "NO_CMAKE_ENVIRONMENT_PATH"}


def cmake(body, repo, add, aliases):
    text = strip_comments(body, r"#\[(=*)\[.*?\]\1\]|#[^\n]*", r'"(?:\\.|[^"\\])*"')
    for m in CMAKE_CALL.finditer(text):
        command = m[1].lower()
        tokens = [a if a else b for a, b in re.findall(r'"((?:\\.|[^"\\])*)"|(\S+)', m[2])]
        if not tokens:
            continue
        options = {}
        for k, v in zip(tokens, tokens[1:]):
            if k in {"GIT_REPOSITORY", "GIT_TAG", "URL", "GITHUB_REPOSITORY", "VERSION"}:
                options.setdefault(k, v)
        pkg, version = None, options.get("GIT_TAG") or options.get("VERSION") or ""
        if command == "find_package":
            pkg = aliases.get(tokens[0].lower())
            if len(tokens) > 1 and re.fullmatch(r"\d[\w.]*", tokens[1]):
                version = tokens[1]
            else:
                version = ""
            if pkg:
                add(pkg, version, "direct", 0)
            continue
        if command == "pkg_check_modules":
            for module in tokens[1:]:
                if module not in PKG_CONFIG_OPTIONS:
                    if pkg := aliases.get(re.split(r"[<>=]", module, 1)[0].lower()):
                        add(pkg, "", "direct", 0)
            continue
        if command == "cpmaddpackage" and (short := re.fullmatch(r"gh:([\w.-]+)/([\w.-]+?)(?:\.git)?(?:[@#](.+))?", tokens[0])):
            pkg, version = purl("github", f"{short[1]}/{short[2]}".lower()), short[3] or ""
        elif command == "cpmaddpackage" and "GITHUB_REPOSITORY" in options:
            owner_repo = options["GITHUB_REPOSITORY"]
            if re.fullmatch(r"[\w.-]+/[\w.-]+", owner_repo):
                pkg = purl("github", owner_repo.removesuffix(".git").lower())
        elif "GIT_REPOSITORY" in options:
            if "${" not in options["GIT_REPOSITORY"]:
                pkg = github(options["GIT_REPOSITORY"], repo)
        elif command == "externalproject_add" and "URL" in options:
            url = options["URL"]
            if "${" not in url and re.match(r"https?://github\.com/[^/]+/[^/]+/archive/", url, re.I):
                pkg = github(url, repo)
        if pkg:
            add(pkg, version, "direct", 0)


def parse(name, body, repo, add, edge, workspace, remap, submodule_parent=True, *,
          path="", read=None, aliases=None, skip=None):
    """Feed one manifest's packages to add(pkg, ver, kind, dev) and edge(parent, child).

    path is the manifest's repository path; read(rel) returns another tracked manifest's
    text or None; aliases maps lower-case CMake package names to lib_ids; skip(reason)
    records a part of this file that could not be read."""
    path = path or name
    read = read or (lambda rel: None)
    reasons = []

    def skip(reason, report=skip or (lambda reason: None)):
        if reason not in reasons:
            reasons.append(reason)
            report(reason)

    aliases = aliases or {}
    sibling = posixpath.join(posixpath.dirname(path), "{}")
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
    elif REQUIREMENTS.search(path):
        directory = posixpath.basename(posixpath.dirname(path))
        requirements(body, path, repo, add, read, skip, int(dev_name(name, directory)))
    elif name == "pyproject.toml":
        for pkg, ver, dev in pyproject_requirements(tomllib.loads(body), repo):
            add(pkg, ver, "direct", dev)
    elif name == "setup.cfg":
        setup_cfg(body, repo, add, skip)
    elif name == "setup.py":
        setup_py(body, repo, add, skip)
    elif name == "uv.lock":
        uv_lock(tomllib.loads(body), add, edge, repo)
    elif name == "poetry.lock":
        text = read(sibling.format("pyproject.toml"))
        if text is None:
            skip("include_not_found:" + sibling.format("pyproject.toml"))
        manifest = None if text is None else declared(pyproject_requirements(tomllib.loads(text), repo))
        poetry_lock(tomllib.loads(body), add, edge, repo, manifest)
    elif name == "Pipfile":
        for pkg, ver, dev in pipfile_requirements(tomllib.loads(body), repo):
            add(pkg, ver, "direct", dev)
    elif name == "Pipfile.lock":
        text = read(sibling.format("Pipfile"))
        if text is None:
            skip("include_not_found:" + sibling.format("Pipfile"))
        manifest = None if text is None else declared(pipfile_requirements(tomllib.loads(text), repo))
        pipfile_lock(json.loads(body), add, repo, manifest)
    elif name == "pom.xml":
        pom(body, add)
    elif name in {"build.gradle", "build.gradle.kts"}:
        for group, artifact, ver, conf in gradle_decls(body, read, skip, path):
            add(maven_id(group, artifact), ver, "direct", int(gradle_dev(conf)))
    elif name == "gradle.lockfile":
        gradle_lock(body, path, add, read, skip)
    elif name == "Podfile.lock":
        podfile_lock(body, add, edge)
    elif name == "CMakeLists.txt":
        cmake(body, repo, add, aliases)
