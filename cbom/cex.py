"""cex.json for the Exchanges & custody section (v6 design-4 §6).

Members are the projects whose category is in data/kb/cex.yaml `scope`, plus the explicit `include` list. Every
claim of a member carries one hand-assigned role (api_auth, threshold, reserves, chain_signing, other).

Two production definitions are used on purpose (design-4 R5):
- project-level member values (primitive counts, Shor and post-quantum state, scheme "stacks") use WEB_PROD over
  the project evidence masks, so they match the quantum and project pages;
- per-repository values (`repos`, the chains' node-client code in `schemes` and `pq_chains`) use production
  dependencies (bit 2) and production T0/T3 code findings (bits 8/16); a repository has no claim, search or
  on-chain evidence.
"""
from collections import defaultdict

from cbom.articles import PQ_IDS, WEB_PROD

VERSION = 1
ROLES = ("api_auth", "threshold", "reserves", "chain_signing", "other")
CHAIN_CATEGORIES = ("L1", "L2")
SIGNING = ("Signature", "MPC-TSS")
THRESHOLD_ALGOS = ("gg20", "frost")
DEP_BIT, PATH_BIT, SOURCE_BIT = 2, 8, 16
# deps.json uses[][2]: 0 direct, 1 bundled, 2 transitive, 3 depth unknown
USE_KINDS = 4


def role_of(value):
    """(role, protocol or None) of one claim_roles value."""
    if isinstance(value, str):
        return value, None
    return value["role"], value.get("protocol")


def repo_evidence(db):
    """repo id -> {algo: bits} from production dependencies (2) and production T0 (8) / T3 (16) code findings."""
    ev = defaultdict(lambda: defaultdict(int))
    for rid, algo in db.execute("""SELECT d.repo_id, m.algo_id FROM repo_lib_deps d
                                   JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
                                   WHERE d.scope = 'production'"""):
        ev[rid][algo] |= DEP_BIT
    for rid, algo, tier in db.execute("""SELECT repo_id, algo_id, tier FROM code_findings
                                         WHERE tier IN ('T0', 'T3') AND scope = 'production'"""):
        ev[rid][algo] |= PATH_BIT if tier == "T0" else SOURCE_BIT
    return ev


def repo_status(row, evidence):
    """'complete' / 'no_manifest' / other scan status, or None for a repository that was not scanned; and
    whether it is reachable (the project shard rule: inactive entries and non-200 verification records are not)."""
    reachable = row["is_active"] != 0 and evidence.get(row["repo_id"], (200,))[0] == 200
    return row["scan_status"], reachable


