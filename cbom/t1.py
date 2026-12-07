"""T1: remote code search over Sourcegraph, for repositories we have not downloaded.

One query covers a batch of repositories and a group of API rules (combined into one RE2
regex). Matching lines are attributed to rules locally, exactly like T2. Sourcegraph searches
the default branch, so findings carry the commit Sourcegraph reports, not the pinned scan commit,
and they cannot be checked for comments: they stay tier T1.

Replies are cached per query in $CBOM_CACHE/t1, so reruns cost nothing unless rules change.
"""
import gzip
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from cbom.findings import finding
from cbom.paths import cache_dir
from cbom.scope import classify, is_vendored
from cbom.t2 import EXT_LANG, load_rules

ENDPOINT = os.environ.get("CBOM_SOURCEGRAPH_URL", "https://sourcegraph.com") + "/.api/search/stream"
TOKEN = os.environ.get("SRC_ACCESS_TOKEN")
# CBOM_T1_CACHE_ONLY=1 uses cached replies only; uncached batches are reported as not searched.
CACHE_ONLY = os.environ.get("CBOM_T1_CACHE_ONLY") == "1"


class NotCached(Exception):
    pass
REPO_BATCH = 4
RULE_GROUPS = 4
MAX_PER_RULE = 10
EXCLUDE = r"-file:(^|/)(node_modules|vendor|test|tests|__tests__|testdata|docs?|examples?|fixtures)/ -file:(_test\.go|\.t\.sol|\.(test|spec)\.[jt]sx?)$"


def _query(slugs, pattern):
    repos = "|".join(re.escape(s) for s in slugs)
    return f"repo:^github\\.com/(?:{repos})$ fork:yes archived:yes type:file case:yes count:5000 timeout:90s {EXCLUDE} patterntype:regexp /{pattern}/"


def _stream(query, timeout=180):
    """Return (matches, skipped) for one query, from cache when available."""
    key = hashlib.sha256(query.encode()).hexdigest()
    path = cache_dir() / "t1" / f"{key}.json.gz"
    if path.exists():
        return json.loads(gzip.decompress(path.read_bytes()))
    if CACHE_ONLY:
        raise NotCached(query)
    url = ENDPOINT + "?" + urllib.parse.urlencode({"q": query, "display": "-1"})
    headers = {"Accept": "text/event-stream", "User-Agent": "crypto-cbom"}
    if TOKEN:
        headers["Authorization"] = f"token {TOKEN}"
    req = urllib.request.Request(url, headers=headers)
    matches, skipped, event = [], [], None
    for attempt in range(8):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                for raw in resp:
                    line = raw.decode("utf-8", "replace").rstrip("\n")
                    if line.startswith("event: "):
                        event = line[7:]
                    elif line.startswith("data: "):
                        data = json.loads(line[6:])
                        if event == "matches":
                            matches.extend(m for m in data if m.get("type") == "content")
                        elif event == "progress" and data.get("done"):
                            skipped = data.get("skipped", [])
            break
        except urllib.error.HTTPError as exc:
            if attempt == 7 or exc.code not in (429, 500, 502, 503, 504):
                raise
            # Anonymous Sourcegraph access is rate limited; back off and retry.
            time.sleep(min(600, 45 * 2 ** attempt))
            matches, skipped = [], []
        except (OSError, ValueError):
            if attempt == 7:
                raise
            time.sleep(10 * (attempt + 1))
            matches, skipped = [], []
    result = [matches, skipped]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(json.dumps(result).encode(), mtime=0))
    return result


def _lines(match):
    for chunk in match.get("chunkMatches") or []:
        start = chunk.get("contentStart", {}).get("line", 0)
        for k, text in enumerate(chunk.get("content", "").split("\n")):
            yield start + k + 1, text
    for lm in match.get("lineMatches") or []:
        yield lm.get("lineNumber", 0) + 1, lm.get("line") or lm.get("preview", "")


def scan(repos, workers=4, log=print):
    """Search the given repositories. Returns (findings, searched_repo_ids, stats)."""
    api, _ = load_rules()
    groups = [api[i::RULE_GROUPS] for i in range(RULE_GROUPS)]
    by_slug = {}
    for r in repos:
        by_slug.setdefault(r.slug.lower(), []).append(r)
    slugs = sorted(by_slug)
    jobs = [(slugs[i:i + REPO_BATCH], g) for i in range(0, len(slugs), REPO_BATCH) for g in groups]
    found, seen_repos, kept, incomplete = [], set(), {}, set()
    stats = dict(queries=len(jobs), matches=0, skipped=0)

    def run(job):
        batch, rules = job
        pattern = "|".join(f"(?:{r.source})" for r in rules)
        try:
            matches, skipped = _stream(_query(batch, pattern))
        except NotCached:
            return batch, rules, None
        # Repositories that timed out inside a batch are searched again one at a time.
        late = {s.lower() for k in skipped if k.get("reason") == "shard-timeout"
                for s in re.findall(r"github\.com/([\w.-]+/[\w.-]+)", k.get("message", ""))}
        if len(batch) > 1:
            for slug in sorted(late & set(batch)):
                try:
                    m2, s2 = _stream(_query([slug], pattern))
                except NotCached:
                    return batch, rules, None
                matches = [m for m in matches if m.get("repository", "").lower() != f"github.com/{slug}"] + m2
                skipped = [k for k in skipped if slug not in k.get("message", "").lower()] + s2
        return batch, rules, (matches, skipped)

    with ThreadPoolExecutor(workers) as pool:
        for n, (batch, rules, reply) in enumerate(pool.map(run, jobs), 1):
            if reply is None:
                incomplete.update(batch)
                continue
            matches, skipped = reply
            stats["matches"] += len(matches)
            stats["skipped"] += len(skipped)
            for m in matches:
                slug = m.get("repository", "").removeprefix("github.com/").lower()
                commit = m.get("commit") or ""
                path = m.get("path", "")
                lang = EXT_LANG.get(path.rsplit(".", 1)[-1].lower())
                if slug not in by_slug or not lang or not re.fullmatch(r"[0-9a-f]{40}", commit):
                    continue
                scope = classify(path)
                for line, text in _lines(m):
                    for rule in rules:
                        if rule.langs and lang not in rule.langs:
                            continue
                        if not rule.regex.search(text):
                            continue
                        for repo in by_slug[slug]:
                            seen_repos.add(repo.repo_id)
                            for algo in rule.algo_ids:
                                key = (repo.repo_id, rule.id, algo, scope)
                                if kept.get(key, 0) >= MAX_PER_RULE or (key, path) in kept:
                                    continue
                                kept[key] = kept.get(key, 0) + 1
                                kept[(key, path)] = 1
                                found.append(finding(repo.repo_id, commit, path, "T1", rule.id, algo, scope,
                                                     is_vendored(path), rule.confidence, line=line, snippet=text.strip()))
            if n % 20 == 0:
                log(f"T1: {n}/{len(jobs)} queries")
    stats["repos_with_hits"] = len(seen_repos)
    stats["not_searched"] = len(incomplete)
    # A repository counts as searched only when every rule group finished for its batch.
    searched = {r.repo_id for slug, rs in by_slug.items() if slug not in incomplete for r in rs}
    found = [f for f in found if f["repo_id"] in searched]
    return found, searched, stats
