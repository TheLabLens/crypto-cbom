"""Articles (v6 design-2 §6, design-3 §5): export of data/articles/<slug>/ and the checks that tie every number
and every quotation to the data.

Export writes articles.json (index, newest first) and articles/<slug>.<lang>.md under the site data directory.
`problems(article, out)` lists every mismatch between an article and the exported data; tests/test_articles.py
asserts that it is empty, so data drift fails CI until the text and the value are updated together.
"""
import json
import re
import shutil
import statistics
from collections import defaultdict
from pathlib import Path
from urllib.parse import parse_qsl, unquote

import yaml

LANGS = ("zh", "en")
PRODUCTION = 2 | 8 | 16 | 32  # cbom.site.PRODUCTION, repeated so this module reads only the export directory
# The quantum and primitive pages count claim and remote-search evidence as production too (web/src/lib/qstate.ts
# PROD over web/src/data.ts EV); the quantum kinds mirror those pages. tests/test_articles.py keeps both in sync.
WEB_PROD = 1 | 2 | 8 | 16 | 32 | 64
PQ_IDS = frozenset({"ml-dsa-44", "ml-dsa-65", "ml-dsa-87", "ml-kem", "slh-dsa", "falcon", "dilithium", "kyber",
                    "sphincs-plus"})  # web/src/lib/pq.ts PQ_IDS
GRADES = ("A", "B", "C", "D", "E")
USE_KINDS = ("direct", "bundled", "transitive", "unknown")  # deps.json uses[][2] = index
QSTATES = ("exposed_nopq", "exposed_pq", "clear")
SCORE_DIMS = ("r", "q", "s", "f", "c")

# kind -> (required arguments, optional arguments); checked before a value is computed (design-3 §5.2).
_ARGS = {
    "count": ({"key"}, set()),
    "lib_projects": ({"lib"}, set()),
    "alone_projects": ({"lib"}, {"algo"}),
    "algo_projects": ({"algo"}, {"category"}),
    "eth_group_size": ({"group"}, set()),
    "eth_concern_projects": ({"concern"}, {"group"}),
    "eth_concern_outside": ({"concern"}, set()),
    "lib_direct_projects": ({"lib"}, set()),
    "carrier_projects": ({"parent", "child"}, set()),
    "alone_pairs": (set(), {"use"}),
    "alone_libs_half": (set(), set()),
    "top_libs_alone_pairs": ({"n"}, set()),
    "algo_impls": ({"algo", "count", "stat"}, {"n", "project"}),
    "lib_majors": ({"lib", "at_least"}, set()),
    "lib_max_version": ({"lib"}, set()),
    "project_count": (set(), {"category", "grade", "ready", "qstate", "q_min"}),
    "quantum_state": ({"state"}, {"category"}),
    "score_value": ({"project", "dim"}, set()),
    "cex_count": ({"key"}, set()),
    "cex_scheme": ({"algo", "col"}, set()),
    "cex_repo": ({"repo", "stat"}, set()),
    "fund_count": ({"key"}, set()),
    "fund_lib": ({"lib", "col"}, set()),
    "fund_direction": ({"direction", "col"}, {"category", "event"}),
    "fund_grade": ({"grade", "col"}, {"category"}),
}
FUND_LIB_COLS = ("points", "rank", "alone", "users", "direct")
FUND_DIRECTION_COLS = ("prod", "events", "points", "cat", "event_projects", "event_points")
FUND_GRADE_COLS = ("projects", "prims", "libs", "repos", "cat")
# Values that are model risk points or shares of them carry a qualifier (design-5 R4, §7.2).
FUND_QUALIFIED_COUNTS = frozenset({"s_points", "s_points_shor", "s_share_shor", "top10_points", "top10_share"})
CEX_REPO_STATS = ("algos", "shor", "trusted", "unknown")


def load(root: Path):
    """[(meta, {lang: markdown})] for every data/articles/<slug>/, newest first."""
    out = []
    for path in sorted(root.glob("*/article.yaml")) if root.is_dir() else []:
        meta = yaml.safe_load(path.read_text(encoding="utf-8"))
        out.append((meta, {lang: (path.parent / f"{lang}.md").read_text(encoding="utf-8") for lang in LANGS}))
    return sorted(out, key=lambda a: (a[0]["date"], a[0]["slug"]), reverse=True)


