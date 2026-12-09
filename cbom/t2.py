"""T2 local matching and T3 confirmation over a pinned source snapshot.

T2 runs ripgrep once per snapshot with every API pattern and constant token from data/kb/, then
attributes each matching line to rules in Python. T3 re-reads only the files that matched and
drops matches that sit inside comments. A match that passes T3 is stored with tier "T3"; one
that only exists in a comment is stored as "T2" so reviewers can still see it.

Results are cached per (snapshot commit, knowledge-base hash), so reruns only scan snapshots
whose commit or rules changed.
"""
from fnmatch import fnmatchcase
from functools import lru_cache

import gzip
import hashlib
import json
import re
import subprocess
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

import yaml

from cbom import __version__, source_ast
from cbom.findings import finding
from cbom.paths import DATA, cache_dir
from cbom.scope import classify, is_vendored

API_FILE = DATA / "kb" / "api_rules.yaml"
CONST_FILE = DATA / "kb" / "constants.yaml"
MAX_FINDINGS_PER_RULE = 10  # stored examples per (repo, rule, algorithm, scope)

LANGS = {
    "go": ("go",), "rust": ("rs",), "solidity": ("sol",), "yul": ("yul",), "vyper": ("vy",),
    "js": ("js", "jsx", "ts", "tsx", "mjs", "cjs", "vue", "svelte"), "python": ("py",),
    "c": ("c", "cc", "cpp", "cxx", "h", "hpp", "hh", "inl", "cu"), "circom": ("circom",), "noir": ("nr",),
    "move": ("move",), "java": ("java", "kt", "kts", "scala"), "swift": ("swift", "m", "mm"),
    "zig": ("zig",), "cairo": ("cairo",), "huff": ("huff",), "sway": ("sw",),
}
EXT_LANG = {ext: lang for lang, exts in LANGS.items() for ext in exts}
HASH_COMMENT = {"python", "vyper"}


@dataclass(frozen=True)
class ApiRule:
    id: str
    regex: re.Pattern
    source: str
    algo_ids: tuple
    confidence: str
    langs: frozenset | None


@dataclass(frozen=True)
class ConstRule:
    id: str
    tokens: tuple  # (regex source, compiled, group) — group: "full" or "limb" or "word"
    algo_ids: tuple
    confidence: str
    min_hits: int
    min_limbs: int


def _hex_token(digits: str) -> str:
    return r"\b(?:0x)?" + "_?".join(digits) + r"\b"


def _value_tokens(value: str):
    number = int(value, 16)
    digits = value.lower().lstrip("0") or "0"
    yield _hex_token(digits), "full"
    yield r"\b" + str(number) + r"\b", "full"
    for i in range(0, len(value), 16):
        limb = value[max(0, len(value) - i - 16): len(value) - i].lower().rjust(16, "0")
        if len(set(limb)) > 2:  # skip limbs made of only 0s and fs: they appear everywhere
            yield _hex_token(limb), "limb"


def load_rules():
    api = []
    for r in yaml.safe_load(API_FILE.read_text()):
        api.append(ApiRule(r["id"], re.compile(r["pattern"]), r["pattern"], tuple(r["algo_ids"]),
                           r["confidence"], frozenset(r["langs"]) if r.get("langs") else None))
    consts = []
    for r in yaml.safe_load(CONST_FILE.read_text()):
        if "value" in r:
            tokens = list(_value_tokens(str(r["value"])))
        elif "hex_words" in r:
            tokens = [(_hex_token(str(w).lower()), "word") for w in r["hex_words"]]
        else:
            tokens = [(t, "word") for t in r["tokens"]]
        consts.append(ConstRule(
            r["id"], tuple((src, re.compile(src, re.I), group) for src, group in tokens),
            tuple(r["algo_ids"]), r["confidence"], int(r.get("min_hits", 1)), int(r.get("min_limbs", 2)),
        ))
    return api, consts


@lru_cache
def source_scopes():
    return yaml.safe_load((DATA / "kb/source_scopes.yaml").read_text())


