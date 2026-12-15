"""Rank candidate crypto packages by distinct observed projects, including unmapped hits."""
from collections import Counter, defaultdict
import csv
import json
import re
import sys

import yaml
from validate import DATA
from ingest_ecosystems import atomic

# Include algorithm-specific names and cryptography suites absent from staging, plus common JVM and Swift crypto packages.
NAMES = re.compile(
    r"(?:crypto|secp256|ed25519|curve25519|bls12|bn254|groth16|kzg|sha(?:1|2|3|256|512)|keccak|blake[23]|aes[-/]|hmac|bcrypt|scrypt|argon2|poseidon|elliptic|nacl|openssl|ripemd|chacha|poly1305|ml-kem|ml-dsa|gnark|pairing|schnorr|pedersen|hkdf|pbkdf|x25519|kryptology|sha-?[123]|bn256|kyber|dhkem|sodium|curve|xchacha|twofish|blowfish|(?:^|/)(?:rsa|ecdsa|eddsa|md5|md-5|aes|des|salsa20|hkdf|gcm|ccm|cmac)(?:[-/]|$)|groestl|plonk|jubjub|bandersnatch|ripemd|tiger-hash|verkle|vrf|bip32|bip39|bouncycastle|bcprov|bcpkix|tink|web3j|nimbus|jjwt|conscrypt|cryptoswift|tweetnacl)",
    re.I,
)


def classifier():
    path = DATA / "staging/libs/candidate_libs.yaml"
    staging = (
        yaml.load(path.read_text(), Loader=yaml.CSafeLoader) if path.exists() else {}
    )
    seeds = {r["lib_id"] for r in staging.get("candidates", [])}
    known = {
        l["lib_id"]
        for p in (DATA / "libs").glob("*.yaml")
        for l in yaml.safe_load(p.read_text())
    }
    excluded = {
        line.split("\t")[0]
        for line in (DATA / "reviewed/reviewed_noncore.tsv").read_text().splitlines()
    }
    return lambda pkg: pkg in known or (
        pkg not in excluded and (pkg in seeds or bool(NAMES.search(pkg)))
    )


def ranked_packages():
    known = {
        l["lib_id"]
        for p in (DATA / "libs").glob("*.yaml")
        for l in yaml.safe_load(p.read_bytes())
    }
    scope = json.loads((DATA / "scans/scope.json").read_bytes())
    projects, repositories = defaultdict(set), defaultdict(set)
    observed = defaultdict(dict)
    for file in (DATA / "projects").glob("*.yaml"):
        for repo in yaml.safe_load(file.read_bytes())["repositories"]:
            info = scope.get(repo["repo_id"], {})
            for pkg in info.get("candidates", []):
                projects[pkg].add(file.stem)
                # A common upstream may supply more than one project.
                url = repo["repo_url"].lower().rstrip("/")
                repositories[pkg].add(url)
                observed[pkg][(url, info["sha"])] = info.get(
                    "candidate_manifests", {}
                ).get(pkg, 1)
    for pkg in sorted(
        projects, key=lambda p: (-len(projects[p]), -len(repositories[p]), p)
    ):
        eco = pkg.split(":", 1)[1].split("/", 1)[0]
        yield dict(
            package_purl=pkg,
            project_count=len(projects[pkg]),
            repo_count=len(repositories[pkg]),
            manifest_occurrences=sum(observed[pkg].values()),
            ecosystem=eco,
            language={
                "cargo": "Rust",
                "golang": "Go",
                "npm": "JavaScript/TypeScript",
            }.get(eco, "未从清单判定"),
            example_repos=sorted(repositories[pkg])[:3],
        ), pkg in known


def candidates():
    return [
        (row["package_purl"], row["project_count"], mapped)
        for row, mapped in ranked_packages()
    ]


if __name__ == "__main__":
    ranked = list(ranked_packages())
    rows = [row for row, mapped in ranked if not mapped][:150]
    path = DATA / "staging/unmapped_crypto_libs.yaml"
    with atomic(path) as out:
        yaml.safe_dump(
            {
                "ranking": "distinct projects descending, then repository count descending, then PURL",
                "total_unmapped_candidates": sum(not mapped for _, mapped in ranked),
                "count": len(rows),
                "candidates": rows,
            },
            out,
            sort_keys=False,
            allow_unicode=True,
        )
    writer = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
    writer.writerow(["package_purl", "projects", "mapped"])
    writer.writerows(
        (r["package_purl"], r["project_count"], mapped) for r, mapped in ranked
    )
