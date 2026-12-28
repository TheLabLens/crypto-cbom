"""Validate catalogue documents and compile them into the relational schema."""
import json
import re
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

import yaml
from cbom.scope import classify, is_vendored
from cbom.score import check_config, config_codes
from jsonschema import Draft202012Validator, FormatChecker
from yaml.nodes import MappingNode, SequenceNode

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SCHEMA = ROOT / "schema"
# Repository purpose derived from the historical scan role when YAML has no explicit `purpose`.
PURPOSE_BY_ROLE = {"node": "node_client", "execution_client": "node_client", "consensus_client": "node_client",
                   "contracts": "contracts", "sdk": "sdk", "wallet": "wallet", "prover": "proof_system",
                   "crypto_core": "crypto_library", "other": "other"}
CONTRACT_LANGS = {"Solidity", "Vyper", "Move", "Cairo"}


def derive_purpose(row):
    if "purpose" in row:
        return row["purpose"]
    if row["role"] == "bridge":
        return "contracts" if row.get("primary_lang") in CONTRACT_LANGS else "service"
    return PURPOSE_BY_ROLE[row["role"]]


def fail(link, parts, field, message):
    """Raise `path:line: field: message` for a value saved earlier with its file and marks.

    Unlike the `require` closure in compile_catalogue it reads nothing from an enclosing scope."""
    marks = link["marks"]
    line = marks.get(parts + (field,), marks.get(parts, marks[()]))
    where = "".join(f"[{p}]" if isinstance(p, int) else (f".{p}" if i else p) for i, p in enumerate(parts))
    raise ValueError(f"{link['path']}:{line}: {where + '.' if where else ''}{field}: {message}")


def unverified_repos(data_dir):
    """Frozen allow-list of repositories without a GitHub verification record; it may only shrink."""
    path = data_dir / "reviewed" / "unverified_repos.txt"
    if not path.exists():
        return set()
    return {line.strip() for line in path.read_text().splitlines() if line.strip() and not line.startswith("#")}


def location_map(node, path, marks, parts=(), parents=frozenset()):
    if node in parents:
        raise ValueError(f"{path}:{node.start_mark.line + 1}: recursive YAML alias")
    marks[parts] = node.start_mark.line + 1
    if isinstance(node, MappingNode):
        pairs = []
        seen = set()
        for key, value in node.value:
            if key.tag != "tag:yaml.org,2002:str" or key.value in seen:
                raise ValueError(f"{path}:{key.start_mark.line + 1}: invalid or duplicate key {key.value!r}")
            seen.add(key.value)
            pairs.append((key.value, value))
    elif isinstance(node, SequenceNode):
        pairs = enumerate(node.value)
    else:
        return
    for key, child in pairs:
        location_map(child, path, marks, parts + (key,), parents | {node})


def read_yaml(path):
    marks = {(): 1}
    loader = yaml.SafeLoader(path.read_text(encoding="utf-8"))
    try:
        node = loader.get_single_node()
        if node is None:
            return None, marks
        location_map(node, path, marks)
        return loader.construct_document(node), marks
    except yaml.MarkedYAMLError as exc:
        raise ValueError(f"{path}:{exc.problem_mark.line + 1}: {exc.problem}") from exc
    finally:
        loader.dispose()


def check(checker, data, marks, path):
    error = next(checker.iter_errors(data), None)
    if error:
        parts = tuple(error.absolute_path)
        if error.validator == "additionalProperties":
            extra = next(k for k in error.instance if k not in error.schema["properties"])
            parts += (extra,)
        line = marks.get(parts, marks[()])
        raise ValueError(f"{path}:{line}: {'.'.join(map(str, parts)) or '$'}: {error.message}")


def insert(db, table, row, path, marks, parts):
    cols = ", ".join(row)
    params = ", ".join("?" for _ in row)
    try:
        db.execute(f"INSERT INTO {table} ({cols}) VALUES ({params})", tuple(row.values()))
    except sqlite3.IntegrityError as exc:
        field = str(exc).split(": ")[-1].split(", ")[0].split(".")[-1]
        raise ValueError(f"{path}:{marks.get(parts + (field,), marks[parts])}: {table}: {exc}") from exc


