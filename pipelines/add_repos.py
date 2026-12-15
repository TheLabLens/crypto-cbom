"""Register verified GitHub repositories under an existing project.

    python pipelines/add_repos.py --project ID --repo URL=PURPOSE [--repo URL=PURPOSE ...]
                                  [--allow-archived] [--fork-reason URL="one sentence"] [--dry-run]

Each repository is looked up with the GitHub API. It is registered under its canonical
`full_name` (the request may differ in case only; a renamed repository is refused). The script
appends the YAML entry with cbom.yamledit, appends the verification record to
data/scans/repository_evidence.jsonl and, for forks, a fork_of row to repo_relations.jsonl. Archived
repositories need --allow-archived and are registered with is_active: 0; forks need --fork-reason,
which becomes the entry's notes. Finally the whole catalogue is compiled; on failure every file
written by this run is restored.

Exit codes: 0 written (or nothing to do), 1 a repository was refused or the catalogue does not
compile (nothing is left written), 2 GitHub quota exhausted or other API failure.
"""
import argparse
import json
import sqlite3
import sys
from contextlib import closing

import discover_project_repos as drp
import validate
from cbom import yamledit

PURPOSES = ("node_client", "contracts", "sdk", "wallet", "key_management", "proof_system", "crypto_library",
            "service", "other")
ROLE_BY_PURPOSE = {"node_client": "node", "contracts": "contracts", "sdk": "sdk", "wallet": "wallet",
                   "proof_system": "prover", "crypto_library": "crypto_core"}
FIELDS = ("project_id", "repo_id", "requested_repo", "role", "status", "checked_at", "discovered_at", "evidence_url",
          "full_name", "archived", "disabled", "private", "size", "pushed_at", "fork", "parent", "default_branch",
          "primary_lang", "stars", "code_path", "tree_sha")


def pairs(values, what):
    out = {}
    for value in values:
        url, sep, rest = value.partition("=")
        if not sep or not rest:
            raise SystemExit(f"--{what} expects URL=VALUE, got {value!r}")
        out[drp.slug(url)] = rest
    return out


def evidence_row(pid, purpose, response):
    """Verification record in the format of the existing rows; every name comes from full_name."""
    m = response["data"]
    full = m["full_name"]
    _, code_path, tree_sha = drp.structure(m)
    row = dict(project_id=pid, repo_id=f"{pid}/{full.lower()}", requested_repo=full,
               role=ROLE_BY_PURPOSE.get(purpose, "other"), status=response["status"],
               checked_at=response["checked_at"], discovered_at=response["checked_at"],
               evidence_url=drp.API + drp.metadata(full), full_name=full, archived=m["archived"],
               disabled=m["disabled"], private=m["private"], size=m["size"], pushed_at=m["pushed_at"],
               fork=m["fork"], parent=(m.get("parent") or {}).get("full_name"),
               default_branch=m["default_branch"], primary_lang=m["language"], stars=m["stargazers_count"],
               code_path=code_path, tree_sha=tree_sha)
    return {k: row[k] for k in FIELDS}