def kb_hash() -> str:
    h = hashlib.sha256(__version__.encode())
    for path in (API_FILE, CONST_FILE, DATA / "kb/source_scopes.yaml", Path(source_ast.__file__), Path(__file__), Path(__file__).with_name("scope.py")):
        h.update(path.read_bytes())
    return h.hexdigest()[:16]


# --- T3: comment masking -----------------------------------------------------------------------

def comment_spans(text: str, lang: str):
    """Return sorted (start, end) offsets of comments, skipping over string literals."""
    spans, i, n = [], 0, len(text)
    hash_style = lang in HASH_COMMENT
    quotes = '"`' if lang == "rust" else "\"'`"
    while i < n:
        c = text[i]
        if hash_style and c == "#":
            j = text.find("\n", i)
            j = n if j < 0 else j
            spans.append((i, j))
            i = j
        elif hash_style and text.startswith(('"""', "'''"), i):
            j = text.find(text[i:i + 3], i + 3)
            j = n if j < 0 else j + 3
            spans.append((i, j))  # docstrings are documentation, not code
            i = j
        elif not hash_style and text.startswith("//", i):
            j = text.find("\n", i)
            j = n if j < 0 else j
            spans.append((i, j))
            i = j
        elif not hash_style and text.startswith("/*", i):
            j = text.find("*/", i + 2)
            j = n if j < 0 else j + 2
            spans.append((i, j))
            i = j
        elif c in quotes:
            j = i + 1
            while j < n and text[j] != c:
                if text[j] == "\\":
                    j += 1
                elif text[j] == "\n" and c != "`":
                    break
                j += 1
            i = j + 1
        else:
            i += 1
    return spans


def in_spans(offset, spans):
    lo, hi = 0, len(spans)
    while lo < hi:
        mid = (lo + hi) // 2
        if spans[mid][1] <= offset:
            lo = mid + 1
        else:
            hi = mid
    return lo < len(spans) and spans[lo][0] <= offset < spans[lo][1]


# --- scanning ----------------------------------------------------------------------------------

def _ripgrep(snapshot: Path, patterns):
    args = ["rg", "--no-messages", "--no-heading", "--with-filename", "--null", "-n",
            "--max-filesize", "1M", "-M", "2000", "-g", "!**/node_modules/**", "-g", "!*.min.js"]
    for ext in EXT_LANG:
        args += ["-g", f"*.{ext}"]
    for p in patterns:
        args += ["-e", p]
    args.append(".")
    proc = subprocess.run(args, cwd=snapshot, capture_output=True, text=True, errors="replace")
    if proc.returncode not in (0, 1):
        raise OSError(f"ripgrep failed in {snapshot}: {proc.stderr.strip()[:300]}")
    for raw in proc.stdout.splitlines():
        path, sep, rest = raw.partition("\0")
        lineno, _, text = rest.partition(":")
        if sep and lineno.isdigit():
            yield path.removeprefix("./"), int(lineno), text


