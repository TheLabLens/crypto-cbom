"""CycloneDX 1.6 CBOM export: one BOM per project, built from the SQLite database.

- The project is metadata.component. Each crypto library it depends on is a `library`
  component with its PURL, versions and manifest occurrences; non-production libraries get
  scope `optional`.
- Each primitive with evidence is a `cryptographic-asset` component (assetType `algorithm`),
  with CycloneDX algorithm properties and every piece of evidence as an occurrence
  (code line, manifest, on-chain target or claim URL).
- dependencies: project dependsOn libraries; libraries `provide` the primitives they map to;
  the project itself provides primitives found directly in its code, on chain or in claims.
- properties carry the crypto-cbom evidence kinds and quantum status under the `cbom:` namespace.
"""
import json
import sqlite3
import uuid
from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from cbom import __version__
from cbom.paths import DIST, SCHEMA, SQLITE_DB

SCHEMA_DIR = SCHEMA / "cyclonedx"
NS = uuid.UUID("7d3c3f1e-5a3b-4f43-9b77-2b1f5d0c4e11")
MAX_OCCURRENCES = 12

PRIMITIVE = {"Signature": "signature", "Hash": "hash", "KDF": "kdf", "MAC": "mac", "KEM": "kem",
             "Key-Agreement": "key-agree", "MPC-TSS": "signature"}
AE = ("gcm", "poly1305", "siv", "ccm", "ocb", "eax")
STREAM = ("chacha20", "salsa20", "rc4")
BLOCK = ("aes", "des", "camellia", "twofish", "blowfish", "idea", "rc2", "sm4", "cbc", "ctr", "ecb", "cfb")
PKE = ("ecies", "rsa-encryption", "elgamal", "hpke", "bfv", "ckks", "tfhe")
MODES = {"cbc": "cbc", "ctr": "ctr", "ecb": "ecb", "cfb": "cfb", "gcm": "gcm", "ccm": "ccm"}
PQ_LEVEL = {"ml-dsa-44": 2, "ml-dsa-65": 3, "ml-dsa-87": 5, "ml-kem": 3, "slh-dsa": 1, "falcon": 1, "sphincs-plus": 1, "dilithium": 2, "kyber": 3}


def primitive_of(algo):
    a, p = algo["algo_id"], algo["primitive"]
    if a.startswith(("shake", "blake2x")):
        return "xof"
    if "drbg" in a or "csprng" in a:
        return "drbg"
    if p == "Encryption":
        if any(k in a for k in AE):
            return "ae"
        if any(k in a for k in PKE):
            return "pke"
        if any(k in a for k in STREAM):
            return "stream-cipher"
        if any(a.startswith(k) for k in BLOCK):
            return "block-cipher"
        return "other"
    return PRIMITIVE.get(p, "other")


def algorithm_properties(algo):
    props = {"primitive": primitive_of(algo), "executionEnvironment": "software-plain-ram",
             "implementationPlatform": "generic", "certificationLevel": ["none"]}
    params = algo["curve_or_params"]
    if params:
        if algo["family"] in ("ECC", "Pairing"):
            props["curve"] = params[:200]
        else:
            props["parameterSetIdentifier"] = params[:200]
    for k, mode in MODES.items():
        if algo["algo_id"].endswith(k) or f"-{k}" in algo["algo_id"]:
            props["mode"] = mode
    if algo["quantum_status"] == "vulnerable_shor":
        props["nistQuantumSecurityLevel"] = 0
    elif algo["algo_id"] in PQ_LEVEL:
        props["nistQuantumSecurityLevel"] = PQ_LEVEL[algo["algo_id"]]
    return props


def _blob(url, sha, path, line=None):
    return f"{url}/blob/{sha}/{quote(path, safe='/')}" + (f"#L{line}" if line else "")