def refs(texts):
    """Data pages an article links to, normalised for the Related-articles line (design-3 §6.3): `<page>` for a
    page without an id, `<kind>:<id>` for project, library and primitive pages and for lib=/project=/algo= query
    parameters. Links to other articles are left out."""
    out = set()
    for text in texts.values():
        for target in re.findall(r"\]\((site:[^)\s]+)\)", text):
            path, _, query = target[5:].partition("?")
            page, _, ident = path.partition("/")
            if page == "articles":
                continue
            out.add(f"{page}:{unquote(ident)}" if ident and page in ("project", "library", "primitive") else page)
            for k, v in parse_qsl(query):
                if k in ("lib", "project", "algo"):
                    out.add(f"{dict(lib='library', project='project', algo='primitive')[k]}:{v}")
    return sorted(out)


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
                                 for f in meta["facts"]],
                          refs=refs(texts)))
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


def _lib(data, lib):
    found = next((l for l in data["libs.json"] if l["id"] == lib), None)
    if found is None:
        raise KeyError(f"unknown library {lib!r}")
    return found


def _pkg(deps, lib):
    try:
        return deps["pkgs"].index(lib)
    except ValueError:
        raise KeyError(f"library {lib!r} not in deps.json") from None


def pkg_name(purl):
    """web/src/lib/deps.ts pkgName: no pkg:<type>/ prefix or qualifiers, decoded; Go modules by their last part."""
    bare = purl.split("?")[0]
    if bare.startswith("pkg:golang/"):
        return bare.rsplit("/", 1)[-1]
    return unquote(re.sub(r"^pkg:[^/]+/", "", bare))


def _median(values):
    m = statistics.median(values)
    return str(int(m)) if float(m).is_integer() else f"{m:.1f}"


def major(version):
    """First run of digits of a version string, or None (web/src/lib/versions.ts majors)."""
    m = re.search(r"\d+", version)
    return int(m.group()) if m else None


def version_key(version):
    return tuple(int(x) for x in re.findall(r"\d+", version))


def max_version(versions):
    """Highest version by the tuple of all digit runs, printed without leading non-digits; None without digits."""
    with_digits = [v for v in versions if re.search(r"\d", v)]
    if not with_digits:
        return None
    return re.sub(r"^\D+", "", max(with_digits, key=version_key))


def _wrapper_counts(data, algo):
    """project -> [packages, implementations] for one primitive (design-3 §5.2 algo_impls)."""
    libs = [l for l in data["libs.json"] if algo in l["algos"] and l["projects"]]
    if not any(algo in l["algos"] for l in data["libs.json"]):
        raise KeyError(f"no library implements {algo!r}")
    counts = defaultdict(lambda: [0, 0])
    for l in libs:
        wrapper = algo in l.get("wraps", [])
        for p in l["projects"]:
            counts[p][0] += 1
            counts[p][1] += 0 if wrapper else 1
    return counts


def _uses(deps):
    """lib index -> {project index: kind}."""
    users = defaultdict(dict)
    for l, p, k in deps["uses"]:
        users[l][p] = min(k, users[l].get(p, k))
    return users


def _alone(deps):
    """lib index -> projects that rely on it alone."""
    alone = defaultdict(set)
    for row in deps["alone"]:
        alone[row[0]].add(row[1])
    return alone


def _projects(data, check):
    """summary.json projects matching the project_count filters."""
    s = data["summary.json"]
    algos = s["algorithms"]
    if "grade" in check and check["grade"] not in GRADES:
        raise ValueError(f"grade must be one of {', '.join(GRADES)}")
    if "qstate" in check and check["qstate"] not in QSTATES:
        raise ValueError(f"qstate must be one of {', '.join(QSTATES)}")
    if "category" in check and not any(p["category"] == check["category"] for p in s["projects"]):
        raise KeyError(f"unknown category {check['category']!r}")
    out = []
    for p in s["projects"]:
        score = p.get("score")
        if "category" in check and p["category"] != check["category"]:
            continue
        if "grade" in check and (score is None or score[5] is None or GRADES[score[5]] != check["grade"]):
            continue
        if "ready" in check and bool(score and len(score) > 9 and score[9]) != bool(check["ready"]):
            continue
        if "q_min" in check and (score is None or score[1] < check["q_min"]):
            continue
        if "qstate" in check and quantum_state(p, algos) != check["qstate"]:
            continue
        out.append(p)
    return out


