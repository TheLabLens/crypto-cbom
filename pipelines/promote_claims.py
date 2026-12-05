"""Promote high-confidence claims only when their exact quote is in the URL's saved text."""
from urllib.parse import urlparse
import yaml
from ingest_ecosystems import atomic
from validate import DATA

STAGE = DATA / "staging/claims"


def main():
    promoted = 0
    for path in sorted(STAGE.rglob("*_claims.yaml")):
        doc = yaml.safe_load(path.read_text())
        pid = doc["project_id"]
        project = DATA / "projects" / (pid + ".yaml")
        if project.parent != DATA / "projects" or not project.is_file():
            continue
        catalog = yaml.safe_load(project.read_text())
        existing = {c["claim_id"]: c for c in catalog["claims"]}
        added = []
        for claim in doc["claims"]:
            url, quote = claim.get("evidence_url", ""), claim.get("verbatim_quote", "")
            if claim.get("confidence") != "high" or not quote.strip():
                continue
            snapshot = doc["evidence_snapshots"].get(url)
            if not snapshot or urlparse(url).scheme not in ("https", "http") or not urlparse(url).hostname:
                continue
            if quote not in (STAGE / snapshot).read_text():
                continue
            row = {k: v for k, v in claim.items() if k not in ("project_id", "supporting_evidence")}
            if claim.get("project_id", pid) != pid:
                raise ValueError(f"claim in wrong project: {path}")
            if row["claim_id"] in existing:
                if row != existing[row["claim_id"]]:
                    raise ValueError(f"conflicting claim: {row['claim_id']}")
                continue
            added.append(row)
            existing[row["claim_id"]] = row
        if added:
            catalog["claims"].extend(added)
            with atomic(project) as out:
                yaml.safe_dump(catalog, out, sort_keys=False, allow_unicode=True)
            promoted += len(added)
    print(f"Promoted {promoted} verified claims")


if __name__ == "__main__":
    main()
