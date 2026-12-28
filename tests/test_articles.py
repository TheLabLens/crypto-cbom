"""AC-11: every article's numbers are linked facts that match the exported data, or declared literals (design-2 §6.3)."""
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
import yaml

from cbom import articles
from cbom.paths import DATA, ROOT, SQLITE_DB

PAGE_IDS = re.findall(r"'([a-z-]+)'", (ROOT / "web" / "src" / "routes.ts").read_text().split("] as const")[0])
ARTICLES = articles.load(DATA / "articles")
QUOTES, POSTS = articles.kb_quotes(yaml.safe_load((DATA / "kb" / "ethereum.yaml").read_text(encoding="utf-8")),
                                   yaml.safe_load((DATA / "kb" / "cex.yaml").read_text(encoding="utf-8")))


def test_there_is_at_least_one_article():
    assert ARTICLES, "data/articles is empty"
    for meta, texts in ARTICLES:
        assert set(texts) == {"zh", "en"}
        assert (DATA / "articles" / meta["slug"] / "article.yaml").exists()


@pytest.mark.parametrize("meta, texts", ARTICLES, ids=[m["slug"] for m, _ in ARTICLES])
def test_article_matches_the_data(site_export, meta, texts):
    with closing(sqlite3.connect(SQLITE_DB)) as db:
        tables = dict(project=("projects", "project_id"), library=("crypto_libs", "lib_id"), primitive=("algorithms", "algo_id"))

        def known(kind, ident):
            table, col = tables[kind]
            return db.execute(f"SELECT 1 FROM {table} WHERE {col} = ?", (ident,)).fetchone() is not None

        found = articles.problems(meta, texts, articles.Export(site_export), set(PAGE_IDS), known,
                                  quotes=QUOTES, posts=POSTS, slugs={m["slug"] for m, _ in ARTICLES})
        assert found == []
    index = json.loads((site_export / "articles.json").read_text())
    assert [a["slug"] for a in index] == [m["slug"] for m, _ in ARTICLES]
    for lang in ("zh", "en"):
        assert (site_export / "articles" / f"{meta['slug']}.{lang}.md").read_text() == texts[lang]
    entry = next(a for a in index if a["slug"] == meta["slug"])
    assert entry["refs"] == articles.refs(texts)
    if meta["slug"] == "verkle-code-outlives-the-roadmap":
        assert "library:pkg:golang/github.com/crate-crypto/go-ipa" in entry["refs"] and "project:polygon" in entry["refs"]


def test_checker_catches_drift_and_stray_numbers(tmp_path):
    (tmp_path / "summary.json").write_text(json.dumps({"counts": {"projects": 280}}))
    meta = dict(slug="x", facts=[dict(id="n", value="281", check=dict(kind="count", key="projects"), link="site:board")],
                literals=[dict(text="2024", why="year")], sections=["ethereum"])
    texts = dict(zh="共 [281 个项目](site:board)，2024 年，另有 17 个。", en="[281 projects](site:board) in 2024 and 17 more [x](javascript:y).")
    found = articles.problems(meta, texts, articles.Export(tmp_path), {"board", "ethereum"}, lambda k, i: True)
    assert any("data says 280" in p for p in found)
    assert sum("'17'" in p for p in found) == 2
    assert any("javascript:y" in p for p in found)
    assert not any("2024" in p for p in found)


def test_checker_catches_a_wrong_number_inside_a_fact_link(tmp_path):
    (tmp_path / "summary.json").write_text(json.dumps({"counts": {"projects": 280, "repos": 707}}))
    facts = [dict(id="p", label=dict(zh="p", en="p"), value="280", check=dict(kind="count", key="projects"), link="site:board"),
             dict(id="r", label=dict(zh="r", en="r"), value="707", check=dict(kind="count", key="repos"), link="site:board")]
    meta = dict(slug="x", facts=facts, literals=[], sections=[])
    text = "[280 projects](site:board), [707 repos](site:board) and [150 of them](site:board)."
    found = articles.problems(meta, dict(zh=text, en=text), articles.Export(tmp_path), {"board"}, lambda k, i: True)
    assert sum("'150' in a fact link" in p for p in found) == 2
    assert not any("number '280'" in p or "number '707'" in p for p in found)


