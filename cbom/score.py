"""Failure-scenario scoring (design section 6): Q, S, F, C, R, grade, factor rows and explanations.

`score_all(db, config)` reads one compiled catalogue (an sqlite3 connection) and returns the rows of
project_scores, score_factors and project_explanations plus the meta values. It never writes to the
database and reads no files, clock or environment; every ordering has a full sort key, so the same
database and configuration always give the same rows.

`check_config(config, db)` is the semantic half of the data/kb/scoring.yaml check. validate.compile_catalogue
runs the JSON schema first, then this, and turns the returned (key_path, message) pairs into path:line errors.

Model in brief (all constants in scoring.yaml):
  exposure e = (algorithm a, zone w); u(e) = max usage probability of the evidence at w;
  I(e) = role_weight(a) x zone_weight(w); d(e) = u x I. Only u >= min_usage and d >= min_damage count.
  Q  one common-cause quantum event:   Q = lambda_quantum x D_Q
  S  one event per sole external library L:   S = combine(lambda_library x D_L)
  F  one event per fragility cause (nested levels for shared causes):   F = combine(E_h)
  R  = combine(Q, S, F); grade = nearest reference profile; C = weighted scan coverage.
"""
import json
from collections import defaultdict
from dataclasses import dataclass, field
from urllib.parse import unquote

from cbom import explain

GRADES = ("A", "B", "C", "D", "E")
STATUSES = ("scored", "provisional", "unconfirmed", "unscored")
SCOPES = ("full", "sdk_only")
DIMENSIONS = ("Q", "S", "F", "C")
DIRECT_DEP_TYPES = {"direct", "unresolved", "submodule", "vendored"}
# Independent evidence classes used by `corrob` (design section 6.7).
KIND_CLASS = {"claim": "claim", "onchain": "onchain", "dep_direct": "dep", "dep_multi": "dep",
              "dep_transitive": "dep", "source": "source"}
SHOR_CODE = {"sign": "q.shor_signature", "key_exchange": "q.shor_key_exchange"}
F_CODE = {"legacy": "f.legacy", "setup": "f.trusted_setup", "nonce": "f.nonce_reuse"}
# Risk tags that are their own per-algorithm fragility event, and the event-id prefix they use.
TAG_EVENTS = {"trusted_setup": "setup", "nonce_reuse_sensitive": "nonce"}
# Coverage gaps weighted by lost coverage, then the qualitative ones (design section 6.10).
GAP_ORDER = ("c.inactive_repos", "c.no_code_scan", "c.dep_incomplete", "c.unsupported_manifest",
             "c.skipped_manifest", "c.no_corroboration", "c.no_anchor", "c.closed_source_component")

SCORE_COLUMNS = ("project_id", "scoring_version", "status", "scope", "q", "s", "f", "c", "r", "q_exposure",
                 "q_surface", "grade", "confidence", "readiness", "corrob", "anchor")
FACTOR_COLUMNS = ("project_id", "dimension", "rank", "code", "event_id", "algo_id", "lib_id", "algos",
                  "probability", "contribution", "functions")
EXPLANATION_COLUMNS = ("project_id", "lang", "section", "position", "text", "refs")


@dataclass
class ScoreRows:
    """Rows in the column order of SCORE_COLUMNS, FACTOR_COLUMNS and EXPLANATION_COLUMNS."""
    scores: list = field(default_factory=list)
    factors: list = field(default_factory=list)
    explanations: list = field(default_factory=list)
    meta: dict = field(default_factory=dict)


def combine(values):
    """Noisy-OR: probability that at least one of several independent events happens."""
    out = 1.0
    for x in values:
        out *= 1 - x
    return 1 - out


def anchors(config):
    """Reference R (0-1) of each grade: quantum baseline plus a number of standard issues (section 6.6)."""
    issue = (config["lambda_library"] * config["usage_probability"]["dep_direct"]
             * config["role_weight"]["Signature"] * config["zone_weight"]["node_client"])
    out = {"A": 0.0}
    for g in GRADES[1:]:
        out[g] = combine([config["lambda_quantum"]] + [issue] * config["grade_issues"][g])
    return out


def grade_table(config):
    """(anchor points with one decimal, upper cut of grades A-D in integer tenths of a point)."""
    a = anchors(config)
    points = {g: round(100 * a[g], 1) for g in GRADES}
    cuts = {GRADES[i]: round(1000 * (a[GRADES[i]] + a[GRADES[i + 1]]) / 2) for i in range(len(GRADES) - 1)}
    return points, cuts


