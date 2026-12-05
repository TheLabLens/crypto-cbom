"""Read a committed Cargo.lock and emit observations for known crates.io packages."""
import argparse
import hashlib
import json
import subprocess
import tomllib
from pathlib import Path

from validate import DATA, read_yaml


def git(checkout, *args):
    return subprocess.check_output(["git", "-C", checkout, *args]).decode().strip()


def canonical(url):
    return url.removesuffix("/").removesuffix(".git").replace("git@github.com:", "https://github.com/")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repository", help="catalogue repository ID")
    parser.add_argument("checkout", type=Path, help="local clone with origin")
    parser.add_argument("--path", default="Cargo.lock", type=Path)
    args = parser.parse_args()
    if args.path.is_absolute() or ".." in args.path.parts or args.path.name != "Cargo.lock":
        parser.error("expected a repository-relative Cargo.lock path")
    origin = canonical(git(args.checkout, "remote", "get-url", "origin"))
    repos = [repo for p in (DATA / "projects").glob("*.yaml")
             for repo in read_yaml(p)[0]["repositories"]]
    if not any(r["repo_id"] == args.repository and canonical(r["repo_url"]) == origin for r in repos):
        parser.error("origin does not match the catalogued repository")
    checkout = git(args.checkout, "rev-parse", "--show-toplevel")
    rev = git(checkout, "rev-parse", "HEAD")
    lock = tomllib.loads(git(checkout, "show", f"{rev}:{args.path.as_posix()}"))
    known = {lib["lib_id"] for lib in read_yaml(DATA / "libs/cargo.yaml")[0]}
    for pkg in lock["package"]:
        purl = f"pkg:cargo/{pkg['name']}"
        if purl in known and pkg.get("source") == "registry+https://github.com/rust-lang/crates.io-index":
            row = dict(repo_id=args.repository, package_purl=purl, version=pkg["version"],
                       scanned_commit_sha=rev, manifest_path=args.path.as_posix(), dep_type="unresolved")
            digest = hashlib.sha256(json.dumps(row, sort_keys=True).encode()).hexdigest()
            print(json.dumps(dict(row, dep_id=digest)))


if __name__ == "__main__":
    main()
