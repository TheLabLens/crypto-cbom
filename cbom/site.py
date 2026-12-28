"""`cbom export site`: write the sharded JSON the explorer loads.

Layout under the output directory (default web/public/data):
  summary.json          catalogue, per-project evidence masks, lenses, headline counts
  libs.json             crypto libraries with mapped primitives and the projects that use them
  project/<id>.json     one project: sources, components, evidence per primitive, score and explanations
  methodology.json      benchmark scores, scan coverage, scoring method (meta, incl. the scoring constants)
  glossary.json         bilingual glossary (data/kb/glossary.yaml)
  lib-versions.json     per library and production dependent: versions seen in manifests (as in the shard)
                        and `alone: true` for every pair that relies on the library alone (all S rows)
  deps.json             production dependency structure for the builders section: use kind per (library, project),
                        lockfile parent->child edges per repository, and every S row that relies on one library
  ethereum.json         Ethereum section: project groups and Vitalik's concerns mapped to projects (cbom/ethereum.py)
  cex.json              Exchanges & custody section: members, claim roles, schemes, threshold and reserves code (cbom/cex.py)
  funders.json          Funders section: libraries and research directions ranked by model risk points (cbom/funders.py)
  articles.json         article index; articles/<slug>.<lang>.md the article texts (cbom/articles.py)

Evidence masks are bit sets per (project, primitive):
  1 official claim, 2 production dependency, 4 non-production dependency only,
  8 T0 path rule, 16 confirmed source match (T3), 32 on-chain finding, 64 remote search match (T1).
"""
import gzip
import json
import re
import shutil
import statistics
import sqlite3
from collections import Counter, defaultdict
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

import yaml

from cbom.bench import build_report
from cbom.paths import DATA, DIST, ROOT, SCHEMA, SQLITE_DB
from cbom.score import GRADES, SCOPES, STATUSES

CLAIM, DEP, DEP_NONPROD, PATH, SOURCE, ONCHAIN, SEARCH = 1, 2, 4, 8, 16, 32, 64
# Production evidence (claims and remote search hits alone do not count); same bits as web/src/lib/home.ts.
PRODUCTION = DEP | PATH | SOURCE | ONCHAIN
# Display order of the two classification axes; summary.projects[] refers to purposes and tags by index.
TAXONOMY = dict(
    categories=["L1", "L2", "Bridge", "DeFi", "CEX", "Wallet", "Custody", "Infra", "ZK", "Privacy", "Other"],
    purposes=["node_client", "contracts", "sdk", "wallet", "key_management", "proof_system", "crypto_library",
              "service", "other"],
    tags=["hardware_wallet", "proof_of_reserves", "mpc", "onchain_orderbook", "exchange_api", "account_abstraction",
          "archived_upstream"],
    relations=["operated_by", "built_by", "spun_out_of", "owned_by"],
)
LENS_DIR = ROOT / "queries" / "lenses"
MAX_EXAMPLES = 3
SINGLE_POINTS = 50
SECTIONS = ("grade", "stuck", "affected", "fragile", "certainty")


def _rows(db, sql, *args):
    cur = db.execute(sql, args)
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur]


def _blob(slug, sha, path, line=None):
    return f"https://github.com/{slug}/blob/{sha}/{quote(path, safe='/')}" + (f"#L{line}" if line else "")


