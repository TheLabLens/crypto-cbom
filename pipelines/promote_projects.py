"""Promote up to N new candidates, also enriching higher-ranked existing entries.

--preview writes the proposed documents to staging, consulting the real catalogue.
Without --preview, apply the same additive changes to the catalogue.
"""
import argparse
from contextlib import contextmanager
from copy import deepcopy
import fcntl
import hashlib
import json
import os
from tempfile import NamedTemporaryFile
import re

import yaml
from jsonschema import Draft202012Validator, FormatChecker

from ingest_ecosystems import ROOT, STAGE, atomic, github
from validate import location_map, read_yaml

PROJECTS = ROOT / "data/projects"
SCHEMA = json.loads((ROOT / "schema/project.schema.json").read_text())
VALIDATOR = Draft202012Validator(SCHEMA, format_checker=FormatChecker())


def proposed(candidate, existing):
    pid = candidate["project_id"]
    doc = deepcopy(existing) if existing is not None else {
        "project_id": pid, "name": candidate["name"], "category": candidate["category"],
        "repositories": [], "claims": [],
    }
    for field in ("website_url", "docs_url", "ecosystem", "description", "github_org"):
        value = candidate.get(field)
        if field == "github_org" and len(candidate.get("github_orgs", [])) == 1:
            value = candidate["github_orgs"][0]
        if value and not str(doc.get(field) or "").strip():
            doc[field] = value
    repos = doc.get("repositories") or []
    seen_urls = {github(r["repo_url"])[1] or r["repo_url"] for r in repos}
    seen_ids = {r["repo_id"] for r in repos}
    for r in candidate["repositories"]:
        url = r["repo_url"]
        if not r["core"] or url in seen_urls:
            continue
        rid = pid + "/" + url.removeprefix("https://github.com/")
        if rid in seen_ids:
            continue
        record = dict(repo_id=rid, repo_url=url, role="other")
        if "stars" in r:
            record["stars"] = r["stars"]
        repos.append(record)
        seen_urls.add(url)
        seen_ids.add(rid)
    doc["repositories"] = repos
    VALIDATOR.validate(doc)
    return doc


def render(original, before, after):
    """Insert only additive edits into human YAML, preserving comments and scalar styles."""
    if before is None:
        return yaml.safe_dump(after, sort_keys=False, allow_unicode=True)
    root = yaml.compose(original)
    nodes = {k.value: v for k, v in root.value}
    edits = []
    missing = {}
    for key, value in after.items():
        if key not in nodes:
            missing[key] = value
        elif before[key] != value:
            node = nodes[key]
            start, end = node.start_mark.index, node.end_mark.index
            if key == "repositories" and before[key]:
                extra = value[len(before[key]):]
                if node.flow_style:
                    separator = " " if original[start:end-1].rstrip().endswith(",") else ", "
                    edits.append((end - 1, end - 1, separator + json.dumps(extra)[1:-1]))
                else:
                    lines = yaml.safe_dump(extra, sort_keys=False).splitlines()
                    prefix = " " * node.start_mark.column
                    end = node.end_mark.index
                    if end < len(original):
                        end -= node.end_mark.column
                    insert = "" if original[:end].endswith("\n") else "\n"
                    edits.append((end, end, insert + "".join(prefix + s + "\n" for s in lines)))
            else:
                edits.append((start, end, " " + json.dumps(value, ensure_ascii=False)))
    if missing:
        if root.flow_style:
            pos = root.start_mark.index + 1
            edits.append((pos, pos, json.dumps(missing, ensure_ascii=False)[1:-1] + ", "))
        else:
            pos = root.start_mark.index
            edits.append((pos, pos, yaml.safe_dump(missing, sort_keys=False, allow_unicode=True)))
    for start, end, value in sorted(edits, reverse=True):
        original = original[:start] + value + original[end:]
    if yaml.safe_load(original) != after:
        raise ValueError("additive YAML patch failed round-trip verification")
    return original


