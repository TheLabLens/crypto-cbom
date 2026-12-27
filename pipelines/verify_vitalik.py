"""Check the quotes in data/kb/ethereum.yaml against the live posts (v6 design-2 §4.5). Network; not run in CI.

usage: python pipelines/verify_vitalik.py [--refresh]

For every cited post: the <title> equals posts[].title, the URL date equals posts[].date, every concern,
open-question, exchange-section (data/kb/cex.yaml) and article (data/articles/*/article.yaml quotes) quote is a substring of the post text
(whitespace collapsed on both sides), and every named[].as alias occurs in its post.
Writes dist/vitalik-verify.json; the last line printed is the summary.
Exit 0 when everything matches, 1 on any mismatch (fix the YAML, never loosen the check), 2 when a post could
not be fetched (rerun later; do not claim verification).
"""
import argparse
import hashlib
import html
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from threading import BoundedSemaphore

import yaml
from claim_sources import Fetcher, Page

ROOT = Path(__file__).resolve().parents[1]
KB = ROOT / "data" / "kb" / "ethereum.yaml"
OUT = ROOT / "dist" / "vitalik-verify.json"
URL_DATE = re.compile(r"/general/(\d{4})/(\d{2})/(\d{2})/")


class PostText(Page):
    # The posts keep quoted passages in blockquotes and occasionally in <pre>; only drop non-content elements.
    omit = {"script", "style", "svg", "noscript", "template"}


def collapse(text):
    return re.sub(r"\s+", " ", text).strip()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true", help="ignore the HTTP cache")
    args = parser.parse_args()
    kb = yaml.safe_load(KB.read_text(encoding="utf-8"))
    cache = Path(os.environ.get("CBOM_CACHE", ROOT / ".cache")) / "vitalik"
    fetcher = Fetcher(cache, args.refresh, 30, BoundedSemaphore(4))
    fetcher.max_bytes = 40_000_000  # some posts inline large images
    quotes = {}
    for c in kb["concerns"]:
        for q in c["quotes"]:
            quotes.setdefault(q["post"], []).append((c["id"], q["text"]))
    for q in kb["open_questions"]:
        quotes.setdefault(q["post"], []).append((q["id"], q["text"]))
    # Article quotes not already in the KB (v6 design-3 §5.4), checked under the owner id article:<slug>.
    post_ids = {p["id"] for p in kb["posts"]}
    for path in sorted((ROOT / "data" / "articles").glob("*/article.yaml")):
        meta = yaml.safe_load(path.read_text(encoding="utf-8"))
        for q in meta.get("quotes", []):
            if q["post"] not in post_ids:
                print(f"article:{meta['slug']}: unknown post {q['post']!r}")
                return 1
            quotes.setdefault(q["post"], []).append((f"article:{meta['slug']}", q["text"]))
    # Exchange-section quotes (v6 design-4 §5), checked under the owner id cex:<id>.
    cex = ROOT / "data" / "kb" / "cex.yaml"
    if cex.exists():
        for q in yaml.safe_load(cex.read_text(encoding="utf-8"))["quotes"]:
            if q["post"] not in post_ids:
                print(f"cex:{q['id']}: unknown post {q['post']!r}")
                return 1
            quotes.setdefault(q["post"], []).append((f"cex:{q['id']}", q["text"]))
    aliases = {}
    for c in kb["concerns"]:
        for n in c.get("named", []):
            aliases.setdefault(n["post"], []).append((c["id"], n["as"]))
    report, failures, unreachable, n_quotes = [], [], 0, 0
    for post in kb["posts"]:
        record = fetcher.get(post["url"], "vitalik_post")
        row = dict(id=post["id"], url=post["url"], status="fetched" if record else "unreachable", quotes=[])
        report.append(row)
        if not record:
            unreachable += 1
            print(f"{post['id']}: could not fetch {post['url']}: {fetcher.failed.get(post['url'])}")
            continue
        body = record["body"]
        text = collapse(PostText(body).text())
        title = re.search(r"<title>(.*?)</title>", body, re.S | re.I)
        title = collapse(html.unescape(title.group(1))) if title else ""
        if title != post["title"]:
            failures.append(f"{post['id']}: title {title!r} differs from {post['title']!r}")
        m = URL_DATE.search(post["url"])
        if not m or "-".join(m.groups()) != post["date"]:
            failures.append(f"{post['id']}: url date differs from {post['date']}")
        for owner, quote in quotes.get(post["id"], []):
            n_quotes += 1
            found = collapse(quote) in text
            row["quotes"].append(dict(concern=owner, sha256=hashlib.sha256(quote.encode()).hexdigest(), found=found))
            if not found:
                failures.append(f"{post['id']}: {owner}: quote not found: {quote[:70]!r}")
        for owner, alias in aliases.get(post["id"], []):
            if alias not in text:
                failures.append(f"{post['id']}: {owner}: alias {alias!r} not found")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(checked_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                   posts=report), indent=1) + "\n")
    for line in failures:
        print(line)
    print(f"verify-vitalik: {n_quotes} quotes, {len(kb['posts'])} posts, {len(failures) + unreachable} failures")
    return 1 if failures else 2 if unreachable else 0


if __name__ == "__main__":
    sys.exit(main())