def test_articles_index_fits_the_budget(site_export):
    import gzip
    # 8 KB held six articles; nine articles with their fact footers need about 8.6 KB (v6 design-5).
    assert len(gzip.compress((site_export / "articles.json").read_bytes(), mtime=0)) <= 12 * 1024


# ---- design-3 §5: fact kinds on a hand-written export -------------------------------------------------------

VERSIONS = json.loads((ROOT / "tests" / "fixtures" / "version-majors.json").read_text())


@pytest.fixture
def export(tmp_path):
    """Four projects, four packages: p1 exposed with PQ code and ready, p2 exposed (remote search only), p3 and
    p4 clear (p4 only through a non-production dependency); package a wraps ecdsa by pulling in b."""
    algos = [dict(id="ecdsa", quantum="vulnerable_shor"), dict(id="ml-kem", quantum="quantum_safe"),
             dict(id="sha", quantum="vulnerable_grover")]
    projects = [
        dict(id="p1", category="L1", e=[[0, 2], [1, 2]], score=[29.6, 30, 0, 0, 90, 1, 0, 0, 3, 1]),
        dict(id="p2", category="L1", e=[[0, 64]], score=[50.0, 29, 10, 5, 80, 3, 0, 0, 2, 0]),
        dict(id="p3", category="DeFi", e=[[2, 2]], score=None),
        dict(id="p4", category="DeFi", e=[[0, 4]], score=[10.0, 0, 0, 0, 0, 0, 0, 0, 0]),
    ]
    files = {
        "summary.json": dict(counts=dict(projects=1234), algorithms=algos, projects=projects),
        "libs.json": [dict(id="pkg:npm/a", algos=["ecdsa"], projects=["p1", "p2"], wraps=["ecdsa"]),
                      dict(id="pkg:npm/b", algos=["ecdsa"], projects=["p1", "p2"], wraps=[]),
                      dict(id="pkg:npm/c", algos=["ecdsa", "sha"], projects=["p1"], wraps=[]),
                      dict(id="pkg:npm/d", algos=["sha"], projects=["p3"], wraps=[])],
        "deps.json": dict(version=1, pkgs=["pkg:npm/a", "pkg:npm/b", "pkg:npm/c", "pkg:npm/d"],
                          projects=["p1", "p2", "p3"], repos=["r1", "r2"], repo_project=[0, 1],
                          uses=[[0, 0, 2], [0, 1, 0], [1, 0, 2], [1, 1, 2], [2, 0, 0], [3, 2, 3]],
                          edges=[[0, 1, [0, 1]]],
                          alone=[[1, 1, "ecdsa", "sign", "wallet", 3.0], [2, 0, "ecdsa", "sign", "wallet", 2.0],
                                 [3, 2, "sha", "hash", "sdk", 1.0]]),
        "lib-versions.json": {"pkg:npm/a": {"p1": dict(v=VERSIONS["versions"]), "p2": dict(v=["catalog:", "5.0.0"])}},
        "project/p1.json": dict(score=dict(r=29.6, q=29.64, s=0, f=0, c=90)),
        "project/p3.json": dict(score=None),
    }
    for name, value in files.items():
        (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / name).write_text(json.dumps(value))
    return articles.Export(tmp_path)


def value(export, **check):
    value, problem = articles.fact_problem(dict(id="x", check=check), export)
    return problem if problem else value


