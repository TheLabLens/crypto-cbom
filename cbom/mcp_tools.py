"""Read-only tools of the crypto-cbom MCP server (design section 8.4).

Every tool has a flat object `inputSchema` (no top-level oneOf/anyOf/allOf, which Claude's tool
interface rejects), an `outputSchema`, and a handler `handler(db, args) -> dict` that reads the
SQLite database built by `make build-db`. Scores and explanations are read as stored; nothing is
recomputed. Handlers raise InvalidParams (JSON-RPC -32602) or NotFound (an `isError` result
without `structuredContent`, so SDK clients do not check it against the outputSchema).
All SQL is parameterised. This module must not import pipelines/ or cbom.scan.
"""
import difflib
import json
from collections import Counter, defaultdict
from urllib.parse import quote

from jsonschema import Draft202012Validator

from cbom.explain import plain
from cbom.score import GRADES, SCOPES, STATUSES
from cbom.site import TAXONOMY

SECTIONS = ("grade", "stuck", "affected", "fragile", "certainty")
DIMENSIONS = ("Q", "S", "F", "C")
KINDS = ("project", "primitive", "library")
LANGS = ("en", "zh")
# Same values as schema/libs.schema.json pkg_ecosystem (tests/test_mcp.py keeps them in sync).
ECOSYSTEMS = ("cargo", "golang", "npm", "pypi", "cpp", "solidity", "maven", "cocoapods")
# primitives_by_purpose groups that are not repository purposes.
PROJECT_WIDE, ONCHAIN = "project", "onchain"
EVIDENCE_LINKS = 3
TOP_EVENTS = 5
TOP_LIBRARIES = 10
SUGGESTIONS = 5
SINGLE_POINT_CODES = ("s.single_lib", "s.single_lib_sole")


class InvalidParams(Exception):
    """Arguments that do not fit the tool (JSON-RPC -32602); `path` names the field."""

    def __init__(self, path, message):
        super().__init__(message)
        self.path, self.message = list(path), message


class NotFound(Exception):
    """An unknown id: reported as an isError result with close matches."""

    def __init__(self, message, suggestions):
        super().__init__(message)
        self.message, self.suggestions = message, suggestions

    def payload(self):
        return dict(error="not_found", message=self.message, suggestions=self.suggestions)


# ---------- schema helpers ----------

def _obj(properties, required=(), extra=False):
    return dict(type="object", properties=properties, required=list(required), additionalProperties=extra)


def _arr(items):
    return dict(type="array", items=items)


STR, INT, NUM, BOOL = dict(type="string"), dict(type="integer"), dict(type="number"), dict(type="boolean")
OPT_STR, OPT_INT, OPT_NUM = dict(type=["string", "null"]), dict(type=["integer", "null"]), dict(type=["number", "null"])
STR_LIST = _arr(STR)
PROJECT_ID = dict(type="string", minLength=1, maxLength=100, description="project id, e.g. ethereum")
COUNTS = dict(type="object", additionalProperties=INT)

FUNCTION = _obj(dict(**{"class": STR}, zone=STR, damage=NUM), ["class", "zone", "damage"])
EVENT = _obj(dict(dimension=dict(enum=["Q", "S", "F"]), event_id=STR, code=STR, algo_id=OPT_STR, lib_id=OPT_STR,
                  algos=STR_LIST, probability=OPT_NUM, contribution=NUM, functions=_arr(FUNCTION)),
             ["dimension", "event_id", "code", "algos", "probability", "contribution", "functions"])
GAP = _obj(dict(code=STR, event_id=STR, contribution=NUM), ["code", "event_id", "contribution"])
DIMS = _obj({d: NUM for d in DIMENSIONS}, DIMENSIONS)
GRADE = dict(type=["string", "null"], enum=[*GRADES, None])
SCORE_FIELDS = dict(grade=GRADE, grade_meaning=OPT_STR, confidence=dict(enum=["high", "medium", "low"]),
                    status=dict(enum=list(STATUSES)), scope=dict(enum=list(SCOPES)), r=NUM, dimensions=DIMS,
                    q_exposure=NUM, q_surface=INT, readiness=BOOL, scoring_version=INT)
