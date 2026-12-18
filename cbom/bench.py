"""Score each evidence track against the hand-reviewed benchmark labels.

Ground truth lives in data/bench/<project>.yaml and is loaded into the `bench_labels` table by
`make build-db`. A label counts as detected by a track when the track reports its algo_id or one
of its `also_matches` ids for the same project.

Precision is only computed against labelled negatives: a detection is a false positive when it
hits a label with `present: false`. Detections with no label at all are reported as `unreviewed`
so reviewers can label them, instead of being silently counted as right or wrong.
"""
import json
import sqlite3
from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from cbom.paths import REPORTS, SQLITE_DB

# Each track yields (project_id, algo_id) pairs. Tracks whose tables are missing are skipped,
# so later scanner layers appear in the report as soon as their tables exist.
TRACKS = {
    "L0 claims": ("project_algo_claims", "SELECT project_id, algo_id FROM project_algo_claims"),
    "v1 deps (all)": ("repo_lib_deps", "SELECT project_id, algo_id FROM v_project_detected_algos"),
    "v1 deps (non-dev)": ("repo_lib_deps", """
        SELECT DISTINCT r.project_id, m.algo_id
        FROM repo_lib_deps d JOIN repositories r USING (repo_id)
        JOIN lib_algorithm_map m ON m.lib_id = d.package_purl
        WHERE COALESCE(d.is_dev_dep, 0) = 0"""),
    "v1 deps (production scope)": ("repo_lib_deps", "SELECT project_id, algo_id FROM v_project_detected_algos_prod"),
    "T0 paths": ("code_findings", "SELECT DISTINCT project_id, algo_id FROM v_code_detected_algos WHERE tier = 'T0'"),
    "T3 minus L4-unreachable": ("reach_findings", "SELECT project_id, algo_id FROM v_code_reachable_algos"),
    "T1 remote search": ("code_findings", "SELECT DISTINCT project_id, algo_id FROM v_code_detected_algos WHERE tier = 'T1'"),
    "on-chain": ("onchain_findings", "SELECT DISTINCT project_id, algo_id FROM v_onchain_detected_algos"),
    "T2+T3 source (confirmed)": ("code_findings", "SELECT DISTINCT project_id, algo_id FROM v_code_detected_algos WHERE tier = 'T3'"),
}


# The combined track is what the v2 pipeline reports by default: no dev, test, docs or build scope.
COMBINED = {"L0 claims", "v1 deps (production scope)", "T0 paths", "T2+T3 source (confirmed)", "on-chain"}


def table_exists(db, name):
    return db.execute(
        "SELECT 1 FROM sqlite_master WHERE name = ? AND type IN ('table', 'view')", (name,)
    ).fetchone() is not None


def load_labels(db, confirmed_only):
    labels = defaultdict(dict)
    for project, algo, present, status, also in db.execute(
        "SELECT project_id, algo_id, present, status, also_matches FROM bench_labels"
    ):
        if confirmed_only and status == "candidate":
            continue
        labels[project][algo] = (bool(present), {algo, *json.loads(also or "[]")})
    return labels


def score(labels, pairs):
    detected = defaultdict(set)
    for project, algo in pairs:
        if project in labels:
            detected[project].add(algo)
    total = dict(positives=0, hits=0, false_positives=0, unreviewed=0)
    projects, missed = {}, {}
    for project, rows in sorted(labels.items()):
        found = detected[project]
        covered = set()
        p = dict(positives=0, hits=0, false_positives=0, unreviewed=0)
        for algo, (present, ids) in rows.items():
            hit = bool(found & ids)
            if hit:
                covered |= found & ids
            if not present:
                p["false_positives"] += hit
            else:
                p["positives"] += 1
                p["hits"] += hit
                if not hit:
                    missed.setdefault(project, []).append(algo)
        p["unreviewed"] = len(found - covered)
        projects[project] = p
        for key in total:
            total[key] += p[key]
    total["recall"] = round(total["hits"] / total["positives"], 4) if total["positives"] else None
    reviewed = total["hits"] + total["false_positives"]
    total["precision_reviewed"] = round(total["hits"] / reviewed, 4) if reviewed else None
    return dict(total=total, projects=projects, missed=missed)


def markdown(report):
    lines = [
        f"# Benchmark: {report['tag']}",
        "",
        f"Generated {report['generated_at']}. {report['label_projects']} projects, "
        f"{report['positive_labels']} positive labels, {report['negative_labels']} negative labels"
        f"{' (confirmed only)' if report['confirmed_only'] else ' (candidates included)'}.",
        "",
        "| Track | Recall | Hits / positives | Precision (reviewed) | False positives | Unreviewed detections |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for name, result in report["tracks"].items():
        t = result["total"]
        pct = lambda v: "n/a" if v is None else f"{v:.1%}"
        lines.append(
            f"| {name} | {pct(t['recall'])} | {t['hits']} / {t['positives']} | "
            f"{pct(t['precision_reviewed'])} | {t['false_positives']} | {t['unreviewed']} |"
        )
    best = max(report["tracks"].values(), key=lambda r: r["total"]["hits"], default=None)
    if best and best["missed"]:
        lines += ["", "## Labels missed by every track", "", "| Project | Missed algo_ids |", "| --- | --- |"]
        everywhere = None
        for result in report["tracks"].values():
            sets = {p: set(a) for p, a in result["missed"].items()}
            everywhere = sets if everywhere is None else {
                p: everywhere[p] & sets.get(p, set()) for p in everywhere
            }
        for project, algos in sorted((everywhere or {}).items()):
            if algos:
                lines.append(f"| {project} | {', '.join(sorted(algos))} |")
    return "\n".join(lines) + "\n"


def build_report(db, *, confirmed_only, tag):
    if not table_exists(db, "bench_labels"):
        return None
    labels = load_labels(db, confirmed_only)
    if not labels:
        return None
    tracks = {}
    union = set()
    for name, (needs, sql) in TRACKS.items():
        if table_exists(db, needs):
            pairs = set(db.execute(sql).fetchall())
            if name in COMBINED:
                union |= pairs
            tracks[name] = score(labels, pairs)
    tracks["combined: claims + production deps + code"] = score(labels, union)
    flags = [present for rows in labels.values() for present, _ in rows.values()]
    return dict(
        tag=tag,
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        confirmed_only=confirmed_only,
        label_projects=len(labels),
        positive_labels=sum(flags),
        negative_labels=len(flags) - sum(flags),
        tracks=tracks,
    )


def run(args):
    path = Path(args.db) if args.db else SQLITE_DB
    if not path.exists():
        raise ValueError(f"{path} not found; run `make build-db` first")
    with closing(sqlite3.connect(path)) as db:
        report = build_report(db, confirmed_only=args.confirmed_only, tag=args.tag)
        if report is None:
            raise ValueError("no benchmark labels found; check data/bench/ and rebuild the database")
    text = markdown(report)
    print(text, end="")
    if args.write:
        out = REPORTS / "bench"
        out.mkdir(parents=True, exist_ok=True)
        (out / f"{args.tag}.json").write_text(json.dumps(report, indent=1, ensure_ascii=False) + "\n")
        (out / f"{args.tag}.md").write_text(text)
    return 0
