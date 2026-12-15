"""Plain-language explanations (design section 6.10), generated from one project's scored events.

The templates live in data/kb/explain.yaml. Text uses the markup the site renders:
[[term:id|label]] for glossary terms and [[algo:id|name]], [[lib:id|name]], [[repo:id|name]] for links.
Selection of sentences is language independent; only the rendering differs between zh and en.
"""
import json
import re

SECTIONS = ("grade", "stuck", "affected", "fragile", "certainty")
LANGS = ("zh", "en")
DIM_ORDER = {"Q": 0, "S": 1, "F": 2, "C": 3}
# The placeholders each code may use; every code here needs a zh and an en sentence in explain.yaml.
PLACEHOLDERS = {
    **{f"g.{g}": set() for g in "ABCDE"},
    "s.single_lib": {"where", "algo", "lib", "users"},
    "s.single_lib_sole": {"where", "algo", "lib"},
    "s.pq_single_lib": {"algo", "lib"},
    "f.legacy": {"where", "algo"},
    "q.shor_signature": {"where", "algo"},
    "q.shor_key_exchange": {"where", "algo"},
    "q.shor_other": {"where", "algo"},
    "none.stuck": set(),
    "none.affected": set(),
    "none.fragile": set(),
    "q.baseline": {"surface"},
    "q.baseline_ready": {"surface"},
    "f.cause_pairing": {"algos"},
    "f.cause_lattice": {"algos"},
    "f.cause_algebraic": {"algos"},
    "f.parameter_sensitive": {"algo"},
    "f.exploratory_watch": {"algo"},
    "f.trusted_setup": {"algo"},
    "f.nonce_reuse": {"algo"},
    "f.pq_watch": {"algos"},
    "c.high": set(),
    "c.medium": set(),
    "c.low": set(),
    "c.unconfirmed": set(),
    "c.unscored": set(),
    "c.no_code_scan": {"count"},
    "c.dep_incomplete": {"count"},
    "c.skipped_manifest": {"count"},
    "c.unsupported_manifest": {"count"},
    "c.inactive_repos": {"count"},
    "c.no_corroboration": set(),
    "c.no_anchor": set(),
    "c.closed_source_component": {"repo"},
    "c.scope_sdk_only": set(),
}
PLACEHOLDER = re.compile(r"\{(\w+)\}")
MARKUP = re.compile(r"\[\[(term|algo|lib|repo):([^|\]]+)\|([^\]]*)\]\]")


def placeholders(text):
    return set(PLACEHOLDER.findall(text))


def plain(text):
    """Text with the markup replaced by its label, as a reader sees it."""
    return MARKUP.sub(lambda m: m.group(3), text)


def refs(text):
    """Referenced ids as 'kind:id', in order of first appearance."""
    return list(dict.fromkeys(f"{m.group(1)}:{m.group(2)}" for m in MARKUP.finditer(text)))


def _join(items, lang):
    if lang == "zh":
        return "、".join(items)
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def _zones(event, algo=None):
    """Positions of the most affected functions (at most 2), optionally only where `algo` is the worst one."""
    fns = [f for f in event["functions"] if algo is None or f["algo"] == algo] or event["functions"]
    return list(dict.fromkeys(f["zone"] for f in fns))[:2]


