"""A small in-memory catalogue for the scoring and explanation tests (not a test module)."""
import copy
import hashlib
import sqlite3
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_SQL = (ROOT / "schema" / "schema.sql").read_text()
CONFIG = yaml.safe_load((ROOT / "data" / "kb" / "scoring.yaml").read_text(encoding="utf-8"))
TEMPLATES = yaml.safe_load((ROOT / "data" / "kb" / "explain.yaml").read_text(encoding="utf-8"))
GLOSSARY = yaml.safe_load((ROOT / "data" / "kb" / "glossary.yaml").read_text(encoding="utf-8"))

# algo_id: (primitive, quantum_status, ai_math_status, risk_tags); a subset shaped like data/algorithms.yaml.
ALGOS = {
    "ecdsa-secp256k1": ("Signature", "vulnerable_shor", "unassessed", "shor_vulnerable"),
    "ed25519": ("Signature", "vulnerable_shor", "unassessed", "shor_vulnerable"),
    "ecdsa-p256": ("Signature", "vulnerable_shor", "unassessed", "shor_vulnerable"),
    "rsa": ("Signature", "vulnerable_shor", "unassessed", "shor_vulnerable"),
    "bip340": ("Signature", "vulnerable_shor", "unassessed", "shor_vulnerable"),
    "x25519": ("Key-Agreement", "vulnerable_shor", "unassessed", "shor_vulnerable"),
    "frost": ("MPC-TSS", "vulnerable_shor", "unassessed", "threshold,nonce_reuse_sensitive,shor_vulnerable"),
    "sha-256": ("Hash", "vulnerable_grover", "conservative_baseline", "quantum_hash_search"),
    "sha-1": ("Hash", "vulnerable_grover", "unassessed", "broken_collision_resistance,legacy_hash"),
    "merkle-tree": ("Commitment", "vulnerable_grover", "unassessed", "hash_dependent"),
    "hkdf": ("KDF", "vulnerable_grover", "unassessed", "hash_dependent"),
    "bls12-381-signature": ("Signature", "vulnerable_shor", "exploratory_watch", "ai_math_watch,shor_vulnerable,pairing_nfs"),
    "bn254-pairing": ("Other", "vulnerable_shor", "parameter_sensitive", "pairing,shor_vulnerable,pairing_nfs"),
    "groth16": ("ZK-Proof", "vulnerable_shor", "exploratory_watch",
                "pairing,trusted_setup,shor_vulnerable,pairing_nfs,zk_arithmetization"),
    "pedersen-hash": ("Hash", "vulnerable_shor", "exploratory_watch", "shor_vulnerable,algebraic_hash"),
    "poseidon": ("Hash", "unknown", "parameter_sensitive", "algebraic_hash,parameter_sensitive,algebraic_solver"),
    "ml-dsa-65": ("Signature", "quantum_safe", "exploratory_watch", "lattice,parameter_sensitive,lattice_ml"),
    "ml-kem": ("KEM", "quantum_safe", "exploratory_watch", "lattice,parameter_sensitive,lattice_ml"),
    "tfhe": ("Encryption", "quantum_safe", "parameter_sensitive", "lattice,parameter_sensitive,homomorphic,lattice_ml"),
}


def config(**changes):
    """A copy of data/kb/scoring.yaml with top-level keys replaced."""
    out = copy.deepcopy(CONFIG)
    out.update(changes)
    return out


def _id(*parts):
    return hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()