@contextmanager
def project_lock():
    # Lock the directory itself, without adding a lock file to the manual catalogue.
    fd = os.open(PROJECTS, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def promote(top, preview, reviewed=False):
    rows = [json.loads(line) for line in (STAGE / "merged_candidates.jsonl").read_text().splitlines()]
    rows.sort(key=lambda p: (-p["priority_score"], p["project_id"]))
    if reviewed:
        cores = dict(line.split() for line in (ROOT / "data/reviewed/reviewed_cores.tsv").read_text().splitlines())
        rows = [p for p in rows if p["project_id"] in cores]
        if len(rows) != len(cores):
            raise ValueError("reviewed project missing from staging candidates")
        for p in rows:
            owner, repo = cores[p["project_id"]].split("/")
            p["github_orgs"] = [owner]
            p["repositories"] = [{"repo_url": f"https://github.com/{owner.lower()}/{repo.lower()}", "core": True}]
    existing = {}
    ids = {}
    for path in PROJECTS.glob("*.yaml"):
        if path.is_symlink():
            raise ValueError(f"symlink in catalogue: {path}")
        doc, _ = read_yaml(path)
        if doc["project_id"] != path.stem:
            raise ValueError(f"filename and project_id disagree: {path}")
        existing[path.stem] = doc
        ids.update((r["repo_id"], path.stem) for r in doc.get("repositories") or [])
    pending = []
    created = 0
    for p in rows:
        if created >= top:
            break
        pid = p["project_id"]
        if not re.fullmatch("[a-z0-9]+(?:-[a-z0-9]+)*", pid):
            raise ValueError(f"unsafe candidate id: {pid!r}")
        path = PROJECTS / (pid + ".yaml")
        before = existing.get(pid)
        doc = proposed(p, before)
        if before == doc:
            continue
        for r in doc["repositories"]:
            if ids.setdefault(r["repo_id"], pid) != pid:
                raise ValueError(f"conflicting repository id: {r['repo_id']}")
        original = path.read_text() if before is not None else None
        if original is not None and yaml.safe_load(original) != before:
            raise ValueError(f"catalogue changed while planning: {path}")
        result = render(original, before, doc)
        location_map(yaml.compose(result), path, {})
        pending.append((path, original, result))
        created += before is None

    manifest = STAGE / "preview_manifest.json"
    previous = json.loads(manifest.read_bytes()) if preview and manifest.exists() else {}
    hashes = {}
    for path, original, result in pending:
        dest = STAGE / "preview" / path.name if preview else path
        if path.is_symlink() or (path.read_text() if path.exists() else None) != original:
            raise ValueError(f"catalogue changed before writing: {path}")
        if preview or original is not None:
            with atomic(dest) as f:
                if not preview:
                    os.fchmod(f.fileno(), path.stat().st_mode & 0o777)
                f.write(result)
            if preview:
                hashes[path.name] = hashlib.sha256(result.encode()).hexdigest()
        else:
            # Exclusive link publishes complete content without clobbering a new manual file.
            with NamedTemporaryFile("w", dir=PROJECTS) as tmp:
                tmp.write(result)
                tmp.flush()
                os.link(tmp.name, dest)
    report = {"new": created, "enriched": len(pending) - created,
              "files": [p.name for p, _, _ in pending]}
    if preview:
        # Only prune outdated previews whose bytes still match our previous manifest.
        for name, digest in previous.get("sha256", {}).items():
            if name in hashes or not re.fullmatch(r"[a-z0-9-]+\.yaml", name):
                continue
            old = STAGE / "preview" / name
            if old.is_file() and not old.is_symlink() and hashlib.sha256(old.read_bytes()).hexdigest() == digest:
                old.unlink()
        report["sha256"] = hashes
        with atomic(manifest) as f:
            print(json.dumps(report, indent=2), file=f)
    print(json.dumps({k: v for k, v in report.items() if k != "sha256"}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--top", type=int, required=True)
    parser.add_argument("--reviewed", action="store_true", help="use verified core repositories only")
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args()
    if args.top < 0:
        parser.error("--top must be nonnegative")
    with project_lock():
        promote(args.top, args.preview, args.reviewed)
