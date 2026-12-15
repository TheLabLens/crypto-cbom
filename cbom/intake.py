"""`cbom intake`: check and apply leads submitted through the intake Issue forms.

    cbom intake check --body-file F [--kind K | --labels JSON] [--offline] [--dry-run] [--report out.md] [--json]
    cbom intake apply --body-file F --issue N [--kind K | --labels JSON] [--offline] [--dry-run] [--json]

Both commands run the whole pipeline: parse the body with the form definitions in
.github/ISSUE_TEMPLATE/intake-<kind>.yml, check every field, verify repositories with the GitHub API
(skipped with --offline), convert the lead into catalogue edits inside a temporary symlink copy of
data/ (only edited files are real copies), and compile that copy with
pipelines/validate.compile_catalogue. `check` never changes the working tree; `apply` then writes
the same edits into data/ (or --data-dir). Every file write goes through safe_write(), which only
accepts the allow-listed catalogue paths.

Exit codes: 0 valid; 1 field errors, undetermined lead type, or the draft does not convert or
compile; 2 environment (not a crypto-cbom checkout, GitHub API unavailable, bad arguments);
3 a write outside the allow-list.
"""
import contextlib
import difflib
import json
import os
import re
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

import yaml

from cbom import intake_forms as forms
from cbom import yamledit
from cbom.paths import PipelineUnavailable, find_root, load_pipeline

MARKER = "<!-- cbom-intake-report -->"
ECHO_LIMIT = 120
MAX_LINKS = 10
LOADER = getattr(yaml, "CSafeLoader", yaml.SafeLoader)

ID = re.compile(r"[a-z0-9][a-z0-9-]{1,63}")
REPO_URL = re.compile(r"https://github\.com/([A-Za-z0-9-]+/[A-Za-z0-9._-]+?)/?")
PERMALINK = re.compile(r"https://github\.com/([A-Za-z0-9-]+/[A-Za-z0-9._-]+)/blob/([0-9a-f]{40})/([^\s#?\\]+)"
                       r"#L([1-9][0-9]*)(?:-L([1-9][0-9]*))?")
ISO_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
CONTROL = re.compile(r"[\x00-\x1f\x7f]")
NOT_IN_URL = re.compile(r"[\s\\<>\"{}|^`]")
MAPPING_TARGETS = ("lib_mapping", "repo_purpose", "project_category", "claim")
ACTIONS = ("add", "set", "remove")
AUTOMATIC = {("lib_mapping", "add"), ("repo_purpose", "set"), ("project_category", "set")}

# The converter may only write these paths, relative to the data directory.
ALLOWED = tuple(re.compile(p) for p in (
    r"projects/[a-z0-9][a-z0-9._-]*\.yaml",
    r"libs/[a-z0-9]+\.yaml",
    r"leads/security/[a-z0-9][a-z0-9._-]*\.yaml",
    r"reviewed/intake_corrections\.tsv",
    r"scans/repository_evidence\.jsonl",
    r"scans/repo_relations\.jsonl",
))
CORRECTIONS = "reviewed/intake_corrections.tsv"
CORRECTIONS_HEADER = "issue\ttarget_type\ttarget_id\taction\tvalue\tevidence\n"

MESSAGES = {
    "required": ("必填", "required"),
    "body_too_large": ("Issue 正文超过 20,000 字节", "the Issue body is larger than 20,000 bytes"),
    "kind_ambiguous": ("无法判断线索类型：需要恰好一个 `intake:<类型>` 标签，或正文恰好对应一个表单的必填字段",
                       "cannot tell the lead type: exactly one `intake:<kind>` label, or the headings of exactly one "
                       "form, is needed"),
    "invalid": ("格式不正确，应为 `{expected}`", "invalid, expected `{expected}`"),
    "too_long": ("超过 {limit} 个字符", "longer than {limit} characters"),
    "too_many": ("最多 {limit} 项", "at most {limit} entries"),
    "not_https": ("必须是 https 链接", "must be an https URL"),
    "control_chars": ("不能包含控制字符", "must not contain control characters"),
    "unchecked": ("需要勾选", "must be checked"),
    "unknown_project": ("没有这个项目", "no such project"),
    "unknown_repo": ("这个仓库没有登记在该项目下", "the repository is not registered under this project"),
    "unknown_algo": ("data/algorithms.yaml 中没有算法 {value}", "data/algorithms.yaml has no algorithm {value}"),
    "unknown_target": ("要纠错的对象不存在", "the target does not exist"),
    "not_allowed": ("取值不在允许的范围内：`{expected}`", "not one of `{expected}`"),
    "duplicate": ("重复：{value}", "duplicate: {value}"),
    "registered": ("这个仓库已经登记在该项目下", "the repository is already registered under this project"),
    "exists": ("已经存在：{value}", "already exists: {value}"),
    "new_project_only": ("只用于新项目；已有项目的类型请用映射纠错表单修改", "only for new projects; change an existing "
                         "project with the mapping correction form"),
    "self_link": ("不能关联项目自己", "must not point at the project itself"),
    "mismatch": ("与 {what} 不一致", "does not match {what}"),
    "future_date": ("不能晚于今天（UTC）", "must not be later than today (UTC)"),
    "not_found": ("GitHub API 对这个仓库返回 HTTP {status}", "the GitHub API returned HTTP {status} for this repository"),
    "renamed": ("仓库已改名为 {value}，请改用新地址", "the repository was renamed to {value}; submit the new URL"),
    "archived": ("仓库已归档，表单不收录已归档的仓库，请联系维护者", "the repository is archived; the form does not register "
                 "archived repositories, ask a maintainer"),
    "fork_reason_required": ("{value} 是 fork，需要填写 Fork 收录理由", "{value} is a fork; give the fork reason"),
    "not_a_fork": ("列出的仓库都不是 fork，不需要填写", "none of the listed repositories is a fork"),
    "already_mapped": ("这个库已经映射到 {value}", "the library is already mapped to {value}"),
    "unchanged": ("新值与现有值相同", "the value is already set"),
    "unsupported": ("{what} 不支持这个操作", "{what} does not support this action"),
    "required_new_lib": ("这个库还没有收录，PURL 类型又不是生态名，请选择库所属生态",
                         "the library is not catalogued and the PURL type is not an ecosystem; choose the ecosystem"),
    "conversion_failed": ("无法生成草稿：{detail}", "the draft could not be generated: {detail}"),
    "compile_failed": ("草稿没有通过 compile_catalogue：{detail}", "the draft does not pass compile_catalogue: {detail}"),
    "path_not_allowed": ("草稿要写入白名单以外的路径 {detail}", "the draft writes outside the allow-list: {detail}"),
}