def quantum_state(p, algos):
    """web/src/lib/qstate.ts projectQuantum: Shor-breakable primitives in production, with or without PQ code."""
    shor = pq = False
    for i, m in p["e"]:
        if not m & WEB_PROD:
            continue
        shor = shor or algos[i]["quantum"] == "vulnerable_shor"
        pq = pq or algos[i]["id"] in PQ_IDS
    return ("exposed_pq" if pq else "exposed_nopq") if shor else "clear"


def fact_value(check, data: Export):
    """The value of one fact kind, computed from the export directory (design-2 §6.1, design-3 §5.2). Integers
    are returned as int; medians, scores and versions as their printed string."""
    kind = check["kind"]
    if kind == "count":
        return data["summary.json"]["counts"][check["key"]]
    if kind == "lib_projects":
        return len(_lib(data, check["lib"])["projects"])
    if kind == "alone_projects":
        deps = data["deps.json"]
        lib = _pkg(deps, check["lib"])
        return len({row[1] for row in deps["alone"] if row[0] == lib and check.get("algo") in (None, row[2])})
    if kind == "algo_projects":
        s = data["summary.json"]
        i = next((n for n, a in enumerate(s["algorithms"]) if a["id"] == check["algo"]), None)
        if i is None:
            raise KeyError(f"unknown primitive {check['algo']!r}")
        return sum(1 for p in s["projects"] if check.get("category") in (None, p["category"])
                   and any(a == i and m & PRODUCTION for a, m in p["e"]))
    if kind == "lib_direct_projects":
        deps = data["deps.json"]
        return sum(1 for k in _uses(deps)[_pkg(deps, check["lib"])].values() if k == 0)
    if kind == "carrier_projects":
        deps = data["deps.json"]
        a, b = _pkg(deps, check["parent"]), _pkg(deps, check["child"])
        return len({deps["repo_project"][r] for x, y, rs in deps["edges"] if x == a and y == b for r in rs})
    if kind == "alone_pairs":
        deps = data["deps.json"]
        pairs = {(row[0], row[1]) for row in deps["alone"]}
        if "use" not in check:
            return len(pairs)
        if check["use"] not in USE_KINDS:
            raise ValueError(f"use must be one of {', '.join(USE_KINDS)}")
        users, want = _uses(deps), USE_KINDS.index(check["use"])
        return sum(1 for l, p in pairs if users[l].get(p) == want)
    if kind == "alone_libs_half":
        deps = data["deps.json"]
        users = _uses(deps)
        return sum(1 for l, ps in _alone(deps).items() if users[l] and len(ps) / len(users[l]) >= 0.5)
    if kind == "top_libs_alone_pairs":
        n = check["n"]
        if not isinstance(n, int) or not 1 <= n <= 50:
            raise ValueError("n must be an integer from 1 to 50")
        deps = data["deps.json"]
        users, alone = _uses(deps), _alone(deps)
        ranked = sorted(users, key=lambda l: (-len(users[l]), pkg_name(deps["pkgs"][l])))
        if len(ranked) > n and len(users[ranked[n - 1]]) == len(users[ranked[n]]):
            tied = [l for l in ranked if len(users[l]) == len(users[ranked[n]])]
            if len({len(alone[l]) for l in tied}) > 1:
                return _Problem(f"ambiguous cut at {n}")
        return sum(len(alone[l]) for l in ranked[:n])
    if kind == "algo_impls":
        return _algo_impls(check, data)
    if kind == "lib_majors":
        at_least = check["at_least"]
        if not isinstance(at_least, int) or not 2 <= at_least <= 9:
            raise ValueError("at_least must be an integer from 2 to 9")
        lib = _lib(data, check["lib"])
        users = data["lib-versions.json"].get(lib["id"], {})
        return sum(1 for pid in lib["projects"]
                   if len({major(v) for v in users.get(pid, {}).get("v", [])} - {None}) >= at_least)
    if kind == "lib_max_version":
        lib = _lib(data, check["lib"])
        users = data["lib-versions.json"].get(lib["id"], {})
        found = max_version([v for pid in lib["projects"] for v in users.get(pid, {}).get("v", [])])
        if found is None:
            raise ValueError(f"no version with digits for {lib['id']!r}")
        return found
    if kind == "project_count":
        return len(_projects(data, check))
    if kind == "quantum_state":
        return len(_projects(data, dict(qstate=check["state"], **{k: check[k] for k in ("category",) if k in check})))
    if kind == "score_value":
        if check["dim"] not in SCORE_DIMS:
            raise ValueError(f"dim must be one of {', '.join(SCORE_DIMS)}")
        shard = data[f"project/{check['project']}.json"]
        if shard.get("score") is None:
            raise ValueError(f"score is null for {check['project']!r}")
        return f"{shard['score'][check['dim']]:.1f}"
    if kind.startswith("cex_"):
        return _cex(check, data)
    if kind.startswith("fund_"):
        return _fund(check, data)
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