@pytest.mark.parametrize("check, expected", [
    (dict(kind="count", key="projects"), "1,234"),
    (dict(kind="lib_direct_projects", lib="pkg:npm/a"), "1"),
    (dict(kind="lib_direct_projects", lib="pkg:npm/b"), "0"),
    (dict(kind="carrier_projects", parent="pkg:npm/a", child="pkg:npm/b"), "2"),
    (dict(kind="alone_pairs"), "3"),
    (dict(kind="alone_pairs", use="direct"), "1"),
    (dict(kind="alone_pairs", use="bundled"), "0"),
    (dict(kind="alone_pairs", use="transitive"), "1"),
    (dict(kind="alone_pairs", use="unknown"), "1"),
    (dict(kind="alone_libs_half"), "3"),
    (dict(kind="top_libs_alone_pairs", n=2), "1"),
    (dict(kind="top_libs_alone_pairs", n=3), "2"),
    (dict(kind="algo_impls", algo="ecdsa", count="packages", stat="projects"), "2"),
    (dict(kind="algo_impls", algo="ecdsa", count="packages", stat="median"), "2.5"),
    (dict(kind="algo_impls", algo="ecdsa", count="implementations", stat="median"), "1.5"),
    (dict(kind="algo_impls", algo="ecdsa", count="packages", stat="max"), "3"),
    (dict(kind="algo_impls", algo="ecdsa", count="packages", stat="at_least", n=3), "1"),
    (dict(kind="algo_impls", algo="ecdsa", count="implementations", stat="exactly", n=1), "1"),
    (dict(kind="algo_impls", algo="ecdsa", count="implementations", stat="project", project="p1"), "2"),
    (dict(kind="lib_majors", lib="pkg:npm/a", at_least=2), "1"),
    (dict(kind="lib_majors", lib="pkg:npm/a", at_least=5), "0"),
    (dict(kind="lib_max_version", lib="pkg:npm/a"), VERSIONS["max"]),
    (dict(kind="project_count"), "4"),
    (dict(kind="project_count", category="L1", grade="B"), "1"),
    (dict(kind="project_count", ready=True), "1"),
    (dict(kind="project_count", ready=False), "3"),
    (dict(kind="project_count", q_min=29), "2"),
    (dict(kind="project_count", qstate="exposed_nopq"), "1"),
    (dict(kind="quantum_state", state="exposed_pq"), "1"),
    (dict(kind="quantum_state", state="clear", category="DeFi"), "2"),
    (dict(kind="score_value", project="p1", dim="q"), "29.6"),
    (dict(kind="score_value", project="p1", dim="s"), "0.0"),
])
def test_fact_kinds(export, check, expected):
    assert value(export, **check) == expected


@pytest.mark.parametrize("check, message", [
    (dict(kind="lib_direct_projects", lib="pkg:npm/zz"), "cannot compute"),
    (dict(kind="carrier_projects", parent="pkg:npm/a"), "carrier_projects needs child"),
    (dict(kind="alone_pairs", use="sideways"), "use must be one of"),
    (dict(kind="alone_libs_half", lib="pkg:npm/a"), "alone_libs_half does not take lib"),
    (dict(kind="top_libs_alone_pairs", n=1), "ambiguous cut at 1"),
    (dict(kind="top_libs_alone_pairs", n=0), "n must be an integer"),
    (dict(kind="algo_impls", algo="ecdsa", count="packages", stat="at_least", n=4), "displayed buckets"),
    (dict(kind="algo_impls", algo="nope", count="packages", stat="median"), "cannot compute"),
    (dict(kind="lib_majors", lib="pkg:npm/a", at_least=1), "at_least must be"),
    (dict(kind="lib_max_version", lib="pkg:npm/d"), "no version with digits"),
    (dict(kind="project_count", grade="F"), "grade must be one of"),
    (dict(kind="quantum_state"), "quantum_state needs state"),
    (dict(kind="score_value", project="p3", dim="q"), "score is null"),
    (dict(kind="score_value", project="p9", dim="q"), "cannot compute"),
    (dict(kind="eth_group_size", group="l2"), "cannot compute"),
    (dict(kind="nonsense"), "unknown fact kind"),
])
def test_fact_argument_errors_are_problems(export, check, message):
    assert message in value(export, **check)


