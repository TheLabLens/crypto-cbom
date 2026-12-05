"""Rank candidate crypto packages by distinct observed projects, including unmapped hits."""
from collections import defaultdict
import csv
import json
import re
import sys

import yaml
from validate import DATA

# Include algorithm-specific names and cryptography suites absent from staging.
NAMES = re.compile(r"(?:crypto|secp256|ed25519|curve25519|bls12|bn254|groth16|kzg|sha(?:1|2|3|256|512)|keccak|blake[23]|aes[-/]|hmac|bcrypt|scrypt|argon2|poseidon|elliptic|nacl|openssl|ripemd|chacha|poly1305|ml-kem|ml-dsa|gnark|pairing|schnorr|pedersen|hkdf|pbkdf|x25519|kryptology|sha-?[123]|bn256|kyber|dhkem|sodium|curve|xchacha|twofish|blowfish|(?:^|/)(?:rsa|ecdsa|eddsa|md5|md-5|aes|des|salsa20|hkdf|gcm|ccm|cmac)(?:[-/]|$)|groestl|plonk|jubjub|bandersnatch|ripemd|tiger-hash|verkle|vrf|bip32|bip39)", re.I)


def classifier():
    staging = yaml.load((DATA / "staging/libs/candidate_libs.yaml").read_text(), Loader=yaml.CSafeLoader)
    seeds = {r["lib_id"] for r in staging["candidates"]}
    known = {l["lib_id"] for p in (DATA / "libs").glob("*.yaml") for l in yaml.safe_load(p.read_text())}
    excluded = {line.split("\t")[0] for line in
                (DATA / "reviewed/reviewed_noncore.tsv").read_text().splitlines()}
    return lambda pkg: pkg in known or (pkg not in excluded and (pkg in seeds or bool(NAMES.search(pkg))))


def candidates():
    is_candidate = classifier()
    known = {l["lib_id"] for p in (DATA / "libs").glob("*.yaml") for l in yaml.safe_load(p.read_text())}
    index = json.loads((DATA / "staging/dependencies/index.json").read_text())
    projects = defaultdict(set)
    for file in (DATA / "projects").glob("*.yaml"):
        for repo in yaml.safe_load(file.read_text())["repositories"]:
            slug = repo["repo_url"].split("github.com/")[1]
            snapshot = DATA / "staging/dependencies" / slug / (index[repo["repo_id"]] + ".json")
            for pkg, *_ in json.loads(snapshot.read_text())["records"]:
                if is_candidate(pkg):
                    projects[pkg].add(file.stem)
    return [(p, len(ids), p in known) for p, ids in sorted(projects.items(), key=lambda item: (-len(item[1]), item[0]))]


if __name__ == "__main__":
    writer = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
    writer.writerow(["package_purl", "projects", "mapped"])
    writer.writerows(candidates())
