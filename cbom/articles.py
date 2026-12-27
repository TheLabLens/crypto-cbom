"""Articles (v6 design-2 §6): export of data/articles/<slug>/ and the checks that tie every number to the data.

Export writes articles.json (index, newest first) and articles/<slug>.<lang>.md under the site data directory.
`problems(article, out)` lists every mismatch between an article and the exported data; tests/test_articles.py
asserts that it is empty, so data drift fails CI until the text and the value are updated together.
"""
import json
import re
import shutil
from pathlib import Path
from urllib.parse import parse_qsl, unquote

import yaml

LANGS = ("zh", "en")
PRODUCTION = 2 | 8 | 16 | 32  # cbom.site.PRODUCTION, repeated so this module reads only the export directory


def load(root: Path):
    """[(meta, {lang: markdown})] for every data/articles/<slug>/, newest first."""
    out = []
    for path in sorted(root.glob("*/article.yaml")) if root.is_dir() else []:
        meta = yaml.safe_load(path.read_text(encoding="utf-8"))
        out.append((meta, {lang: (path.parent / f"{lang}.md").read_text(encoding="utf-8") for lang in LANGS}))
    return sorted(out, key=lambda a: (a[0]["date"], a[0]["slug"]), reverse=True)


def export(out: Path, root: Path):
    shutil.rmtree(out / "articles", ignore_errors=True)
    index = []
    for meta, texts in load(root):
        for lang, text in texts.items():
            target = out / "articles" / f"{meta['slug']}.{lang}.md"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding="utf-8")
        index.append(dict(slug=meta["slug"], date=meta["date"], title=meta["title"], summary=meta["summary"],
                          sections=meta["sections"],
                          facts=[dict(id=f["id"], label=f["label"], value=f["value"], link=f["link"])
                                 for f in meta["facts"]]))
    (out / "articles.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


class Export:
    """Lazy reader of the exported JSON files the fact kinds need."""

    def __init__(self, out: Path):
        self.out = out
        self._cache = {}

    def __getitem__(self, name):
        if name not in self._cache:
            self._cache[name] = json.loads((self.out / name).read_text(encoding="utf-8"))
        return self._cache[name]


def fact_value(check, data: Export):
    """The value of one fact kind, computed from the export directory (design-2 §6.1)."""
    kind = check["kind"]
    if kind == "count":
        return data["summary.json"]["counts"][check["key"]]
    if kind == "lib_projects":
        return len(next(l for l in data["libs.json"] if l["id"] == check["lib"])["projects"])
    if kind == "alone_projects":
        deps = data["deps.json"]
        lib = deps["pkgs"].index(check["lib"])
        return len({row[1] for row in deps["alone"] if row[0] == lib and check.get("algo") in (None, row[2])})
    if kind == "algo_projects":
        s = data["summary.json"]
        i = next(n for n, a in enumerate(s["algorithms"]) if a["id"] == check["algo"])
        return sum(1 for p in s["projects"] if check.get("category") in (None, p["category"])
                   and any(a == i and m & PRODUCTION for a, m in p["e"]))
    eth = data["ethereum.json"]
    if kind == "eth_group_size":
        return len(next(g for g in eth["groups"] if g["id"] == check["group"])["members"])
    concern = next(c for c in eth["concerns"] if c["id"] == check["concern"])
    if kind == "eth_concern_projects":
        if "group" not in check:
            return len(concern["projects"])
        members = {m[0] for g in eth["groups"] if g["id"] == check["group"] for m in g["members"]}
        return sum(1 for row in concern["projects"] if row[0] in members)
    if kind == "eth_concern_outside":
        return concern["outside"]
    raise ValueError(f"unknown fact kind {kind!r}")


def _format(value):
    return f"{value:,}" if isinstance(value, int) else str(value)


# Spans whose digits are not prose numbers: code spans, entity markup ids and link targets.
_IGNORED = re.compile(r"`[^`]*`|\[\[[^\]|]+\||\]\([^)]*\)")
_LINK = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
_DIGITS = re.compile(r"\d[\d,.]*\d|\d")
_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")


def problems(meta, texts, data: Export, page_ids, known):
    """Every mismatch between one article and the export. `known(kind, id)` says whether a project, library or
    primitive id exists."""
    out = []
    facts = meta["facts"]
    for f in facts:
        value = _format(fact_value(f["check"], data))
        if value != f["value"]:
            out.append(f"fact {f['id']}: data says {value}, article says {f['value']}")
        for lang, text in texts.items():
            if f"]({f['link']})" not in text:
                out.append(f"fact {f['id']}: {lang}.md has no link to {f['link']}")
            elif not any(f["value"] in label for label, target in _LINK.findall(text) if target == f["link"]):
                out.append(f"fact {f['id']}: {lang}.md does not print {f['value']} in a link to {f['link']}")
    literals = {l["text"] for l in meta["literals"]}
    for lang, text in texts.items():
        if text.lstrip().startswith("# ") or re.search(r"^# ", text, re.M):
            out.append(f"{lang}.md: starts a line with '# '")
        # Digits allowed: a declared literal, an ISO date, or, inside the label of a link to a fact, the value of
        # one of the facts that share that link.
        allowed = []
        for lit in literals:
            for m in re.finditer(re.escape(lit), text):
                allowed.append(m.span())
        for m in _DATE.finditer(text):
            allowed.append(m.span())
        for m in _IGNORED.finditer(text):
            allowed.append(m.span())
        fact_labels = []
        for m in _LINK.finditer(text):
            values = {f["value"].rstrip("%") for f in facts if f["link"] == m.group(2)}
            if values:
                fact_labels.append((*m.span(1), values))
        for m in _DIGITS.finditer(text):
            if any(a <= m.start() and m.end() <= b for a, b in allowed):
                continue
            line = text.count("\n", 0, m.start()) + 1
            label = next((values for a, b, values in fact_labels if a <= m.start() and m.end() <= b), None)
            if label is not None:
                if m.group() not in label:
                    out.append(f"{lang}.md:{line}: number {m.group()!r} in a fact link is none of {sorted(label)}")
                continue
            out.append(f"{lang}.md:{line}: number {m.group()!r} is neither a linked fact nor a declared literal")
        for target in re.findall(r"\]\((site:[^)\s]+)\)", text):
            path, _, query = target[5:].partition("?")
            page, _, ident = path.partition("/")
            if page not in page_ids:
                out.append(f"{lang}.md: link {target}: unknown page {page!r}")
                continue
            refs = [(page, unquote(ident))] if ident else []
            refs += [(dict(lib="library", project="project", algo="primitive")[k], v)
                     for k, v in parse_qsl(query) if k in ("lib", "project", "algo")]
            for kind, value in refs:
                if kind in ("project", "library", "primitive") and not known(kind, value):
                    out.append(f"{lang}.md: link {target}: unknown {kind} {value!r}")
        for target in re.findall(r"\]\(([^)\s]+)\)", text):
            if not (target.startswith("site:") or target.startswith("https://")):
                out.append(f"{lang}.md: link {target}: only site: and https:// links are allowed")
    for page in meta["sections"]:
        if page not in page_ids:
            out.append(f"sections: unknown page {page!r}")
    return out