def test_version_rules_match_the_shared_fixture():
    assert [articles.major(v) for v in VERSIONS["versions"]] == VERSIONS["major"]
    assert sorted({articles.major(v) for v in VERSIONS["versions"]} - {None}) == [int(m) for m in VERSIONS["majors"]]
    assert articles.max_version(VERSIONS["versions"]) == VERSIONS["max"]


def _meta(facts=(), literals=(), **extra):
    return dict(slug="x", title=dict(zh="t", en="t"), summary=dict(zh="s", en="s"), sections=[],
                facts=list(facts), literals=list(literals), **extra)


def test_decimal_and_thousands_labels(export):
    facts = [dict(id="q", value="29.6", check=dict(kind="score_value", project="p1", dim="q"), link="site:project/p1"),
             dict(id="n", value="1,234", check=dict(kind="count", key="projects"), link="site:board")]
    good = "Q is [29.6](site:project/p1) over [1,234 projects](site:board)."
    bad = "Q is [29.5 or 29.6](site:project/p1) over [1,234 projects](site:board)."
    ok = articles.problems(_meta(facts), dict(zh=good, en=good), export, {"board", "project"}, lambda k, i: True)
    assert ok == []
    found = articles.problems(_meta(facts), dict(zh=bad, en=bad), export, {"board", "project"}, lambda k, i: True)
    assert sum("'29.5' in a fact link" in p for p in found) == 2


def test_numbers_in_title_and_summary(export):
    facts = [dict(id="n", value="1,234", check=dict(kind="count", key="projects"), link="site:board")]
    meta = _meta(facts, [dict(text="L2", why="name")])
    meta["title"] = dict(zh="1,234 个项目与 L2", en="9 copies of one curve")
    meta["summary"] = dict(zh="摘要", en="In 2026-12-28 we saw 1,234 projects and 7 more.")
    text = "[1,234 projects](site:board)"
    found = articles.problems(meta, dict(zh=text, en=text), export, {"board"}, lambda k, i: True)
    assert found == ["title.en: number '9' is neither a fact value nor a literal",
                     "summary.en: number '7' is neither a fact value nor a literal"]


QUOTE_KB = dict(posts=[dict(id="p", url="https://vitalik.eth.limo/general/2024/10/29/futures6.html"),
                       dict(id="q", url="https://vitalik.eth.limo/general/2024/10/14/futures1.html")],
                concerns=[dict(quotes=[dict(post="p", text="Today, a transaction can only be verified in one way: "
                                                         "ECDSA signatures.")])],
                open_questions=[])
P_URL = "https://vitalik.eth.limo/general/2024/10/29/futures6.html"


def _quotes(texts, extra=None):
    quotes, posts = articles.kb_quotes(QUOTE_KB)
    meta = _meta(quotes=extra or [])
    return articles.problems(meta, texts, None, set(), lambda k, i: True, quotes=quotes, posts=posts)


def test_blockquotes_must_be_verified_and_linked():
    ok = f"See [post]({P_URL}).\n\n> a transaction can only be verified\n> in one way: ECDSA signatures.\n"
    assert _quotes(dict(zh=ok, en=ok)) == []
    unlinked = "> a transaction can only be verified in one way\n"
    assert _quotes(dict(zh=ok, en=unlinked)) == ["en.md:1: blockquote source " + P_URL + " is not linked"]
    made_up = f"[post]({P_URL})\n\n> transactions will soon be verified in many ways\n"
    assert _quotes(dict(zh=ok, en=made_up)) == ["en.md:3: blockquote not in a verified quote"]