def cex_repo_stats(repo_algos, algorithms):
    """{algos, shor, trusted, unknown} primitive ids of one cex.json `repos` entry: all of them, the Shor-breakable
    ones, those with the trusted_setup risk tag, and those rated unknown (web/src/lib/cex.ts repoStats)."""
    meta = {a["id"]: a for a in algorithms}
    ids = sorted(a for a, _ in repo_algos)
    return dict(algos=ids, shor=[a for a in ids if meta.get(a, {}).get("quantum") == "vulnerable_shor"],
                trusted=[a for a in ids if "trusted_setup" in meta.get(a, {}).get("risk", [])],
                unknown=[a for a in ids if meta.get(a, {}).get("quantum") == "unknown"])


def _cex(check, data):
    cex = data["cex.json"]
    kind = check["kind"]
    if kind == "cex_count":
        if check["key"] not in cex["counts"]:
            raise KeyError(f"unknown cex.json count {check['key']!r}")
        return cex["counts"][check["key"]]
    if kind == "cex_scheme":
        if check["col"] not in ("chains", "stacks"):
            raise ValueError("col must be chains or stacks")
        row = next((r for r in cex["schemes"] if r[0] == check["algo"]), None)
        if row is None:
            raise KeyError(f"no scheme row for {check['algo']!r}")
        return row[1] if check["col"] == "chains" else len(row[2])
    if check["stat"] not in CEX_REPO_STATS:
        raise ValueError(f"stat must be one of {', '.join(CEX_REPO_STATS)}")
    if check["repo"] not in cex["repos"]:
        raise KeyError(f"no cex.json repository {check['repo']!r}")
    return len(cex_repo_stats(cex["repos"][check["repo"]], data["summary.json"]["algorithms"])[check["stat"]])