def grade_of(r_points, cuts):
    """Grade of an R kept with one decimal; compared in integer tenths, R on a cut takes the worse grade."""
    tenths = round(r_points * 10)
    return next((g for g in GRADES[:-1] if tenths < cuts[g]), GRADES[-1])


def cause_code(tag):
    """Explanation code of the fragility event for one cause tag (f.cause_<first segment>)."""
    return "f.cause_" + tag.split("_")[0]


def config_codes(config):
    """{key_path: explanation code} for the codes that depend on the configuration, so validate can check
    that explain.yaml has a template for each."""
    codes = {("fragility_causes", tag): cause_code(tag) for tag in config["fragility_causes"]}
    codes.update({("fragility", "ai_math", status): "f." + status for status in config["fragility"]["ai_math"]})
    return codes


def check_config(config, db):
    """Semantic checks of a schema-valid scoring configuration; returns [(key_path, message)]."""
    problems, tags, prims = [], set(), set()
    for risk_tags, prim in db.execute("SELECT COALESCE(risk_tags, ''), primitive FROM algorithms ORDER BY algo_id"):
        tags.update(t for t in risk_tags.split(",") if t)
        prims.add(prim)
    for tag in config["fragility_causes"]:
        if tag not in tags:
            problems.append((("fragility_causes", tag), f"cause tag {tag!r} is not in any algorithm's risk_tags"))
    for i, prim in enumerate(config["pq_set"]["primitives"]):
        if prim not in prims:
            problems.append((("pq_set", "primitives", i), f"unknown primitive type {prim!r}"))
    for key in ("role_weight", "function_class"):
        for prim in sorted(prims - set(config[key])):
            problems.append(((key,), f"no entry for primitive type {prim!r}"))
    a = anchors(config)
    if any(a[x] >= a[y] for x, y in zip(GRADES, GRADES[1:])):
        problems.append((("grade_issues",), "reference profiles A-E must have strictly increasing R"))
    return problems


