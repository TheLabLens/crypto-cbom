"""AC-11: every article's numbers are linked facts that match the exported data, or declared literals (design-2 §6.3)."""
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

from cbom import articles
from cbom.paths import DATA, ROOT, SQLITE_DB

PAGE_IDS = re.findall(r"'([a-z-]+)'", (ROOT / "web" / "src" / "routes.ts").read_text().split("] as const")[0])
ARTICLES = articles.load(DATA / "articles")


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

        assert articles.problems(meta, texts, articles.Export(site_export), set(PAGE_IDS), known) == []
    index = json.loads((site_export / "articles.json").read_text())
    assert [a["slug"] for a in index] == [m["slug"] for m, _ in ARTICLES]
    for lang in ("zh", "en"):
        assert (site_export / "articles" / f"{meta['slug']}.{lang}.md").read_text() == texts[lang]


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