def _fund(check, data):
    """Fact kinds over funders.json; each mirrors a table of the funders section (design-5 §7.1)."""
    fund = data["funders.json"]
    kind = check["kind"]
    if kind == "fund_count":
        if check["key"] not in fund["counts"]:
            raise KeyError(f"unknown funders.json count {check['key']!r}")
        return fund["counts"][check["key"]]
    if kind == "fund_lib":
        if check["col"] not in FUND_LIB_COLS:
            raise ValueError(f"col must be one of {', '.join(FUND_LIB_COLS)}")
        rank = next((i for i, r in enumerate(fund["libs"], 1) if r[0] == check["lib"]), None)
        if rank is None:
            raise KeyError(f"no funders.json library {check['lib']!r}")
        row = fund["libs"][rank - 1]
        return dict(points=row[1], rank=rank, alone=row[2], users=row[3], direct=row[4])[check["col"]]
    if kind == "fund_direction":
        col = check["col"]
        if col not in FUND_DIRECTION_COLS:
            raise ValueError(f"col must be one of {', '.join(FUND_DIRECTION_COLS)}")
        d = next((x for x in fund["directions"] if x["id"] == check["direction"]), None)
        if d is None:
            raise KeyError(f"no funders.json direction {check['direction']!r}")
        if col == "cat":
            if "category" not in check:
                raise ValueError("col cat needs category")
            return next((n for c, n in d["cats"] if c == check["category"]), 0)
        if col.startswith("event_"):
            if "event" not in check:
                raise ValueError(f"col {col} needs event")
            row = next((r for r in d["by_event"] if r[0] == check["event"]), None)
            if row is None:
                raise KeyError(f"direction {d['id']!r} has no event {check['event']!r}")
            return row[1] if col == "event_projects" else row[2]
        if col in ("events", "points") and d[col] is None:
            return _Problem("direction has no model events")
        return d[col]
    col = check["col"]
    if col not in FUND_GRADE_COLS:
        raise ValueError(f"col must be one of {', '.join(FUND_GRADE_COLS)}")
    if check["grade"] not in GRADES:
        raise ValueError(f"grade must be one of {', '.join(GRADES)}")
    gi = GRADES.index(check["grade"])
    if col == "cat":
        if "category" not in check:
            raise ValueError("col cat needs category")
        if check["category"] not in fund["grade_cats"]:
            raise KeyError(f"no graded projects in category {check['category']!r}")
        return fund["grade_cats"][check["category"]][gi]
    row = fund["grades"][gi]
    return row[1 + FUND_GRADE_COLS.index(col)]


def qualified(check):
    """Whether a fact's value is model risk points or a share of them, which needs a qualifier (design-5 §7.2)."""
    kind = check.get("kind")
    return ((kind == "fund_count" and check.get("key") in FUND_QUALIFIED_COUNTS)
            or (kind == "fund_lib" and check.get("col") == "points")
            or (kind == "fund_direction" and check.get("col") in ("points", "event_points")))


def _qualifier_problems(meta, texts):
    out = []
    for f in meta["facts"]:
        if not qualified(f.get("check", {})):
            continue
        q = f.get("qualifier")
        if not q:
            out.append(f"fact {f['id']}: model-point values need a qualifier")
            continue
        # Any occurrence counts: in a link to the fact's page, in a link elsewhere, or as plain text.
        prints = re.compile(rf"(?<![\d.,]){re.escape(f['value'])}(?![\d])").search
        for lang, text in texts.items():
            for para in _paragraphs(text):
                if prints(para) and q[lang] not in para:
                    out.append(f"fact {f['id']}: {lang}.md: a paragraph prints {f['value']} without {q[lang]!r}")
                    break
        for field in ("title", "summary"):
            for lang in LANGS:
                text = (meta.get(field) or {}).get(lang, "")
                if prints(text) and q[lang] not in text:
                    out.append(f"fact {f['id']}: {field}.{lang} prints {f['value']} without {q[lang]!r}")
    return out


def _algo_impls(check, data):
    count, stat = check["count"], check["stat"]
    if count not in ("packages", "implementations"):
        raise ValueError("count must be packages or implementations")
    col = 0 if count == "packages" else 1
    per = _wrapper_counts(data, check["algo"])
    values = [v[col] for v in per.values()]
    if stat == "projects":
        return len(per)
    if not values:
        raise ValueError(f"no project uses a package for {check['algo']!r}")
    if stat == "median":
        return _median(values)
    if stat == "max":
        return max(values)
    if stat == "at_least":
        if check.get("n") not in (2, 3, 5, 10):
            raise ValueError("at_least needs n in 2, 3, 5, 10 (the displayed buckets)")
        return sum(1 for v in values if v >= check["n"])
    if stat == "exactly":
        if check.get("n") != 1:
            raise ValueError("exactly needs n = 1")
        return sum(1 for v in values if v == 1)
    if stat == "project":
        if "project" not in check:
            raise ValueError("stat project needs project")
        if check["project"] not in per:
            raise KeyError(f"{check['project']!r} uses no package for {check['algo']!r}")
        return per[check["project"]][col]
    raise ValueError(f"unknown stat {stat!r}")