class Catalogue:
    """Builder for a compiled catalogue in an in-memory SQLite database (schema/schema.sql)."""

    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript(SCHEMA_SQL)
        for aid, (prim, q, ai, tags) in ALGOS.items():
            self.db.execute("INSERT INTO algorithms (algo_id, name, family, primitive, quantum_status, ai_math_status, "
                            "risk_tags) VALUES (?,?,?,?,?,?,?)", (aid, aid.upper(), "ECC", prim, q, ai, tags))
        self.n = 0

    def project(self, pid, category="L1"):
        self.db.execute("INSERT INTO projects (project_id, name, category) VALUES (?,?,?)", (pid, pid.title(), category))
        return self

    def repo(self, pid, name, purpose="node_client", active=None, lang="Rust", status="complete", skipped=0, code=True):
        rid = f"{pid}/acme/{name}"
        self.db.execute("INSERT INTO repositories (repo_id, project_id, repo_url, role, purpose, is_active, primary_lang) "
                        "VALUES (?,?,?,?,?,?,?)", (rid, pid, f"https://github.com/acme/{name}", "other", purpose, active, lang))
        if status:
            self.db.execute("INSERT INTO scan_snapshots (repo_id, commit_sha, manifest_count, tree_truncated, scan_status, "
                            "parsed_manifest_count, skipped_manifest_count) VALUES (?,?,?,?,?,?,?)",
                            (rid, "c0ffee", 1, 0, status, 1 if status == "complete" else 0, skipped))
        if code:
            self.db.execute("INSERT INTO code_scan_coverage VALUES (?,?,?,?)", (rid, "c0ffee", "T0,T2", "2026-12-15"))
        return rid

    def lib(self, lib_id, algos, multi=0, name=None):
        if not self.db.execute("SELECT 1 FROM crypto_libs WHERE lib_id = ?", (lib_id,)).fetchone():
            self.db.execute("INSERT INTO crypto_libs (lib_id, name, pkg_ecosystem, is_multi_algo) VALUES (?,?,?,?)",
                            (lib_id, name or lib_id.split("/", 1)[-1], lib_id.split(":")[1].split("/")[0], multi))
            for algo in algos:
                self.db.execute("INSERT INTO lib_algorithm_map (lib_id, algo_id, confidence) VALUES (?,?,?)",
                                (lib_id, algo, "high"))
        return lib_id

    def dep(self, rid, lib_id, dep_type="direct", scope="production", dev=0):
        self.db.execute("INSERT INTO repo_lib_deps (dep_id, repo_id, package_purl, dep_type, is_dev_dep, scope) "
                        "VALUES (?,?,?,?,?,?)", (_id(rid, lib_id, dep_type, scope, dev), rid, lib_id, dep_type, dev, scope))

    def claim(self, pid, algo, rid=None, usage="tx_signature"):
        self.n += 1
        self.db.execute("INSERT INTO project_algo_claims (claim_id, project_id, repo_id, algo_id, usage_context, "
                        "source_type, evidence_url, confidence) VALUES (?,?,?,?,?,?,?,?)",
                        (f"c{self.n:04d}", pid, rid, algo, usage, "official_docs", "https://example.org", "high"))

    def finding(self, rid, algo, tier="T3", rule="api.call", vendored=0, scope="production", reachable="unknown"):
        self.n += 1
        fid = _id(rid, algo, tier, rule, self.n)
        self.db.execute("INSERT INTO code_findings (finding_id, repo_id, commit_sha, path, tier, rule_id, algo_id, scope, "
                        "is_vendored, confidence, scanner_version) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                        (fid, rid, "c0ffee", f"src/{self.n}.rs", tier, rule, algo, scope, vendored, "high", "t"))
        if reachable != "unknown":
            self.db.execute("INSERT INTO reach_findings (finding_id, code_finding_id, repo_id, commit_sha, method, unit, "
                            "reachable, entry_kind, scanner_version) VALUES (?,?,?,?,?,?,?,?,?)",
                            (_id("reach", fid), fid, rid, "c0ffee", "cargo-crate-graph", "core", reachable, "binary", "t"))

    def onchain(self, pid, algo):
        self.n += 1
        target = f"{pid}/target{self.n}"
        self.db.execute("INSERT INTO onchain_targets (target_id, project_id, chain, address, role, source_url) "
                        "VALUES (?,?,?,?,?,?)", (target, pid, "evm:1", "0x00", "router", "https://example.org"))
        self.db.execute("INSERT INTO onchain_findings (finding_id, project_id, target_id, chain, address, address_role, "
                        "block, method, rule_id, algo_id, detail, confidence, scanner_version) "
                        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (_id(target, algo), pid, target, "evm:1", "0x00", "target", 1, "bytecode", "r", algo, "d", "high", "t"))