def load_repo_relations(db, scans):
    evidence = {}
    path = scans / "repository_evidence.jsonl"
    if path.is_file():
        for line_no, line in enumerate(path.read_text().splitlines(), 1):
            row = json.loads(line)
            rid = row["repo_id"]
            repo = db.execute("SELECT project_id,repo_url FROM repositories WHERE repo_id=?", (rid,)).fetchone()
            names = {row["requested_repo"].lower(), row.get("full_name", "").lower()}
            if (not repo or repo[0] != row["project_id"] or rid in evidence
                    or repo[1].lower().removeprefix("https://github.com/").rstrip("/") not in names
                    or row["evidence_url"] != "https://api.github.com/repos/" + row["requested_repo"]):
                raise ValueError(f"{path}:{line_no}: inconsistent evidence for {rid}")
            evidence[rid] = row

    path = scans / "repo_relations.jsonl"
    if not path.is_file():
        return evidence
    for line_no, line in enumerate(path.read_text().splitlines(), 1):
        row = json.loads(line)
        src, dst = row["source_repo_id"], row["target_repo_id"]
        target = db.execute("SELECT repo_url FROM repositories WHERE repo_id=?", (dst,)).fetchone()
        external = dst.startswith("https://github.com/")
        if not target and not external:
            raise ValueError(f"{path}:{line_no}: unknown target {dst}")
        if row["relation_type"] == "fork_of":
            obs = evidence.get(src, {})
            parent = (obs.get("parent") or "").lower()
            target_name = (evidence.get(dst, {}).get("full_name") or
                           (target[0] if target else dst).removeprefix("https://github.com/")).lower()
            if (obs.get("status") != 200 or not obs.get("fork") or not parent
                    or parent != target_name or obs["evidence_url"] != row["evidence_url"]):
                raise ValueError(f"{path}:{line_no}: missing GitHub parent evidence for {src}")
        insert(db, "repo_relations", row, path, {(): line_no}, ())
    return evidence


def load_scoring(db, data_dir, checks):
    """The checked scoring configuration (None without data/kb/scoring.yaml), with the checked explanation
    templates under "explain". Needs the algorithms table for the semantic checks. With scoring.yaml present,
    glossary.yaml and explain.yaml are required."""
    scoring = data_dir / "kb" / "scoring.yaml"
    if not scoring.exists():
        return None
    for name in ("glossary.yaml", "explain.yaml"):
        if not (data_dir / "kb" / name).exists():
            raise ValueError(f"{data_dir / 'kb' / name}: missing (kb/scoring.yaml needs it to explain the scores)")
    config, scoring_marks = read_yaml(scoring)
    check(checks["scoring"], config, scoring_marks, scoring)
    def config_error(key_path, message):
        found = next(key_path[:n] for n in range(len(key_path), -1, -1) if key_path[:n] in scoring_marks)
        return ValueError(f"{scoring}:{scoring_marks[found]}: {'.'.join(map(str, key_path))}: {message}")
    problems = check_config(config, db)
    if problems:
        raise config_error(*problems[0])
    path = data_dir / "kb" / "glossary.yaml"
    glossary, marks = read_yaml(path)
    check(checks["glossary"], glossary, marks, path)
    terms = {row["id"] for row in glossary}
    seen = set()
    for i, row in enumerate(glossary):
        line = marks[(i,)]
        if row["id"] in seen:
            raise ValueError(f"{path}:{line}: [{i}].id: duplicate term {row['id']!r}")
        seen.add(row["id"])
        for other in row.get("see_also", []):
            if other not in terms:
                raise ValueError(f"{path}:{line}: [{i}].see_also: unknown term {other!r}")
        for algo in row.get("algo_ids", []):
            if not db.execute("SELECT 1 FROM algorithms WHERE algo_id = ?", (algo,)).fetchone():
                raise ValueError(f"{path}:{line}: [{i}].algo_ids: unknown algo_id {algo!r}")
    path = data_dir / "kb" / "explain.yaml"
    templates, marks = read_yaml(path)
    check(checks["explain"], templates, marks, path)
    for parts, line in sorted(marks.items(), key=lambda kv: kv[1]):
        value = templates
        for key in parts:
            value = value[key]
        if isinstance(value, str):
            for term in re.findall(r"\[\[term:([^|\]]+)\|", value):
                if term not in terms:
                    raise ValueError(f"{path}:{line}: {'.'.join(map(str, parts))}: unknown glossary term {term!r}")
    for key_path, code in config_codes(config).items():
        if code not in templates["codes"]:
            raise config_error(key_path, f"kb/explain.yaml has no template for code {code!r}")
    return dict(config, explain=templates)


POST_URL = re.compile(r"^https://vitalik\.eth\.limo/general/(\d{4})/(\d{2})/(\d{2})/[A-Za-z0-9_.-]+\.html$")