SCORES = _obj(dict(SCORE_FIELDS, events=_arr(EVENT)), [*SCORE_FIELDS, "events"])
SCORES_RESULT = _obj(dict(project_id=STR, **SCORE_FIELDS, events=_arr(EVENT), coverage_gaps=_arr(GAP),
                          grading=_obj(dict(anchors=dict(type="object", additionalProperties=NUM),
                                            cuts=dict(type="object", additionalProperties=NUM)), ["anchors", "cuts"])),
                     ["project_id", *SCORE_FIELDS, "events", "coverage_gaps", "grading"])
PROJECT = _obj(dict(project_id=STR, name=STR, category=STR, ecosystem=OPT_STR, website_url=OPT_STR, docs_url=OPT_STR,
                    github_org=OPT_STR, description=OPT_STR), ["project_id", "name", "category"])
REPORT = _obj(dict(
    project=PROJECT, tags=STR_LIST,
    affiliations=_arr(_obj(dict(project=STR, relation=STR, direction=dict(enum=["out", "in"]), source_url=STR),
                           ["project", "relation", "direction", "source_url"])),
    repositories=_arr(_obj(dict(repo_id=STR, url=STR, role=STR, purpose=STR, language=OPT_STR, commit_sha=OPT_STR,
                                scan_status=OPT_STR, reachable=BOOL, notes=OPT_STR),
                           ["repo_id", "url", "role", "purpose", "reachable"])),
    scores=SCORES,
    explanation=_obj({s: STR_LIST for s in SECTIONS}, SECTIONS),
    primitives_by_purpose=_arr(_obj(dict(
        purpose=STR,
        primitives=_arr(_obj(dict(algo_id=STR, name=STR, quantum_status=STR, evidence=STR_LIST, links=STR_LIST),
                             ["algo_id", "name", "quantum_status", "evidence"]))), ["purpose", "primitives"])),
    single_points=_arr(_obj(dict(lib_id=STR, code=STR, algos=STR_LIST, contribution=NUM),
                            ["lib_id", "code", "algos", "contribution"])),
    security_leads=_arr(dict(type="object")),
), ["project", "tags", "affiliations", "repositories", "scores", "explanation", "primitives_by_purpose",
    "single_points", "security_leads"])
PRIMITIVE = _obj(dict(
    algorithm=_obj(dict(algo_id=STR, name=STR, family=STR, primitive=STR, params=OPT_STR, standard_ref=OPT_STR),
                   ["algo_id", "name", "family", "primitive"]),
    quantum_status=STR, ai_math_status=STR, risk_tags=STR_LIST, assumptions=OPT_STR, project_count=INT,
    by_category=COUNTS,
    top_libraries=_arr(_obj(dict(lib_id=STR, name=STR, ecosystem=STR, projects=INT),
                            ["lib_id", "name", "ecosystem", "projects"])),
), ["algorithm", "quantum_status", "ai_math_status", "risk_tags", "assumptions", "project_count", "by_category",
    "top_libraries"])
LIBRARY = _obj(dict(
    library=_obj(dict(lib_id=STR, name=STR, ecosystem=STR, repo_url=OPT_STR, is_multi_algo=BOOL, description=OPT_STR),
                 ["lib_id", "name", "ecosystem", "is_multi_algo"]),
    mappings=_arr(_obj(dict(algo_id=STR, module_or_feature=STR, confidence=STR, evidence_url=OPT_STR, notes=OPT_STR),
                       ["algo_id", "module_or_feature", "confidence"])),
    dependents=_arr(_obj(dict(project_id=STR, production=BOOL, scopes=STR_LIST, repos=STR_LIST, versions=STR_LIST),
                         ["project_id", "production", "scopes", "repos", "versions"])),
    single_point_for=_arr(_obj(dict(project_id=STR, code=STR, algos=STR_LIST, contribution=NUM),
                               ["project_id", "code", "algos", "contribution"])),
), ["library", "mappings", "dependents", "single_point_for"])
SEARCH = _obj(dict(
    results=_arr(_obj(dict(kind=dict(enum=list(KINDS)), id=STR, name=STR, category=OPT_STR, grade=GRADE),
                      ["kind", "id", "name"])),
    total=INT), ["results", "total"])
