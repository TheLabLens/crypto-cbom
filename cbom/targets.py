"""Resolve which repositories to scan and at which commit."""
import json
from dataclasses import dataclass

import yaml

from cbom.paths import DATA


@dataclass(frozen=True)
class Repo:
    project_id: str
    repo_id: str
    slug: str  # owner/name on GitHub, as registered
    commit: str  # commit pinned by the latest manifest scan; empty when unknown


def bench_projects():
    return sorted(p.stem for p in (DATA / "bench").glob("*.yaml"))


def repos(projects=None):
    """Repositories of the given projects (all formal projects when None), pinned to the
    commit recorded in data/scans/scope.json."""
    scope = json.loads((DATA / "scans" / "scope.json").read_text())
    wanted = set(projects) if projects else None
    out = []
    for path in sorted((DATA / "projects").glob("*.yaml")):
        if wanted is not None and path.stem not in wanted:
            continue
        doc = yaml.safe_load(path.read_text())
        for repo in doc.get("repositories", []):
            slug = repo["repo_url"].split("github.com/", 1)[1].strip("/")
            commit = (scope.get(repo["repo_id"]) or {}).get("sha") or ""
            out.append(Repo(doc["project_id"], repo["repo_id"], slug, commit))
    if wanted:
        missing = wanted - {r.project_id for r in out}
        if missing:
            raise ValueError(f"unknown project ids: {', '.join(sorted(missing))}")
    return out