def check_ethereum_kb(db, path, checker):
    """Referential checks of data/kb/ethereum.yaml (v6 design-2 §4.2); needs projects, libraries and algorithms."""
    from cbom.site import TAXONOMY

    kb, marks = read_yaml(path)
    check(checker, kb, marks, path)
    link = dict(path=path, marks=marks)

    def known(table, column, value):
        return db.execute(f"SELECT 1 FROM {table} WHERE {column} = ?", (value,)).fetchone() is not None

    for i, prefix in enumerate(kb["stack_libs"]):
        if not db.execute("SELECT 1 FROM crypto_libs WHERE substr(lib_id, 1, length(?)) = ?", (prefix, prefix)).fetchone():
            fail(link, ("stack_libs",), i, f"unknown library prefix {prefix!r}")
    groups = set()
    for i, g in enumerate(kb["groups"]):
        parts = ("groups", i)
        if g["id"] in groups:
            fail(link, parts, "id", f"duplicate group {g['id']!r}")
        groups.add(g["id"])
        for cat in g["rule"].get("categories", []):
            if cat not in TAXONOMY["categories"]:
                fail(link, parts + ("rule",), "categories", f"unknown category {cat!r}")
        for key in ("include", "exclude"):
            for j, row in enumerate(g.get(key, [])):
                if not known("projects", "project_id", row["id"]):
                    fail(link, parts + (key, j), "id", f"unknown project {row['id']!r}")
                if key == "include" and not (row.get("why") and str(row.get("evidence_url", "")).startswith("https://")):
                    fail(link, parts + (key, j), "why", "include needs why and evidence_url")
                if key == "exclude" and not row.get("why"):
                    fail(link, parts + (key, j), "why", "exclude needs why")
    posts, cited = {}, set()
    for i, p in enumerate(kb["posts"]):
        parts = ("posts", i)
        if p["id"] in posts:
            fail(link, parts, "id", f"duplicate post {p['id']!r}")
        posts[p["id"]] = i
        m = POST_URL.match(p["url"])
        if not m:
            fail(link, parts, "url", "not a vitalik.eth.limo post URL")
        if "-".join(m.groups()) != p["date"]:
            fail(link, parts, "url", f"url date differs from date {p['date']}")
        if p["date"] < "2022-01-01":
            fail(link, parts, "date", "post before 2022")

    def post_ref(parts, field, value):
        if value not in posts:
            fail(link, parts, field, f"unknown post {value!r}")
        cited.add(value)

    concerns = set()
    for i, c in enumerate(kb["concerns"]):
        parts = ("concerns", i)
        if c["id"] in concerns:
            fail(link, parts, "id", f"duplicate concern {c['id']!r}")
        concerns.add(c["id"])
        if not c["quotes"]:
            fail(link, parts, "quotes", "empty quote list")
        for j, q in enumerate(c["quotes"]):
            post_ref(parts + ("quotes", j), "post", q["post"])
        for algo in c.get("algos", []):
            if not known("algorithms", "algo_id", algo):
                fail(link, parts, "algos", f"unknown algorithm {algo!r}")
        for lib in c.get("libs", []):
            if not known("crypto_libs", "lib_id", lib):
                fail(link, parts, "libs", f"unknown library {lib!r}")
        for tag in c.get("tags", []):
            if tag not in TAXONOMY["tags"]:
                fail(link, parts, "tags", f"unknown tag {tag!r}")
        for g in c["groups"]:
            if g not in groups:
                fail(link, parts, "groups", f"unknown group {g!r}")
        for j, n in enumerate(c.get("named", [])):
            if not known("projects", "project_id", n["project"]):
                fail(link, parts + ("named", j), "project", f"unknown project {n['project']!r}")
            post_ref(parts + ("named", j), "post", n["post"])
        need = dict(primitives=bool(c.get("algos") or c.get("libs")), named=bool(c.get("named")),
                    tags=bool(c.get("tags")), group=bool(c["groups"]))[c["match"]]
        if not need:
            field = dict(primitives="algos", named="named", tags="tags", group="groups")[c["match"]]
            fail(link, parts, "match", f"match {c['match']} needs {field}")
    questions = set()
    for i, q in enumerate(kb["open_questions"]):
        parts = ("open_questions", i)
        if q["id"] in questions:
            fail(link, parts, "id", f"duplicate open question {q['id']!r}")
        questions.add(q["id"])
        post_ref(parts, "post", q["post"])
    for pid, i in posts.items():
        if pid not in cited:
            fail(link, ("posts", i), "id", f"uncited post {pid!r}")
    return kb


CEX_ROLES = ("api_auth", "threshold", "reserves", "chain_signing", "other")


