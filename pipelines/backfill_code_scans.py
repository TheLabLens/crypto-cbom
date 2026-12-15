"""One-off backfill of data/scans/code_scans.jsonl for code scans run before coverage was recorded.

`cbom scan code` records coverage itself from now on. Earlier runs left two traces:

1. Cached T2 results under $CBOM_CACHE/t2/<rules digest>/<owner>__<repo>__<commit>.json.gz. A
   repository counts as scanned at its pinned commit when a file for that slug and commit exists in
   any digest folder. The row is dated by the newest matching file.
2. Scans run on another machine (no local cache) still left T2/T3 rows in code_findings.jsonl at
   the pinned commit. Such a row proves a T2 run; the scan date is unknown, so the row is dated by
   the last git commit that changed code_findings.jsonl (no earlier than the scan itself).

Every repo_id registered with a matching slug gets a row (one repository can belong to several
projects). T2 runs always came after T0, so the rows record `T0,T2`.
"""
import json
import subprocess
from datetime import datetime, timezone

import yaml

from cbom import findings
from cbom.paths import cache_dir
from validate import DATA, ROOT


def main():
    scope = json.loads((DATA / "scans" / "scope.json").read_text())
    digests = sorted(p for p in (cache_dir() / "t2").glob("*") if p.is_dir())
    confirmed = {(r["repo_id"], r["commit_sha"]) for r in findings.read() if r["tier"] in ("T2", "T3")}
    recorded = subprocess.run(["git", "-C", str(ROOT), "log", "-1", "--format=%cI", "--", str(findings.FINDINGS)],
                              check=True, capture_output=True, text=True).stdout.strip()
    found, from_findings = {}, 0
    for path in sorted((DATA / "projects").glob("*.yaml")):
        for repo in yaml.safe_load(path.read_text())["repositories"]:
            commit = (scope.get(repo["repo_id"]) or {}).get("sha")
            if not commit:
                continue
            slug = repo["repo_url"].split("github.com/", 1)[1].strip("/")
            name = f"{slug.replace('/', '__')}__{commit}.json.gz"
            times = [(d / name).stat().st_mtime for d in digests if (d / name).is_file()]
            if times:
                found[(repo["repo_id"], commit)] = datetime.fromtimestamp(max(times), timezone.utc)
            elif (repo["repo_id"], commit) in confirmed and recorded:
                found[(repo["repo_id"], commit)] = datetime.fromisoformat(recorded).astimezone(timezone.utc)
                from_findings += 1
    for (repo_id, commit), when in sorted(found.items()):
        findings.record_scans([(repo_id, commit)], {"T0", "T2"}, scanned_at=when.isoformat(timespec="seconds"))
    print(f"backfill: {len(found)} repositories ({len(found) - from_findings} from cached T2 results in "
          f"{len(digests)} rule digests, {from_findings} from T2/T3 findings without a local cache)")


if __name__ == "__main__":
    main()