def _write(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def _lenses(duck_path):
    import duckdb

    out = []
    with duckdb.connect(str(duck_path), read_only=True) as db:
        for sql_file in sorted(LENS_DIR.glob("*.sql")):
            text = sql_file.read_text()
            meta = dict(re.findall(r"^--\s*([a-z_]+):\s*(.+)$", text, re.M))
            hits = db.execute(text).fetchall()
            nodes = defaultdict(dict)
            for node_type, node_id, reason in hits:
                nodes[node_type].setdefault(node_id, reason)
            out.append(dict(
                id=meta["lens_id"], theme=meta.get("theme", "info"),
                title={"zh": meta.get("title"), "en": meta.get("title_en", meta.get("title"))},
                description={"zh": meta.get("description"), "en": meta.get("description_en", meta.get("description"))},
                nodes={k: [[i, r] for i, r in sorted(v.items())] for k, v in nodes.items()},
            ))
    return out


def _taxonomy():
    """TAXONOMY, checked against the enums of schema/project.schema.json so the two cannot drift."""
    props = json.loads((SCHEMA / "project.schema.json").read_text())["properties"]
    enums = dict(categories=props["category"]["enum"],
                 purposes=props["repositories"]["items"]["properties"]["purpose"]["enum"],
                 tags=props["tags"]["items"]["enum"],
                 relations=props["affiliations"]["items"]["properties"]["relation"]["enum"])
    for key, values in enums.items():
        if sorted(values) != sorted(TAXONOMY[key]):
            raise ValueError(f"site.TAXONOMY[{key!r}] differs from schema/project.schema.json")
    return TAXONOMY


def _evidence():
    """repo_id -> (verification HTTP status, archived on GitHub) from the latest verification records."""
    path = DATA / "scans" / "repository_evidence.jsonl"
    if not path.exists():
        return {}
    return {row["repo_id"]: (row["status"], bool(row.get("archived")))
            for row in map(json.loads, path.read_text().splitlines())}


def _scores(db):
    """Per-project score rows, factor rows and explanations as stored by build_db (nothing is recomputed)."""
    scores = {r["project_id"]: r for r in _rows(db, "SELECT * FROM project_scores")}
    factors = defaultdict(list)
    for f in _rows(db, """SELECT * FROM score_factors ORDER BY project_id,
                          CASE dimension WHEN 'Q' THEN 0 WHEN 'S' THEN 1 WHEN 'F' THEN 2 ELSE 3 END, rank"""):
        factors[f["project_id"]].append(dict(
            dim=f["dimension"], rank=f["rank"], code=f["code"], event=f["event_id"], algo=f["algo_id"], lib=f["lib_id"],
            algos=json.loads(f["algos"]), p=f["probability"], delta=f["contribution"], functions=json.loads(f["functions"])))
    texts = defaultdict(lambda: {lang: {} for lang in ("zh", "en")})
    for pid, lang, section, text in db.execute(
            "SELECT project_id, lang, section, text FROM project_explanations ORDER BY project_id, lang, section, position"):
        texts[pid][lang].setdefault(section, []).append(text)
    meta = dict(db.execute("SELECT key, value FROM meta"))
    return scores, factors, texts, meta


def _shard_score(row, factors, texts):
    if row is None:
        return None
    keys = ("status", "scope", "grade", "confidence", "q", "s", "f", "c", "r", "q_exposure", "q_surface", "corrob")
    return dict({k: row[k] for k in keys}, readiness=bool(row["readiness"]), anchor=bool(row["anchor"]),
                factors=factors, explanations={lang: {sec: texts[lang][sec] for sec in SECTIONS if sec in texts[lang]}
                                               for lang in texts})


def _summary_score(row):
    """[R, Q, S, F, C, gradeIndex, scopeIndex, statusIndex, q_surface, readiness 0/1]; R keeps the one decimal the
    grade uses. readiness is 1 when the scorer found post-quantum and classical code in the same function."""
    if row is None:
        return None
    return [row["r"], round(row["q"]), round(row["s"]), round(row["f"]), round(row["c"]),
            GRADES.index(row["grade"]) if row["grade"] else None, SCOPES.index(row["scope"]),
            STATUSES.index(row["status"]), row["q_surface"], int(row["readiness"])]


def _alone_pairs(db):
    """lib id -> projects that rely on the library alone for a critical function (score_factors S events)."""
    users = defaultdict(set)
    for lib, pid in db.execute("""SELECT lib_id, project_id FROM score_factors
                                  WHERE dimension = 'S' AND code IN ('s.single_lib', 's.single_lib_sole')"""):
        users[lib].add(pid)
    return users


# Rank of repo_lib_deps.dep_type in deps.json `uses`: the most direct production use of a pair wins.
DEP_KIND = dict(direct=0, submodule=1, vendored=1, transitive=2, unresolved=3)


def _deps(db):
    """deps.json: production dependency structure of every (crypto library, project) pair.

    uses  [pkg, project, kind]: kind 0 direct, 1 bundled (submodule/vendored), 2 transitive, 3 depth unknown
          (unresolved), the minimum over all of the project's production rows.
    edges [parent, child, [repo, ...]]: lockfile parent->child edges whose child is a production dependency
          in the same manifest and commit; kept per repository so chains are never stitched across repos.
    alone [pkg, project, algo, function class, function zone, risk points]: S rows that rely on one library.
    Indices point into the sorted `pkgs`, `projects` and `repos` lists; repo_project maps repos to projects.
    """
    uses = {}
    for lib, pid, dep_type in db.execute("""SELECT d.package_purl, r.project_id, d.dep_type FROM repo_lib_deps d
                                          JOIN repositories r USING (repo_id) WHERE d.scope = 'production'"""):
        kind = DEP_KIND.get(dep_type, 3)
        uses[(lib, pid)] = min(kind, uses.get((lib, pid), kind))
    edge_repos = defaultdict(set)
    for parent, child, repo in db.execute("""
            SELECT e.parent_purl, e.child_purl, e.repo_id FROM dep_chain_edges e
            WHERE EXISTS (SELECT 1 FROM repo_lib_deps d WHERE d.repo_id = e.repo_id AND d.package_purl = e.child_purl
                          AND d.manifest_path = e.manifest_path AND d.scanned_commit_sha = e.scanned_commit_sha
                          AND d.scope = 'production')"""):
        edge_repos[(parent, child)].add(repo)
    alone = []
    for row in _rows(db, """SELECT lib_id, project_id, algo_id, functions, contribution FROM score_factors
                             WHERE dimension = 'S' AND code IN ('s.single_lib', 's.single_lib_sole')
                             ORDER BY lib_id, project_id, rank"""):
        try:
            fn = json.loads(row["functions"])[0]
        except (ValueError, TypeError, IndexError, KeyError):
            fn = {}
        fn = fn if isinstance(fn, dict) else {}
        alone.append((row["lib_id"], row["project_id"], row["algo_id"], fn.get("class"), fn.get("zone"),
                      round(row["contribution"], 1)))
    repo_of = dict(db.execute("SELECT repo_id, project_id FROM repositories"))
    repos = sorted({r for rs in edge_repos.values() for r in rs})
    projects = sorted({p for _, p in uses} | {a[1] for a in alone} | {repo_of[r] for r in repos})
    pkgs = sorted({l for l, _ in uses} | {a[0] for a in alone} | {x for pair in edge_repos for x in pair})
    pi, ji, ri = ({v: i for i, v in enumerate(xs)} for xs in (pkgs, projects, repos))
    return dict(
        version=1, projects=projects, repos=repos, repo_project=[ji[repo_of[r]] for r in repos], pkgs=pkgs,
        uses=[[pi[l], ji[p], k] for (l, p), k in sorted(uses.items())],
        edges=[[pi[a], pi[b], sorted(ri[r] for r in rs)] for (a, b), rs in sorted(edge_repos.items())],
        alone=[[pi[l], ji[p], algo, cls, zone, delta] for l, p, algo, cls, zone, delta in alone],
    )


def _wraps(deps, lib_algos):
    """lib id -> primitives the library wraps: those it shares with a crypto library it pulls in through a
    production lockfile edge in deps.json (v6 design-3 §6.2). Such a package is a wrapper, not an implementation,
    of that primitive."""
    pkgs, out = deps["pkgs"], defaultdict(set)
    for a, b, _ in deps["edges"]:
        parent, child = pkgs[a], pkgs[b]
        out[parent] |= set(lib_algos.get(parent, ())) & set(lib_algos.get(child, ()))
    return {lib: sorted(algos) for lib, algos in out.items() if algos}


def _single_points(users):
    """Libraries that most projects depend on alone, top SINGLE_POINTS."""
    top = sorted(users.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:SINGLE_POINTS]
    return [dict(lib=lib, n=len(ps), projects=sorted(ps)) for lib, ps in top]


def _methodology_scoring(meta, scores, projects):
    """Scoring method for the method page: meta of this build, the constants and the current distribution."""
    category = {p["project_id"]: p["category"] for p in projects}
    grades, by_category = Counter(), defaultdict(Counter)
    for pid, row in scores.items():
        if row["status"] == "scored":
            grades[row["grade"]] += 1
            by_category[category[pid]][row["grade"]] += 1
    return dict(
        scoring_version=int(meta["scoring_version"]), schema_version=meta["schema_version"],
        generated_at=meta["generated_at"], grade_cuts=json.loads(meta["grade_cuts"]),
        grade_anchors=json.loads(meta["grade_anchors"]),
        constants=json.loads(meta["scoring_constants"]),
        distribution=dict(grades={g: grades[g] for g in GRADES},
                          by_category={c: {g: n[g] for g in GRADES} for c, n in sorted(by_category.items())},
                          statuses={st: sum(r["status"] == st for r in scores.values()) for st in STATUSES}))


def gzip_sizes(out: Path):
    """Gzip-compressed bytes of summary.json and of every project shard (AC-18 budget)."""
    size = lambda path: len(gzip.compress(path.read_bytes(), mtime=0))
    shards = sorted(size(p) for p in (out / "project").glob("*.json"))
    return dict(summary=size(out / "summary.json"), shard_median=statistics.median(shards), shard_max=shards[-1],
                lib_versions=size(out / "lib-versions.json") if (out / "lib-versions.json").exists() else 0,
                deps=size(out / "deps.json") if (out / "deps.json").exists() else 0,
                ethereum=size(out / "ethereum.json") if (out / "ethereum.json").exists() else 0,
                cex=size(out / "cex.json") if (out / "cex.json").exists() else 0,
                funders=size(out / "funders.json") if (out / "funders.json").exists() else 0,
                articles=size(out / "articles.json") if (out / "articles.json").exists() else 0)


def export(out: Path, db_path: Path = SQLITE_DB):
    if not db_path.exists():
        raise ValueError(f"{db_path} not found; run `make build-db` first")
    taxonomy = _taxonomy()
    purpose_index = {p: i for i, p in enumerate(taxonomy["purposes"])}
    tag_index = {t: i for i, t in enumerate(taxonomy["tags"])}
    evidence = _evidence()
    shutil.rmtree(out / "project", ignore_errors=True)
    shutil.rmtree(out / "cyclonedx", ignore_errors=True)
    with closing(sqlite3.connect(db_path)) as db:
        algos = _rows(db, "SELECT * FROM algorithms ORDER BY family, algo_id")
        projects = _rows(db, "SELECT * FROM projects ORDER BY project_id")
        repos = _rows(db, """SELECT r.*, s.commit_sha, s.scan_status FROM repositories r
                             LEFT JOIN scan_snapshots s USING (repo_id) ORDER BY r.project_id, r.repo_id""")
        slug = {r["repo_id"]: r["repo_url"].removeprefix("https://github.com/") for r in repos}
        lib_algos = defaultdict(list)
        for lib, algo, feature in db.execute("SELECT lib_id, algo_id, module_or_feature FROM lib_algorithm_map"):
            lib_algos[lib].append(algo)

        masks = defaultdict(lambda: defaultdict(int))
        for p, a in db.execute("SELECT project_id, algo_id FROM project_algo_claims"):
            masks[p][a] |= CLAIM
        for p, a, scope in db.execute("""
            SELECT DISTINCT r.project_id, m.algo_id, d.scope FROM repo_lib_deps d
            JOIN repositories r USING (repo_id) JOIN lib_algorithm_map m ON m.lib_id = d.package_purl"""):
            masks[p][a] |= DEP if scope == "production" else DEP_NONPROD
        for p, a, tier in db.execute("SELECT DISTINCT project_id, algo_id, tier FROM v_code_detected_algos"):
            if tier == "T0":
                masks[p][a] |= PATH
            elif tier == "T3":
                masks[p][a] |= SOURCE
            elif tier == "T1":
                masks[p][a] |= SEARCH
        for p, a in db.execute("SELECT DISTINCT project_id, algo_id FROM onchain_findings"):
            masks[p][a] |= ONCHAIN
        for p in masks:
            for a in list(masks[p]):
                if masks[p][a] & DEP:
                    masks[p][a] &= ~DEP_NONPROD

        # A project is code-scanned when one of its repositories has a coverage row that includes T2
        # (T0 alone only looks at file paths).
        code_scanned = {p for (p,) in db.execute(
            """SELECT DISTINCT r.project_id FROM code_scan_coverage c JOIN repositories r USING (repo_id)
               WHERE ',' || c.tiers || ',' LIKE '%,T2,%'""")}
        reach = defaultdict(lambda: [0, 0, 0])  # project -> [reachable, unreachable]
        for p, ok in db.execute("""SELECT r.project_id, x.reachable FROM reach_findings x JOIN repositories r USING (repo_id)"""):
            reach[p][2 if ok is None else (0 if ok else 1)] += 1
        entry_findings = defaultdict(list)
        for row in _rows(db, """SELECT r.project_id, f.repo_id, f.commit_sha, f.path, f.line, f.algo_id,
                                       f.scope, x.entry_unit, x.reachable
                                FROM reach_findings x JOIN code_findings f ON f.finding_id = x.code_finding_id
                                JOIN repositories r ON r.repo_id = f.repo_id
                                WHERE x.method IN ('solidity-entry-calls', 'js-entry-calls')
                                ORDER BY f.repo_id, f.path, f.line, f.rule_id"""):
            row["url"] = _blob(slug[row.pop("repo_id")], row.pop("commit_sha"), row["path"], row["line"])
            entry_findings[row.pop("project_id")].append(row)
        scores, score_factors, explanations, meta = _scores(db)
        security_leads = defaultdict(list)
        for lead in _rows(db, "SELECT * FROM security_leads ORDER BY published DESC, lead_id"):
            security_leads[lead["project_id"]].append(dict(
                id=lead["lead_id"], affected_kind=lead["affected_kind"], affected=lead["affected_id"],
                summary=lead["summary"], published=lead["published"], references=json.loads(lead["reference_urls"]),
                issue=lead["intake_issue"]))
        onchain_targets = defaultdict(list)
        for t in _rows(db, "SELECT * FROM onchain_targets ORDER BY target_id"):
            onchain_targets[t["project_id"]].append(t)
        tags = defaultdict(list)
        for p, tag in db.execute("SELECT project_id, tag FROM project_tags"):
            tags[p].append(tag)
        for p in tags:
            tags[p].sort(key=tag_index.get)
        # Both directions, so an exchange page can list the chains it built or operates.
        links = defaultdict(list)
        for a in _rows(db, "SELECT * FROM project_affiliations ORDER BY project_id, related_project_id, relation"):
            links[a["project_id"]].append(dict(project=a["related_project_id"], relation=a["relation"],
                                               url=a["source_url"], direction="out"))
            links[a["related_project_id"]].append(dict(project=a["project_id"], relation=a["relation"],
                                                       url=a["source_url"], direction="in"))

        # Library usage: production first, then any scope.
        lib_use = defaultdict(lambda: defaultdict(lambda: dict(scopes=defaultdict(int), versions=set(), repos=set())))
        for d in _rows(db, """SELECT r.project_id, d.repo_id, d.package_purl, d.version, d.scope, d.dep_type, d.manifest_path
                               FROM repo_lib_deps d JOIN repositories r USING (repo_id)"""):
            u = lib_use[d["project_id"]][d["package_purl"]]
            u["scopes"][d["scope"]] += 1
            u["repos"].add(d["repo_id"])
            if d["version"]:
                u["versions"].add(d["version"])
        libs = _rows(db, "SELECT lib_id, name, pkg_ecosystem, repo_url FROM crypto_libs ORDER BY lib_id")
        lib_projects = defaultdict(lambda: [[], []])  # production, non-production only
        for p, uses in lib_use.items():
            for lib, u in uses.items():
                lib_projects[lib][0 if u["scopes"].get("production") else 1].append(p)

        algo_projects = defaultdict(int)
        for p in masks:
            for a, m in masks[p].items():
                if m & ~DEP_NONPROD:
                    algo_projects[a] += 1

        # ---------- per-project shards ----------
        alone = _alone_pairs(db)
        lib_versions = defaultdict(dict)
        for proj in projects:
            pid = proj["project_id"]
            prepos = [r for r in repos if r["project_id"] == pid]
            components = []
            for lib, u in sorted(lib_use[pid].items()):
                if not lib_algos.get(lib):
                    continue
                vers = sorted(u["versions"])[:6]
                production = bool(u["scopes"].get("production"))
                components.append(dict(
                    kind="library", id=lib, algos=sorted(set(lib_algos[lib])), repos=sorted(u["repos"]),
                    production=production, scopes=dict(u["scopes"]), versions=vers))
                if production and vers:
                    lib_versions[lib][pid] = dict(v=vers)
            code = defaultdict(lambda: dict(files=set(), examples=[], repos=set(), tiers=set()))
            for f in _rows(db, """SELECT f.* FROM code_findings f JOIN repositories r USING (repo_id)
                                   WHERE r.project_id = ? AND f.tier IN ('T0','T1','T3')
                                     AND (f.scope = 'production' OR f.finding_id IN (SELECT code_finding_id FROM reach_findings))
                                   ORDER BY f.confidence, f.path""", pid):
                c = code[(f["rule_id"], f["algo_id"])]
                c["files"].add((f["repo_id"], f["path"]))
                c["repos"].add(f["repo_id"])
                c["tiers"].add(f["tier"])
                c["vendored"] = c.get("vendored", 0) or f["is_vendored"]
                if len(c["examples"]) < MAX_EXAMPLES:
                    c["examples"].append(dict(repo=f["repo_id"], path=f["path"], line=f["line"], tier=f["tier"], scope=f["scope"],
                                              url=_blob(slug[f["repo_id"]], f["commit_sha"], f["path"], f["line"]),
                                              snippet=(f["snippet"] or "")[:160]))
            for (rule, algo), c in sorted(code.items()):
                components.append(dict(kind="code", id=rule, algos=[algo], repos=sorted(c["repos"]), files=len(c["files"]),
                                       tiers=sorted(c["tiers"]), vendored=bool(c.get("vendored")), examples=c["examples"]))
            onchain = defaultdict(lambda: dict(details=[], targets=set()))
            for f in _rows(db, "SELECT * FROM onchain_findings WHERE project_id = ? ORDER BY target_id, method", pid):
                key = (f["method"], f["rule_id"])
                o = onchain[key]
                o.setdefault("algos", set()).add(f["algo_id"])
                o["targets"].add(f["target_id"])
                if len(o["details"]) < MAX_EXAMPLES:
                    o["details"].append(dict(target=f["target_id"], address=f["address"], role=f["address_role"],
                                             block=f["block"], detail=f["detail"]))
            for (method, rule), o in sorted(onchain.items()):
                components.append(dict(kind="onchain", id=f"{method}:{rule}", method=method, rule=rule,
                                       algos=sorted(o["algos"]), targets=sorted(o["targets"]), details=o["details"]))
            claims = _rows(db, """SELECT algo_id, usage_context, source_type, evidence_url, confidence, notes, verbatim_quote
                                  FROM project_algo_claims WHERE project_id = ? ORDER BY algo_id""", pid)
            _write(out / "project" / f"{pid}.json", dict(
                project={k: proj[k] for k in ("project_id", "name", "category", "ecosystem", "website_url", "docs_url",
                                                "github_org", "description")},
                tags=tags[pid], affiliations=links[pid],
                score=_shard_score(scores.get(pid), score_factors[pid], explanations[pid]),
                repos=[dict(id=r["repo_id"], url=r["repo_url"], role=r["role"], purpose=r["purpose"], notes=r["notes"],
                            lang=r["primary_lang"], stars=r["stars"], commit=r["commit_sha"], status=r["scan_status"],
                            # Inactive entries and non-200 verification records are unreachable; the
                            # allow-listed repositories without a record count as reachable.
                            reachable=r["is_active"] != 0 and evidence.get(r["repo_id"], (200,))[0] == 200,
                            archived=evidence.get(r["repo_id"], (200, False))[1])
                       for r in prepos],
                onchain=[{k: t[k] for k in ("target_id", "chain", "address", "role", "source_url")} for t in onchain_targets[pid]],
                code_scanned=pid in code_scanned,
                reach=reach[pid][:2], reach_unknown=reach[pid][2], entry_findings=entry_findings[pid],
                primitives={a: m for a, m in sorted(masks[pid].items())},
                components=components,
                claims=claims,
                security_leads=security_leads[pid],
            ))

        counts = dict(
            projects=len(projects), repos=len(repos), libraries=len(libs), primitives=len(algos),
            dependencies=db.execute("SELECT COUNT(*) FROM repo_lib_deps").fetchone()[0],
            code_findings=db.execute("SELECT COUNT(*) FROM code_findings").fetchone()[0],
            confirmed_code_findings=db.execute("SELECT COUNT(*) FROM code_findings WHERE tier = 'T3'").fetchone()[0],
            onchain_targets=db.execute("SELECT COUNT(*) FROM onchain_targets").fetchone()[0],
            onchain_findings=db.execute("SELECT COUNT(*) FROM onchain_findings").fetchone()[0],
            claims=db.execute("SELECT COUNT(*) FROM project_algo_claims").fetchone()[0],
            code_scanned_projects=len(code_scanned),
            alone_libraries=len(alone),
            alone_projects=len({p for ps in alone.values() for p in ps}),
        )
        eth_kb = DATA / "kb" / "ethereum.yaml"
        eth = None
        eth_doc = yaml.safe_load(eth_kb.read_text(encoding="utf-8")) if eth_kb.exists() else None
        if eth_doc is not None:
            from cbom import ethereum
            eth = ethereum.build(db, eth_doc, masks,
                                 {lib: ps[0] for lib, ps in lib_projects.items()}, lib_algos,
                                 {p["project_id"]: p["category"] for p in projects}, tags)
            counts.update(eth_projects=eth["counts"]["members"], eth_concerns=eth["counts"]["concerns"],
                          eth_posts=eth["counts"]["posts"])
        algo_index = {a["algo_id"]: i for i, a in enumerate(algos)}
        summary = dict(
            generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            counts=counts,
            algorithms=[dict(id=a["algo_id"], name=a["name"], family=a["family"], primitive=a["primitive"],
                             params=a["curve_or_params"], quantum=a["quantum_status"], ai_math_status=a["ai_math_status"], assumption=a["math_assumption"],
                             risk=[t for t in (a["risk_tags"] or "").split(",") if t], ref=a["standard_ref"],
                             projects=algo_projects.get(a["algo_id"], 0)) for a in algos],
            taxonomy=taxonomy,
            projects=[dict(id=p["project_id"], name=p["name"], category=p["category"],
                           tags=[tag_index[t] for t in tags[p["project_id"]]],
                           purposes=sorted([purpose_index[k], n] for k, n in Counter(
                               r["purpose"] for r in repos if r["project_id"] == p["project_id"]).items()),
                           repos=sum(1 for r in repos if r["project_id"] == p["project_id"]),
                           onchain=len(onchain_targets[p["project_id"]]), code=p["project_id"] in code_scanned,
                           score=_summary_score(scores.get(p["project_id"])),
                           e=[[algo_index[a], m] for a, m in sorted(masks[p["project_id"]].items())])
                      for p in projects],
            lenses=_lenses(db_path.with_suffix(".duckdb")),
            single_points=_single_points(alone),
            grading=dict(scoring_version=int(meta["scoring_version"]), anchors=json.loads(meta["grade_anchors"]),
                         cuts=json.loads(meta["grade_cuts"]), grades=list(GRADES), scopes=list(SCOPES),
                         statuses=list(STATUSES)),
        )
        for lib, pids in alone.items():
            for pid in pids:
                lib_versions[lib].setdefault(pid, dict(v=[]))["alone"] = True
        lib_versions_doc = {lib: {pid: lib_versions[lib][pid] for pid in sorted(lib_versions[lib])}
                            for lib in sorted(lib_versions)}
        _write(out / "lib-versions.json", lib_versions_doc)
        deps = _deps(db)
        wraps = _wraps(deps, lib_algos)
        cex_kb = DATA / "kb" / "cex.yaml"
        cex_doc = None
        if cex_kb.exists():
            from cbom import cex
            cex_doc = cex.build(db, yaml.safe_load(cex_kb.read_text(encoding="utf-8")), (eth_doc or {}).get("posts", []),
                                masks, {lib: ps[0] for lib, ps in lib_projects.items()}, lib_algos, deps, evidence)
            summary["counts"].update(cex_projects=cex_doc["counts"]["members"], cex_repos=cex_doc["counts"]["repos"])
        libs_doc = [dict(id=l["lib_id"], name=l["name"], eco=l["pkg_ecosystem"], repo=l["repo_url"],
                         algos=sorted(set(lib_algos.get(l["lib_id"], []))),
                         projects=sorted(lib_projects[l["lib_id"]][0]),
                         nonprod=sorted(lib_projects[l["lib_id"]][1]),
                         wraps=wraps.get(l["lib_id"], []))
                    for l in libs]
        _write(out / "libs.json", libs_doc)
        fund_kb = DATA / "kb" / "funders.yaml"
        fund_doc = None
        if fund_kb.exists():
            from cbom import funders
            fund_doc = funders.build(db, yaml.safe_load(fund_kb.read_text(encoding="utf-8")), eth_doc or {},
                                     yaml.safe_load(cex_kb.read_text(encoding="utf-8")) if cex_kb.exists() else {},
                                     summary, libs_doc, deps, lib_versions_doc, meta)
            summary["counts"].update(fund_directions=fund_doc["counts"]["directions"],
                                     fund_top10_share=fund_doc["counts"]["top10_share"])
        _write(out / "summary.json", summary)
        _write(out / "deps.json", deps)
        (out / "ethereum.json").unlink(missing_ok=True)
        if eth is not None:
            _write(out / "ethereum.json", eth)
        (out / "cex.json").unlink(missing_ok=True)
        if cex_doc is not None:
            _write(out / "cex.json", cex_doc)
        (out / "funders.json").unlink(missing_ok=True)
        if fund_doc is not None:
            _write(out / "funders.json", fund_doc)
        _write(out / "atlas.json", _atlas(algos, projects, libs, lib_algos, lib_use, masks))
        _write(out / "onchain.json", _rows(db, """
            SELECT t.target_id, t.project_id, t.chain, t.address, t.role, t.source_url,
                   f.method, f.rule_id, f.algo_id, f.address AS code_address, f.address_role, f.block, f.detail
            FROM onchain_targets t LEFT JOIN onchain_findings f USING (target_id)
            ORDER BY t.project_id, t.target_id, f.method, f.rule_id"""))
        from cbom import cyclonedx
        cyclonedx.export(out / "cyclonedx", db_path=db_path)
        _write(out / "methodology.json", dict(
            bench=build_report(db, confirmed_only=True, tag="reviewed"),
            onchain_projects=sum(bool(targets) for targets in onchain_targets.values()),
            source_repos=db.execute("""SELECT COUNT(DISTINCT repo_id) FROM code_scan_coverage
                                       WHERE ',' || tiers || ',' LIKE '%,T2,%'""").fetchone()[0],
            coverage=_rows(db, "SELECT scan_status AS status, COUNT(*) AS repos FROM scan_snapshots GROUP BY scan_status"),
            scoring=_methodology_scoring(meta, scores, projects),
        ))
        _write(out / "glossary.json", yaml.safe_load((DATA / "kb" / "glossary.yaml").read_text(encoding="utf-8")))
    from cbom import articles
    articles.export(out, DATA / "articles")
    size = sum(f.stat().st_size for f in out.rglob("*.json"))
    print(f"export site: {len(projects)} project shards, {size / 1e6:.1f} MB under {out}")
    sizes = gzip_sizes(out)
    print(f"export site: gzip summary.json {sizes['summary'] / 1024:.1f} KB, project shards median "
          f"{sizes['shard_median'] / 1024:.1f} KB, max {sizes['shard_max'] / 1024:.1f} KB, "
          f"lib-versions.json {sizes['lib_versions'] / 1024:.1f} KB, deps.json {sizes['deps'] / 1024:.1f} KB, "
          f"ethereum.json {sizes['ethereum'] / 1024:.1f} KB, cex.json {sizes['cex'] / 1024:.1f} KB, "
          f"funders.json {sizes['funders'] / 1024:.1f} KB")
    return 0


# Link kinds in atlas.json
L_MAP, L_DEP, L_DEP_NONPROD, L_CLAIM, L_SOURCE, L_ONCHAIN, L_PATH, L_FAMILY, L_SEARCH = range(9)


def _atlas(algos, projects, libs, lib_algos, lib_use, masks):
    """Global topology for the WebGL atlas: family, primitive, library and project nodes.

    nodes: [type, id, label, weight, group, extra]; type 0 family, 1 primitive, 2 library, 3 project.
    links: flat [source, target, kind, ...] using the L_* kinds above.
    """
    nodes, index, links = [], {}, []

    def add(key, row):
        index[key] = len(nodes)
        nodes.append(row)
        return index[key]

    used_libs = {lib for uses in lib_use.values() for lib in uses if lib_algos.get(lib)}
    algo_weight = defaultdict(int)
    for p, m in masks.items():
        for a, mask in m.items():
            if mask & ~DEP_NONPROD:
                algo_weight[a] += 1
    used_algos = {a for m in masks.values() for a in m} | {a for l in used_libs for a in lib_algos[l]}
    families = sorted({a["family"] for a in algos if a["algo_id"] in used_algos})
    algo_family = {a["algo_id"]: a["family"] for a in algos}
    fam_weight = defaultdict(int)
    for a in used_algos:
        fam_weight[algo_family[a]] += algo_weight[a]
    for f in families:
        add(("f", f), [0, f, f, fam_weight[f], f, None])
    for a in algos:
        if a["algo_id"] in used_algos:
            i = add(("a", a["algo_id"]), [1, a["algo_id"], a["name"], algo_weight[a["algo_id"]], a["family"], a["quantum_status"]])
            links += [i, index[("f", a["family"])], L_FAMILY]
    lib_users = defaultdict(int)
    for uses in lib_use.values():
        for lib, u in uses.items():
            if u["scopes"].get("production"):
                lib_users[lib] += 1
    for l in libs:
        if l["lib_id"] not in used_libs:
            continue
        fam = algo_family[sorted(lib_algos[l["lib_id"]])[0]]
        i = add(("l", l["lib_id"]), [2, l["lib_id"], l["name"], lib_users[l["lib_id"]], fam, l["pkg_ecosystem"]])
        for a in sorted(set(lib_algos[l["lib_id"]])):
            links += [i, index[("a", a)], L_MAP]
    for p in projects:
        pid = p["project_id"]
        i = add(("p", pid), [3, pid, p["name"], len(masks[pid]), p["category"], None])
        for lib, u in sorted(lib_use[pid].items()):
            if ("l", lib) in index:
                links += [i, index[("l", lib)], L_DEP if u["scopes"].get("production") else L_DEP_NONPROD]
        for a, mask in sorted(masks[pid].items()):
            for bit, kind in ((ONCHAIN, L_ONCHAIN), (SOURCE, L_SOURCE), (SEARCH, L_SEARCH), (PATH, L_PATH), (CLAIM, L_CLAIM)):
                if mask & bit and ("a", a) in index:
                    links += [i, index[("a", a)], kind]
                    break
    return dict(nodes=nodes, links=links)


def run(args):
    return export(Path(args.out) if args.out else ROOT / "web" / "public" / "data")