def check_cex_kb(db, path, checker, eth_kb):
    """Referential checks of data/kb/cex.yaml (v6 design-4 §5); needs projects, repositories, claims, libraries
    and the posts of data/kb/ethereum.yaml (eth_kb, None when that file is absent)."""
    from cbom.site import TAXONOMY

    kb, marks = read_yaml(path)
    check(checker, kb, marks, path)
    link = dict(path=path, marks=marks)

    def known(table, column, value):
        return db.execute(f"SELECT 1 FROM {table} WHERE {column} = ?", (value,)).fetchone() is not None

    for cat in kb["scope"]["categories"]:
        if cat not in TAXONOMY["categories"]:
            fail(link, ("scope",), "categories", f"unknown category {cat!r}")
    cats = kb["scope"]["categories"]
    members = {p for (p,) in db.execute(
        f"SELECT project_id FROM projects WHERE category IN ({','.join('?' * len(cats))})", cats)}
    for i, row in enumerate(kb["include"]):
        if not known("projects", "project_id", row["id"]):
            fail(link, ("include", i), "id", f"unknown project {row['id']!r}")
        members.add(row["id"])
    claims = dict(db.execute(
        f"SELECT claim_id, project_id FROM project_algo_claims WHERE project_id IN ({','.join('?' * len(members))})",
        sorted(members))) if members else {}
    for claim, value in kb["claim_roles"].items():
        if claim not in claims:
            fail(link, ("claim_roles",), claim, f"claim {claim!r} is not a claim of a section member")
        if isinstance(value, dict) and "protocol" in value and value["role"] != "threshold":
            fail(link, ("claim_roles", claim), "protocol", "protocol is only allowed for role threshold")
    for claim in sorted(set(claims) - set(kb["claim_roles"])):
        fail(link, (), "claim_roles", f"claim {claim!r} of {claims[claim]!r} has no role")
    for lib, repo in kb["lib_repos"].items():
        if not known("crypto_libs", "lib_id", lib):
            fail(link, ("lib_repos",), lib, f"unknown library {lib!r}")
        if not known("repositories", "repo_id", repo):
            fail(link, ("lib_repos",), lib, f"unknown repository {repo!r}")
    for i, b in enumerate(kb["blind_spots"]):
        owner = db.execute("SELECT project_id FROM repositories WHERE repo_id = ?", (b["repo"],)).fetchone()
        if not owner:
            fail(link, ("blind_spots", i), "repo", f"unknown repository {b['repo']!r}")
        if owner[0] not in members:
            fail(link, ("blind_spots", i), "repo", f"repository {b['repo']!r} is not a member's")
    posts = {p["id"] for p in (eth_kb or {}).get("posts", [])}
    seen = set()
    for i, q in enumerate(kb["quotes"]):
        if q["id"] in seen:
            fail(link, ("quotes", i), "id", f"duplicate quote {q['id']!r}")
        seen.add(q["id"])
        if q["post"] not in posts:
            fail(link, ("quotes", i), "post", f"unknown post {q['post']!r}")
    return kb


FUND_KINDS = ("research", "migration", "engineering")
FUND_EVENT = re.compile(r"^(quantum|(cause|setup|nonce|legacy|math):[a-z0-9_.-]*)$")


def page_ids():
    """Page ids of the explorer router (web/src/routes.ts PAGE_IDS)."""
    text = (ROOT / "web" / "src" / "routes.ts").read_text(encoding="utf-8")
    return set(re.findall(r"'([a-z-]+)'", text.split("] as const")[0]))


