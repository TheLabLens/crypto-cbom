"""Long-tail library mapping: propose, review, promote.

`cbom kb candidates` takes packages that the dependency classifier flagged as crypto-related
but that have no mapping yet, fetches registry metadata (crates.io, npm, PyPI, GitHub), and
proposes primitives by matching the package name, description and keywords against the
algorithm vocabulary. Every proposal keeps the text that triggered it.

Proposals are never promoted automatically. A reviewer records each decision in
data/reviewed/kb_decisions.tsv (accept with algo ids, or reject with a reason) and
`cbom kb promote` writes accepted rows into data/libs/<ecosystem>.yaml.
"""
import csv
import json
import re
import subprocess
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import yaml

from cbom.paths import DATA, REPORTS

DECISIONS = DATA / "reviewed" / "kb_decisions.tsv"
ECOSYSTEMS = {"cargo", "npm", "pypi", "golang", "cpp", "solidity"}

# Vocabulary: regex on lower-cased text -> algo ids. Order matters only for readability.
VOCAB = [
    (r"secp256k1", ["ecdsa-secp256k1"]), (r"secp256r1|p-?256\b|nist ?p256|prime256v1|webauthn|passkey", ["ecdsa-p256"]),
    (r"ed25519|eddsa", ["ed25519"]), (r"x25519|curve25519", ["x25519"]), (r"ristretto", ["ristretto255"]),
    (r"sr25519|schnorrkel", ["sr25519"]), (r"schnorr|bip-?340", ["bip340"]), (r"\bfrost\b", ["frost"]),
    (r"bls12[-_ ]?381|\bblst\b", ["bls12-381-pairing"]), (r"\bbls\b(?!12)", ["bls12-381-signature"]),
    (r"bn254|bn256|alt[_-]?bn128", ["bn254-pairing"]), (r"bls12[-_ ]?377", ["bls12-377-pairing"]),
    (r"keccak", ["keccak-256"]), (r"sha-?3", ["sha3-256"]), (r"sha-?256|sha2\b|sha-?2\b", ["sha-256"]), (r"sha-?512", ["sha-512"]),
    (r"sha-?1\b", ["sha-1"]), (r"ripemd", ["ripemd-160"]), (r"blake2b", ["blake2b"]), (r"blake2s", ["blake2s"]), (r"blake3", ["blake3"]),
    (r"\bmd5\b", ["md5"]), (r"poseidon2", ["poseidon2"]), (r"poseidon(?!2)", ["poseidon"]), (r"\bmimc", ["mimc"]),
    (r"pedersen", ["pedersen-hash"]), (r"baby ?jub", ["baby-jubjub"]), (r"\bjubjub", ["jubjub"]), (r"pallas|vesta|pasta", ["pasta"]),
    (r"groth16|groth ?16", ["groth16"]), (r"\bplonk|halo2|fflonk|ultrahonk", ["plonk"]), (r"\bkzg\b", ["kzg"]), (r"\bstark\b", ["stark"]),
    (r"\bfri\b|plonky", ["fri"]), (r"bulletproof", ["bulletproofs"]), (r"\bipa\b|inner product argument", ["ipa"]),
    (r"merkle", ["merkle-tree"]), (r"patricia", ["merkle-patricia-trie"]), (r"verkle", ["verkle-ipa"]),
    (r"aes[-_ ]?gcm", ["aes-gcm"]), (r"\baes\b", ["aes"]), (r"chacha20[-_ ]?poly1305|xchacha", ["chacha20-poly1305"]),
    (r"chacha20(?![-_ ]?poly)", ["chacha20"]), (r"salsa20|xsalsa|secretbox|nacl|sodium", ["xsalsa20-poly1305"]),
    (r"\bhmac\b", ["hmac"]), (r"\bhkdf\b", ["hkdf"]), (r"pbkdf2", ["pbkdf2"]), (r"\bscrypt\b", ["scrypt"]), (r"argon2", ["argon2"]),
    (r"bcrypt", ["bcrypt"]), (r"bip-?32|hd ?wallet|hdkey|hierarchical deterministic", ["bip32"]), (r"bip-?39|mnemonic", ["bip39"]),
    (r"slip-?10", ["slip10"]), (r"\becies\b", ["ecies"]), (r"\becdh\b", ["ecdh-secp256k1"]), (r"\brsa\b", ["rsa"]),
    (r"\bvrf\b", ["ecvrf"]), (r"dilithium|ml-?dsa", ["ml-dsa-44"]), (r"kyber|ml-?kem", ["ml-kem"]), (r"sphincs|slh-?dsa", ["slh-dsa"]),
    (r"falcon", ["falcon"]), (r"elgamal", ["elgamal"]), (r"\bhpke\b", ["hpke"]), (r"\bgg20|gg18|\bmpc\b|threshold sig|\btss\b", ["gg20"]),
]


