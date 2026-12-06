"""Export the eligible universe into the portable JSONL used by both database builds."""
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT / "data/staging/universe"
UNIVERSE = STAGE / "universe_projects.jsonl"
PROJECTS = ROOT / "data/projects"
CATALOG = ROOT / "data/catalog/project_catalog.jsonl"
FIELDS = ("canonical_id", "name", "category", "website_url", "github_orgs", "known_repos",
          "tvl_usd", "sources", "source_count", "tier", "in_formal_cbom", "synced_at")
LISTS = ("github_orgs", "known_repos", "sources")


def read_rows(path):
    with path.open(encoding="utf-8") as stream:
        for number, line in enumerate(stream, 1):
            try:
                yield json.loads(line)
            except ValueError as exc:
                raise ValueError(f"{path}:{number}: {exc}") from exc


def main():
    manifest = json.loads((STAGE / "snapshot_manifest.json").read_text())
    synced_at = max(entry["fetched_at"] for entry in manifest.values())
    formal = {p.stem for p in PROJECTS.glob("*.yaml")}
    seen = set()
    CATALOG.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile("w", encoding="utf-8", dir=CATALOG.parent, delete=False) as stream:
        temp = Path(stream.name)
        try:
            for item in read_rows(UNIVERSE):
                site = (item["website_url"] or "").strip()
                if item["retired"] or not site or not item["known_repos"]:
                    continue
                url = urlsplit(site)
                if url.scheme not in {"http", "https"} or not url.hostname:
                    raise ValueError(f"{item['canonical_id']}: invalid website {site!r}")
                pid = item["canonical_id"]
                if pid in seen:
                    raise ValueError(f"Duplicate catalog ID: {pid}")
                seen.add(pid)
                ids = sorted(set(item["formal_ids"]) - {pid})
                row = {k: item[k] for k in FIELDS if k in item}
                for field in LISTS:
                    row[field] = sorted(set(row[field]))
                row.update(website_url=site, source_count=len(row["sources"]), synced_at=synced_at,
                           in_formal_cbom=int(pid in formal or bool(formal.intersection(ids))))
                if ids:
                    row["formal_alias_ids"] = ids
                stream.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
            if not seen:
                raise ValueError("Empty project catalog")
            stream.close()
            temp.replace(CATALOG)
        finally:
            temp.unlink(missing_ok=True)
    print(f"export-catalog: {len(seen)} projects")


if __name__ == "__main__":
    main()