def scan_snapshot(repo, snapshot: Path, rules=None):
    """Return a list of finding dicts for one repository snapshot."""
    api, consts = rules or load_rules()
    patterns = [r.source for r in api] + ["(?i)" + src for r in consts for src, _, _ in r.tokens]
    api_hits = defaultdict(list)        # path -> [(line, col, rule, text)]
    const_hits = defaultdict(lambda: defaultdict(dict))  # path -> rule -> token -> (line, col, group)
    for path, line, text in _ripgrep(snapshot, patterns):
        lang = EXT_LANG.get(path.rsplit(".", 1)[-1].lower())
        if not lang:
            continue
        for rule in api:
            if rule.langs and lang not in rule.langs:
                continue
            m = rule.regex.search(text)
            if m:
                api_hits[path].append((line, m.start(), rule, text))
        for rule in consts:
            for src, rx, group in rule.tokens:
                if src in const_hits[path][rule.id]:
                    continue
                m = rx.search(text)
                if m:
                    const_hits[path][rule.id][src] = (line, m.start(), group)
    const_by_id = {r.id: r for r in consts}

    out, kept = [], defaultdict(int)
    for path in sorted(set(api_hits) | set(const_hits)):
        lang = EXT_LANG[path.rsplit(".", 1)[-1].lower()]
        overrides = source_scopes().get(repo.slug.lower(), {}).get("paths", {})
        scope = next((value for glob, value in overrides.items() if fnmatchcase(path, glob)), classify(path))
        ast = source_ast.parse(path, (snapshot / path).read_bytes()) if Path(path).suffix in source_ast.GRAMMARS else None
        vendored = is_vendored(path)
        spans, starts = None, None

        def confirmed(line, col):
            nonlocal spans, starts
            if spans is None:
                try:
                    text = (snapshot / path).read_text(errors="replace")
                except OSError:
                    return True
                spans = comment_spans(text, lang)
                starts = [0]
                for idx, ch in enumerate(text):
                    if ch == "\n":
                        starts.append(idx + 1)
            if line - 1 >= len(starts):
                return True
            return not in_spans(starts[line - 1] + col, spans)

        seen = set()
        for line, col, rule, text in api_hits.get(path, []):
            kind = source_ast.match_kind(ast, line, len(text[:col].encode())) if ast else None
            if kind == "literal":
                continue
            call_rule = rule.id in {"api.keccak256", "api.sha256", "api.merkle-tree"} or rule.id.startswith(("api.solidity.", "api.js.", "api.wagmi."))
            if ast and call_rule and kind not in {"call", "comment", "import"}:
                continue
            if ast and rule.id.startswith(("api.wagmi.", "api.js.")):
                if not source_ast.wallet_binding(ast, line, len(text[:col].encode()), rule.id):
                    continue
            tier = "T3" if confirmed(line, col) and kind != "import" else "T2"
            for algo in rule.algo_ids:
                key = (rule.id, algo, scope, tier)
                if not (ast and call_rule and tier == "T3") and ((rule.id, algo, tier) in seen or kept[key] >= MAX_FINDINGS_PER_RULE):
                    continue
                seen.add((rule.id, algo, tier))
                kept[key] += 1
                out.append(finding(repo.repo_id, repo.commit, path, tier, rule.id, algo, scope, vendored,
                                   rule.confidence, line=line, snippet=text.strip()))
        for rule_id, tokens in const_hits.get(path, {}).items():
            rule = const_by_id[rule_id]
            full = [v for v in tokens.values() if v[2] == "full"]
            limbs = [v for v in tokens.values() if v[2] == "limb"]
            words = [v for v in tokens.values() if v[2] == "word"]
            if not (full or len(limbs) >= rule.min_limbs or (words and len(words) >= rule.min_hits)):
                continue
            line, col, _ = sorted(full or limbs or words)[0]
            tier = "T3" if confirmed(line, col) else "T2"
            for algo in rule.algo_ids:
                key = (rule.id, algo, scope, tier)
                if kept[key] >= MAX_FINDINGS_PER_RULE:
                    continue
                kept[key] += 1
                out.append(finding(repo.repo_id, repo.commit, path, tier, rule.id, algo, scope, vendored,
                                   rule.confidence, line=line))
    return out


def scan_cached(repo, snapshot: Path, rules, digest):
    cache = cache_dir() / "t2" / digest / f"{repo.slug.replace('/', '__')}__{repo.commit}.json.gz"
    if cache.exists():
        rows = json.loads(gzip.decompress(cache.read_bytes()))
    else:
        rows = scan_snapshot(repo, snapshot, rules)
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(gzip.compress(json.dumps(rows).encode(), mtime=0))
    # Cached rows were computed for the slug and commit; re-key them to this repo_id.
    return [finding(repo.repo_id, r["commit_sha"], r["path"], r["tier"], r["rule_id"], r["algo_id"], r["scope"],
                    r["is_vendored"], r["confidence"], line=r.get("line"), snippet=r.get("snippet"))
            for r in rows]