LISTING = _obj(dict(
    projects=_arr(_obj(dict(project_id=STR, name=STR, category=STR, tags=STR_LIST, grade=GRADE,
                            status=dict(type=["string", "null"]), scope=dict(type=["string", "null"]), r=OPT_NUM),
                       ["project_id", "name", "category", "tags", "grade", "status", "scope", "r"])),
    total=INT, offset=INT), ["projects", "total", "offset"])


# ---------- query helpers ----------

def _rows(db, sql, *args):
    cur = db.execute(sql, args)
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur]


def _one(db, sql, *args):
    rows = _rows(db, sql, *args)
    return rows[0] if rows else None


def _suggest(word, candidates):
    return difflib.get_close_matches(word, sorted(set(candidates)), n=SUGGESTIONS, cutoff=0.5)


def _has_table(db, name):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (name,)).fetchone() is not None


def _project(db, pid):
    row = _one(db, "SELECT * FROM projects WHERE project_id = ?", pid)
    if row is None:
        ids = [i for (i,) in db.execute("SELECT project_id FROM projects")]
        raise NotFound(f"unknown project_id {pid!r}", _suggest(pid, ids))
    return row


def _blob(repo_url, sha, path, line=None):
    if not (repo_url and sha and path):
        return None
    return f"{repo_url}/blob/{sha}/{quote(path, safe='/')}" + (f"#L{line}" if line else "")


def _explanation(db, pid, lang):
    out = {s: [] for s in SECTIONS}
    for section, text in db.execute("""SELECT section, text FROM project_explanations
                                       WHERE project_id = ? AND lang = ? ORDER BY section, position""", (pid, lang)):
        out[section].append(plain(text))
    return out


def _event(f):
    return dict(dimension=f["dimension"], event_id=f["event_id"], code=f["code"], algo_id=f["algo_id"],
                lib_id=f["lib_id"], algos=json.loads(f["algos"]), probability=f["probability"],
                contribution=f["contribution"], functions=json.loads(f["functions"]))


def _scores(db, pid, lang):
    """The stored score row with its explanation, Q/S/F events (largest contribution first) and C gaps."""
    row = _one(db, "SELECT * FROM project_scores WHERE project_id = ?", pid)
    if row is None:
        raise NotFound(f"no score stored for project {pid!r}; rebuild the database with `make build-db`", [])
    factors = _rows(db, """SELECT * FROM score_factors WHERE project_id = ?
                           ORDER BY CASE dimension WHEN 'Q' THEN 0 WHEN 'S' THEN 1 WHEN 'F' THEN 2 ELSE 3 END, rank""",
                    pid)
    events = sorted((f for f in factors if f["dimension"] != "C"),
                    key=lambda f: (-f["contribution"], DIMENSIONS.index(f["dimension"]), f["rank"]))
    explanation = _explanation(db, pid, lang)
    scores = dict(
        grade=row["grade"], grade_meaning=" ".join(explanation["grade"]) or None, confidence=row["confidence"],
        status=row["status"], scope=row["scope"], r=row["r"],
        dimensions=dict(Q=row["q"], S=row["s"], F=row["f"], C=row["c"]),
        q_exposure=row["q_exposure"], q_surface=row["q_surface"], readiness=bool(row["readiness"]),
        scoring_version=row["scoring_version"])
    gaps = [dict(code=f["code"], event_id=f["event_id"], contribution=f["contribution"])
            for f in factors if f["dimension"] == "C"]
    return scores, [_event(f) for f in events], gaps, explanation


# ---------- tools ----------

