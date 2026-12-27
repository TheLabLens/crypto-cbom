"""ethereum.json for the Ethereum ecosystem section (v6 design-2 §4.3).

Groups Ethereum projects by the rules in data/kb/ethereum.yaml and maps each of Vitalik Buterin's cited
cryptography concerns to the projects and libraries that ship the primitives involved in production.
"Touches" means production evidence for a primitive (or production use of a listed library); it is not a finding
of vulnerability.
"""
from collections import Counter, defaultdict

from cbom.site import PRODUCTION

VERSION = 1
SIGNALS = ("evm1", "stack", "role")
TOP_LIBS, TOP_GROUP_ALGOS, TOP_GROUP_ALONE, TOP_SHARED = 10, 8, 5, 12

_SIGNAL_TEXT = dict(
    any=("有以太坊主网合约，或在生产中使用以太坊专用库", "Ethereum mainnet contract or Ethereum-specific library in production"),
    evm1=("有以太坊主网合约", "Ethereum mainnet contract"),
    none=("不要求以太坊信号", "no Ethereum signal required"),
)


def _rule_text(group):
    rule = group["rule"]
    n = len(group.get("include", []))
    if not rule:
        return dict(zh=f"只计明确列入的 {n} 个项目", en=f"only the {n} projects listed explicitly")
    cats = " / ".join(rule["categories"])
    zh, en = _SIGNAL_TEXT[rule["signal"]]
    text = dict(zh=f"类别 {cats}；{zh}", en=f"category {cats}; {en}")
    if n:
        text = dict(zh=text["zh"] + f"；另明确列入 {n} 个", en=text["en"] + f"; plus {n} listed explicitly")
    if group.get("exclude"):
        k = len(group["exclude"])
        text = dict(zh=text["zh"] + f"；排除 {k} 个", en=text["en"] + f"; {k} excluded")
    return text


def signals(db, stack_libs):
    """project -> set of signals: evm1 (Ethereum mainnet contract), stack (Ethereum-specific library in production),
    role (execution or consensus client repository)."""
    out = defaultdict(set)
    for (p,) in db.execute("SELECT DISTINCT project_id FROM onchain_targets WHERE chain = 'evm:1'"):
        out[p].add("evm1")
    for p, lib in db.execute("""SELECT DISTINCT r.project_id, d.package_purl FROM repo_lib_deps d
                                JOIN repositories r USING (repo_id) WHERE d.scope = 'production'"""):
        if any(lib.startswith(prefix) for prefix in stack_libs):
            out[p].add("stack")
    for (p,) in db.execute("""SELECT DISTINCT project_id FROM repositories
                              WHERE role IN ('execution_client', 'consensus_client')"""):
        out[p].add("role")
    return out


def assign(groups, categories, sig):
    """project -> group id: the first group (in order) that includes the project, or whose rule it meets and
    that does not exclude it."""
    member = {}
    for g in groups:
        include = {row["id"] for row in g.get("include", [])}
        exclude = {row["id"] for row in g.get("exclude", [])}
        rule = g["rule"]
        for p in sorted(categories):
            if p in member:
                continue
            if p in include:
                member[p] = g["id"]
                continue
            if not rule or p in exclude or categories[p] not in rule["categories"]:
                continue
            s = sig.get(p, set())
            if (rule["signal"] == "none" or (rule["signal"] == "evm1" and "evm1" in s)
                    or (rule["signal"] == "any" and s & {"evm1", "stack"})):
                member[p] = g["id"]
    return member