def test_english_inline_quotes_next_to_a_post_link():
    ok = f"He wrote that a transaction “can only be verified in one way” ([post]({P_URL})). He calls it \"hard\"."
    assert _quotes(dict(zh="中文", en=ok)) == []
    bad = f"He wrote that \"every account will be quantum safe\" ([post]({P_URL}))."
    found = _quotes(dict(zh="中文", en=bad))
    assert len(found) == 1 and "quote not in a verified passage of " + P_URL in found[0]
    # Quotes in paragraphs without a link to a post are not checked; the article's own quotes count as verified.
    assert _quotes(dict(zh="中文", en="They call it \"a very long migration path\".")) == []
    own = f"He wrote \"each piece of the protocol needs a replacement\" ([post](https://vitalik.eth.limo/general/2024/10/14/futures1.html))."
    assert _quotes(dict(zh="中文", en=own), [dict(post="q", text="each piece of the protocol needs a replacement soon")]) == []
    assert _quotes(dict(zh="中文", en=ok), [dict(post="zz", text="x" * 30)]) == ["quotes: unknown post 'zz'"]


def test_links_to_unknown_articles(export):
    text = "[a](site:articles/real) and [b](site:articles/missing)"
    found = articles.problems(_meta(), dict(zh=text, en=text), export, {"articles"}, lambda k, i: True, slugs={"real"})
    assert found == ["link site:articles/missing: unknown article 'missing'"] * 2


def test_refs_normalisation():
    texts = dict(zh="[x](site:builders?tab=impact&lib=pkg%3Anpm%2Fa) [y](site:project/p1) [z](site:articles/b)",
                 en="[x](site:primitive/ecdsa) [q](site:quantum?state=exposed_pq) [l](site:library/pkg%3Anpm%2Fa)")
    assert articles.refs(texts) == ["builders", "library:pkg:npm/a", "primitive:ecdsa", "project:p1", "quantum"]


def test_web_constants_match():
    """articles.WEB_PROD and PQ_IDS mirror web/src/lib/qstate.ts PROD and web/src/lib/pq.ts PQ_IDS."""
    web = ROOT / "web" / "src"
    ev = dict(re.findall(r"(\w+): (\d+)", re.search(r"export const EV = \{([^}]*)\}", (web / "data.ts").read_text()).group(1)))
    prod = re.search(r"export const PROD = (.+)", (web / "lib" / "qstate.ts").read_text()).group(1)
    bits = 0
    for name in re.findall(r"EV\.(\w+)", prod):
        bits |= int(ev[name])
    assert bits == articles.WEB_PROD
    pq = re.search(r"PQ_IDS: ReadonlySet<string> = new Set\(\[([^\]]*)\]", (web / "lib" / "pq.ts").read_text()).group(1)
    assert set(re.findall(r"'([^']+)'", pq)) == articles.PQ_IDS


# ---- design-4 §7: exchange-section kinds and the cex.yaml quote source ---------------------------------------
CEX_SMALL = json.loads((ROOT / "tests" / "fixtures" / "cex-small.json").read_text())


@pytest.fixture
def cex_export(tmp_path):
    (tmp_path / "cex.json").write_text(json.dumps(CEX_SMALL["cex"]))
    (tmp_path / "summary.json").write_text(json.dumps(dict(counts={}, algorithms=CEX_SMALL["algorithms"], projects=[])))
    return articles.Export(tmp_path)


def test_cex_repo_rule_matches_the_shared_fixture():
    for repo, want in CEX_SMALL["expected"].items():
        assert articles.cex_repo_stats(CEX_SMALL["cex"]["repos"][repo], CEX_SMALL["algorithms"]) == want


@pytest.mark.parametrize("check, expected", [
    (dict(kind="cex_count", key="members"), "2"),
    (dict(kind="cex_scheme", algo="ecdsa-secp256k1", col="chains"), "103"),
    (dict(kind="cex_scheme", algo="ecdsa-secp256k1", col="stacks"), "2"),
    (dict(kind="cex_scheme", algo="ml-dsa-44", col="stacks"), "0"),
    (dict(kind="cex_repo", repo="a/zk", stat="algos"), "4"),
    (dict(kind="cex_repo", repo="a/zk", stat="shor"), "2"),
    (dict(kind="cex_repo", repo="a/zk", stat="trusted"), "1"),
    (dict(kind="cex_repo", repo="a/zk", stat="unknown"), "1"),
    (dict(kind="cex_repo", repo="b/none", stat="shor"), "0"),
])
def test_cex_fact_kinds(cex_export, check, expected):
    assert value(cex_export, **check) == expected