def search(db, args):
    query, limit = args["query"].lower(), args.get("limit", 10)
    kinds = args.get("kinds") or KINDS
    items = []
    if "project" in kinds:
        items += [("project", i, n, c, g) for i, n, c, g in db.execute(
            "SELECT p.project_id, p.name, p.category, s.grade FROM projects p LEFT JOIN project_scores s USING (project_id)")]
    if "primitive" in kinds:
        items += [("primitive", i, n, c, None) for i, n, c in db.execute(
            "SELECT algo_id, name, primitive FROM algorithms")]
    if "library" in kinds:
        items += [("library", i, n, c, None) for i, n, c in db.execute(
            "SELECT lib_id, name, pkg_ecosystem FROM crypto_libs")]
    hits = []
    for kind, ident, name, category, grade in items:
        keys = (ident.lower(), name.lower())
        if any(k.startswith(query) for k in keys):
            rank = 0
        elif any(query in k for k in keys):
            rank = 1
        else:
            continue
        hits.append(((rank, KINDS.index(kind), len(name), ident),
                     dict(kind=kind, id=ident, name=name, category=category, grade=grade)))
    hits.sort(key=lambda h: h[0])
    return dict(results=[h[1] for h in hits[:limit]], total=len(hits))


def get_project_report(db, args):
    pid, lang, with_links = args["project_id"], args.get("lang", "en"), args.get("include_evidence", False)
    proj = _project(db, pid)
    tag_order = {t: i for i, t in enumerate(TAXONOMY["tags"])}
    tags = sorted((t for (t,) in db.execute("SELECT tag FROM project_tags WHERE project_id = ?", (pid,))),
                  key=lambda t: (tag_order.get(t, len(tag_order)), t))
    affiliations = [dict(project=a["related_project_id"], relation=a["relation"], direction="out", source_url=a["source_url"])
                    for a in _rows(db, """SELECT * FROM project_affiliations WHERE project_id = ?
                                          ORDER BY related_project_id, relation""", pid)]
    affiliations += [dict(project=a["project_id"], relation=a["relation"], direction="in", source_url=a["source_url"])
                     for a in _rows(db, """SELECT * FROM project_affiliations WHERE related_project_id = ?
                                           ORDER BY project_id, relation""", pid)]
    repos = _rows(db, """SELECT r.*, s.commit_sha, s.scan_status FROM repositories r
                         LEFT JOIN scan_snapshots s USING (repo_id) WHERE r.project_id = ? ORDER BY r.repo_id""", pid)
    # validate.py requires is_active: 0 for every repository whose verification status is not 200,
    # so is_active alone decides whether a repository can still be reached.
    repositories = [dict(repo_id=r["repo_id"], url=r["repo_url"], role=r["role"], purpose=r["purpose"],
                         language=r["primary_lang"], commit_sha=r["commit_sha"], scan_status=r["scan_status"],
                         reachable=r["is_active"] != 0, notes=r["notes"]) for r in repos]
    scores, events, _, explanation = _scores(db, pid, lang)
    scores["events"] = events[:TOP_EVENTS]
    single_points = [dict(lib_id=f["lib_id"], code=f["code"], algos=json.loads(f["algos"]), contribution=f["contribution"])
                     for f in _rows(db, f"""SELECT * FROM score_factors WHERE project_id = ? AND dimension = 'S'
                                            AND code IN ({','.join('?' * len(SINGLE_POINT_CODES))}) ORDER BY rank""",
                                    pid, *SINGLE_POINT_CODES)]
    leads = []
    if _has_table(db, "security_leads"):
        for lead in _rows(db, "SELECT * FROM security_leads WHERE project_id = ? ORDER BY published DESC, lead_id", pid):
            lead["reference_urls"] = json.loads(lead.get("reference_urls") or "[]")
            leads.append(lead)
    return dict(
        project={k: proj[k] for k in ("project_id", "name", "category", "ecosystem", "website_url", "docs_url",
                                      "github_org", "description")},
        tags=tags, affiliations=affiliations, repositories=repositories, scores=scores, explanation=explanation,
        primitives_by_purpose=_primitives_by_purpose(db, pid, with_links), single_points=single_points,
        security_leads=leads)


