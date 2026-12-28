"""funders.json for the Funders section (v6 design-5 §6).

Every ranking sums the risk points the scoring model already stores: one event counts `round(contribution, 1)`,
the value the project pages print (design-5 R2), and every total is a sum of those values. Libraries are ranked by
the points of the single-library (S) events of the projects that rely on them alone; research and engineering
directions by the points of the quantum (Q) and fragility (F) events data/kb/funders.yaml maps to them.
No new weight is introduced. Each stored Q/F event must match exactly one direction, or the export fails.
"""
import json
import statistics
from collections import Counter, defaultdict

from cbom.articles import PQ_IDS, WEB_PROD, max_version, normalise

VERSION = 1
S_CODES = ("s.single_lib", "s.single_lib_sole")
INFO_CODES = ("f.pq_watch",)
GRADES = ("A", "B", "C", "D", "E")
SHOR = "vulnerable_shor"


def _r(x):
    """Total rounded to 0.1, without float noise."""
    return round(x + 0.0, 1)


def _median(values):
    m = statistics.median(values)
    return int(m) if float(m).is_integer() else round(m, 1)


def _ranks(values):
    """Average ranks (1-based) with ties sharing their mean rank."""
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        for k in range(i, j + 1):
            ranks[order[k]] = (i + j) / 2 + 1
        i = j + 1
    return ranks


def spearman(xs, ys):
    """Spearman correlation with average ranks for ties."""
    rx, ry = _ranks(xs), _ranks(ys)
    mx, my = statistics.fmean(rx), statistics.fmean(ry)
    cov = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    var = (sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry)) ** 0.5
    return cov / var if var else 0.0


def matches(event, pattern):
    """An event id matches a pattern exactly, or by prefix when the pattern ends in ':'."""
    return event.startswith(pattern) if pattern.endswith(":") else event == pattern


def _norm_url(url):
    return (url or "").strip().lower().removesuffix("/").removesuffix(".git")


def _link(ln, concern_titles):
    """A direction link; a link to an Ethereum concern carries the concern's title for its label."""
    out = dict(page=ln["page"], query=ln.get("query", {}))
    concern = out["query"].get("concern")
    if concern is not None:
        if concern not in concern_titles:
            raise ValueError(f"funders.yaml: unknown concern {concern}")
        out["title"] = concern_titles[concern]
    return out