def build(db, kb, masks, lib_prod, lib_algos, categories, tags):
    """ethereum.json as a dict.

    masks: project -> algo -> evidence mask; lib_prod: library -> projects using it in production;
    lib_algos: library -> mapped algos; categories: project -> category; tags: project -> tags."""
    for g in kb["groups"]:
        for row in g.get("include", []) + g.get("exclude", []):
            if row["id"] not in categories:
                raise ValueError(f"ethereum.yaml: unknown project {row['id']}")
    sig = signals(db, kb["stack_libs"])
    member = assign(kb["groups"], categories, sig)
    section = [g["id"] for g in kb["groups"] if g.get("section", True)]
    by_group = defaultdict(list)
    for p, g in member.items():
        by_group[g].append(p)
    for g in by_group.values():
        g.sort()
    prod_users = {lib: set(ps) for lib, ps in lib_prod.items()}
    alone = defaultdict(set)  # (lib, project) -> algos relied on alone
    for lib, p, algo in db.execute("""SELECT lib_id, project_id, algo_id FROM score_factors
                                      WHERE dimension = 'S' AND code IN ('s.single_lib', 's.single_lib_sole')"""):
        alone[(lib, p)].add(algo)
    prod_algos = {p: {a for a, m in masks.get(p, {}).items() if m & PRODUCTION} for p in categories}

    concerns = []
    for c in kb["concerns"]:
        scope = {p for g in (c["groups"] or section) for p in by_group[g]}
        algos, libs = set(c.get("algos", [])), set(c.get("libs", []))
        named = {n["project"] for n in c.get("named", [])}
        ctags = set(c.get("tags", []))
        for p in named:
            if p not in scope:
                raise ValueError(f"ethereum.yaml: concern {c['id']}: named project {p} is outside its groups")

        def hit(p):
            if c["match"] == "group":
                return p in scope
            if c["match"] == "named":
                return p in named
            if c["match"] == "tags":
                return bool(ctags & set(tags.get(p, ())))
            return bool(prod_algos[p] & algos) or any(p in prod_users.get(l, ()) for l in libs) or p in named

        matched = sorted(p for p in scope if hit(p))
        rows = [[p, sorted(prod_algos[p] & algos), sorted(l for l in libs if p in prod_users.get(l, ()))]
                for p in matched]
        lib_rows = []
        mset = set(matched)
        for lib, users in prod_users.items():
            if not (set(lib_algos.get(lib, ())) & algos or lib in libs):
                continue
            n = len(users & mset)
            if not n:
                continue
            k = sum(1 for p in users & mset if (lib, p) in alone and (lib in libs or alone[(lib, p)] & algos))
            lib_rows.append([lib, n, k])
        lib_rows.sort(key=lambda r: (-r[1], r[0]))
        concerns.append(dict(
            id=c["id"], title=c["title"], summary=c["summary"], mapping=c["mapping"], match=c["match"],
            algos=c.get("algos", []), libs=c.get("libs", []), tags=c.get("tags", []), named=c.get("named", []),
            groups=c["groups"], quotes=c["quotes"], projects=rows, libraries=lib_rows[:TOP_LIBS],
            outside=sum(1 for p in categories if p not in scope and hit(p)),
        ))

    groups = []
    for g in kb["groups"]:
        ms = by_group[g["id"]]
        mset = set(ms)
        algo_n = Counter(a for p in ms for a in prod_algos[p])
        alone_n = Counter(lib for (lib, p) in alone if p in mset)
        groups.append(dict(
            id=g["id"], title=g["title"], short=g["short"], criterion=g["criterion"], section=g.get("section", True),
            rule=g["rule"], rule_text=_rule_text(g),
            include=[dict(id=r["id"], why=r["why"], url=r["evidence_url"]) for r in g.get("include", [])],
            excluded=[[r["id"], r["why"]] for r in g.get("exclude", [])],
            members=[[p, [s for s in SIGNALS if s in sig.get(p, ())]] for p in ms],
            algos=sorted(algo_n.items(), key=lambda kv: (-kv[1], kv[0]))[:TOP_GROUP_ALGOS],
            alone=sorted(alone_n.items(), key=lambda kv: (-kv[1], kv[0]))[:TOP_GROUP_ALONE],
            concerns=[[c["id"], sum(1 for p in c["projects"] if member.get(p[0]) == g["id"])]
                      for c in concerns if g["id"] in (c["groups"] or section)],
        ))

    section_members = {p for g in section for p in by_group[g]}
    shared = []
    for lib, users in prod_users.items():
        inside = users & section_members
        if inside:
            per = Counter(member[p] for p in inside)
            shared.append([lib, {g: per[g] for g in section if per[g]},
                           len({p for p in inside if (lib, p) in alone}), len(inside)])
    shared.sort(key=lambda r: (-r[3], r[0]))
    return dict(
        version=VERSION,
        reviewed=kb["reviewed"],
        counts=dict(members=len(section_members), concerns=len(concerns), posts=len(kb["posts"]),
                    open_questions=len(kb["open_questions"]),
                    outside_stack=sum(1 for p, s in sig.items() if "stack" in s and p in categories and p not in member)),
        groups=groups,
        posts=kb["posts"],
        concerns=concerns,
        shared_libs=[r[:3] for r in shared[:TOP_SHARED]],
        open_questions=kb["open_questions"],
    )