def _primitives_by_purpose(db, pid, with_links):
    """Primitives with production evidence, grouped by the purpose of the repository the evidence is in.
    Claims without a repository go under 'project', on-chain findings under 'onchain'."""
    found = defaultdict(lambda: defaultdict(lambda: dict(evidence=set(), links=[])))

    def add(purpose, algo, kind, url):
        entry = found[purpose][algo]
        entry["evidence"].add(kind)
        if with_links and url and url not in entry["links"] and len(entry["links"]) < EVIDENCE_LINKS:
            entry["links"].append(url)

    for purpose, url, algo, path, sha in db.execute(
            """SELECT r.purpose, r.repo_url, m.algo_id, d.manifest_path, d.scanned_commit_sha
               FROM repo_lib_deps d JOIN repositories r USING (repo_id)
               JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
               WHERE r.project_id = ? AND d.scope = 'production' AND COALESCE(d.is_dev_dep, 0) = 0
               ORDER BY r.repo_id, m.algo_id, d.manifest_path""", (pid,)):
        add(purpose, algo, "dependency", _blob(url, sha, path))
    for purpose, url, algo, tier, path, line, sha in db.execute(
            """SELECT r.purpose, r.repo_url, f.algo_id, f.tier, f.path, f.line, f.commit_sha
               FROM code_findings f JOIN repositories r USING (repo_id)
               WHERE r.project_id = ? AND f.scope = 'production'
                 AND (f.tier = 'T0' OR (f.tier = 'T3' AND f.is_vendored = 0 AND f.finding_id NOT IN (
                      SELECT code_finding_id FROM reach_findings WHERE reachable = 0)))
               ORDER BY f.tier DESC, r.repo_id, f.path, f.line""", (pid,)):
        add(purpose, algo, "source" if tier == "T3" else "path", _blob(url, sha, path, line))
    for purpose, algo, url in db.execute(
            """SELECT r.purpose, c.algo_id, c.evidence_url FROM project_algo_claims c
               LEFT JOIN repositories r ON r.repo_id = c.repo_id WHERE c.project_id = ? ORDER BY c.claim_id""", (pid,)):
        add(purpose or PROJECT_WIDE, algo, "claim", url)
    for (algo,) in db.execute("SELECT DISTINCT algo_id FROM onchain_findings WHERE project_id = ?", (pid,)):
        add(ONCHAIN, algo, "onchain", None)
    names = {a: (n, q) for a, n, q in db.execute("SELECT algo_id, name, quantum_status FROM algorithms")}
    order = [*TAXONOMY["purposes"], PROJECT_WIDE, ONCHAIN]
    out = []
    for purpose in sorted(found, key=lambda p: (order.index(p) if p in order else len(order), p)):
        prims = []
        for algo, entry in sorted(found[purpose].items()):
            item = dict(algo_id=algo, name=names[algo][0], quantum_status=names[algo][1], evidence=sorted(entry["evidence"]))
            if with_links:
                item["links"] = entry["links"]
            prims.append(item)
        out.append(dict(purpose=purpose, primitives=prims))
    return out


def get_project_scores(db, args):
    pid = args["project_id"]
    _project(db, pid)
    scores, events, gaps, _ = _scores(db, pid, "en")
    meta = dict(db.execute("SELECT key, value FROM meta WHERE key IN ('grade_anchors', 'grade_cuts')"))
    return dict(project_id=pid, **scores, events=events, coverage_gaps=gaps,
                grading=dict(anchors=json.loads(meta.get("grade_anchors", "{}")),
                             cuts=json.loads(meta.get("grade_cuts", "{}"))))