def build(db, kb, eth_kb, cex_kb, summary, libs_rows, deps, lib_versions, meta):
    """funders.json as a dict.
    kb: data/kb/funders.yaml; eth_kb / cex_kb: data/kb/ethereum.yaml and cex.yaml (quote sources);
    summary, libs_rows, deps, lib_versions: the exported summary.json, libs.json, deps.json, lib-versions.json;
    meta: the DB meta table as a dict."""
    algos = {a["id"]: a for a in summary["algorithms"]}
    shor = {a for a, v in algos.items() if v["quantum"] == SHOR}
    projects = {p["id"]: p for p in summary["projects"]}
    algo_ids = [a["id"] for a in summary["algorithms"]]
    lib_meta = {l["id"]: l for l in libs_rows}
    pkgs, dprojects = deps["pkgs"], deps["projects"]
    uses = defaultdict(dict)
    for li, pi, k in deps["uses"]:
        uses[pkgs[li]][dprojects[pi]] = k

    # ---------- libraries: single-library events ----------
    s_rows = db.execute(f"""SELECT lib_id, project_id, algos, functions, contribution FROM score_factors
                            WHERE dimension = 'S' AND code IN ({','.join('?' * len(S_CODES))})
                            ORDER BY lib_id, project_id, rank""", S_CODES).fetchall()
    per_lib = defaultdict(lambda: dict(points=0.0, alone=set(), algos=set(), fns=set(), shor=0))
    pairs_shor = points_shor = 0
    for lib, pid, row_algos, functions, contribution in s_rows:
        pts = round(contribution, 1)
        row_algos = json.loads(row_algos)
        try:
            fn = (json.loads(functions) or [{}])[0].get("class")
        except (ValueError, TypeError, AttributeError):
            fn = None
        x = per_lib[lib]
        x["points"] += pts
        x["alone"].add(pid)
        x["algos"] |= set(row_algos)
        if fn:
            x["fns"].add(fn)
        if set(row_algos) & shor:
            x["shor"] = 1
            pairs_shor += 1
            points_shor += pts
    repo_urls = {_norm_url(u) for (u,) in db.execute("SELECT repo_url FROM repositories")}

    def versions(lib):
        return max_version([v for row in lib_versions.get(lib, {}).values() for v in row.get("v", [])])

    libs = []
    for lib, x in per_lib.items():
        u = uses.get(lib, {})
        libs.append([lib, _r(x["points"]), len(x["alone"]), len(u), sum(1 for k in u.values() if k == 0),
                     sorted(x["algos"]), sorted(x["fns"]), x["shor"], versions(lib)])
    libs.sort(key=lambda r: (-r[1], r[0]))
    s_points = _r(sum(r[1] for r in libs))
    top10 = libs[:10]
    top10_points = _r(sum(r[1] for r in top10))
    prod_pairs = sum(len(l["projects"]) for l in libs_rows if l["algos"])
    prod_pairs_shor = sum(len(l["projects"]) for l in libs_rows if set(l["algos"]) & shor)
    repo_of = {r[0]: (lib_meta.get(r[0]) or {}).get("repo") for r in libs}

    pq_info = defaultdict(set)
    for lib, pid in db.execute("SELECT lib_id, project_id FROM score_factors WHERE code = 's.pq_single_lib'"):
        pq_info[lib].add(pid)
    pq_libs = []
    for l in libs_rows:
        pq = sorted(set(l["algos"]) & PQ_IDS)
        if not pq or not l["projects"]:
            continue
        u = uses.get(l["id"], {})
        pq_libs.append([l["id"], pq, len(u), sum(1 for k in u.values() if k == 0), versions(l["id"]),
                        sorted(pq_info.get(l["id"], ()))])
    pq_libs.sort(key=lambda r: (-r[2], r[0]))

    # ---------- directions: quantum and fragility events ----------
    sources = {}
    for c in eth_kb.get("concerns", []):
        for q in c["quotes"]:
            sources[(q["post"], normalise(q["text"]))] = q
    for q in eth_kb.get("open_questions", []):
        sources[(q["post"], normalise(q["text"]))] = q
    for q in (cex_kb or {}).get("quotes", []):
        sources[(q["post"], normalise(q["text"]))] = q
    qf_rows = db.execute(f"""SELECT project_id, event_id, contribution FROM score_factors
                             WHERE dimension IN ('Q', 'F') AND code NOT IN ({','.join('?' * len(INFO_CODES))})
                             ORDER BY project_id, dimension, rank""", INFO_CODES).fetchall()
    dirs = kb["directions"]
    by_dir = defaultdict(list)
    for pid, event, contribution in qf_rows:
        hit = [d["id"] for d in dirs if any(matches(event, p) for p in d["events"])]
        if not hit:
            raise ValueError(f"funders.yaml: event {event} matches no direction")
        if len(hit) > 1:
            raise ValueError(f"funders.yaml: event {event} matches {hit[0]} and {hit[1]}")
        by_dir[hit[0]].append((pid, event, round(contribution, 1)))
    category = {p["id"]: p["category"] for p in summary["projects"]}

    def prod_projects(dalgos):
        idx = {algo_ids.index(a) for a in dalgos if a in algo_ids}
        return sorted(p["id"] for p in summary["projects"] if any(i in idx and m & WEB_PROD for i, m in p["e"]))

    concern_titles = {c["id"]: c["title"] for c in eth_kb.get("concerns", [])}
    directions = []
    posts_cited = set()
    for d in dirs:
        for a in d["algos"]:
            if a not in algos:
                raise ValueError(f"funders.yaml: direction {d['id']}: unknown algorithm {a}")
        rows = by_dir.get(d["id"], [])
        prod = prod_projects(d["algos"])
        pts = defaultdict(float)
        ev = defaultdict(lambda: [set(), 0.0])
        for pid, event, p in rows:
            pts[pid] += p
            ev[event][0].add(pid)
            ev[event][1] += p
        cat_of = pts if d["events"] else prod
        cats = Counter(category.get(p, "Other") for p in cat_of)
        quotes = []
        for q in d.get("quotes", []):
            src = sources.get((q["post"], normalise(q["text"])))
            if src is None:
                raise ValueError(f"funders.yaml: direction {d['id']}: quote of {q['post']} not in ethereum.yaml or cex.yaml")
            quotes.append(dict(post=q["post"], text=src["text"], **({"gloss": src["gloss"]} if src.get("gloss") else {})))
            posts_cited.add(q["post"])
        directions.append(dict(
            id=d["id"], kind=d["kind"], title=d["title"], question=d["question"], gap=d["gap"],
            algos=sorted(d["algos"]), prod=len(prod),
            events=len(pts) if d["events"] else None,
            points=_r(sum(p for _, _, p in rows)) if d["events"] else None,
            by_event=sorted(([e, len(v[0]), _r(v[1])] for e, v in ev.items()), key=lambda r: (-r[2], r[0])),
            cats=sorted(([c, n] for c, n in cats.items()), key=lambda r: (-r[1], r[0])),
            projects=(sorted(([p, _r(v)] for p, v in pts.items()), key=lambda r: (-r[1], r[0])) if d["events"]
                      else [[p, None] for p in prod]),
            quotes=quotes, links=[_link(ln, concern_titles) for ln in d.get("links", [])],
        ))
    eth_q = {q["id"]: q for q in eth_kb.get("open_questions", [])}
    open_questions = []
    for qid in kb["open_questions"]:
        if qid not in eth_q:
            raise ValueError(f"funders.yaml: unknown open question {qid}")
        q = eth_q[qid]
        open_questions.append(dict(id=qid, title=q["title"], post=q["post"], text=q["text"]))
        posts_cited.add(q["post"])
    posts = [p for p in eth_kb.get("posts", []) if p["id"] in posts_cited]

    # ---------- grades and surface ----------
    graded = [p for p in summary["projects"] if p.get("score") and p["score"][5] is not None]
    libs_of = Counter(pid for l in libs_rows for pid in l["projects"])
    grades = []
    for gi, g in enumerate(GRADES):
        ps = [p for p in graded if p["score"][5] == gi]
        if not ps:
            grades.append([g, 0, None, None, None, None, None, None])
            continue
        grades.append([g, len(ps), _median([len(p["e"]) for p in ps]), _median([libs_of[p["id"]] for p in ps]),
                       _median([p["repos"] for p in ps]), _median([p["score"][1] for p in ps]),
                       _median([p["score"][2] for p in ps]), _median([p["score"][3] for p in ps])])
    grade_cats = {}
    for cat in summary["taxonomy"]["categories"]:
        row = [sum(1 for p in graded if p["category"] == cat and p["score"][5] == gi) for gi in range(len(GRADES))]
        if sum(row):
            grade_cats[cat] = row
    constants = json.loads(meta.get("scoring_constants", "{}"))
    q_ceiling = round(100 * constants.get("lambda_quantum", 0.3))

    counts = dict(
        libs=len(libs), pairs=len(s_rows), s_points=s_points, s_points_shor=_r(points_shor), s_pairs_shor=pairs_shor,
        s_share_shor=_r(100 * points_shor / s_points) if s_points else 0.0,
        top10_points=top10_points, top10_share=_r(100 * top10_points / s_points) if s_points else 0.0,
        top10_go=sum(1 for r in top10 if r[0].startswith("pkg:golang/")),
        prod_pairs=prod_pairs, prod_pairs_shor=prod_pairs_shor,
        prod_share_shor=_r(100 * prod_pairs_shor / prod_pairs) if prod_pairs else 0.0,
        pq_libs=len(pq_libs), directions=len(directions),
        directions_measured=sum(1 for d in directions if d["points"] is not None),
        open_questions=len(open_questions), events=len(qf_rows),
        graded=len(graded), q_ceiling=sum(1 for p in graded if p["score"][1] >= q_ceiling),
        spearman=round(spearman([p["score"][0] for p in graded], [len(p["e"]) for p in graded]), 2),
        with_repo_url=sum(1 for r in libs if repo_of[r[0]]),
        upstream_known=sum(1 for r in libs if repo_of[r[0]] and _norm_url(repo_of[r[0]]) in repo_urls),
    )
    dropped = json.loads(meta["dropped_events"]) if meta.get("dropped_events") else None
    if dropped is not None:
        counts.update(dropped_s=dropped.get("S", 0), dropped_f=dropped.get("F", 0))
    else:
        print("funders: no dropped_events in meta")
    frag = constants.get("fragility", {})
    return dict(
        version=VERSION, checked=kb["checked"], counts=counts,
        constants=dict(lambda_quantum=constants.get("lambda_quantum"), lambda_library=constants.get("lambda_library"),
                       min_usage=constants.get("screening", {}).get("min_usage"),
                       min_damage=constants.get("screening", {}).get("min_damage"),
                       max_event_rows=constants.get("max_event_rows"),
                       fragility=dict(legacy=frag.get("legacy"), trusted_setup=frag.get("tags", {}).get("trusted_setup"),
                                      nonce=frag.get("tags", {}).get("nonce_reuse_sensitive"),
                                      parameter_sensitive=frag.get("ai_math", {}).get("parameter_sensitive"),
                                      exploratory_watch=frag.get("ai_math", {}).get("exploratory_watch")),
                       role_weight=constants.get("role_weight", {})),
        libs=libs, pq_libs=pq_libs, directions=directions, open_questions=open_questions,
        grades=grades, grade_cats=grade_cats, gaps=kb["gaps"],
        posts=[dict(id=p["id"], title=p["title"], date=p["date"], url=p["url"]) for p in posts],
    )