class _Catalogue:
    """Everything score_all needs, read once from the database."""

    def __init__(self, db, config):
        self.config = config
        self.algos = {}
        for aid, prim, q, ai, tags, name in db.execute(
                "SELECT algo_id, primitive, quantum_status, ai_math_status, COALESCE(risk_tags, ''), name "
                "FROM algorithms ORDER BY algo_id"):
            self.algos[aid] = dict(prim=prim, q=q, ai=ai, tags={t for t in tags.split(",") if t}, name=name)
        pq = config["pq_set"]
        self.pq = {a for a, v in self.algos.items() if v["q"] == pq["quantum_status"] and v["prim"] in pq["primitives"]}
        self.projects = [r[0] for r in db.execute("SELECT project_id FROM projects ORDER BY project_id")]
        self.repos, self.repos_of = {}, defaultdict(list)
        for rid, pid, url, purpose, active, lang in db.execute(
                "SELECT repo_id, project_id, repo_url, purpose, is_active, primary_lang FROM repositories ORDER BY repo_id"):
            self.repos[rid] = dict(pid=pid, name=url.removeprefix("https://github.com/").strip("/"), purpose=purpose,
                                   active=active, lang=lang)
            self.repos_of[pid].append(rid)
        self.snap = {rid: (status, skipped) for rid, status, skipped in db.execute(
            "SELECT repo_id, scan_status, skipped_manifest_count FROM scan_snapshots ORDER BY repo_id")}
        self.code_cov = {r[0] for r in db.execute(
            "SELECT DISTINCT repo_id FROM code_scan_coverage WHERE ',' || tiers || ',' LIKE '%,T2,%' ORDER BY repo_id")}
        self.onchain_projects = {r[0] for r in db.execute("SELECT DISTINCT project_id FROM onchain_targets ORDER BY 1")}
        self.lib_names = dict(db.execute("SELECT lib_id, name FROM crypto_libs ORDER BY lib_id"))
        self.multi_flag = dict(db.execute("SELECT lib_id, COALESCE(is_multi_algo, 0) FROM crypto_libs ORDER BY lib_id"))
        self.lib_algos = defaultdict(set)
        for lib, algo in db.execute("SELECT DISTINCT lib_id, algo_id FROM lib_algorithm_map ORDER BY 1, 2"):
            self.lib_algos[lib].add(algo)
        self._collect_units(db)

    def _collect_units(self, db):
        """Evidence units per project and algorithm (section 6.3), providers and library users (section 6.5)."""
        poly = set(self.config["polyfill_libs"])
        own_prefixes = tuple(self.config["own_impl_rule_prefixes"])
        self.units = defaultdict(lambda: defaultdict(set))   # pid -> algo -> {(kind, zone)}
        self.prov = defaultdict(lambda: defaultdict(set))    # pid -> algo -> providers
        self.users = defaultdict(set)                        # lib -> projects with a dep_direct unit
        self.libzones = defaultdict(lambda: defaultdict(set))  # pid -> (algo, lib) -> zones with a dep_direct unit
        self.t3_rules = defaultdict(set)                     # (pid, algo) -> T3 rule ids behind source units
        claims = db.execute("SELECT project_id, repo_id, algo_id FROM project_algo_claims "
                            "WHERE usage_context NOT LIKE 'planned%' ORDER BY claim_id").fetchall()
        claim_ok = defaultdict(set)
        for pid, rid, algo in claims:
            zone = self.repos[rid]["purpose"] if rid in self.repos else "protocol"
            self.units[pid][algo].add(("claim", zone))
            claim_ok[pid, rid].add(algo)
        for pid, algo in db.execute("SELECT DISTINCT project_id, algo_id FROM onchain_findings ORDER BY 1, 2"):
            self.units[pid][algo].add(("onchain", "protocol"))
        unreachable = {r[0] for r in db.execute("SELECT code_finding_id FROM reach_findings WHERE reachable = 0")}
        t3src = defaultdict(set)                             # repo -> algorithms with a source unit
        for fid, rid, algo, tier, rule, vendored in db.execute(
                "SELECT finding_id, repo_id, algo_id, tier, rule_id, is_vendored FROM code_findings "
                "WHERE scope = 'production' AND tier IN ('T0', 'T1', 'T3') ORDER BY finding_id"):
            repo = self.repos[rid]
            pid, zone = repo["pid"], repo["purpose"]
            if tier == "T0":
                self.units[pid][algo].add(("path", zone))
            elif tier == "T1":
                self.units[pid][algo].add(("search", zone))
            elif fid in unreachable:
                continue
            elif vendored:
                self.units[pid][algo].add(("dep_transitive", zone))
            else:
                self.units[pid][algo].add(("source", zone))
                self.t3_rules[pid, algo].add(rule)
                t3src[rid].add(algo)
                if rule.startswith(own_prefixes) or zone == "crypto_library":
                    self.prov[pid][algo].add("own:" + rid)
        dep_direct_repo = defaultdict(set)
        for rid, lib, dep_type in db.execute(
                "SELECT DISTINCT repo_id, package_purl, dep_type FROM repo_lib_deps "
                "WHERE scope = 'production' AND COALESCE(is_dev_dep, 0) = 0 ORDER BY 1, 2, 3"):
            repo = self.repos[rid]
            pid, zone = repo["pid"], repo["purpose"]
            multi = self.multi_flag.get(lib) == 1 or len(self.lib_algos[lib]) > 1
            polyfill = lib.startswith("pkg:npm/") and unquote(lib[len("pkg:npm/"):]) in poly
            for algo in sorted(self.lib_algos[lib]):
                if dep_type not in DIRECT_DEP_TYPES or polyfill:
                    kind = "dep_transitive"
                elif multi and not (algo in t3src[rid] or algo in claim_ok[pid, rid] or algo in claim_ok[pid, None]):
                    kind = "dep_multi"
                else:
                    kind = "dep_direct"
                self.units[pid][algo].add((kind, zone))
                if kind == "dep_direct":
                    self.prov[pid][algo].add(lib)
                    self.users[lib].add(pid)
                    dep_direct_repo[rid].add(algo)
                    self.libzones[pid][algo, lib].add(zone)
        for rid in sorted(t3src):
            for algo in sorted(t3src[rid] - dep_direct_repo[rid]):
                self.prov[self.repos[rid]["pid"]][algo].add("src:" + rid)


def _functions(items, fclass):
    """items [(damage, algo, zone)] -> {(class, zone): (damage, algo)} keeping the largest damage per function."""
    best = {}
    for x, algo, zone in items:
        f = (fclass(algo), zone)
        cur = best.get(f)
        if cur is None or x > cur[0] or (x == cur[0] and algo < cur[1]):
            best[f] = (x, algo)
    return best


def _union(best):
    return combine(x for x, _ in best.values())