@pytest.mark.parametrize("check, message", [
    (dict(kind="cex_count", key="nosuch"), "unknown cex.json count"),
    (dict(kind="cex_scheme", algo="rsa", col="chains"), "no scheme row"),
    (dict(kind="cex_scheme", algo="ecdsa-secp256k1", col="rows"), "col must be chains or stacks"),
    (dict(kind="cex_repo", repo="zz/zz", stat="shor"), "no cex.json repository"),
    (dict(kind="cex_repo", repo="a/zk", stat="median"), "stat must be one of"),
    (dict(kind="cex_repo", repo="a/zk"), "cex_repo needs stat"),
])
def test_cex_fact_argument_errors_are_problems(cex_export, check, message):
    assert message in value(cex_export, **check)


def test_blockquotes_from_the_cex_kb():
    url = "https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html"
    kb = dict(posts=[dict(id="solvency", url=url)], concerns=[], open_questions=[])
    cex_kb = dict(quotes=[dict(post="solvency", text="Given this kind of setup, making even a single extra message to "
                                                     "prove control of an address is an expensive operation!")])
    quotes, posts = articles.kb_quotes(kb, cex_kb)
    ok = f"See [post]({url}).\n\n> making even a single extra message to prove control of an address is an expensive operation!\n"
    bad = ok.replace("expensive", "cheap")
    check = lambda t: articles.problems(_meta(), dict(zh=t, en=t), None, set(), lambda k, i: True, quotes=quotes, posts=posts)
    assert check(ok) == []
    assert check(bad) == ["zh.md:3: blockquote not in a verified quote", "en.md:3: blockquote not in a verified quote"]
# ---- design-5 §7: funders kinds, the qualifier rule and the float format -----------------------------------
FUND_SMALL = json.loads((ROOT / "tests" / "fixtures" / "funders-small.json").read_text())
@pytest.fixture
def fund_export(tmp_path):
    (tmp_path / "funders.json").write_text(json.dumps(FUND_SMALL["funders"]))
    return articles.Export(tmp_path)
@pytest.mark.parametrize("check, expected", [
    (dict(kind="fund_count", key="s_points"), "1,891.6"),
    (dict(kind="fund_count", key="s_share_shor"), "91.4"),
    (dict(kind="fund_count", key="spearman"), "0.56"),
    (dict(kind="fund_count", key="dropped_f"), "11"),
    (dict(kind="fund_lib", lib="pkg:golang/a", col="points"), "139.5"),
    (dict(kind="fund_lib", lib="pkg:npm/b", col="rank"), "2"),
    (dict(kind="fund_lib", lib="pkg:npm/b", col="users"), "9"),
    (dict(kind="fund_lib", lib="pkg:golang/a", col="direct"), "1"),
    (dict(kind="fund_lib", lib="pkg:golang/a", col="alone"), "3"),
    (dict(kind="fund_direction", direction="setup", col="points"), "336.0"),
    (dict(kind="fund_direction", direction="setup", col="events"), "2"),
    (dict(kind="fund_direction", direction="proofs", col="prod"), "34"),
    (dict(kind="fund_direction", direction="pq", col="cat", category="L2"), "1"),
    (dict(kind="fund_direction", direction="pq", col="cat", category="ZK"), "0"),
    (dict(kind="fund_direction", direction="setup", col="event_projects", event="setup:kzg"), "2"),
    (dict(kind="fund_direction", direction="setup", col="event_points", event="setup:groth16"), "129.7"),
    (dict(kind="fund_grade", grade="B", col="libs"), "34.5"),
    (dict(kind="fund_grade", grade="E", col="prims"), "48"),
    (dict(kind="fund_grade", grade="A", col="projects"), "1"),
    (dict(kind="fund_grade", grade="D", col="cat", category="L1"), "1"),
])
def test_fund_fact_kinds(fund_export, check, expected):
    assert value(fund_export, **check) == expected