def check_funders_kb(db, path, checker, eth_kb, cex_kb, config):
    """Referential checks of data/kb/funders.yaml (v6 design-5 §5); needs the algorithms, the concerns, open
    questions and quotes of data/kb/ethereum.yaml (eth_kb) and data/kb/cex.yaml (cex_kb), and the checked scoring
    configuration (config) for the fragility causes. Matching events to stored score rows happens at export."""
    from cbom.articles import normalise
    kb, marks = read_yaml(path)
    check(checker, kb, marks, path)
    link = dict(path=path, marks=marks)
    eth_kb, cex_kb = eth_kb or {}, cex_kb or {}
    verified = {(q["post"], normalise(q["text"])) for c in eth_kb.get("concerns", []) for q in c["quotes"]}
    verified |= {(q["post"], normalise(q["text"])) for q in eth_kb.get("open_questions", [])}
    verified |= {(q["post"], normalise(q["text"])) for q in cex_kb.get("quotes", [])}
    concerns = {c["id"] for c in eth_kb.get("concerns", [])}
    questions = {q["id"] for q in eth_kb.get("open_questions", [])}
    causes = set((config or {}).get("fragility_causes", {}))
    pages = page_ids()
    seen = set()
    for i, d in enumerate(kb["directions"]):
        parts = ("directions", i)
        if d["id"] in seen:
            fail(link, parts, "id", f"duplicate direction {d['id']!r}")
        seen.add(d["id"])
        if d["kind"] not in FUND_KINDS:
            fail(link, parts, "kind", f"kind must be one of {', '.join(FUND_KINDS)}, not {d['kind']!r}")
        if not d["algos"]:
            fail(link, parts, "algos", "empty primitive list")
        for algo in d["algos"]:
            if not db.execute("SELECT 1 FROM algorithms WHERE algo_id = ?", (algo,)).fetchone():
                fail(link, parts, "algos", f"unknown algorithm {algo!r}")
        for j, event in enumerate(d["events"]):
            if not FUND_EVENT.match(event):
                fail(link, parts + ("events",), j, f"event {event!r} is not quantum or a cause:/setup:/nonce:/legacy:/math: id")
            if event.startswith("cause:") and event != "cause:" and event[6:] not in causes:
                fail(link, parts + ("events",), j, f"unknown fragility cause {event[6:]!r}")
        for j, q in enumerate(d.get("quotes", [])):
            if (q["post"], normalise(q["text"])) not in verified:
                fail(link, parts + ("quotes", j), "text",
                     f"quote of post {q['post']!r} is not in ethereum.yaml or cex.yaml")
        for j, ln in enumerate(d.get("links", [])):
            if ln["page"] not in pages:
                fail(link, parts + ("links", j), "page", f"unknown page {ln['page']!r}")
            concern = ln.get("query", {}).get("concern")
            if concern is not None and concern not in concerns:
                fail(link, parts + ("links", j), "query", f"unknown concern {concern!r}")
        if not d.get("quotes") and not d.get("links"):
            fail(link, parts, "id", f"direction {d['id']!r} needs a quote or a link")
    for i, q in enumerate(kb["open_questions"]):
        if q not in questions:
            fail(link, ("open_questions",), i, f"unknown open question {q!r}")
    return kb


def check_articles(root, checker):
    """data/articles/<slug>/: metadata against the schema, slug equal to the directory, zh.md and en.md present
    and without a leading `# ` title line (the title comes from article.yaml). Facts are checked by pytest after export."""
    if not root.is_dir():
        return
    for path in sorted(root.glob("*/article.yaml")):
        meta, marks = read_yaml(path)
        check(checker, meta, marks, path)
        if meta["slug"] != path.parent.name:
            raise ValueError(f"{path}:{marks.get(('slug',), 1)}: slug: must match the directory name")
        for lang in ("zh", "en"):
            md = path.parent / f"{lang}.md"
            if not md.is_file():
                raise ValueError(f"{path}:1: missing {md.name}")
            for number, line in enumerate(md.read_text(encoding="utf-8").splitlines(), 1):
                if line.startswith("# "):
                    raise ValueError(f"{md}:{number}: the title comes from article.yaml; use ## headings")


