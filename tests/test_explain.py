"""Explanation templates, glossary and generated text (design sections 5.5 and 6.10, AC-13)."""
import json
import re
import sqlite3
from collections import defaultdict

import pytest

from cbom import explain, score
from cbom.paths import SQLITE_DB
from score_harness import CONFIG, GLOSSARY, TEMPLATES, Catalogue

TERMS = {t["id"] for t in GLOSSARY}
FOUR = {"stuck", "affected", "fragile", "certainty"}
ENCODED = re.compile(r"%[0-9A-Fa-f]{2}")
NOBLE = "pkg:npm/%40noble/curves"


def test_every_code_has_both_languages_and_only_allowed_placeholders():
    assert set(TEMPLATES["codes"]) == set(explain.PLACEHOLDERS)
    for code, text in TEMPLATES["codes"].items():
        assert set(text) == {"zh", "en"}
        for lang in ("zh", "en"):
            assert explain.placeholders(text[lang]) <= explain.PLACEHOLDERS[code], (code, lang)
        assert explain.placeholders(text["zh"]) == explain.placeholders(text["en"]), code
    for table in (TEMPLATES["zones"], *TEMPLATES["impact"].values()):
        for value in table.values():
            assert explain.placeholders(value["zh"]) == explain.placeholders(value["en"]) == set()


def test_every_code_the_scorer_emits_has_a_template():
    emitted = {*score.SHOR_CODE.values(), "q.shor_other", *score.F_CODE.values(), *score.GAP_ORDER,
               "s.single_lib", "s.single_lib_sole", "s.pq_single_lib", "f.pq_watch",
               *(f"f.{status}" for status in CONFIG["fragility"]["ai_math"]),
               *(f"f.cause_{tag.split('_')[0]}" for tag in CONFIG["fragility_causes"])}
    assert emitted <= set(TEMPLATES["codes"])


def test_glossary_covers_every_referenced_term():
    text = json.dumps(TEMPLATES, ensure_ascii=False)
    assert set(re.findall(r"\[\[term:([^|\]]+)\|", text)) <= TERMS
    assert len(GLOSSARY) >= 40 and len(TERMS) == len(GLOSSARY)
    assert {t["topic"] for t in GLOSSARY} == {"basics", "quantum", "structure", "evidence", "scoring"}
    for term in GLOSSARY:
        assert set(term.get("see_also", [])) <= TERMS


def sample():
    cat = Catalogue()
    shared = cat.lib("pkg:cargo/shared", ["ecdsa-secp256k1"])
    for pid in ("a", "b"):                                             # two projects behind one library
        cat.project(pid)
        rid = cat.repo(pid, "node")
        cat.dep(rid, shared)
        cat.finding(rid, "sha-1")
        cat.finding(rid, "bn254-pairing")
        cat.finding(rid, "groth16")
    cat.project("solo")
    rid = cat.repo("solo", "node")
    cat.dep(rid, cat.lib("pkg:cargo/solo-sig", ["ed25519"]))
    cat.finding(rid, "ml-dsa-65")
    cat.finding(rid, "x25519")
    cat.project("web", "CEX")
    sdk = cat.repo("web", "client", "sdk")
    cat.dep(sdk, cat.lib(NOBLE, ["ecdsa-p256"], name="@noble/curves"))
    cat.repo("web", "gone", "sdk", active=0, status="failed", code=False)
    cat.project("weak")
    cat.finding(cat.repo("weak", "node"), "ecdsa-secp256k1", tier="T0")
    cat.project("thin")
    cat.claim("thin", "ecdsa-secp256k1", cat.repo("thin", "node", status=None, code=False))
    cat.project("closed", "CEX")
    cat.finding(cat.repo("closed", "node", lang="Dockerfile"), "ecdsa-secp256k1")
    cat.project("none")
    cat.project("busy")                                                # quantum in three places, a sole Merkle library
    node = cat.repo("busy", "node")
    cat.dep(node, cat.lib("pkg:cargo/merkle", ["merkle-tree"]))
    cat.finding(node, "ecdsa-secp256k1")
    cat.finding(node, "x25519")
    cat.finding(cat.repo("busy", "wallet", "wallet"), "ecdsa-secp256k1")
    cat.finding(cat.repo("busy", "contracts", "contracts"), "ecdsa-secp256k1")
    return cat


def generate(cat, factors=None):
    rows = score.score_all(cat.db, dict(CONFIG, explain=TEMPLATES))
    status = {r[0]: r[2] for r in rows.scores}
    texts = defaultdict(lambda: defaultdict(list))
    for pid, lang, section, position, text, refs in rows.explanations:
        texts[pid, lang][section].append((text, json.loads(refs)))
    if factors is not None:
        for row in rows.factors:
            factors[row[0]].append(row)
    return status, texts


def missing_stuck_impacts(factors, affected, lang):
    """Impact lines of the stuck events' most affected functions that the affected section lacks.
    `factors` are one project's score_factors rows in FACTOR_COLUMNS order (design section 6.10)."""
    stuck = sorted((f for f in factors if (f[1] == "S" or f[4].startswith("legacy:"))
                    and f[9] >= CONFIG["material_points"]), key=lambda f: (-f[9], f[1], f[4]))[:2]
    missing = []
    for f in stuck:
        functions = json.loads(f[10])
        if functions:
            cls, zone = functions[0]["class"], functions[0]["zone"]
            line = TEMPLATES["impact"][cls].get(zone, TEMPLATES["impact"][cls]["_default"])[lang]
            if line not in affected:
                missing.append((f[4], line))
    return missing