def build(db, kb, eth_posts, masks, lib_prod, lib_algos, deps, evidence):
    """cex.json as a dict.

    kb: data/kb/cex.yaml; eth_posts: data/kb/ethereum.yaml posts; masks: project -> algo -> evidence mask;
    lib_prod: library -> projects using it in production; lib_algos: library -> mapped algos; deps: deps.json;
    evidence: repo id -> (verification status, archived) (cbom.site._evidence)."""
    category = dict(db.execute("SELECT project_id, category FROM projects"))
    algos = {r[0]: dict(primitive=r[1], quantum=r[2], risk=[t for t in (r[3] or "").split(",") if t])
             for r in db.execute("SELECT algo_id, primitive, quantum_status, risk_tags FROM algorithms")}
    scope = set(kb["scope"]["categories"])
    by_rule = {p for p, c in category.items() if c in scope}
    include = []
    for row in kb["include"]:
        if row["id"] not in category:
            raise ValueError(f"cex.yaml: unknown project {row['id']}")
        include.append(dict(id=row["id"], why=row["why"], url=row["evidence_url"]))
    members = sorted(by_rule | {r["id"] for r in include})
    mset = set(members)

    repo_cols = ("repo_id", "project_id", "purpose", "is_active", "scan_status")
    repos = [dict(zip(repo_cols, r)) for r in db.execute(f"""
        SELECT r.repo_id, r.project_id, r.purpose, r.is_active, s.scan_status FROM repositories r
        LEFT JOIN scan_snapshots s USING (repo_id) WHERE r.project_id IN ({','.join('?' * len(members))})
        ORDER BY r.project_id, r.repo_id""", members)] if members else []
    cols = [c[0] for c in db.execute("SELECT * FROM project_algo_claims LIMIT 0").description]
    claim_rows = [dict(zip(cols, r)) for r in db.execute(f"""
        SELECT * FROM project_algo_claims WHERE project_id IN ({','.join('?' * len(members))})
        ORDER BY project_id, claim_id""", members)] if members else []
    roles = kb["claim_roles"]
    for c in claim_rows:
        if c["claim_id"] not in roles:
            raise ValueError(f"cex.yaml: claim {c['claim_id']} has no role")
    claim_ids = {c["claim_id"] for c in claim_rows}
    for cid in roles:
        if cid not in claim_ids:
            raise ValueError(f"cex.yaml: unknown claim {cid}")
    claims = []
    for c in claim_rows:
        role, protocol = role_of(roles[c["claim_id"]])
        claims.append(dict(id=c["claim_id"], project=c["project_id"], role=role, algo=c["algo_id"], repo=c["repo_id"],
                           context=c["usage_context"], quote=c["verbatim_quote"], url=c["evidence_url"],
                           protocol=protocol))
    by_role = defaultdict(list)
    for c in claims:
        by_role[c["role"]].append(c)

    repo_ids = {r for (r,) in db.execute("SELECT repo_id FROM repositories")}
    for lib, repo in kb["lib_repos"].items():
        if repo not in repo_ids:
            raise ValueError(f"cex.yaml: lib_repos {lib}: unknown repository {repo}")
    for b in kb["blind_spots"]:
        if b["repo"] not in repo_ids:
            raise ValueError(f"cex.yaml: blind spot {b['id']}: unknown repository {b['repo']}")

    ev = repo_evidence(db)
    status = {r["repo_id"]: repo_status(r, evidence) for r in repos}
    reserves_repos = sorted({r["repo_id"] for r in repos if r["purpose"] == "proof_system"}
                            | {c["repo"] for c in by_role["reserves"]})
    detail = sorted(set(reserves_repos) | {c["repo"] for c in by_role["threshold"]}
                    | {r["repo_id"] for r in repos if r["purpose"] == "key_management"})

    def prod(p):
        return {a for a, m in masks.get(p, {}).items() if m & WEB_PROD}

    pkgs = deps["pkgs"]
    alone_rows = [(pkgs[row[0]], deps["projects"][row[1]], row[2], row[3], row[4], row[5]) for row in deps["alone"]]
    member_rows = []
    for p in members:
        pa = prod(p)
        member_rows.append(dict(
            id=p, origin="category" if p in by_rule else "include",
            repos=[[r["repo_id"], r["purpose"], status[r["repo_id"]][0] if status[r["repo_id"]][1] else None,
                    0 if r["is_active"] == 0 else 1] for r in repos if r["project_id"] == p],
            algos=len(pa), shor=sum(1 for a in pa if algos[a]["quantum"] == "vulnerable_shor"),
            pq=sorted(a for a in pa if a in PQ_IDS),
            libs=sum(1 for lib, users in lib_prod.items() if p in users),
            alone=[[lib, algo, cls, zone, delta] for lib, pid, algo, cls, zone, delta in alone_rows if pid == p],
        ))

    affiliated = [list(r) for r in db.execute(f"""
        SELECT project_id, relation, related_project_id, source_url FROM project_affiliations
        WHERE project_id IN ({','.join('?' * len(members))}) OR related_project_id IN ({','.join('?' * len(members))})
        ORDER BY project_id, related_project_id""", members + members)] if members else []

    chains = sorted(p for p, c in category.items() if c in CHAIN_CATEGORIES)
    node = defaultdict(set)  # chain -> algos in node-client repo evidence
    has_node = set()
    for rid, p, purpose in db.execute("SELECT repo_id, project_id, purpose FROM repositories"):
        if purpose == "node_client" and category.get(p) in CHAIN_CATEGORIES:
            has_node.add(p)
            node[p] |= set(ev.get(rid, {}))
    signing = {a for a, v in algos.items() if v["primitive"] in SIGNING}
    pq_sig = {a for a in signing if a in PQ_IDS}
    schemes = []
    for a in signing:
        ch = sum(1 for p in chains if a in node[p])
        st = sorted(p for p in members if a in prod(p))
        if ch or st:
            schemes.append([a, ch, st])
    schemes.sort(key=lambda r: (-r[1], -len(r[2]), r[0]))
    pq_chains = [[p, sorted(node[p] & pq_sig)] for p in chains if node[p] & pq_sig]

    uses = defaultdict(dict)
    for li, pi, k in deps["uses"]:
        uses[pkgs[li]][deps["projects"][pi]] = k
    alone_by_lib = defaultdict(set)
    for lib, pid, *_ in alone_rows:
        alone_by_lib[lib].add(pid)
    active = dict(db.execute("SELECT repo_id, is_active FROM repositories"))
    threshold_libs = []
    for lib, users in lib_prod.items():
        if not users or not set(lib_algos.get(lib, ())) & set(THRESHOLD_ALGOS):
            continue
        kinds = [0] * USE_KINDS
        for k in uses[lib].values():
            kinds[k] += 1
        repo = kb["lib_repos"].get(lib)
        threshold_libs.append([lib, len(users), kinds, len(alone_by_lib[lib]), repo,
                               None if repo is None else (0 if active[repo] == 0 else 1)])
    threshold_libs.sort(key=lambda r: (-r[1], r[0]))

    readiness = dict(db.execute("SELECT project_id, readiness FROM project_scores"))
    exposed = [m for m in member_rows if m["shor"]]
    post_ids = {q["post"] for q in kb["quotes"]}
    posts = [p for p in eth_posts if p["id"] in post_ids]
    if len(posts) != len(post_ids):
        raise ValueError(f"cex.yaml: unknown post in {sorted(post_ids - {p['id'] for p in posts})}")

    def has_role(p, role, test):
        return any(c["project"] == p and test(c["algo"]) for c in by_role[role])

    counts = dict(
        members=len(members), cex=sum(1 for p in members if category[p] == "CEX"),
        custody=sum(1 for p in members if category[p] == "Custody"), included=sum(1 for p in members if p not in by_rule),
        repos=len(repos),
        scanned=sum(1 for s, ok in status.values() if ok and s == "complete"),
        no_manifest=sum(1 for s, ok in status.values() if ok and s == "no_manifest"),
        inactive=sum(1 for s, ok in status.values() if not ok),
        exposed=len(exposed), with_pq=sum(1 for m in exposed if m["pq"]),
        same_function=sum(1 for p in members if readiness.get(p)),
        alone_pairs=sum(len({r[0] for r in m["alone"]}) for m in member_rows),
        alone_projects=sum(1 for m in member_rows if m["alone"]),
        claims=len(claims),
        api_projects=len({c["project"] for c in by_role["api_auth"]}),
        api_symmetric=sum(1 for p in members if has_role(p, "api_auth", lambda a: a == "hmac")),
        api_asymmetric=sum(1 for p in members if has_role(p, "api_auth", lambda a: algos[a]["quantum"] == "vulnerable_shor")),
        threshold_projects=len({c["project"] for c in by_role["threshold"]}),
        threshold_claims=len(by_role["threshold"]),
        threshold_catalog=sum(1 for v in algos.values() if v["primitive"] == "MPC-TSS"),
        reserves_projects=len({c["project"] for c in by_role["reserves"]}),
        reserves_repos=len(reserves_repos),
        chains=len(chains), chains_node=len(has_node),
        chains_signing=sum(1 for p in chains if node[p] & signing),
        pq_sig_chains=len(pq_chains),
        pq_sig_stacks=sum(1 for p in members if prod(p) & pq_sig),
    )
    return dict(
        version=VERSION,
        checked=kb["checked"],
        counts=counts,
        members=member_rows,
        include=include,
        affiliated=affiliated,
        claims=claims,
        reserves_repos=reserves_repos,
        repos={rid: sorted([a, bits] for a, bits in ev.get(rid, {}).items()) for rid in detail},
        schemes=schemes,
        pq_chains=pq_chains,
        threshold_libs=threshold_libs,
        blind_spots=[dict(id=b["id"], repo=b["repo"], url=b["url"], text=b["text"]) for b in kb["blind_spots"]],
        posts=posts,
        quotes=kb["quotes"],
    )