def _items(t, ctx):
    """(section, code, params) in display order; params are language independent."""
    if ctx["status"] == "unscored":
        return [("certainty", "c.unscored", {})]
    items = []
    if ctx["grade"]:
        items.append(("grade", "g." + ctx["grade"], {}))
    events = sorted(ctx["events"], key=lambda e: (-round(e["delta"], 9), DIM_ORDER[e["dim"]], e["event_id"]))

    def material(e):
        return round(e["delta"], 3) >= ctx["material"]

    now = [e for e in events if (e["dim"] == "S" or e["event_id"].startswith("legacy:")) and material(e)][:2]
    quantum = next((e for e in events if e["dim"] == "Q"), None)
    for e in now:
        algo = e["algos"][0]
        params = dict(where=_zones(e, algo), algo=algo)
        if e["dim"] == "S":
            params["lib"] = e["lib"]
            if e["code"] == "s.single_lib":
                params["users"] = e["users"] - 1
        items.append(("stuck", e["code"], params))
    if not now:
        if quantum and round(ctx["dq"], 6) >= 0.5:
            top = quantum["functions"][0]
            same = dict(quantum, functions=[f for f in quantum["functions"] if f["cls"] == top["cls"]])
            items.append(("stuck", quantum["code"], dict(where=_zones(same), algo=top["algo"])))
        else:
            items.append(("stuck", "none.stuck", {}))

    damage = {}
    for e in now + ([quantum] if quantum else []):
        for fn in e["functions"]:
            key = (fn["cls"], fn["zone"])
            damage[key] = max(damage.get(key, 0.0), fn["damage"])
    impact = lambda cls, zone: (cls, zone if zone in t["impact"][cls] else "_default")
    ranked = []
    for (cls, zone), _ in sorted(damage.items(), key=lambda kv: (-kv[1], kv[0])):
        if impact(cls, zone) not in ranked:
            ranked.append(impact(cls, zone))
    # Each stuck problem keeps the line of its most affected function; the largest losses fill the rest.
    impacts = []
    for e in now:
        if e["functions"]:
            first = impact(e["functions"][0]["cls"], e["functions"][0]["zone"])
            if first not in impacts:
                impacts.append(first)
    impacts += [key for key in ranked if key not in impacts][:3 - len(impacts)]
    impacts.sort(key=ranked.index)
    items += [("affected", "impact", dict(impact=key)) for key in impacts] or [("affected", "none.affected", {})]

    fragile = []
    if ctx["surface"] > 0:
        fragile.append(("fragile", "q.baseline_ready" if ctx["readiness"] else "q.baseline", dict(surface=ctx["surface"])))
    for e in [e for e in events if e["dim"] == "F" and not e["event_id"].startswith("legacy:") and material(e)][:2]:
        params = dict(algos=e["algos"]) if e["code"].startswith("f.cause_") else dict(algo=e["algos"][0])
        fragile.append(("fragile", e["code"], params))
    watch = sorted(a for i in ctx["info"] if i["code"] == "f.pq_watch" for a in i["algos"])
    if watch:
        fragile.append(("fragile", "f.pq_watch", dict(algos=watch)))
    items += fragile or [("fragile", "none.fragile", {})]

    items.append(("certainty", "c.unconfirmed" if ctx["status"] == "unconfirmed" else "c." + ctx["confidence"], {}))
    gaps = {g["code"]: g for g in ctx["gaps"]}
    weighted = [g for g in ctx["gaps"] if g["loss"] > 0]
    gap = weighted[0] if weighted else None
    if gap is None and ctx["confidence"] != "high":
        gap = gaps.get("c.no_corroboration") or gaps.get("c.no_anchor")
    if gap:
        items.append(("certainty", gap["code"], dict(count=gap["count"]) if "count" in PLACEHOLDERS[gap["code"]] else {}))
    if ctx["scope"] == "sdk_only":
        items.append(("certainty", "c.scope_sdk_only", {}))
    if "c.closed_source_component" in gaps:
        items.append(("certainty", "c.closed_source_component", dict(repo=gaps["c.closed_source_component"]["repo"])))
    return items


def _value(t, ctx, lang, name, value):
    link = lambda kind, ident, label: f"[[{kind}:{ident}|{label}]]"
    if name == "where":
        return _join([t["zones"][z][lang] for z in value], lang)
    if name == "algo":
        return link("algo", value, ctx["algo_names"][value])
    if name == "algos":
        names = [link("algo", a, ctx["algo_names"][a]) for a in value]
        if len(names) <= 3:
            return _join(names, lang)
        return ("、".join(names[:3]) + f" 等 {len(names)} 种算法" if lang == "zh"
                else ", ".join(names[:3]) + f" and {len(names) - 3} more")
    if name == "lib":
        return link("lib", value, ctx["lib_names"][value])
    if name == "repo":
        return link("repo", value, ctx["repo_names"][value])
    return str(value)


def render(t, ctx, lang, code, params):
    if code == "impact":
        cls, zone = params["impact"]
        return t["impact"][cls][zone][lang]
    template = t["codes"][code][lang]
    return PLACEHOLDER.sub(lambda m: _value(t, ctx, lang, m.group(1), params[m.group(1)]), template)


def generate(t, ctx):
    """project_explanations rows (project_id, lang, section, position, text, refs) for zh and en."""
    items = _items(t, ctx)
    rows = []
    for lang in LANGS:
        position = dict.fromkeys(SECTIONS, 0)
        for section, code, params in items:
            text = render(t, ctx, lang, code, params)
            rows.append((ctx["project_id"], lang, section, position[section], text, json.dumps(refs(text))))
            position[section] += 1
    return rows