def _get(url, headers=None):
    req = urllib.request.Request(url, headers={"User-Agent": "crypto-cbom (https://github.com/TheLabLens/crypto-cbom)", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return json.loads(r.read())
    except Exception:
        return None


def _gh(repo):
    try:
        out = subprocess.run(["gh", "api", f"repos/{repo}"], capture_output=True, text=True, timeout=60)
        return json.loads(out.stdout) if out.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired, ValueError):
        return None


def metadata(purl):
    """Return dict(name, description, keywords, url, repo) from the package registry."""
    kind, _, rest = purl.removeprefix("pkg:").partition("/")
    name = urllib.parse.unquote(rest)
    if kind == "cargo":
        d = _get(f"https://crates.io/api/v1/crates/{name}")
        c = (d or {}).get("crate") or {}
        return dict(name=name, description=c.get("description") or "", keywords=(c.get("keywords") or []) + (c.get("categories") or []),
                    url=f"https://crates.io/crates/{name}", repo=c.get("repository"))
    if kind == "npm":
        d = _get(f"https://registry.npmjs.org/{urllib.parse.quote(name, safe='@')}") or {}
        repo = d.get("repository")
        repo = repo.get("url") if isinstance(repo, dict) else repo
        return dict(name=name, description=d.get("description") or "", keywords=d.get("keywords") or [],
                    url=f"https://www.npmjs.com/package/{name}", repo=repo)
    if kind == "pypi":
        d = ((_get(f"https://pypi.org/pypi/{name}/json") or {}).get("info")) or {}
        return dict(name=name, description=d.get("summary") or "", keywords=(d.get("keywords") or "").split(","),
                    url=f"https://pypi.org/project/{name}/", repo=d.get("home_page"))
    gh = re.match(r"(?:github\.com/)?([\w.-]+/[\w.-]+)", name if kind == "github" else name.removeprefix("github.com/"))
    if gh and (kind == "github" or name.startswith("github.com/")):
        d = _gh(gh.group(1)) or {}
        return dict(name=name, description=d.get("description") or "", keywords=d.get("topics") or [],
                    url=f"https://github.com/{gh.group(1)}", repo=f"https://github.com/{gh.group(1)}")
    return dict(name=name, description="", keywords=[], url=f"https://pkg.go.dev/{name}" if kind == "golang" else "", repo=None)


def propose(meta):
    text = " ".join([meta["name"], meta["description"], " ".join(map(str, meta["keywords"]))]).lower()
    hits = {}
    for pattern, algos in VOCAB:
        m = re.search(pattern, text)
        if m:
            for a in algos:
                hits.setdefault(a, text[max(0, m.start() - 40): m.end() + 40].strip())
    return hits


def candidates(args):
    scope = json.loads((DATA / "scans" / "scope.json").read_text())
    known = {l["lib_id"] for p in (DATA / "libs").glob("*.yaml") for l in yaml.safe_load(p.read_text())}
    reviewed = {row["lib_id"] for row in _decisions()}
    repo_project = {}
    for p in (DATA / "projects").glob("*.yaml"):
        doc = yaml.safe_load(p.read_text())
        for r in doc.get("repositories", []):
            repo_project[r["repo_id"]] = doc["project_id"]
    users = defaultdict(set)
    for rid, s in scope.items():
        for pkg in s.get("candidates", []):
            if pkg not in known:
                users[pkg].add(repo_project.get(rid, rid))
    todo = sorted((p for p in users if p not in reviewed), key=lambda p: (-len(users[p]), p))
    algos = {a["algo_id"] for a in yaml.safe_load((DATA / "algorithms.yaml").read_text())}
    with ThreadPoolExecutor(8) as pool:
        metas = list(pool.map(metadata, todo))
    out = []
    for purl, meta in zip(todo, metas):
        hits = {a: why for a, why in propose(meta).items() if a in algos}
        out.append(dict(lib_id=purl, projects=sorted(users[purl]), registry_url=meta["url"], repo_url=meta["repo"],
                        description=meta["description"][:300], keywords=[str(k) for k in meta["keywords"]][:12],
                        proposed={a: why for a, why in sorted(hits.items())}))
    path = REPORTS / f"kb_candidates_{date.today().isoformat()}.yaml"
    path.write_text(yaml.safe_dump(dict(
        note="Machine proposals from registry metadata. Review each one and record the decision in data/reviewed/kb_decisions.tsv.",
        count=len(out), with_proposals=sum(bool(o["proposed"]) for o in out), candidates=out), sort_keys=False, allow_unicode=True, width=120))
    print(f"kb candidates: {len(out)} unreviewed packages, {sum(bool(o['proposed']) for o in out)} with proposals -> {path}")
    return 0


def _decisions():
    if not DECISIONS.exists():
        return []
    with DECISIONS.open() as f:
        return [r for r in csv.DictReader(f, delimiter="\t") if r.get("lib_id") and not r["lib_id"].startswith("#")]


def _ecosystem(purl, hint):
    kind = purl.removeprefix("pkg:").split("/", 1)[0]
    if kind in ECOSYSTEMS:
        return kind
    if hint in ECOSYSTEMS:
        return hint
    raise ValueError(f"{purl}: set the ecosystem column (one of {', '.join(sorted(ECOSYSTEMS))})")


def promote(args):
    algos = {a["algo_id"] for a in yaml.safe_load((DATA / "algorithms.yaml").read_text())}
    files = {}
    added = Counter()
    for row in _decisions():
        if row["decision"] != "accept":
            continue
        eco = _ecosystem(row["lib_id"], row.get("ecosystem", ""))
        path = DATA / "libs" / f"{eco}.yaml"
        if path not in files:
            files[path] = (path.read_text(), {l["lib_id"] for l in yaml.safe_load(path.read_text())}, [])
        _, have, new = files[path]
        if row["lib_id"] in have:
            continue
        ids = [a.strip() for a in row["algo_ids"].split(",") if a.strip()]
        bad = [a for a in ids if a not in algos]
        if bad or not ids:
            raise ValueError(f"{row['lib_id']}: unknown or missing algo ids {bad}")
        name = urllib.parse.unquote(row["lib_id"].split("/", 1)[1])
        entry = dict(lib_id=row["lib_id"], name=name, pkg_ecosystem=eco)
        if row.get("repo_url", "").startswith("http"):
            entry["repo_url"] = row["repo_url"]
        if len(ids) > 1:
            entry["is_multi_algo"] = 1
        entry["mappings"] = [dict(algo_id=a, confidence=row.get("confidence") or "medium", evidence_url=row["evidence_url"],
                                  notes=f"Promoted from the long-tail review: {row['reason']}") for a in ids]
        new.append(entry)
        added[eco] += 1
    for path, (text, _, new) in files.items():
        if new:
            path.write_text(text.rstrip("\n") + "\n" + yaml.safe_dump(new, sort_keys=False, allow_unicode=True, width=120))
    print(f"kb promote: added {sum(added.values())} libraries {dict(added)}")
    return 0
