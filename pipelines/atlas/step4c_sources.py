"""Materialize immutable, regular snapshot files. Never traverse archive links."""

import csv
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import tarfile
import tempfile

RUN = "atlas-step4c-9e319fa8-8be6fdf1"
RUN_DIR = Path("warehouse/runs") / RUN
EXPORT = Path("warehouse/exports") / RUN
A = Path("warehouse/exports/atlas-step4a-9e319fa8e251")
B = Path("warehouse/exports/atlas-step4b-8be6fdf13bdf")
FORMATS = set(
    "Cargo.lock Cargo.toml go.mod go.sum package.json package-lock.json pnpm-lock.yaml yarn.lock .gitmodules foundry.toml remappings.txt".split()
)


def rows(path):
    with path.open(newline="") as stream:
        return list(csv.DictReader(stream))


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    )
    tmp.replace(path)


def snapshot(r):
    slug, commit = r["repo_slug"], r["pinned_commit"]
    assert re.fullmatch("[0-9a-f]{40}", commit)
    dest = Path("warehouse/repos") / slug / commit
    index = RUN_DIR / "sources" / (slug.replace("/", "_") + ".json")
    if index.exists():
        files = json.loads(index.read_bytes())["files"]
        assert all(sha(dest / p) == digest for p, digest in files.items())
        return
    url = f"https://codeload.github.com/{slug}/tar.gz/{commit}"
    files = {}
    with tempfile.TemporaryDirectory() as temp:
        archive = Path(temp) / "source.tgz"
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "2",
                "--max-time",
                "180",
                "-o",
                str(archive),
                url,
            ],
            check=True,
        )
        with tarfile.open(archive) as tar:
            for item in tar:
                parts = PurePosixPath(item.name).parts
                assert parts[0].endswith("-" + commit) and ".." not in parts
                if len(parts) < 2 or not item.isfile():
                    continue
                rel = "/".join(parts[1:])
                if slug.endswith("/chainlink-evm") and not (
                    parts[-1] in FORMATS or rel.startswith("contracts/src/")
                ):
                    continue
                if slug == "lidofinance/core" and not (
                    parts[-1] in FORMATS
                    or parts[-1]
                    in {"WstETH.sol", "Lido.sol", "StETHPermit.sol", "EIP712StETH.sol"}
                ):
                    continue
                path = dest / rel
                content = tar.extractfile(item).read()
                digest = hashlib.sha256(content).hexdigest()
                if path.exists():
                    assert sha(path) == digest, path
                else:
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(content)
                files[rel] = digest
        save(index, dict(url=url, archive_sha256=sha(archive), files=files))
    print(slug, len(files), flush=True)


if __name__ == "__main__":
    for row in rows(A / "repo_map.csv"):
        if (
            row["scan_action"] == "targeted_rescan"
            or row["repo_slug"] == "lidofinance/core"
        ):
            snapshot(row)