class _Problem(str):
    """A fact_value result that is a problem line rather than a value."""


def _format(value):
    """Integers and floats with thousands separators (1,891.6); strings as they are."""
    return f"{value:,}" if isinstance(value, (int, float)) and not isinstance(value, bool) else str(value)


def fact_problem(f, data):
    """(value, None) or (None, problem line) for one fact; never raises for article content (design-3 §5.6)."""
    check = f["check"]
    kind = check.get("kind")
    if kind not in _ARGS:
        return None, f"fact {f['id']}: unknown fact kind {kind!r}"
    required, optional = _ARGS[kind]
    for arg in sorted(required - set(check)):
        return None, f"fact {f['id']}: {kind} needs {arg}"
    for arg in sorted(set(check) - required - optional - {"kind"}):
        return None, f"fact {f['id']}: {kind} does not take {arg}"
    try:
        value = fact_value(check, data)
    except (KeyError, ValueError, StopIteration, FileNotFoundError, IndexError) as e:
        return None, f"fact {f['id']}: cannot compute: {e}"
    if isinstance(value, _Problem):
        return None, f"fact {f['id']}: {value}"
    return _format(value), None


# Spans whose digits are not prose numbers: code spans, entity markup ids and link targets.
_IGNORED = re.compile(r"`[^`]*`|\[\[[^\]|]+\||\]\([^)]*\)")
_LINK = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
_DIGITS = re.compile(r"\d[\d,.]*\d|\d")
_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
_QUOTE = re.compile(r"\"([^\"\n]+)\"|“([^”\n]+)”")
VITALIK = "https://vitalik.eth.limo/"


def normalise(text):
    """Whitespace collapsed, curly quotes and apostrophes straightened (quote comparison, design-3 §5.4)."""
    text = text.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    return re.sub(r"\s+", " ", text).strip()


def kb_quotes(kb, cex_kb=None):
    """({post url: [verified quote texts]}, {post id: url}) from data/kb/ethereum.yaml and, when given, the
    quotes of data/kb/cex.yaml (which cite the same posts by id)."""
    posts = {p["id"]: p["url"] for p in kb.get("posts", [])}
    quotes = defaultdict(list)
    for c in kb.get("concerns", []):
        for q in c.get("quotes", []):
            quotes[posts[q["post"]]].append(q["text"])
    for q in kb.get("open_questions", []):
        quotes[posts[q["post"]]].append(q["text"])
    for q in (cex_kb or {}).get("quotes", []):
        quotes[posts[q["post"]]].append(q["text"])
    return dict(quotes), posts


def _paragraphs(text):
    """Paragraphs and list items of a Markdown text (lib/md.ts blocks), without headings and blockquotes."""
    out, para = [], []
    for line in text.splitlines() + [""]:
        s = line.strip()
        starts_block = not s or s.startswith(("#", ">", "|")) or re.match(r"(-|\d+\.) ", s)
        if starts_block and para:
            out.append(" ".join(para))
            para = []
        if re.match(r"(-|\d+\.) ", s):
            para = [s]
        elif s and not s.startswith(("#", ">", "|")):
            para.append(s)
    return out


def _blockquotes(text):
    """[(line number, text)] of each run of consecutive '>' lines."""
    out, run, start = [], [], 0
    for n, line in enumerate(text.splitlines() + [""], 1):
        if line.strip().startswith(">"):
            if not run:
                start = n
            run.append(re.sub(r"^>\s?", "", line.strip()))
        elif run:
            out.append((start, " ".join(run)))
            run = []
    return out