def compile_catalogue(db, data_dir=DATA):
    """Validate every catalogue file into `db` and return the checked scoring configuration (or None)."""
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript((SCHEMA / "schema.sql").read_text())
    checks = {}
    for kind in ("algorithms", "libs", "project", "scan", "bench", "kb_paths", "code_finding", "onchain_finding", "reach_finding",
                 "native_packages", "code_scan", "scoring", "explain", "glossary", "security_lead", "ethereum", "article",
                 "cex", "funders"):
        schema = json.loads((SCHEMA / f"{kind}.schema.json").read_text())
        Draft202012Validator.check_schema(schema)
        checks[kind] = Draft202012Validator(schema, format_checker=FormatChecker())

    def require(condition, field, message):
        if not condition:
            raise ValueError(f"{path}:{marks.get(parts + (field,), marks[parts])}: {field}: {message}")

    def reference(table, column, field, row):
        value = row[field]
        found = db.execute(f"SELECT 1 FROM {table} WHERE {column} = ?", (value,)).fetchone()
        require(found, field, f"unknown {table}.{column} {value!r}")

    path = data_dir / "algorithms.yaml"
    algorithms, marks = read_yaml(path)
    check(checks["algorithms"], algorithms, marks, path)
    for i, row in enumerate(algorithms):
        tags = row["risk_tags"]
        if isinstance(tags, str):
            tags = tags.split(",")
        row["risk_tags"] = ",".join(dict.fromkeys(tag.strip() for tag in tags if tag.strip()))
        insert(db, "algorithms", row, path, marks, (i,))
    config = load_scoring(db, data_dir, checks)

    for path in sorted((data_dir / "libs").glob("*.yaml")):
        libs, marks = read_yaml(path)
        check(checks["libs"], libs, marks, path)
        if path.stem not in checks["libs"].schema["items"]["properties"]["pkg_ecosystem"]["enum"]:
            raise ValueError(f"{path}:1: unknown ecosystem filename")
        for i, lib in enumerate(libs):
            parts = (i,)
            require(lib["pkg_ecosystem"] == path.stem, "pkg_ecosystem", "must match filename")
            mappings = lib.pop("mappings")
            if len({row["algo_id"] for row in mappings}) > 1:
                require(lib.get("is_multi_algo") == 1, "is_multi_algo", "required for libraries mapped to multiple algorithms")
            insert(db, "crypto_libs", lib, path, marks, parts)
            for j, row in enumerate(mappings):
                parts = (i, "mappings", j)
                reference("algorithms", "algo_id", "algo_id", row)
                insert(db, "lib_algorithm_map", dict(row, lib_id=lib["lib_id"]), path, marks, parts)

    path = data_dir / "kb" / "native_packages.yaml"
    if path.exists():
        aliases, marks = read_yaml(path)
        check(checks["native_packages"], aliases, marks, path)
        names = set()
        for i, row in enumerate(aliases):
            parts = (i,)
            require(row["name"].lower() not in names, "name", "duplicate name (case-insensitive)")
            names.add(row["name"].lower())
            found = db.execute("SELECT 1 FROM crypto_libs WHERE lib_id = ?", (row["lib_id"],)).fetchone()
            require(found, "lib_id", "unknown library")

    pending_links, repo_sources = [], {}
    for path in sorted((data_dir / "projects").glob("*.yaml")):
        project, marks = read_yaml(path)
        check(checks["project"], project, marks, path)
        parts = ()
        pid = project["project_id"]
        require(pid == path.stem, "project_id", "must match filename")
        repos, claims = project.pop("repositories"), project.pop("claims")
        onchain = project.pop("onchain", [])
        # Links may point at projects whose files sort later, so they are checked once all are loaded.
        pending_links.append(dict(path=path, marks=marks, project_id=pid, tags=project.pop("tags", []),
                                  affiliations=project.pop("affiliations", [])))
        insert(db, "projects", project, path, marks, parts)
        for i, row in enumerate(onchain):
            require(row["target_id"].split("/")[0] == pid, "onchain", "target_id must start with the project id")
            insert(db, "onchain_targets", dict(row, project_id=pid), path, marks, ("onchain", i))
        repo_ids = {r["repo_id"] for r in repos}
        for i, row in enumerate(repos):
            insert(db, "repositories", dict(row, project_id=pid, purpose=derive_purpose(row)), path, marks,
                   ("repositories", i))
            repo_sources[row["repo_id"]] = (dict(path=path, marks=marks), ("repositories", i), row.get("is_active"))
        for i, row in enumerate(claims):
            parts = ("claims", i)
            require("repo_id" not in row or row["repo_id"] in repo_ids, "repo_id", "outside this project")
            reference("algorithms", "algo_id", "algo_id", row)
            insert(db, "project_algo_claims", dict(row, project_id=pid), path, marks, parts)

    for link in pending_links:
        pid, seen = link["project_id"], set()
        for i, tag in enumerate(link["tags"]):
            insert(db, "project_tags", dict(project_id=pid, tag=tag), link["path"], link["marks"], ("tags", i))
        for i, row in enumerate(link["affiliations"]):
            parts, target = ("affiliations", i), row["project_id"]
            if target == pid:
                fail(link, parts, "project_id", "must not point at the project itself")
            if not db.execute("SELECT 1 FROM projects WHERE project_id = ?", (target,)).fetchone():
                fail(link, parts, "project_id", f"unknown project {target!r}")
            if (target, row["relation"]) in seen:
                fail(link, parts, "relation", f"duplicate {row['relation']} link to {target!r}")
            seen.add((target, row["relation"]))
            insert(db, "project_affiliations", dict(project_id=pid, related_project_id=target, relation=row["relation"],
                                                    source_url=row["source_url"]), link["path"], link["marks"], parts)

    # Public security leads: data/leads/security/<project>-<n>.yaml, a list with one entry per affected item.
    for path in sorted((data_dir / "leads" / "security").glob("*.yaml")):
        leads, marks = read_yaml(path)
        check(checks["security_lead"], leads, marks, path)
        for i, row in enumerate(leads):
            parts = (i,)
            require(path.stem.startswith(row["project_id"] + "-"), "project_id", "file name must start with the project id")
            reference("projects", "project_id", "project_id", row)
            if row["affected_kind"] == "algorithm":
                reference("algorithms", "algo_id", "affected_id", row)
            elif row["affected_kind"] == "repository":
                found = db.execute("SELECT 1 FROM repositories WHERE repo_id = ? AND project_id = ?",
                                   (row["affected_id"], row["project_id"])).fetchone()
                require(found, "affected_id", f"no repository {row['affected_id']!r} in project {row['project_id']!r}")
            insert(db, "security_leads", dict(row, reference_urls=json.dumps(row["reference_urls"])), path, marks, parts)

    for path in sorted((data_dir / "bench").glob("*.yaml")):
        bench, marks = read_yaml(path)
        check(checks["bench"], bench, marks, path)
        parts = ()
        pid = bench["project_id"]
        require(pid == path.stem, "project_id", "must match filename")
        reference("projects", "project_id", "project_id", bench)
        for i, row in enumerate(bench["labels"]):
            parts = ("labels", i)
            reference("algorithms", "algo_id", "algo_id", row)
            for j, other in enumerate(row.get("also_matches", [])):
                found = db.execute("SELECT 1 FROM algorithms WHERE algo_id = ?", (other,)).fetchone()
                require(found and other != row["algo_id"], "also_matches", f"unknown or self algo_id {other!r}")
            require(not row["present"] or (row["evidence"] and row["usage"]), "evidence",
                    "evidence and usage are required when present is true")
            insert(db, "bench_labels", dict(
                project_id=pid, algo_id=row["algo_id"], present=int(row["present"]), status=row["status"],
                usage=json.dumps(row["usage"]), surface=json.dumps(row.get("surface", [])),
                also_matches=json.dumps(row.get("also_matches", [])),
                evidence=json.dumps(row["evidence"], ensure_ascii=False), notes=row.get("notes"),
            ), path, marks, parts)
    evidence = load_repo_relations(db, data_dir / "scans")
    allowed = unverified_repos(data_dir)
    for rid, (link, parts, active) in repo_sources.items():
        row = evidence.get(rid)
        if row is None and rid not in allowed:
            fail(link, parts, "repo_id", "no verification record in data/scans/repository_evidence.jsonl")
        if row is not None and row["status"] != 200 and active != 0:
            fail(link, parts, "repo_id", f"verification record has HTTP status {row['status']}; "
                                         "mark the entry is_active: 0")
    for path in sorted((data_dir / "scans").glob("*.jsonl")):
        if path.name in {"repo_relations.jsonl", "repository_evidence.jsonl", "dep_chain_edges.jsonl",
                         "code_findings.jsonl", "onchain_findings.jsonl", "reach_findings.jsonl", "code_scans.jsonl"}:
            continue
        with path.open(encoding="utf-8") as lines:
            for number, line in enumerate(lines, 1):
                parts, marks = (), {(): number}
                try:
                    row = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"{path}:{number}: {exc.msg}") from exc
                check(checks["scan"], row, marks, path)
                reference("repositories", "repo_id", "repo_id", row)
                reference("crypto_libs", "lib_id", "package_purl", row)
                row["scope"] = classify(row.get("manifest_path"), bool(row.get("is_dev_dep")))
                row["is_vendored"] = int(is_vendored(row.get("manifest_path"), row.get("dep_type", "")))
                insert(db, "repo_lib_deps", row, path, marks, parts)
    path = data_dir / "kb" / "paths.yaml"
    if path.exists():
        rules, marks = read_yaml(path)
        check(checks["kb_paths"], rules, marks, path)
        seen = set()
        for i, rule in enumerate(rules):
            parts = (i,)
            require(rule["id"] not in seen, "id", "duplicate rule id")
            seen.add(rule["id"])
            try:
                re.compile(rule["path"])
            except re.error as exc:
                require(False, "path", f"invalid regex: {exc}")
            for algo in rule["algo_ids"]:
                found = db.execute("SELECT 1 FROM algorithms WHERE algo_id = ?", (algo,)).fetchone()
                require(found, "algo_ids", f"unknown algo_id {algo!r}")
    path = data_dir / "scans" / "onchain_findings.jsonl"
    if path.exists():
        with path.open(encoding="utf-8") as lines:
            for number, line in enumerate(lines, 1):
                parts, marks = (), {(): number}
                row = json.loads(line)
                check(checks["onchain_finding"], row, marks, path)
                reference("onchain_targets", "target_id", "target_id", row)
                reference("algorithms", "algo_id", "algo_id", row)
                insert(db, "onchain_findings", row, path, marks, parts)
    path = data_dir / "scans" / "code_findings.jsonl"
    if path.exists():
        with path.open(encoding="utf-8") as lines:
            for number, line in enumerate(lines, 1):
                parts, marks = (), {(): number}
                row = json.loads(line)
                check(checks["code_finding"], row, marks, path)
                reference("repositories", "repo_id", "repo_id", row)
                reference("algorithms", "algo_id", "algo_id", row)
                insert(db, "code_findings", row, path, marks, parts)
    path = data_dir / "scans" / "code_scans.jsonl"
    if path.exists():
        with path.open(encoding="utf-8") as lines:
            for number, line in enumerate(lines, 1):
                parts, marks = (), {(): number}
                try:
                    row = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"{path}:{number}: {exc.msg}") from exc
                check(checks["code_scan"], row, marks, path)
                reference("repositories", "repo_id", "repo_id", row)
                insert(db, "code_scan_coverage", row, path, marks, parts)
    path = data_dir / "scans" / "reach_findings.jsonl"
    if path.exists():
        with path.open(encoding="utf-8") as lines:
            for number, line in enumerate(lines, 1):
                parts, marks = (), {(): number}
                row = json.loads(line)
                check(checks["reach_finding"], row, marks, path)
                reference("code_findings", "finding_id", "code_finding_id", row)
                insert(db, "reach_findings", row, path, marks, parts)
    scope = data_dir / "scans/scope.json"
    scanned_paths = {}
    if scope.exists():
        for rid, info in json.loads(scope.read_text()).items():
            scanned_paths[rid] = set(info["manifests"]) - set(info.get("errors",{}))
            if info.get("status") == "complete" and (not scanned_paths[rid] or info.get("errors") or not info["sha"]):
                raise ValueError(f"{scope}: inconsistent complete status for {rid}")
            try:
                db.execute("""INSERT INTO scan_snapshots
                    (repo_id,commit_sha,manifest_count,tree_truncated,scan_status,reason,parsed_manifest_count,
                     skipped_manifest_count)
                    VALUES (?,?,?,?,?,?,?,?)""",
                    (rid,info["sha"],len(info["manifests"]),int(info["truncated"]),info.get("status","complete"),
                     info.get("reason"),info.get("parsed_manifest_count",len(info["manifests"])),
                     len(info.get("skipped", {}))))
                db.executemany("INSERT INTO scan_candidates VALUES (?, ?)",
                               ((rid, pkg) for pkg in info["candidates"]))
            except sqlite3.IntegrityError as exc:
                raise ValueError(f"{scope}: {rid}: {exc}") from exc
        inconsistent = db.execute("""
            SELECT d.dep_id FROM repo_lib_deps d JOIN scan_snapshots s USING(repo_id)
            LEFT JOIN scan_candidates c ON c.repo_id=d.repo_id AND c.package_purl=d.package_purl
            WHERE d.scanned_commit_sha=s.commit_sha AND c.repo_id IS NULL LIMIT 1
        """).fetchone()
        if inconsistent:
            raise ValueError(f"{scope}: missing candidate for dependency {inconsistent[0]}")
    edges = data_dir / "scans/dep_chain_edges.jsonl"
    if edges.exists():
        with edges.open() as stream:
            for number, line in enumerate(stream,1):
                edge = json.loads(line)
                if edge["manifest_path"] not in scanned_paths.get(edge["repo_id"], set()):
                    raise ValueError(f"{edges}:{number}: unknown or unread manifest")
                insert(db, "dep_chain_edges", edge, edges, {():number}, ())
        invalid = db.execute("""
            SELECT e.repo_id,e.child_purl FROM dep_chain_edges e
            LEFT JOIN scan_snapshots s ON s.repo_id=e.repo_id AND s.commit_sha=e.scanned_commit_sha
            LEFT JOIN scan_candidates c ON c.repo_id=e.repo_id AND c.package_purl=e.child_purl
            WHERE s.repo_id IS NULL OR c.repo_id IS NULL LIMIT 1
        """).fetchone()
        if invalid:
            raise ValueError(f"{edges}: edge lacks matching pinned evidence: {invalid}")
    path = data_dir / "kb" / "ethereum.yaml"
    eth_kb = check_ethereum_kb(db, path, checks["ethereum"]) if path.exists() else None
    path = data_dir / "kb" / "cex.yaml"
    cex_kb = check_cex_kb(db, path, checks["cex"], eth_kb) if path.exists() else None
    path = data_dir / "kb" / "funders.yaml"
    if path.exists():
        check_funders_kb(db, path, checks["funders"], eth_kb, cex_kb, config)
    check_articles(data_dir / "articles", checks["article"])
    db.commit()
    return config


def main():
    with closing(sqlite3.connect(":memory:")) as db:
        compile_catalogue(db)
    print("validate: OK")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