def plan(pid, wanted, reasons, allow_archived, data_dir):
    """Look up every requested repository. Returns (entries, evidence rows, relation rows, problems, notes)."""
    doc = validate.read_yaml(data_dir / "projects" / f"{pid}.yaml")[0]
    registered = {r["repo_id"] for r in doc["repositories"]}
    known = {}
    for path in sorted((data_dir / "projects").glob("*.yaml")):
        for r in validate.read_yaml(path)[0]["repositories"]:
            known.setdefault(drp.slug(r["repo_url"]), r["repo_id"])
    evidence = data_dir / "scans" / "repository_evidence.jsonl"
    recorded = {json.loads(line)["repo_id"] for line in evidence.read_text().splitlines()} if evidence.exists() else set()
    entries, rows, relations, problems, notes = [], [], [], [], []
    for requested, purpose in wanted.items():
        if purpose not in PURPOSES:
            problems.append(f"{requested}: unknown purpose {purpose!r} (one of {', '.join(PURPOSES)})")
            continue
        response = drp.api(drp.metadata(requested))
        if response["status"] != 200:
            problems.append(f"{requested}: GitHub API returned HTTP {response['status']}")
            continue
        m = response["data"]
        full = m["full_name"]
        if full.lower() != requested.lower():
            problems.append(f"{requested}: renamed to {full}; register https://github.com/{full} instead")
            continue
        repo_id = f"{pid}/{full.lower()}"
        if repo_id in registered or repo_id in recorded:
            notes.append(f"{repo_id}: already registered, skipped")
            continue
        if m["archived"] and not allow_archived:
            problems.append(f"{full}: archived; pass --allow-archived to register it inactive")
            continue
        if m["fork"] and requested not in reasons:
            problems.append(f"{full}: fork of {(m.get('parent') or {}).get('full_name')}; pass --fork-reason")
            continue
        row = evidence_row(pid, purpose, response)
        entry = dict(repo_id=repo_id, repo_url="https://github.com/" + full, role=row["role"], purpose=purpose)
        if m["language"]:
            entry["primary_lang"] = m["language"]
        entry["default_branch"] = m["default_branch"]
        if m["archived"]:
            entry["is_active"] = 0
        if m["fork"]:
            entry["notes"] = reasons[requested]
            parent = row["parent"]
            relations.append(dict(evidence_url=row["evidence_url"], relation_type="fork_of", source_repo_id=repo_id,
                                  target_repo_id=known.get(parent.lower(), "https://github.com/" + parent)))
        entries.append(entry)
        rows.append(row)
        registered.add(repo_id)
    unused = set(reasons) - set(wanted)
    problems += [f"{s}: --fork-reason given for a repository that is not requested" for s in sorted(unused)]
    return entries, rows, relations, problems, notes


def write(pid, entries, rows, relations, data_dir):
    project = data_dir / "projects" / f"{pid}.yaml"
    evidence = data_dir / "scans" / "repository_evidence.jsonl"
    links = data_dir / "scans" / "repo_relations.jsonl"
    original = {p: p.read_text() if p.exists() else None for p in (project, evidence, links)}
    text = original[project]
    for entry in entries:
        text = yamledit.append_item(text, ("repositories",), entry, validate.location_map)
    try:
        drp.atomic(project, text)
        drp.atomic(evidence, (original[evidence] or "") + drp.jsonlines(rows))
        if relations:
            drp.atomic(links, (original[links] or "") + drp.jsonlines(relations))
        with closing(sqlite3.connect(":memory:")) as db:
            validate.compile_catalogue(db, data_dir)
    except BaseException:
        for path, content in original.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                drp.atomic(path, content)
        raise


def run(argv=None, data_dir=None):
    data_dir = data_dir or validate.DATA
    cli = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    cli.add_argument("--project", required=True)
    cli.add_argument("--repo", action="append", required=True, metavar="URL=PURPOSE")
    cli.add_argument("--allow-archived", action="store_true")
    cli.add_argument("--fork-reason", action="append", default=[], metavar='URL="reason"')
    cli.add_argument("--dry-run", action="store_true")
    args = cli.parse_args(argv)
    if not (data_dir / "projects" / f"{args.project}.yaml").exists():
        cli.error(f"unknown project {args.project!r}")
    wanted, reasons = pairs(args.repo, "repo"), pairs(args.fork_reason, "fork-reason")
    drp.TOKEN = drp.TOKEN or drp.auth()
    try:
        entries, rows, relations, problems, notes = plan(args.project, wanted, reasons, args.allow_archived, data_dir)
    except RuntimeError as exc:
        print(f"add_repos: {exc}", file=sys.stderr)
        return 2
    for line in notes:
        print(line)
    if problems:
        for line in problems:
            print(line, file=sys.stderr)
        print(f"add_repos: {len(problems)} repositories refused; nothing written", file=sys.stderr)
        return 1
    if args.dry_run or not entries:
        for entry in entries:
            print("would add", json.dumps(entry, ensure_ascii=False))
        return 0
    try:
        write(args.project, entries, rows, relations, data_dir)
    except ValueError as exc:
        print(f"add_repos: catalogue check failed, all writes rolled back: {exc}", file=sys.stderr)
        return 1
    for entry in entries:
        print("added", entry["repo_id"], entry["purpose"])
    return 0


if __name__ == "__main__":
    sys.exit(run())
