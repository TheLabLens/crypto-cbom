"""T0: match file paths of a pinned tree against data/kb/paths.yaml. No file contents are read."""
import re
from dataclasses import dataclass

import yaml

from cbom.findings import finding
from cbom.paths import DATA
from cbom.scope import classify, is_vendored

RULES_FILE = DATA / "kb" / "paths.yaml"
# Per repository, keep at most this many example files per (rule, algorithm) so that a rule
# matching thousands of generated files does not flood the evidence store.
MAX_FILES_PER_RULE = 25


@dataclass(frozen=True)
class PathRule:
    id: str
    pattern: re.Pattern
    algo_ids: tuple
    confidence: str


def load_rules(path=RULES_FILE):
    return [
        PathRule(r["id"], re.compile(r["path"], re.I), tuple(r["algo_ids"]), r["confidence"])
        for r in yaml.safe_load(path.read_text())
    ]


def scan_paths(repo, files, rules):
    """Yield findings for one repository given every tracked path at repo.commit."""
    counts = {}
    for path in sorted(files):
        if "/node_modules/" in f"/{path}":
            continue
        scope = None
        for rule in rules:
            if not rule.pattern.search(path):
                continue
            scope = scope or classify(path)
            vendored = is_vendored(path)
            for algo in rule.algo_ids:
                key = (rule.id, algo, scope)
                counts[key] = counts.get(key, 0) + 1
                if counts[key] > MAX_FILES_PER_RULE:
                    continue
                yield finding(repo.repo_id, repo.commit, path, "T0", rule.id, algo, scope, vendored, rule.confidence)
