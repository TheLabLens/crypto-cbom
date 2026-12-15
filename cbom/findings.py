"""Read, build and merge code-layer findings stored in data/scans/code_findings.jsonl,
and the per-repository scan coverage in data/scans/code_scans.jsonl."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from cbom import __version__
from cbom.paths import DATA

FINDINGS = DATA / "scans" / "code_findings.jsonl"
CODE_SCANS = DATA / "scans" / "code_scans.jsonl"
TIER_ORDER = ("T0", "T1", "T2", "T3")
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


def record_scans(scans, tiers, path: Path = CODE_SCANS, scanned_at=None):
    """Add or update one coverage row per (repo_id, commit), with the union of the tiers run so far.

    A row exists even when the scan found nothing, so zero-hit repositories still count as scanned."""
    scanned_at = scanned_at or datetime.now(timezone.utc).isoformat(timespec="seconds")
    rows = {(r["repo_id"], r["commit_sha"]): r for r in read(path)}
    for repo_id, commit in scans:
        old = rows.get((repo_id, commit))
        union = set(tiers) | (set(old["tiers"].split(",")) if old else set())
        rows[(repo_id, commit)] = dict(repo_id=repo_id, commit_sha=commit,
                                       tiers=",".join(t for t in TIER_ORDER if t in union), scanned_at=scanned_at)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".jsonl.tmp")
    with tmp.open("w", encoding="utf-8") as out:
        for key in sorted(rows):
            out.write(json.dumps(rows[key], separators=(",", ":")) + "\n")
    tmp.replace(path)