def check_text(text, refs, exists):
    assert "{" not in text and "}" not in text, text
    assert not ENCODED.search(explain.plain(text)), text
    assert refs == explain.refs(text)
    for ref in refs:
        kind, ident = ref.split(":", 1)
        assert exists(kind, ident), ref


def catalogue_exists(db):
    tables = dict(algo=("algorithms", "algo_id"), lib=("crypto_libs", "lib_id"), repo=("repositories", "repo_id"))

    def exists(kind, ident):
        if kind == "term":
            return ident in TERMS
        table, column = tables[kind]
        return db.execute(f"SELECT 1 FROM {table} WHERE {column} = ?", (ident,)).fetchone() is not None
    return exists


def test_generated_text_has_four_sections_in_both_languages():
    cat = sample()
    status, texts = generate(cat)
    exists = catalogue_exists(cat.db)
    assert status["none"] == "unscored" and status["weak"] == "unconfirmed" and status["thin"] == "provisional"
    for pid, st in status.items():
        for lang in ("zh", "en"):
            sections = texts[pid, lang]
            if st == "unscored":
                assert set(sections) == {"certainty"}
                continue
            assert FOUR <= set(sections) <= FOUR | {"grade"}, (pid, lang)
            assert ("grade" in sections) == (st == "scored")
            for items in sections.values():
                for text, refs in items:
                    check_text(text, refs, exists)
        assert [len(v) for v in texts[pid, "zh"].values()] == [len(v) for v in texts[pid, "en"].values()]


def test_every_stuck_problem_has_an_impact_line():
    factors = defaultdict(list)
    status, texts = generate(sample(), factors)
    commitment = TEMPLATES["impact"]["commitment"]["node_client"]["en"]
    assert any("pkg:cargo/merkle" in t for t, _ in texts["busy", "en"]["stuck"])
    assert len(texts["busy", "en"]["affected"]) == 3 and commitment in [t for t, _ in texts["busy", "en"]["affected"]]
    for pid, st in status.items():
        for lang in ("zh", "en"):
            if st != "unscored":
                affected = [t for t, _ in texts[pid, lang]["affected"]]
                assert missing_stuck_impacts(factors[pid], affected, lang) == [], (pid, lang)


def test_single_library_wording_depends_on_how_many_projects_use_it():
    status, texts = generate(sample())
    shared = " ".join(t for t, _ in texts["a", "en"]["stuck"])
    sole = " ".join(t for t, _ in texts["solo", "en"]["stuck"])
    assert "[[lib:pkg:cargo/shared|shared]]" in shared and "the dataset lists 1 more project(s)" in shared
    assert "[[lib:pkg:cargo/solo-sig|solo-sig]]" in sole and "the dataset lists" not in sole
    assert "本数据集里另外还有 1 个项目" in texts["a", "zh"]["stuck"][0][0]


def test_library_names_are_shown_decoded():
    status, texts = generate(sample())
    stuck = texts["web", "en"]["stuck"][0][0]
    assert f"[[lib:{NOBLE}|@noble/curves]]" in stuck and "@noble/curves" in explain.plain(stuck)


def test_certainty_names_scope_gaps_and_closed_source():
    status, texts = generate(sample())
    web = [t for t, _ in texts["web", "en"]["certainty"]]
    assert web[1].startswith("Repositories that were deleted or archived") and "Only public SDKs" in web[2]
    closed = [t for t, _ in texts["closed", "zh"]["certainty"]]
    assert closed[-1].startswith("节点源码未公开")
    assert texts["solo", "en"]["fragile"][-1][0].startswith("The [[term:pqc|")       # f.pq_watch note


@pytest.mark.skipif(not SQLITE_DB.exists(), reason="needs dist/crypto_cbom.sqlite from make build-db")
def test_built_database_has_complete_explanations():
    db = sqlite3.connect(f"file:{SQLITE_DB}?mode=ro", uri=True)
    exists = catalogue_exists(db)
    sections = defaultdict(set)
    for pid, lang, section, text, refs in db.execute(
            "SELECT project_id, lang, section, text, refs FROM project_explanations"):
        sections[pid, lang].add(section)
        check_text(text, json.loads(refs), exists)
    scored = [pid for (pid,) in db.execute("SELECT project_id FROM project_scores WHERE status != 'unscored'")]
    assert scored
    for pid in scored:
        for lang in ("zh", "en"):
            assert FOUR <= sections[pid, lang], (pid, lang)
    factors, affected = defaultdict(list), defaultdict(list)
    for row in db.execute(f"SELECT {', '.join(score.FACTOR_COLUMNS)} FROM score_factors"):
        factors[row[0]].append(row)
    for pid, lang, text in db.execute("SELECT project_id, lang, text FROM project_explanations WHERE section = 'affected'"):
        affected[pid, lang].append(text)
    for pid in scored:
        for lang in ("zh", "en"):
            assert missing_stuck_impacts(factors[pid], affected[pid, lang], lang) == [], (pid, lang)