def _quote_problems(meta, texts, quotes, posts):
    out = []
    verified = defaultdict(list)
    for url, items in quotes.items():
        verified[url] += [normalise(q) for q in items]
    for q in meta.get("quotes", []):
        if q["post"] not in posts:
            out.append(f"quotes: unknown post {q['post']!r}")
            continue
        verified[posts[q["post"]]].append(normalise(q["text"]))
    for lang, text in texts.items():
        for line, body in _blockquotes(text):
            body = normalise(body)
            urls = [url for url, items in verified.items() if any(body in q for q in items)]
            if not urls:
                out.append(f"{lang}.md:{line}: blockquote not in a verified quote")
            elif not any(f"]({url})" in text for url in urls):
                out.append(f"{lang}.md:{line}: blockquote source {urls[0]} is not linked")
        if lang != "en":
            continue
        for para in _paragraphs(text):
            linked = [u for u in re.findall(r"\]\((https://[^)\s]+)\)", para) if u.startswith(VITALIK)]
            if not linked:
                continue
            for m in _QUOTE.finditer(para):
                span = normalise(m.group(1) or m.group(2))
                if len(span.split()) < 4:
                    continue
                if not any(span in q for url in linked for q in verified.get(url, [])):
                    line = text.count("\n", 0, text.find(para.split(" ")[0])) + 1
                    out.append(f"en.md:{line}: quote not in a verified passage of {', '.join(linked)}: {span[:60]!r}")
    return out


def problems(meta, texts, data: Export, page_ids, known, quotes=None, posts=None, slugs=None):
    """Every mismatch between one article and the export. `known(kind, id)` says whether a project, library or
    primitive id exists; `quotes`/`posts` come from kb_quotes (the verified Vitalik passages); `slugs` are the
    existing article slugs (None skips the article-link check)."""
    out = []
    facts = meta["facts"]
    for f in facts:
        value, problem = fact_problem(f, data)
        if problem:
            out.append(problem)
        elif value != f["value"]:
            out.append(f"fact {f['id']}: data says {value}, article says {f['value']}")
        for lang, text in texts.items():
            if f"]({f['link']})" not in text:
                out.append(f"fact {f['id']}: {lang}.md has no link to {f['link']}")
            elif not any(f["value"] in label for label, target in _LINK.findall(text) if target == f["link"]):
                out.append(f"fact {f['id']}: {lang}.md does not print {f['value']} in a link to {f['link']}")
    literals = {l["text"] for l in meta["literals"]}
    values = {f["value"].rstrip("%") for f in facts}
    for field in ("title", "summary"):
        for lang in LANGS:
            text = (meta.get(field) or {}).get(lang, "")
            allowed = [m.span() for lit in literals for m in re.finditer(re.escape(lit), text)]
            allowed += [m.span() for m in _DATE.finditer(text)]
            for m in _DIGITS.finditer(text):
                if m.group() in values or any(a <= m.start() and m.end() <= b for a, b in allowed):
                    continue
                out.append(f"{field}.{lang}: number {m.group()!r} is neither a fact value nor a literal")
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
            link_values = {f["value"].rstrip("%") for f in facts if f["link"] == m.group(2)}
            if link_values:
                fact_labels.append((*m.span(1), link_values))
        for m in _DIGITS.finditer(text):
            if any(a <= m.start() and m.end() <= b for a, b in allowed):
                continue
            line = text.count("\n", 0, m.start()) + 1
            label = next((v for a, b, v in fact_labels if a <= m.start() and m.end() <= b), None)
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
            if page == "articles":
                if ident and slugs is not None and unquote(ident) not in slugs:
                    out.append(f"link {target}: unknown article {unquote(ident)!r}")
                continue
            refs_ = [(page, unquote(ident))] if ident else []
            refs_ += [(dict(lib="library", project="project", algo="primitive")[k], v)
                      for k, v in parse_qsl(query) if k in ("lib", "project", "algo")]
            for kind, value in refs_:
                if kind in ("project", "library", "primitive") and not known(kind, value):
                    out.append(f"{lang}.md: link {target}: unknown {kind} {value!r}")
        for target in re.findall(r"\]\(([^)\s]+)\)", text):
            if not (target.startswith("site:") or target.startswith("https://")):
                out.append(f"{lang}.md: link {target}: only site: and https:// links are allowed")
    out += _qualifier_problems(meta, texts)
    if quotes is not None:
        out += _quote_problems(meta, texts, quotes, posts or {})
    for page in meta["sections"]:
        if page not in page_ids:
            out.append(f"sections: unknown page {page!r}")
    return out
