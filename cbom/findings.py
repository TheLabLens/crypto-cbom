"""Read, build and merge code-layer findings stored in data/scans/code_findings.jsonl."""
import hashlib
import json
from pathlib import Path

from cbom import __version__
from cbom.paths import DATA

FINDINGS = DATA / "scans" / "code_findings.jsonl"
IDENTITY = ("repo_id", "commit_sha", "path", "line", "tier", "rule_id", "algo_id")


def finding(repo_id, commit_sha, path, tier, rule_id, algo_id, scope, is_vendored, confidence,
            line=None, snippet=None):
    row = dict(repo_id=repo_id, commit_sha=commit_sha, path=path, tier=tier, rule_id=rule_id,
               algo_id=algo_id, scope=scope, is_vendored=int(bool(is_vendored)), confidence=confidence,
               scanner_version=__version__)
    if line is not None:
        row["line"] = int(line)
    if snippet:
        row["snippet"] = snippet[:200]
    key = json.dumps([row.get(k) for k in IDENTITY], separators=(",", ":"))
    return {"finding_id": hashlib.sha256(key.encode()).hexdigest(), **row}


def read(path: Path = FINDINGS):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def merge(new_rows, scanned, tiers, path: Path = FINDINGS):
    """Replace the findings of the scanned (repo_id, tier) pairs and keep everything else.

    Rows are written sorted so that reruns produce stable diffs.
    """
    replaced = {(repo, tier) for repo in scanned for tier in tiers}
    kept = [r for r in read(path) if (r["repo_id"], r["tier"]) not in replaced]
    rows = {r["finding_id"]: r for r in kept + list(new_rows)}
    ordered = sorted(rows.values(), key=lambda r: (r["repo_id"], r["tier"], r["path"], r.get("line") or 0, r["rule_id"], r["algo_id"]))
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".jsonl.tmp")
    with tmp.open("w", encoding="utf-8") as out:
        for row in ordered:
            out.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    tmp.replace(path)
    return len(ordered)