def build(db, project_id, timestamp):
    db.row_factory = sqlite3.Row
    proj = db.execute("SELECT * FROM projects WHERE project_id = ?", (project_id,)).fetchone()
    if not proj:
        raise ValueError(f"unknown project {project_id}")
    repos = {r["repo_id"]: r for r in db.execute("SELECT * FROM repositories WHERE project_id = ?", (project_id,))}
    algos = {r["algo_id"]: dict(r) for r in db.execute("SELECT * FROM algorithms")}
    lib_map = defaultdict(set)
    for lib, algo in db.execute("SELECT lib_id, algo_id FROM lib_algorithm_map"):
        lib_map[lib].add(algo)
    root = f"project:{project_id}"
    occurrences = defaultdict(list)    # algo -> occurrences
    kinds = defaultdict(set)           # algo -> evidence kinds
    direct = set()                     # algos the project provides itself

    def occ(algo, location, line=None, context=None, *, keep=False):
        if keep or len(occurrences[algo]) < MAX_OCCURRENCES:
            o = {"location": location}
            if line:
                o["line"] = int(line)
            if context:
                o["additionalContext"] = context[:500]
            occurrences[algo].append(o)

    libs = {}
    for d in db.execute("""SELECT d.* FROM repo_lib_deps d JOIN repositories r USING (repo_id)
                           WHERE r.project_id = ? ORDER BY d.package_purl, d.repo_id""", (project_id,)):
        lib = libs.setdefault(d["package_purl"], dict(versions=set(), prod=False, where=[]))
        if d["version"]:
            lib["versions"].add(d["version"])
        lib["prod"] |= d["scope"] == "production"
        repo = repos[d["repo_id"]]
        if len(lib["where"]) < MAX_OCCURRENCES and d["manifest_path"] and d["scanned_commit_sha"]:
            lib["where"].append({"location": _blob(repo["repo_url"], d["scanned_commit_sha"], d["manifest_path"]),
                                 "additionalContext": f"{d['dep_type']} dependency, scope {d['scope']}"})
        for algo in lib_map[d["package_purl"]]:
            kinds[algo].add("dependency" if d["scope"] == "production" else "dependency-nonproduction")
    for f in db.execute("""SELECT f.* FROM code_findings f JOIN repositories r USING (repo_id)
                           WHERE r.project_id = ? AND f.tier != 'T2'
                           AND (f.scope = 'production' OR f.finding_id IN (SELECT code_finding_id FROM reach_findings))
                           ORDER BY (f.scope = 'production') DESC, f.tier DESC, f.confidence, f.path, f.line""", (project_id,)):
        repo = repos[f["repo_id"]]
        kind = {"T0": "path-rule", "T1": "remote-search", "T2": "source-comment", "T3": "source"}[f["tier"]]
        if f["scope"] != "production":
            kind += "-nonproduction"
        kinds[f["algo_id"]].add(kind)
        if f["tier"] in ("T1", "T3") and f["scope"] == "production":
            direct.add(f["algo_id"])
        occ(f["algo_id"], _blob(repo["repo_url"], f["commit_sha"], f["path"], f["line"]), f["line"], f"{kind} · {f['scope']} · {f['rule_id']}", keep=f["tier"] == "T3")
    for f in db.execute("SELECT * FROM onchain_findings WHERE project_id = ? ORDER BY target_id", (project_id,)):
        kinds[f["algo_id"]].add("onchain")
        direct.add(f["algo_id"])
        occ(f["algo_id"], f"{f['chain']}:{f['address']}", None, f"{f['method']} · {f['rule_id']} · block {f['block']} · {f['detail']}", keep=True)
    for c in db.execute("SELECT * FROM project_algo_claims WHERE project_id = ?", (project_id,)):
        kinds[c["algo_id"]].add("claim")
        direct.add(c["algo_id"])
        occ(c["algo_id"], c["evidence_url"], None, f"{c['source_type']} · {c['usage_context']}")

    components, lib_refs, deps = [], [], []
    for purl, lib in sorted(libs.items()):
        ref = f"lib:{purl}"
        lib_refs.append(ref)
        name = purl.split("/", 1)[1].replace("%40", "@")
        comp = {"type": "library", "bom-ref": ref, "name": name, "purl": purl, "scope": "required" if lib["prod"] else "optional"}
        if lib["versions"]:
            versions = sorted(lib["versions"])
            comp["version"] = versions[0]
            if len(versions) > 1:
                comp["properties"] = [{"name": "cbom:observedVersions", "value": ", ".join(versions[:20])}]
        if lib["where"]:
            comp["evidence"] = {"occurrences": lib["where"]}
        components.append(comp)
        provided = sorted(f"crypto:{a}" for a in lib_map[purl] if a in algos)
        deps.append({"ref": ref, "provides": provided} if provided else {"ref": ref})
    for algo_id in sorted(kinds):
        a = algos[algo_id]
        comp = {"type": "cryptographic-asset", "bom-ref": f"crypto:{algo_id}", "name": a["name"],
                "cryptoProperties": {"assetType": "algorithm", "algorithmProperties": algorithm_properties(a)},
                "properties": [{"name": "cbom:algoId", "value": algo_id}, {"name": "cbom:family", "value": a["family"]},
                               {"name": "cbom:quantumStatus", "value": a["quantum_status"]},
                               {"name": "cbom:evidence", "value": ",".join(sorted(kinds[algo_id]))}]}
        if occurrences[algo_id]:
            comp["evidence"] = {"occurrences": occurrences[algo_id]}
        components.append(comp)
    deps.insert(0, {"ref": root, "dependsOn": lib_refs, "provides": sorted(f"crypto:{a}" for a in direct)})
    for d in deps:
        if not d.get("provides"):
            d.pop("provides", None)
    refs = [{"type": "vcs", "url": r["repo_url"]} for r in repos.values()]
    if proj["website_url"]:
        refs.append({"type": "website", "url": proj["website_url"]})
    if proj["docs_url"]:
        refs.append({"type": "documentation", "url": proj["docs_url"]})
    meta_comp = {"type": "application", "bom-ref": root, "name": proj["name"]}
    if proj["description"]:
        meta_comp["description"] = proj["description"]
    if refs:
        meta_comp["externalReferences"] = refs
    return {
        "$schema": "http://cyclonedx.org/schema/bom-1.6.schema.json",
        "bomFormat": "CycloneDX", "specVersion": "1.6",
        "serialNumber": f"urn:uuid:{uuid.uuid5(NS, f'{project_id}|{timestamp}')}", "version": 1,
        "metadata": {"timestamp": timestamp, "lifecycles": [{"phase": "operations"}],
                     "tools": {"components": [{"type": "application", "name": "crypto-cbom", "version": __version__,
                                                "externalReferences": [{"type": "vcs", "url": "https://github.com/TheLabLens/crypto-cbom"}]}]},
                     "component": meta_comp},
        "components": components,
        "dependencies": deps,
    }