class EnvironmentProblem(Exception):
    """Exit code 2: the check could not run here (no checkout, GitHub API unavailable, bad arguments)."""


class PathNotAllowed(Exception):
    """Exit code 3: a write outside the allow-list."""


def echo(value, limit=ECHO_LIMIT):
    """A submitted value made safe to show in a comment: one line, at most `limit` characters, no
    backticks (they would end the code span), every @ broken by a zero-width space so nobody is
    mentioned, and wrapped in inline code so nothing renders as a link or formatting."""
    if isinstance(value, (list, tuple)):
        value = "; ".join(map(str, value))
    text = CONTROL.sub(" ", str(value))
    if not text.strip():
        return "(empty)"
    if len(text) > limit:
        text = text[:limit] + "…"
    return "`" + text.replace("`", "ˋ").replace("@", "@\u200b") + "`"


class Problems(list):
    def add(self, field, code, **detail):
        zh, en = MESSAGES[code]
        self.append(dict(field=field, code=code, message_zh=zh.format(**detail), message_en=en.format(**detail)))

    def touches(self, field_id):
        return any(p["field"] == field_id or p["field"].startswith((field_id + "[", field_id + "."))
                   for p in self)


def slug_of(url):
    return urlsplit(url).path.strip("/").removesuffix(".git").lower()


def https_url(value):
    parts = urlsplit(value)
    return parts.scheme == "https" and bool(parts.netloc) and not NOT_IN_URL.search(value)


def nonempty_lines(value):
    return [line.strip() for line in value.split("\n") if line.strip()]


def check_path(data_root, rel):
    """(resolved root, target, posix relative path) if rel is an allow-listed catalogue path."""
    root = Path(data_root).resolve()
    target = Path(os.path.normpath(root / rel))
    try:
        relative = target.relative_to(root).as_posix()
    except ValueError:
        raise PathNotAllowed(str(rel)) from None
    if not any(p.fullmatch(relative) for p in ALLOWED):
        raise PathNotAllowed(relative)
    return root, target, relative


def _inside(path, root):
    return path == root or root in path.parents