def get_primitive_risk(db, args):
    algo = args["algo_id"]
    a = _one(db, "SELECT * FROM algorithms WHERE algo_id = ?", algo)
    if a is None:
        ids = [i for (i,) in db.execute("SELECT algo_id FROM algorithms")]
        raise NotFound(f"unknown algo_id {algo!r}", _suggest(algo, ids))
    # Projects with any evidence except non-production dependencies only (the explorer's count).
    projects = _rows(db, """
        SELECT project_id, category FROM projects WHERE project_id IN (
            SELECT project_id FROM project_algo_claims WHERE algo_id = ?
            UNION SELECT r.project_id FROM repo_lib_deps d JOIN repositories r USING (repo_id)
                  JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
                  WHERE m.algo_id = ? AND d.scope = 'production'
            UNION SELECT project_id FROM v_code_detected_algos WHERE algo_id = ? AND tier IN ('T0', 'T1', 'T3')
            UNION SELECT project_id FROM onchain_findings WHERE algo_id = ?)""", algo, algo, algo, algo)
    by_category = Counter(p["category"] for p in projects)
    libraries = _rows(db, """
        SELECT l.lib_id, l.name, l.pkg_ecosystem AS ecosystem, COALESCE(u.n, 0) AS projects
        FROM crypto_libs l LEFT JOIN (
            SELECT d.package_purl, COUNT(DISTINCT r.project_id) AS n FROM repo_lib_deps d JOIN repositories r USING (repo_id)
            WHERE d.scope = 'production' AND d.package_purl IN (SELECT lib_id FROM lib_algorithm_map WHERE algo_id = ?)
            GROUP BY d.package_purl) u ON u.package_purl = l.lib_id
        WHERE l.lib_id IN (SELECT lib_id FROM lib_algorithm_map WHERE algo_id = ?)
        ORDER BY projects DESC, l.lib_id LIMIT ?""", algo, algo, TOP_LIBRARIES)
    return dict(
        algorithm=dict(algo_id=a["algo_id"], name=a["name"], family=a["family"], primitive=a["primitive"],
                       params=a["curve_or_params"], standard_ref=a["standard_ref"]),
        quantum_status=a["quantum_status"], ai_math_status=a["ai_math_status"],
        risk_tags=[t for t in (a["risk_tags"] or "").split(",") if t], assumptions=a["math_assumption"],
        project_count=len(projects), by_category=dict(sorted(by_category.items(), key=lambda kv: (-kv[1], kv[0]))),
        top_libraries=libraries)


def get_library(db, args):
    lib_id, name, eco = args.get("lib_id"), args.get("name"), args.get("ecosystem")
    if not (lib_id is not None and name is None and eco is None) and not (lib_id is None and name and eco):
        raise InvalidParams(["lib_id"], "give either lib_id, or name and ecosystem")
    if lib_id is not None:
        lib = _one(db, "SELECT * FROM crypto_libs WHERE lib_id = ?", lib_id)
        if lib is None:
            ids = [i for (i,) in db.execute("SELECT lib_id FROM crypto_libs")]
            raise NotFound(f"unknown lib_id {lib_id!r}", _suggest(lib_id, ids))
    else:
        lib = _one(db, """SELECT * FROM crypto_libs WHERE pkg_ecosystem = ? AND lower(name) = lower(?)
                          ORDER BY name = ? DESC, lib_id LIMIT 1""", eco, name, name)
        if lib is None:
            names = [n for (n,) in db.execute("SELECT name FROM crypto_libs WHERE pkg_ecosystem = ?", (eco,))]
            raise NotFound(f"no {eco} library named {name!r}", _suggest(name, names))
    lid = lib["lib_id"]
    users = defaultdict(lambda: dict(scopes=set(), repos=set(), versions=set()))
    for pid, repo, scope, version in db.execute(
            """SELECT r.project_id, d.repo_id, d.scope, d.version FROM repo_lib_deps d
               JOIN repositories r USING (repo_id) WHERE d.package_purl = ?""", (lid,)):
        u = users[pid]
        u["scopes"].add(scope or "unknown")
        u["repos"].add(repo)
        if version:
            u["versions"].add(version)
    dependents = sorted((dict(project_id=pid, production="production" in u["scopes"], scopes=sorted(u["scopes"]),
                              repos=sorted(u["repos"]), versions=sorted(u["versions"])[:6]) for pid, u in users.items()),
                        key=lambda d: (not d["production"], d["project_id"]))
    single = [dict(project_id=f["project_id"], code=f["code"], algos=json.loads(f["algos"]), contribution=f["contribution"])
              for f in _rows(db, f"""SELECT * FROM score_factors WHERE dimension = 'S' AND lib_id = ?
                                     AND code IN ({','.join('?' * len(SINGLE_POINT_CODES))})
                                     ORDER BY contribution DESC, project_id""", lid, *SINGLE_POINT_CODES)]
    return dict(
        library=dict(lib_id=lid, name=lib["name"], ecosystem=lib["pkg_ecosystem"], repo_url=lib["repo_url"],
                     is_multi_algo=bool(lib["is_multi_algo"]), description=lib["description"]),
        mappings=_rows(db, """SELECT algo_id, module_or_feature, confidence, evidence_url, notes FROM lib_algorithm_map
                              WHERE lib_id = ? ORDER BY algo_id, module_or_feature""", lid),
        dependents=dependents, single_point_for=single)