def validator():
    from jsonschema import Draft7Validator
    from referencing import Registry, Resource

    docs = {p.name: json.loads(p.read_text()) for p in SCHEMA_DIR.glob("*.json")}
    registry = Registry().with_resources(
        [(name, Resource.from_contents(doc)) for name, doc in docs.items()]
        + [(f"http://cyclonedx.org/schema/{name}", Resource.from_contents(doc)) for name, doc in docs.items()])
    return Draft7Validator(docs["bom-1.6.schema.json"], registry=registry)


def export(out: Path, projects=None, db_path=SQLITE_DB, validate=True):
    out.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    check = validator() if validate else None
    with closing(sqlite3.connect(db_path)) as db:
        ids = projects or [r[0] for r in db.execute("SELECT project_id FROM projects ORDER BY project_id")]
        for pid in ids:
            bom = build(db, pid, timestamp)
            if check:
                err = next(check.iter_errors(bom), None)
                if err:
                    raise ValueError(f"{pid}: CycloneDX schema violation at {'/'.join(map(str, err.absolute_path))}: {err.message[:200]}")
            (out / f"{pid}.cdx.json").write_text(json.dumps(bom, ensure_ascii=False, separators=(",", ":")))
    return len(ids)


def run(args):
    out = Path(args.out) if args.out else DIST / "cyclonedx"
    n = export(out, args.project)
    print(f"export cyclonedx: {n} BOMs validated against CycloneDX 1.6 and written to {out}")
    return 0