def safe_write(data_root, rel, text, prepare=None):
    """The only writer of catalogue files. The path must stay under the data root (no `..`, no
    symlinked directory leading out) and match ALLOWED; the file is replaced atomically, so a
    symlink at the target is replaced rather than written through."""
    root, target, relative = check_path(data_root, rel)
    if prepare:  # an Overlay turns its symlinked directories on the way into real ones
        prepare(Path(relative).parent)
    else:
        existing = target.parent
        while not existing.exists():
            existing = existing.parent
        if not _inside(existing.resolve(), root):
            raise PathNotAllowed(relative)
        target.parent.mkdir(parents=True, exist_ok=True)
    parent = target.parent.resolve()
    if not _inside(parent, root):
        raise PathNotAllowed(relative)
    fd, tmp = tempfile.mkstemp(dir=parent, prefix=f".{target.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as stream:
            stream.write(text)
        os.chmod(tmp, 0o644)
        os.replace(tmp, parent / target.name)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


class Overlay:
    """A temporary copy of a data directory made of symlinks. Directories on the way to a written
    file become real directories of symlinks, so only the written files are real copies."""

    def __init__(self, source, tmp):
        self.source = Path(source).resolve()
        self.root = Path(tmp) / "data"
        self.root.mkdir()
        for child in self.source.iterdir():
            (self.root / child.name).symlink_to(child)

    def prepare(self, rel_dir):
        here, source = self.root, self.source
        for part in Path(rel_dir).parts:
            here, source = here / part, source / part
            if here.is_symlink():
                here.unlink()
                here.mkdir()
                for child in source.iterdir():
                    (here / child.name).symlink_to(child)
            elif not here.exists():
                here.mkdir()


class Catalogue:
    """The parts of the data directory the field checks need."""

    def __init__(self, data_dir):
        self.data_dir = Path(data_dir)
        self.projects = {path.stem: yaml.load(path.read_text(encoding="utf-8"), Loader=LOADER)
                         for path in sorted((self.data_dir / "projects").glob("*.yaml"))}
        self.algorithms = {row["algo_id"] for row in
                           yaml.load((self.data_dir / "algorithms.yaml").read_text(encoding="utf-8"), Loader=LOADER)}
        self.libs = {}
        for path in sorted((self.data_dir / "libs").glob("*.yaml")):
            for i, lib in enumerate(yaml.load(path.read_text(encoding="utf-8"), Loader=LOADER) or []):
                self.libs[lib["lib_id"]] = (path.stem, i, lib)
        self.repos, self.slugs, self.claims = {}, {}, set()
        for pid, doc in self.projects.items():
            for i, repo in enumerate(doc.get("repositories") or []):
                self.repos[repo["repo_id"]] = (pid, i, repo)
                self.slugs.setdefault((pid, slug_of(repo["repo_url"])), repo["repo_id"])
            self.claims.update(c["claim_id"] for c in doc.get("claims") or [])
        evidence = self.data_dir / "scans" / "repository_evidence.jsonl"
        self.evidence = ({json.loads(line)["repo_id"] for line in evidence.read_text().splitlines() if line.strip()}
                         if evidence.exists() else set())

    def text(self, rel):
        path = self.data_dir / rel
        return path.read_text(encoding="utf-8") if path.exists() else None


def schema_rules(root):
    """Enumerations and patterns shared with the catalogue schemas, so the forms cannot drift from them."""
    props = json.loads((root / "schema" / "project.schema.json").read_text())["properties"]
    libs = json.loads((root / "schema" / "libs.schema.json").read_text())["items"]["properties"]
    return dict(category=props["category"]["enum"], tags=props["tags"]["items"]["enum"],
                relation=props["affiliations"]["items"]["properties"]["relation"]["enum"],
                purpose=props["repositories"]["items"]["properties"]["purpose"]["enum"],
                ecosystem=libs["pkg_ecosystem"]["enum"], lib_id=re.compile(libs["lib_id"]["pattern"]))


class Draft:
    """Catalogue edits as {path relative to data/: new text}, built on top of each other."""

    def __init__(self, catalogue):
        self.catalogue = catalogue
        self.changes = {}
        self.unverified = set()   # repositories allowed without a verification record (offline check only)
        self.subject = None       # validated project or target id for commit messages and titles
        self.manual_edit = False  # a correction a maintainer edits by hand

    def current(self, rel):
        return self.changes[rel] if rel in self.changes else self.catalogue.text(rel)

    def write(self, rel, text):
        self.changes[rel] = text

    def append_jsonl(self, rel, rows, jsonlines):
        text = self.current(rel) or ""
        if text and not text.endswith("\n"):
            text += "\n"
        self.write(rel, text + jsonlines(rows))


class Context:
    def __init__(self, root, validate, form, catalogue, rules, issue, online, problems):
        self.root, self.validate, self.form, self.catalogue = root, validate, form, catalogue
        self.rules, self.issue, self.online, self.problems = rules, issue, online, problems

    def dump(self, data):
        return yaml.safe_dump(data, sort_keys=False, allow_unicode=True, width=110)

    def append(self, text, key_path, item):
        return yamledit.append_item(text, key_path, item, self.validate.location_map)

    def set(self, text, key_path, field, value, after=None):
        return yamledit.set_field(text, key_path, field, value, self.validate.location_map, after=after)

    # ---- shared field checks ----
    def text(self, values, field, required=False, limit=None):
        value = values.get(field, "")
        if not value:
            if required:
                self.problems.add(field, "required")
            return ""
        if limit and len(value) > limit:
            self.problems.add(field, "too_long", limit=limit)
        return value

    def links(self, values, field, required):
        urls = nonempty_lines(values.get(field, ""))
        if not urls:
            if required:
                self.problems.add(field, "required")
            return []
        if len(urls) > MAX_LINKS:
            self.problems.add(field, "too_many", limit=MAX_LINKS)
        for i, url in enumerate(urls, 1):
            if len(url) > 500:
                self.problems.add(f"{field}[{i}]", "too_long", limit=500)
            elif not https_url(url):
                self.problems.add(f"{field}[{i}]", "not_https")
        return urls

    def ack(self, values, field):
        option = self.form.by_id[field].options[0]
        if option not in values.get(field, []):
            self.problems.add(field, "unchecked")

    def project_id(self, values, must_exist=True):
        pid = self.text(values, "project_id", required=True)
        if not pid:
            return None
        if not ID.fullmatch(pid):
            self.problems.add("project_id", "invalid", expected=ID.pattern)
            return None
        if must_exist and pid not in self.catalogue.projects:
            self.problems.add("project_id", "unknown_project")
            return None
        return pid

    def registered_repo(self, field, url, pid):
        """repo_id of a repository URL registered under pid, else None (with a field error)."""
        m = REPO_URL.fullmatch(url)
        if not m:
            self.problems.add(field, "not_https" if url.startswith("http://") else "invalid",
                              expected="https://github.com/<owner>/<repo>")
            return None
        repo_id = self.catalogue.slugs.get((pid, slug_of(url))) if pid else None
        if pid and repo_id is None:
            self.problems.add(field, "unknown_repo")
        return repo_id

    def algorithms(self, field, raw, limit):
        algos = list(dict.fromkeys(a for a in re.split(r"[\s,]+", raw) if a))
        if not algos:
            self.problems.add(field, "required")
        elif len(algos) > limit:
            self.problems.add(field, "too_many", limit=limit)
        for algo in algos:
            if algo not in self.catalogue.algorithms:
                self.problems.add(field, "unknown_algo", value=echo(algo))
        return algos


def lib_name(purl, ecosystem):
    path = unquote(purl.split("/", 1)[1])
    return path.rsplit("/", 1)[-1] if ecosystem == "maven" else path


# ---------- lead types ----------

def convert_project(ctx, v, draft):
    P, cat, rules = ctx.problems, ctx.catalogue, ctx.rules
    pid = ctx.project_id(v, must_exist=False)
    existing = pid in cat.projects
    name = category = website = None
    tags, affiliations = [], []
    if pid and existing:
        for field in ("name", "category", "website_url", "tags", "affiliation"):
            if v.get(field):
                P.add(field, "new_project_only")
    elif pid:
        name = ctx.text(v, "name", required=True, limit=80)
        if name and CONTROL.search(name):
            P.add("name", "control_chars")
        category = ctx.text(v, "category", required=True)
        if category and category not in rules["category"]:
            P.add("category", "not_allowed", expected=", ".join(rules["category"]))
        website = ctx.text(v, "website_url", limit=500)
        if website and not https_url(website):
            P.add("website_url", "not_https")
        for tag in (t.strip() for t in v.get("tags", "").split(",")):
            if not tag:
                continue
            if tag not in rules["tags"]:
                P.add("tags", "not_allowed", expected=", ".join(rules["tags"]))
            elif tag in tags:
                P.add("tags", "duplicate", value=echo(tag))
            else:
                tags.append(tag)
        lines = nonempty_lines(v.get("affiliation", ""))
        if len(lines) > 10:
            P.add("affiliation", "too_many", limit=10)
        seen = set()
        for i, line in enumerate(lines, 1):
            field = f"affiliation[{i}]"
            parts = [p.strip() for p in line.split("|")]
            if len(parts) != 3:
                P.add(field, "invalid", expected="project ID | relation | https source")
                continue
            target, relation, source = parts
            if not ID.fullmatch(target) or target not in cat.projects:
                P.add(field + ".project_id", "unknown_project")
            elif target == pid:
                P.add(field + ".project_id", "self_link")
            if relation not in rules["relation"]:
                P.add(field + ".relation", "not_allowed", expected=", ".join(rules["relation"]))
            elif (target, relation) in seen:
                P.add(field + ".relation", "duplicate", value=echo(f"{target} {relation}"))
            seen.add((target, relation))
            if not https_url(source) or len(source) > 500:
                P.add(field + ".source_url", "not_https")
            affiliations.append(dict(project_id=target, relation=relation, source_url=source))
    fork_reason = ctx.text(v, "fork_reason", limit=300)
    lines = nonempty_lines(v.get("repos", ""))
    if not lines:
        P.add("repos", "required")
    elif len(lines) > 20:
        P.add("repos", "too_many", limit=20)
    repos, seen = [], set()
    for i, line in enumerate(lines, 1):
        parts = [p.strip() for p in line.split("|")]
        if len(parts) != 2:
            P.add(f"repos[{i}]", "invalid", expected="URL | purpose")
            continue
        url, purpose = parts
        m = REPO_URL.fullmatch(url)
        if not m:
            P.add(f"repos[{i}].url", "not_https" if url.startswith("http://") else "invalid",
                  expected="https://github.com/<owner>/<repo>")
        if purpose not in rules["purpose"]:
            P.add(f"repos[{i}].purpose", "not_allowed", expected=", ".join(rules["purpose"]))
        if not m:
            continue
        slug = m.group(1).removesuffix(".git")
        if slug.lower() in seen:
            P.add(f"repos[{i}].url", "duplicate", value=echo(slug))
        elif pid and (pid, slug.lower()) in cat.slugs:
            P.add(f"repos[{i}].url", "registered")
        seen.add(slug.lower())
        repos.append((i, slug, purpose))
    ctx.links(v, "evidence", required=False)
    ctx.ack(v, "license_ack")
    if P:
        return

    add_repos = load_pipeline("add_repos")
    drp = sys.modules["discover_project_repos"]
    entries, rows, relations = [], [], []
    if ctx.online:
        known = {}
        for repo_id, (_, _, repo) in cat.repos.items():
            known.setdefault(slug_of(repo["repo_url"]), repo_id)
        forks = 0
        for i, slug, purpose in repos:
            field = f"repos[{i}].url"
            try:
                response = drp.api(drp.metadata(slug))
            except RuntimeError as exc:
                raise EnvironmentProblem(f"GitHub API unavailable: {exc}") from exc
            if response["status"] != 200:
                P.add(field, "not_found", status=response["status"])
                continue
            m = response["data"]
            full = m["full_name"]
            if full.lower() != slug.lower():
                P.add(field, "renamed", value=echo(full))
                continue
            repo_id = f"{pid}/{full.lower()}"
            if repo_id in cat.repos or repo_id in cat.evidence:
                P.add(field, "registered")
                continue
            if m["archived"]:
                P.add(field, "archived")
                continue
            if m["fork"]:
                forks += 1
                if not fork_reason:
                    P.add("fork_reason", "fork_reason_required", value=echo(full))
                    continue
            try:
                row = add_repos.evidence_row(pid, purpose, response)
            except RuntimeError as exc:
                raise EnvironmentProblem(f"GitHub API unavailable: {exc}") from exc
            entry = dict(repo_id=repo_id, repo_url="https://github.com/" + full, role=row["role"], purpose=purpose)
            if m["language"]:
                entry["primary_lang"] = m["language"]
            entry["default_branch"] = m["default_branch"]
            if m["fork"]:
                entry["notes"] = fork_reason
                parent = row["parent"]
                relations.append(dict(evidence_url=row["evidence_url"], relation_type="fork_of", source_repo_id=repo_id,
                                      target_repo_id=known.get(parent.lower(), "https://github.com/" + parent)))
            entries.append(entry)
            rows.append(row)
        if fork_reason and not forks:
            P.add("fork_reason", "not_a_fork")
        if P:
            return
    else:
        for _, slug, purpose in repos:
            entry = dict(repo_id=f"{pid}/{slug.lower()}", repo_url="https://github.com/" + slug,
                         role=add_repos.ROLE_BY_PURPOSE.get(purpose, "other"), purpose=purpose)
            entries.append(entry)
            draft.unverified.add(entry["repo_id"])

    rel = f"projects/{pid}.yaml"
    if existing:
        text = draft.current(rel)
        for entry in entries:
            text = ctx.append(text, ("repositories",), entry)
    else:
        doc = dict(project_id=pid, name=name, category=category)
        if website:
            doc["website_url"] = website
        if tags:
            doc["tags"] = tags
        if affiliations:
            doc["affiliations"] = affiliations
        doc.update(repositories=entries, claims=[])
        text = ctx.dump(doc)
    draft.write(rel, text)
    if rows:
        draft.append_jsonl("scans/repository_evidence.jsonl", rows, drp.jsonlines)
    if relations:
        draft.append_jsonl("scans/repo_relations.jsonl", relations, drp.jsonlines)
    draft.subject = pid


def convert_dependency(ctx, v, draft):
    P, cat, rules = ctx.problems, ctx.catalogue, ctx.rules
    pid = ctx.project_id(v)
    repo_url = ctx.text(v, "repo_url", required=True)
    repo_id = ctx.registered_repo("repo_url", repo_url, pid) if repo_url else None
    package = ctx.text(v, "package", required=True)
    ecosystem = v.get("pkg_ecosystem", "")
    library = None
    if package:
        kind = package[4:].split("/", 1)[0] if package.startswith("pkg:") else ""
        if not rules["lib_id"].fullmatch(package):
            P.add("package", "invalid", expected="pkg:<type>/<name> (versionless, npm scopes as %40)")
        elif package in cat.libs:
            library = cat.libs[package]
            if ecosystem and ecosystem != library[0]:
                P.add("pkg_ecosystem", "mismatch", what=f"the catalogued ecosystem {library[0]}")
            ecosystem = library[0]
        elif ecosystem:
            if ecosystem not in rules["ecosystem"]:
                P.add("pkg_ecosystem", "not_allowed", expected=", ".join(rules["ecosystem"]))
            elif kind in rules["ecosystem"] and kind != ecosystem:
                P.add("pkg_ecosystem", "mismatch", what=f"the PURL type {kind}")
        elif kind in rules["ecosystem"]:
            ecosystem = kind
        else:
            P.add("pkg_ecosystem", "required_new_lib")
    raw = ctx.text(v, "algo_ids", required=True)
    algos = ctx.algorithms("algo_ids", raw, 5) if raw else []
    usage = ctx.text(v, "usage_context", required=True, limit=200)
    permalink = ctx.text(v, "evidence_permalink", required=True)
    if permalink:
        m = PERMALINK.fullmatch(permalink)
        if not m:
            P.add("evidence_permalink", "invalid", expected="https://github.com/<owner>/<repo>/blob/<40-hex sha>/<path>#L<n>")
        elif repo_url and REPO_URL.fullmatch(repo_url) and m.group(1).lower() != slug_of(repo_url):
            P.add("evidence_permalink", "mismatch", what="repo_url")
    quote = ctx.text(v, "quote", required=True, limit=500)
    ctx.links(v, "evidence", required=False)
    ctx.ack(v, "license_ack")
    if P:
        return
    n = ctx.issue
    rel = f"projects/{pid}.yaml"
    text = draft.current(rel)
    for k, algo in enumerate(algos, 1):
        claim_id = f"{pid}/intake-{n}-{k}"
        if claim_id in cat.claims:
            P.add("project_id", "exists", value=echo(claim_id))
            return
        claim = dict(claim_id=claim_id, algo_id=algo, repo_id=repo_id, usage_context=usage, source_type="manual_review",
                     evidence_url=permalink, confidence="medium", verbatim_quote=quote)
        if n:
            claim["intake_issue"] = n
        text = ctx.append(text, ("claims",), claim)
    draft.write(rel, text)
    if library is None:
        lib = dict(lib_id=package, name=lib_name(package, ecosystem), pkg_ecosystem=ecosystem)
        if len(algos) > 1:
            lib["is_multi_algo"] = 1
        lib["mappings"] = [dict(algo_id=a, confidence="low", evidence_url=permalink, notes=f"intake #{n}") for a in algos]
        rel = f"libs/{ecosystem}.yaml"
        current = draft.current(rel)
        draft.write(rel, ctx.append(current, (), lib) if current and current.strip() else ctx.dump([lib]))
    draft.subject = pid


def convert_security(ctx, v, draft):
    P, cat, rules = ctx.problems, ctx.catalogue, ctx.rules
    pid = ctx.project_id(v)
    affected = []
    lines = nonempty_lines(v.get("affected", ""))
    if not lines:
        P.add("affected", "required")
    elif len(lines) > 10:
        P.add("affected", "too_many", limit=10)
    for i, item in enumerate(lines, 1):
        field = f"affected[{i}]"
        if item.startswith("pkg:"):
            if not rules["lib_id"].fullmatch(item):
                P.add(field, "invalid", expected="pkg:<type>/<name> (versionless, npm scopes as %40)")
                continue
            entry = ("library", item)
        elif item.startswith(("http://", "https://")):
            repo_id = ctx.registered_repo(field, item, pid)
            if repo_id is None:
                continue
            entry = ("repository", repo_id)
        else:
            if item not in cat.algorithms:
                P.add(field, "unknown_algo", value=echo(item))
                continue
            entry = ("algorithm", item)
        if entry in affected:
            P.add(field, "duplicate", value=echo(item))
        else:
            affected.append(entry)
    summary = ctx.text(v, "summary", required=True, limit=2000)
    published = ctx.text(v, "published", required=True)
    if published:
        try:
            day = date.fromisoformat(published) if ISO_DATE.fullmatch(published) else None
        except ValueError:
            day = None
        if day is None:
            P.add("published", "invalid", expected="YYYY-MM-DD")
        elif day > datetime.now(timezone.utc).date():
            P.add("published", "future_date")
    urls = ctx.links(v, "evidence", required=True)
    ctx.ack(v, "public_ack")
    ctx.ack(v, "license_ack")
    if P:
        return
    n = ctx.issue
    rel = f"leads/security/{pid}-{n}.yaml"
    if draft.current(rel) is not None:
        P.add("project_id", "exists", value=echo(f"data/{rel}"))
        return
    leads = []
    for k, (kind, target) in enumerate(affected, 1):
        lead = dict(lead_id=f"{pid}-{n}-{k}", project_id=pid, affected_kind=kind, affected_id=target, summary=summary,
                    published=published, reference_urls=list(urls))
        if n:
            lead["intake_issue"] = n
        leads.append(lead)
    draft.write(rel, ctx.dump(leads))
    draft.subject = pid


def convert_mapping(ctx, v, draft):
    P, cat, rules = ctx.problems, ctx.catalogue, ctx.rules
    target_type = ctx.text(v, "target_type", required=True)
    if target_type and target_type not in MAPPING_TARGETS:
        P.add("target_type", "not_allowed", expected=", ".join(MAPPING_TARGETS))
    target = ctx.text(v, "target_id", required=True, limit=200)
    action = ctx.text(v, "action", required=True)
    if action and action not in ACTIONS:
        P.add("action", "not_allowed", expected=", ".join(ACTIONS))
    value = ctx.text(v, "value", limit=500)
    urls = ctx.links(v, "evidence", required=True)
    ctx.ack(v, "license_ack")
    if P.touches("target_type") or P.touches("target_id") or P.touches("action"):
        return
    known = dict(lib_mapping=cat.libs, repo_purpose=cat.repos, project_category=cat.projects, claim=cat.claims)
    if target not in known[target_type]:
        P.add("target_id", "unknown_target")
        return
    manual = action == "remove" or target_type == "claim"
    if not manual and (target_type, action) not in AUTOMATIC:
        P.add("action", "unsupported", what=target_type)
        return
    if not manual and not value:
        P.add("value", "required")
    elif not manual:
        if target_type == "lib_mapping":
            stem, index, lib = cat.libs[target]
            if value not in cat.algorithms:
                P.add("value", "unknown_algo", value=echo(value))
            elif value in {m["algo_id"] for m in lib["mappings"]}:
                P.add("value", "already_mapped", value=echo(value))
        elif target_type == "repo_purpose":
            pid, index, repo = cat.repos[target]
            if value not in rules["purpose"]:
                P.add("value", "not_allowed", expected=", ".join(rules["purpose"]))
            elif repo.get("purpose") == value:
                P.add("value", "unchanged")
        elif value not in rules["category"]:
            P.add("value", "not_allowed", expected=", ".join(rules["category"]))
        elif cat.projects[target]["category"] == value:
            P.add("value", "unchanged")
    if P:
        return
    n = ctx.issue
    draft.subject = target
    if manual:
        clean = lambda s: re.sub(r"[\t\r\n]+", " ", s)  # noqa: E731
        row = "\t".join(clean(x) for x in (str(n), target_type, target, action, value, urls[0])) + "\n"
        draft.write(CORRECTIONS, (draft.current(CORRECTIONS) or CORRECTIONS_HEADER) + row)
        draft.manual_edit = True
    elif target_type == "lib_mapping":
        rel = f"libs/{stem}.yaml"
        text = ctx.append(draft.current(rel), (index, "mappings"),
                          dict(algo_id=value, confidence="low", evidence_url=urls[0], notes=f"intake #{n}"))
        if lib.get("is_multi_algo") != 1:
            text = ctx.set(text, (index,), "is_multi_algo", 1, after="pkg_ecosystem")
        draft.write(rel, text)
    elif target_type == "repo_purpose":
        rel = f"projects/{pid}.yaml"
        draft.write(rel, ctx.set(draft.current(rel), ("repositories", index), "purpose", value, after="role"))
    else:
        rel = f"projects/{target}.yaml"
        draft.write(rel, ctx.set(draft.current(rel), (), "category", value))


CONVERTERS = dict(project=convert_project, dependency=convert_dependency, security=convert_security,
                  mapping=convert_mapping)


# ---------- pipeline ----------

class Result:
    def __init__(self, kind, online):
        self.kind, self.online = kind, online
        self.problems = Problems()
        self.values, self.draft, self.compiled, self.path_violation = {}, None, False, False


def choose_kind(args, body, form_defs):
    if args.kind:
        return args.kind
    if args.labels is not None:
        try:
            labels = json.loads(args.labels)
        except json.JSONDecodeError as exc:
            raise EnvironmentProblem(f"--labels is not JSON: {exc}") from exc
        if not isinstance(labels, list):
            raise EnvironmentProblem("--labels must be a JSON list of label names")
        found = {label.split(":", 1)[1] for label in labels
                 if isinstance(label, str) and label.startswith("intake:") and label.split(":", 1)[1] in forms.KINDS}
        return found.pop() if len(found) == 1 else None
    seen = forms.headings(body)
    matches = [kind for kind, form in form_defs.items() if form.required_labels <= seen]
    return matches[0] if len(matches) == 1 else None


@contextlib.contextmanager
def allow_unverified(validate, extra):
    """Offline checks register repositories without GitHub verification records; let the temporary
    compile accept exactly those (the allow-list file itself is never written)."""
    original = validate.unverified_repos
    if extra:
        validate.unverified_repos = lambda data_dir: original(data_dir) | set(extra)
    try:
        yield
    finally:
        validate.unverified_repos = original


def evaluate(args, root, validate, form_defs, data_dir, issue):
    raw = Path(args.body_file).read_bytes()
    body = raw.decode("utf-8", errors="replace")
    result = Result(choose_kind(args, body, form_defs), online=not args.offline)
    if len(raw) > forms.MAX_BODY_BYTES:
        result.problems.add("body", "body_too_large")
        return result
    if result.kind is None:
        result.problems.add("kind", "kind_ambiguous")
        return result
    form = form_defs[result.kind]
    result.values = forms.parse(body, form)
    catalogue = Catalogue(data_dir)
    draft = Draft(catalogue)
    with tempfile.TemporaryDirectory(prefix="cbom-intake-") as tmp:
        tmp = Path(tmp)
        if result.online and result.kind == "project":
            load_pipeline("add_repos")
            drp = sys.modules["discover_project_repos"]
            drp.CACHE = tmp / "github"  # keep API responses out of the working tree
            drp.TOKEN = drp.TOKEN or drp.auth()
        ctx = Context(root, validate, form, catalogue, schema_rules(root), issue, result.online, result.problems)
        try:
            CONVERTERS[result.kind](ctx, result.values, draft)
        except ValueError as exc:  # yamledit refuses an edit that does not re-parse as expected
            result.problems.add("draft", "conversion_failed", detail=echo(exc, 300))
        if result.problems:
            return result
        result.draft = draft
        overlay = Overlay(data_dir, tmp)
        try:
            for rel, text in draft.changes.items():
                safe_write(overlay.root, rel, text, prepare=overlay.prepare)
        except PathNotAllowed as exc:
            result.problems.add("draft", "path_not_allowed", detail=echo(exc))
            result.path_violation = True
            return result
        try:
            with allow_unverified(validate, draft.unverified), closing(sqlite3.connect(":memory:")) as db:
                validate.compile_catalogue(db, overlay.root)
            result.compiled = True
        except (ValueError, sqlite3.Error) as exc:
            message = str(exc).replace(str(overlay.root), "data")
            result.problems.add("draft", "compile_failed", detail=echo(message, 300))
    return result


def diff(result):
    out = []
    for rel, new in sorted(result.draft.changes.items()):
        old = result.draft.catalogue.text(rel)
        out += difflib.unified_diff((old or "").splitlines(True), new.splitlines(True),
                                    "/dev/null" if old is None else f"a/data/{rel}", f"b/data/{rel}")
    return "".join(line if line.endswith("\n") else line + "\n\\ No newline at end of file\n" for line in out)


def exit_code(result):
    return 3 if result.path_violation else (1 if result.problems else 0)


def render(result, form_defs):
    ok = not result.problems
    lines = [MARKER, "### " + ("✅ 线索检查通过 / Intake check passed" if ok else "❌ 线索检查未通过 / Intake check failed"), ""]
    if result.kind:
        lines.append(f"- 类型 / Kind: `{result.kind}`")
    if result.kind == "project":
        lines.append("- 在线验证 / Online verification: " + (
            "已通过 GitHub API 验证仓库 / repositories checked with the GitHub API" if result.online else
            "未在线验证仓库（--offline）/ repositories not verified online (--offline)"))
    if result.draft and result.draft.changes:
        lines.append("- 草稿改动 / Draft changes: " + ", ".join(f"`data/{rel}`" for rel in sorted(result.draft.changes)))
    if result.compiled:
        lines.append("- 草稿已在临时数据目录中通过 compile_catalogue / The draft passed compile_catalogue in a temporary "
                     "data directory")
    if result.draft and result.draft.manual_edit:
        lines.append("- 这类纠错由维护者手动修改（needs-manual-edit）/ A maintainer edits this correction by hand "
                     "(needs-manual-edit)")
    if result.kind and result.values:
        lines += ["", "#### 字段 / Fields", ""]
        for field in form_defs[result.kind].fields:
            mark = "✗" if result.problems.touches(field.id) else "✓"
            lines.append(f"- {mark} {field.label} (`{field.id}`): {echo(result.values.get(field.id, ''))}")
    if result.problems:
        lines += ["", "#### 错误 / Errors", ""]
        for p in result.problems:
            lines.append(f"- `{p['field']}` `{p['code']}`: {p['message_zh']} / {p['message_en']}")
    return "\n".join(lines) + "\n"


def summary(result, issue, with_diff):
    draft = result.draft
    data = dict(kind=result.kind, ok=not result.problems, exit_code=exit_code(result), issue=issue,
                subject=draft.subject if draft else None, online=result.online, compiled=result.compiled,
                manual_edit=bool(draft and draft.manual_edit),
                files=[f"data/{rel}" for rel in sorted(draft.changes)] if draft else [], errors=list(result.problems))
    if with_diff and draft:
        data["diff"] = diff(result)
    return data


def run(args):
    apply = args.intake_command == "apply"
    try:
        validate = load_pipeline("validate")
        root = find_root()
        form_defs = forms.load_forms(root)
    except (PipelineUnavailable, OSError, KeyError, ValueError, yaml.YAMLError):
        print("intake requires a crypto-cbom checkout", file=sys.stderr)
        return 2
    issue = args.issue if apply else 0
    if apply and issue < 1:
        print("intake apply: --issue must be a positive Issue number", file=sys.stderr)
        return 2
    data_dir = Path(args.data_dir).resolve() if args.data_dir else root / "data"
    try:
        result = evaluate(args, root, validate, form_defs, data_dir, issue)
    except EnvironmentProblem as exc:
        print(f"intake {args.intake_command}: {exc}", file=sys.stderr)
        return 2
    code = exit_code(result)
    if apply and code == 0 and result.kind == "project" and args.offline:
        print("intake apply: project leads are written with GitHub verification records; run without --offline",
              file=sys.stderr)
        return 2
    report = render(result, form_defs)
    if not apply and args.report:
        Path(args.report).write_text(report, encoding="utf-8")
    if apply and code == 0 and not args.dry_run:
        try:
            for rel in result.draft.changes:
                check_path(data_dir, rel)
            for rel, text in sorted(result.draft.changes.items()):
                safe_write(data_dir, rel, text)
        except PathNotAllowed as exc:
            print(f"intake apply: path_not_allowed: {exc}", file=sys.stderr)
            return 3
    if args.json:
        print(json.dumps(summary(result, issue, args.dry_run), ensure_ascii=False, indent=1))
    else:
        print(report, end="")
        if args.dry_run and result.draft:
            print(diff(result), end="")
        if apply and code == 0 and not args.dry_run:
            for rel in sorted(result.draft.changes):
                print(f"wrote data/{rel}")
    return code