def list_projects(db, args):
    where, params = [], []
    if "category" in args:
        where.append("p.category = ?")
        params.append(args["category"])
    if "purpose" in args:
        where.append("EXISTS (SELECT 1 FROM repositories r WHERE r.project_id = p.project_id AND r.purpose = ?)")
        params.append(args["purpose"])
    if "tag" in args:
        where.append("EXISTS (SELECT 1 FROM project_tags t WHERE t.project_id = p.project_id AND t.tag = ?)")
        params.append(args["tag"])
    if "grade" in args:
        where.append("s.grade = ?")
        params.append(args["grade"])
    if "scope" in args:
        where.append("s.scope = ?")
        params.append(args["scope"])
    rows = _rows(db, f"""SELECT p.project_id, p.name, p.category, s.grade, s.status, s.scope, s.r
                         FROM projects p LEFT JOIN project_scores s USING (project_id)
                         {'WHERE ' + ' AND '.join(where) if where else ''} ORDER BY p.project_id""", *params)
    offset, limit = args.get("offset", 0), args.get("limit", 50)
    page = rows[offset:offset + limit]
    tags = defaultdict(list)
    tag_order = {t: i for i, t in enumerate(TAXONOMY["tags"])}
    for pid, tag in db.execute("SELECT project_id, tag FROM project_tags"):
        tags[pid].append(tag)
    for row in page:
        row["tags"] = sorted(tags[row["project_id"]], key=lambda t: (tag_order.get(t, len(tag_order)), t))
    return dict(projects=page, total=len(rows), offset=offset)