def _top_functions(best, n=3):
    rows = sorted(((x, cls, zone, algo) for (cls, zone), (x, algo) in best.items()), key=lambda t: (-t[0], t[1], t[2]))
    return [dict(cls=cls, zone=zone, damage=x, algo=algo) for x, cls, zone, algo in rows[:n]]


def _algo_order(best_by_algo):
    """Algorithms of an event, by their largest damage, then algo_id."""
    return [a for a, _ in sorted(best_by_algo.items(), key=lambda kv: (-kv[1], kv[0]))]


def _score_project(cat, pid):
    cfg = cat.config
    ev, wh, ro = cfg["usage_probability"], cfg["zone_weight"], cfg["role_weight"]
    qs, fcls = cfg["quantum_strength"], cfg["function_class"]
    u_min, d_min = cfg["screening"]["min_usage"], cfg["screening"]["min_damage"]
    algos, pq = cat.algos, cat.pq

    def fclass(a):
        return fcls[algos[a]["prim"]]

    units = cat.units.get(pid, {})
    exp = {}
    for a in sorted(units):
        for kind, zone in units[a]:
            exp[a, zone] = max(exp.get((a, zone), 0.0), ev[kind])
    has_units = bool(exp)
    exp = {(a, w): u for (a, w), u in sorted(exp.items())
           if round(u, 6) >= u_min and round(u * ro[algos[a]["prim"]] * wh[w], 6) >= d_min}
    d = {(a, w): u * ro[algos[a]["prim"]] * wh[w] for (a, w), u in exp.items()}
    events, info = [], []

    # Q: one common-cause event; a PQ algorithm in the same function halves that function's damage.
    pq_funcs = {(fclass(a), w) for (a, w) in exp if a in pq}
    classical = {(fclass(a), w) for (a, w) in exp if a not in pq and qs[algos[a]["q"]] == 1}
    qterms = []
    for (a, w), de in d.items():
        v = qs[algos[a]["q"]] * de * (1 - (cfg["pq_mitigation"] if (fclass(a), w) in pq_funcs else 0))
        if v > 0:
            qterms.append((v, a, w))
    q_best = _functions(qterms, fclass)
    dq = _union(q_best)
    q = cfg["lambda_quantum"] * dq
    surface = len({(a, w) for v, a, w in qterms if qs[algos[a]["q"]] == 1})
    if q > 0:
        top = _top_functions(q_best)
        per_algo = {}
        for v, a, w in qterms:
            per_algo[a] = max(per_algo.get(a, 0.0), v)
        events.append(dict(dim="Q", code=SHOR_CODE.get(top[0]["cls"], "q.shor_other"), event_id="quantum", lib=None,
                           algos=_algo_order(per_algo), p=q, functions=top))

    # S: one event per sole external provider; PQ algorithms only give an informational row.
    lib_items = defaultdict(list)
    for (a, lib), zones in sorted(cat.libzones.get(pid, {}).items()):
        if cat.prov[pid][a] != {lib}:
            continue
        for w in sorted(zones):
            x = ev["dep_direct"] * ro[algos[a]["prim"]] * wh[w]
            if round(x, 6) < d_min:
                continue
            if a in pq:
                info.append(dict(dim="S", code="s.pq_single_lib", event_id=f"pq:{lib}:{a}", lib=lib, algos=[a],
                                 functions=_top_functions(_functions([(x, a, w)], fclass))))
            else:
                lib_items[lib].append((x, a, w))
    for lib in sorted(lib_items):
        best = _functions(lib_items[lib], fclass)
        per_algo = {}
        for x, a, w in lib_items[lib]:
            per_algo[a] = max(per_algo.get(a, 0.0), x)
        users = len(cat.users[lib])
        events.append(dict(dim="S", code="s.single_lib" if users >= 2 else "s.single_lib_sole", event_id=lib, lib=lib,
                           algos=_algo_order(per_algo), p=cfg["lambda_library"] * _union(best),
                           functions=_top_functions(best), users=users))

    # F: one event per cause; members with a larger likelihood fail first (nested levels, section 6.5).
    members = defaultdict(list)
    pq_watch = set()
    frag = cfg["fragility"]
    causes = list(cfg["fragility_causes"])
    for (a, w), de in d.items():
        meta = algos[a]
        rules = []
        if meta["tags"] & set(frag["legacy_tags"]):
            rules.append(("legacy:" + a, frag["legacy"]))
        lam = frag["ai_math"].get(meta["ai"], 0)
        if lam:
            cause = next((c for c in causes if c in meta["tags"]), None)
            rules.append(("cause:" + cause if cause else "math:" + a, lam))
        for tag, prefix in TAG_EVENTS.items():
            if tag in meta["tags"]:
                rules.append((f"{prefix}:{a}", frag["tags"][tag]))
        for eid, lam in rules:
            if a in pq:
                pq_watch.add(a)
            else:
                members[eid].append((lam, a, w, de))
    for eid in sorted(members):
        ms = members[eid]
        levels = sorted({m[0] for m in ms}, reverse=True) + [0.0]
        e = 0.0
        for k in range(len(levels) - 1):
            e += (levels[k] - levels[k + 1]) * _union(_functions([(de, a, w) for lam, a, w, de in ms if lam >= levels[k]], fclass))
        best = _functions([(de, a, w) for lam, a, w, de in ms], fclass)
        per_algo = {}
        for lam, a, w, de in ms:
            per_algo[a] = max(per_algo.get(a, 0.0), de)
        kind, key = eid.split(":", 1)
        if kind == "cause":
            code = cause_code(key)
        elif kind == "math":
            code = "f." + algos[key]["ai"]
        else:
            code = F_CODE[kind]
        events.append(dict(dim="F", code=code, event_id=eid, lib=None, algos=_algo_order(per_algo), p=e,
                           functions=_top_functions(best)))
    for a in sorted(pq_watch):
        info.append(dict(dim="F", code="f.pq_watch", event_id="pq:" + a, lib=None, algos=[a], functions=[]))

    s = combine(e["p"] for e in events if e["dim"] == "S")
    f = combine(e["p"] for e in events if e["dim"] == "F")
    r = combine([q, s, f])
    for e in events:
        rest = {dim: combine(x["p"] for x in events if x["dim"] == dim and x is not e) for dim in ("S", "F")}
        without = combine([0.0 if e["dim"] == "Q" else q, rest["S"], rest["F"]])
        e["delta"] = 100 * (r - without)

    # C: weighted scan coverage; the gaps say how many points each missing piece costs.
    cov_cfg = cfg["coverage"]
    dd, dc = cov_cfg["detect_dep"], cov_cfg["detect_code"]
    norm = combine([dd, dc])
    repos = cat.repos_of.get(pid, [])
    anchor = any(kind in ("claim", "onchain") for a in units for kind, _ in units[a])
    gaps = defaultdict(lambda: dict(loss=0.0, count=0, repo=None))
    if repos:
        wsum = sum(wh[cat.repos[r]["purpose"]] for r in repos)
        total = 0.0
        for rid in repos:
            repo, (status, skipped) = cat.repos[rid], cat.snap.get(rid, (None, 0))
            weight = wh[repo["purpose"]]
            s_dep = 1.0 if status == "complete" and not skipped else 0.5 if status in ("complete", "partial", "no_manifest") else 0.0
            s_code = 1.0 if rid in cat.code_cov else 0.0
            cov = combine([dd * s_dep, dc * s_code]) / norm
            total += weight * cov
            if repo["purpose"] == "node_client" and repo["lang"] in cfg["closed_source_langs"]:
                gaps["c.closed_source_component"]["count"] += 1
                gaps["c.closed_source_component"]["repo"] = gaps["c.closed_source_component"]["repo"] or rid
            if repo["active"] == 0:
                gaps["c.inactive_repos"]["loss"] += weight * (1 - cov)
                gaps["c.inactive_repos"]["count"] += 1
                continue
            if not s_code:
                gaps["c.no_code_scan"]["loss"] += weight * (combine([dd * s_dep, dc]) / norm - cov)
                gaps["c.no_code_scan"]["count"] += 1
            if s_dep < 1:
                code = ("c.skipped_manifest" if status == "complete" else
                        "c.unsupported_manifest" if status == "no_manifest" else "c.dep_incomplete")
                gaps[code]["loss"] += weight * (combine([dd, dc * s_code]) / norm - cov)
                gaps[code]["count"] += 1
        c = 100 * total / wsum
        for g in gaps.values():
            g["loss"] = 100 * g["loss"] / wsum
    else:
        c = float(cov_cfg["no_repo_with_anchor"]) if anchor else 0.0
    core = cfg["core_exposure"]
    crit = sorted({a for (a, w), de in d.items() if ro[algos[a]["prim"]] >= core["min_role_weight"]
                   and round(de, 6) >= core["min_damage"]})
    corrob = (sum(len({KIND_CLASS[k] for k, _ in units[a] if k in KIND_CLASS}) >= 2 for a in crit) / len(crit)
              if crit else 0.0)
    if crit and round(corrob, 6) < cfg["confidence"]["high_corroboration"]:
        gaps["c.no_corroboration"]["count"] = 1
    if not anchor:
        gaps["c.no_anchor"]["count"] = 1
    c1 = round(c, 1)
    conf_cfg = cfg["confidence"]
    if c1 >= conf_cfg["high_coverage"] and (round(corrob, 6) >= conf_cfg["high_corroboration"] or anchor):
        confidence = "high"
    elif c1 >= conf_cfg["medium_coverage"]:
        confidence = "medium"
    else:
        confidence = "low"
    gap_rows = sorted(((round(g["loss"], 9), code) for code, g in gaps.items() if g["loss"] > 1e-12 or g["count"]),
                      key=lambda t: (-t[0], GAP_ORDER.index(t[1])))
    if not has_units:
        status = "unscored"
    elif not exp:
        status = "unconfirmed"
    elif confidence == "low":
        status = "provisional"
    else:
        status = "scored"
    scope = ("sdk_only" if repos and all(cat.repos[r]["purpose"] in cfg["sdk_only_purposes"] for r in repos)
             and pid not in cat.onchain_projects else "full")
    r1 = round(100 * r, 1)
    grade = grade_of(r1, cat.cuts) if status == "scored" else None

    score_row = (pid, cfg["scoring_version"], status, scope, round(100 * q, 1), round(100 * s, 1), round(100 * f, 1),
                 c1, r1, round(100 * dq, 1), surface, grade, confidence, int(bool(pq_funcs & classical)),
                 round(corrob, 3), int(anchor))

    # Factor rows: events by contribution, at most max_event_rows per dimension, then informational rows.
    factor_rows = []
    order = lambda e: (-round(e["delta"], 9), e["event_id"])
    for dim in ("Q", "S", "F"):
        rows = sorted((e for e in events if e["dim"] == dim), key=order)[:cfg["max_event_rows"]]
        rows += sorted((e for e in info if e["dim"] == dim), key=lambda e: e["event_id"])[:cfg["max_info_rows"]]
        for rank, e in enumerate(rows, 1):
            factor_rows.append((pid, dim, rank, e["code"], e["event_id"], e["algos"][0] if len(e["algos"]) == 1 else None,
                                e["lib"], json.dumps(e["algos"]), round(e.get("p", 0.0), 3),
                                round(e.get("delta", 0.0), 3),
                                json.dumps([{"class": x["cls"], "zone": x["zone"], "damage": round(x["damage"], 3)}
                                            for x in e["functions"]], separators=(",", ":"))))
    for rank, (loss, code) in enumerate(gap_rows, 1):
        factor_rows.append((pid, "C", rank, code, code, None, None, "[]", None, round(loss, 3), "[]"))

    ctx = dict(project_id=pid, status=status, grade=grade, scope=scope, confidence=confidence,
               readiness=bool(pq_funcs & classical), surface=surface, dq=dq, events=events, info=info,
               gaps=[dict(code=code, loss=loss, count=gaps[code]["count"], repo=gaps[code]["repo"]) for loss, code in gap_rows],
               algo_names={a: v["name"] for a, v in algos.items()}, lib_names=cat.lib_names,
               repo_names={rid: cat.repos[rid]["name"] for rid in repos}, material=cfg["material_points"])
    return score_row, factor_rows, ctx


def score_all(db, config):
    """Score every project of a compiled catalogue. `config` is the checked data/kb/scoring.yaml;
    when it carries the checked data/kb/explain.yaml under "explain", explanations are generated too."""
    cat = _Catalogue(db, config)
    points, cat.cuts = grade_table(config)
    out = ScoreRows(meta=dict(scoring_version=config["scoring_version"],
                              grade_anchors=points, grade_cuts={g: v / 10 for g, v in cat.cuts.items()}))
    templates = config.get("explain")
    # Events beyond max_event_rows per project and dimension are not stored as factor rows (v6 design-5 R3).
    dropped = dict(Q=0, S=0, F=0)
    for pid in cat.projects:
        score_row, factor_rows, ctx = _score_project(cat, pid)
        out.scores.append(score_row)
        out.factors.extend(factor_rows)
        for dim in dropped:
            dropped[dim] += max(0, sum(1 for e in ctx["events"] if e["dim"] == dim) - config["max_event_rows"])
        if templates:
            out.explanations.extend(explain.generate(templates, ctx))
    out.meta["dropped_events"] = dropped
    return out