@pytest.mark.parametrize("check, message", [
    (dict(kind="fund_count", key="nosuch"), "unknown funders.json count"),
    (dict(kind="fund_lib", lib="pkg:npm/zz", col="points"), "no funders.json library"),
    (dict(kind="fund_lib", lib="pkg:npm/b", col="share"), "col must be one of"),
    (dict(kind="fund_direction", direction="nosuch", col="prod"), "no funders.json direction"),
    (dict(kind="fund_direction", direction="proofs", col="points"), "direction has no model events"),
    (dict(kind="fund_direction", direction="setup", col="event_points"), "needs event"),
    (dict(kind="fund_direction", direction="setup", col="event_points", event="setup:x"), "has no event"),
    (dict(kind="fund_grade", grade="F", col="projects"), "grade must be one of"),
    (dict(kind="fund_grade", grade="A", col="cat", category="ZK"), "no graded projects in category"),
    (dict(kind="fund_grade", grade="A"), "fund_grade needs col"),
])
def test_fund_fact_argument_errors_are_problems(fund_export, check, message):
    assert message in value(fund_export, **check)
def test_floats_get_thousands_separators():
    assert articles._format(1891.6) == "1,891.6"
    assert articles._format(29.6) == "29.6"
    assert articles._format(1234) == "1,234"
    assert articles._format("34.5") == "34.5"
QUAL = dict(zh="建模风险点", en="modelled risk points")
def _qual_meta(summary_en="Single libraries carry most of the points.", qualifier=QUAL):
    fact = dict(id="share", label=dict(zh="s", en="s"), value="91.4",
                check=dict(kind="fund_count", key="s_share_shor"), link="site:funders?tab=libraries")
    if qualifier:
        fact["qualifier"] = qualifier
    meta = _meta([fact], [dict(text="%", why="sign")])
    meta["summary"] = dict(zh="摘要", en=summary_en)
    return meta
QUAL_OK = dict(zh="Shor 可破的配对承担了 [91.4%](site:funders?tab=libraries) 的单库建模风险点。",
               en="Shor-breakable pairs carry [91.4%](site:funders?tab=libraries) of the single-library modelled risk points.")
def test_qualifier_rule_passes(fund_export):
    assert articles.problems(_qual_meta(), QUAL_OK, fund_export, {"funders"}, lambda k, i: True) == []
def test_qualifier_missing_in_the_summary(fund_export):
    found = articles.problems(_qual_meta("Shor-breakable pairs carry 91.4% of the points."), QUAL_OK, fund_export,
                              {"funders"}, lambda k, i: True)
    assert found == ["fact share: summary.en prints 91.4 without 'modelled risk points'"]
def test_qualifier_missing_in_a_paragraph(fund_export):
    texts = dict(QUAL_OK, en=QUAL_OK["en"] + "\n\nAgain, [91.4%](site:funders?tab=libraries) of the points.")
    found = articles.problems(_qual_meta(), texts, fund_export, {"funders"}, lambda k, i: True)
    assert found == ["fact share: en.md: a paragraph prints 91.4 without 'modelled risk points'"]
@pytest.mark.parametrize("extra", ["Again, 91.4% of the points.", "Again, [91.4%](site:funders?tab=method) of the points."])
def test_qualifier_missing_where_the_value_is_unlinked_or_linked_elsewhere(fund_export, extra):
    texts = dict(QUAL_OK, en=QUAL_OK["en"] + "\n\n" + extra)
    found = articles.problems(_qual_meta(), texts, fund_export, {"funders"}, lambda k, i: True)
    # The number rule may also flag the repetition; the qualifier rule must flag it on its own.
    assert "fact share: en.md: a paragraph prints 91.4 without 'modelled risk points'" in found
def test_qualified_fact_without_a_qualifier(fund_export):
    found = articles.problems(_qual_meta(qualifier=None), QUAL_OK, fund_export, {"funders"}, lambda k, i: True)
    assert found == ["fact share: model-point values need a qualifier"]