TOOLS = [
    dict(name="search",
         description="Find projects, cryptographic primitives and libraries by id or name (case-insensitive; "
                     "prefix matches first). Returns ids to use with the other tools.",
         inputSchema=_obj(dict(
             query=dict(type="string", minLength=1, maxLength=100, description="text to look for, e.g. secp256k1"),
             kinds=dict(type="array", items=dict(enum=list(KINDS)), minItems=1, uniqueItems=True,
                        description="restrict to these kinds"),
             limit=dict(type="integer", minimum=1, maximum=50, default=10)), ["query"]),
         outputSchema=SEARCH, handler=search),
    dict(name="get_project_report",
         description="Report card of one project: score grade (A-E) and its meaning, the four dimensions "
                     "(Q quantum, S single points, F fragility, C evidence coverage), scope, plain-language "
                     "explanation in English or Chinese, repositories, primitives by repository purpose, "
                     "single-library dependencies and security leads.",
         inputSchema=_obj(dict(
             project_id=PROJECT_ID,
             lang=dict(enum=list(LANGS), default="en", description="language of the explanation"),
             include_evidence=dict(type="boolean", default=False,
                                   description="attach up to 3 evidence links per primitive")), ["project_id"]),
         outputSchema=REPORT, handler=get_project_report),
    dict(name="get_project_scores",
         description="Score details of one project: every Q/S/F event with probability and contribution, "
                     "coverage gaps behind C, and the grade anchors and cuts of this scoring version.",
         inputSchema=_obj(dict(project_id=PROJECT_ID), ["project_id"]),
         outputSchema=SCORES_RESULT, handler=get_project_scores),
    dict(name="get_primitive_risk",
         description="Risk profile of one cryptographic primitive: quantum and AI/math status, risk tags, "
                     "assumptions, how many projects use it by category, and the libraries most used for it.",
         inputSchema=_obj(dict(algo_id=dict(type="string", minLength=1, maxLength=100,
                                            description="algorithm id, e.g. ecdsa-secp256k1")), ["algo_id"]),
         outputSchema=PRIMITIVE, handler=get_primitive_risk),
    dict(name="get_library",
         description="One crypto library, given either lib_id (a PURL such as pkg:cargo/k256) or name and "
                     "ecosystem: the primitives it implements, the projects that depend on it and the projects "
                     "for which it is the only provider of a critical primitive.",
         inputSchema=_obj(dict(
             lib_id=dict(type="string", minLength=1, maxLength=300, description="PURL, e.g. pkg:cargo/k256"),
             name=dict(type="string", minLength=1, maxLength=200, description="package name; needs ecosystem"),
             ecosystem=dict(enum=list(ECOSYSTEMS), description="package ecosystem; needs name"))),
         outputSchema=LIBRARY, handler=get_library),
    dict(name="list_projects",
         description="List projects filtered by category, repository purpose, tag, grade or scope, "
                     "ordered by project id.",
         inputSchema=_obj(dict(
             category=dict(enum=TAXONOMY["categories"]), purpose=dict(enum=TAXONOMY["purposes"]),
             tag=dict(enum=TAXONOMY["tags"]), grade=dict(enum=list(GRADES)), scope=dict(enum=list(SCOPES)),
             limit=dict(type="integer", minimum=1, maximum=200, default=50),
             offset=dict(type="integer", minimum=0, default=0))),
         outputSchema=LISTING, handler=list_projects),
]
BY_NAME = {t["name"]: t for t in TOOLS}
VALIDATORS = {t["name"]: Draft202012Validator(t["inputSchema"]) for t in TOOLS}


def listing():
    """The tools/list entries (without the handlers)."""
    return [{k: t[k] for k in ("name", "description", "inputSchema", "outputSchema")} for t in TOOLS]


def _check(name, arguments):
    if not isinstance(name, str) or name not in BY_NAME:
        raise InvalidParams(["name"], f"unknown tool {name!r}; available: {', '.join(BY_NAME)}")
    if not isinstance(arguments, dict):
        raise InvalidParams(["arguments"], "arguments must be an object")
    errors = sorted(VALIDATORS[name].iter_errors(arguments), key=lambda e: (list(e.absolute_path), e.message))
    if errors:
        e = errors[0]
        path = list(e.absolute_path)
        if e.validator == "required":
            path += [p for p in e.validator_value if p not in e.instance][:1]
        elif e.validator == "additionalProperties":
            path += sorted(set(e.instance) - set(e.schema.get("properties", {})))[:1]
        raise InvalidParams(path, e.message)


def run(db, name, arguments):
    """Validate the arguments and run the tool: its result object, or NotFound / InvalidParams."""
    _check(name, arguments)
    return BY_NAME[name]["handler"](db, arguments)


def call_tool(db, name, arguments):
    """The tools/call result: structuredContent plus the same JSON as text, or an isError result
    whose only content is the not_found JSON. InvalidParams propagates (JSON-RPC -32602)."""
    try:
        data = run(db, name, arguments)
    except NotFound as exc:
        return dict(content=[dict(type="text", text=json.dumps(exc.payload(), ensure_ascii=False))], isError=True)
    return dict(content=[dict(type="text", text=json.dumps(data, ensure_ascii=False))], structuredContent=data,
                isError=False)
