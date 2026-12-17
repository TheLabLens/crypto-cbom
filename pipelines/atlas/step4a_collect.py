"""Collect only missing Step 4A repository metadata. All paths relative to repo root."""

import argparse
import csv
import json
import re
import subprocess
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import yaml

RUNS = Path("warehouse/runs")
COHORT = Path("reports/expansion/atlas-cohort-16baf62.csv")
# These are lookup hypotheses. Only archived metadata and product-specific evidence
# can support a relationship. No production commit is inferred from a default branch.
PRODUCTS = {
    "circlefin/stablecoin-evm": ("org:circle", "fiat token contracts"),
    "smartcontractkit/chainlink-evm": (
        "svc:chainlink-data-feeds",
        "EVM oracle contracts",
    ),
    "pendle-finance/pendle-core-v2-public": ("proj:pendle", "PT and market contracts"),
    "coinbase/wrapped-tokens-os": ("org:coinbase", "wrapped token contracts"),
    "ethena-labs/bbp-public-assets": ("proj:ethena", "USDe contracts"),
    "paxosglobal/paxos-token-contracts": ("org:paxos", "stablecoin contracts"),
    "liquity/dev": ("proj:liquity", "Liquity V1 contracts"),
}


def read(p):
    return json.loads(Path(p).read_bytes())


def save(p, obj):
    p = Path(p)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
    tmp.replace(p)


def rows(p):
    with Path(p).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def validated(run):
    if not re.fullmatch(r"atlas-step4a-[0-9a-f]{12}", run):
        raise ValueError("invalid Step 4A run ID")
    return RUNS / run


def project(pid):
    return yaml.safe_load(Path(f"data/projects/{pid}.yaml").read_text())


def collect(run):
    folder = validated(run)
    folder.mkdir(exist_ok=True)
    manifest = folder / "manifest.json"
    if manifest.exists() and read(manifest)["status"] == "complete":
        raise ValueError("completed run is immutable")
    save(
        manifest,
        {
            "status": "incomplete",
            "run_id": run,
            "resume": f"python pipelines/atlas/step4a_collect.py {run} && python pipelines/atlas/step4a.py {run}",
        },
    )
    raw = Path("warehouse/raw") / run
    raw.mkdir(exist_ok=True)
    cursor = folder / "collection.json"
    records = read(cursor) if cursor.exists() else {}
    step2 = read(RUNS / "step2.json")
    cache = sorted(Path(step2["artifacts"]["raw"]).glob("*repo*.json"))
    assert len(cache) == 17
    for path in cache:
        wrapper = read(path)
        meta = json.loads(wrapper["body"])
        slug = wrapper["url"].split("/repos/")[1].lower()
        assert type(meta["id"]) is int and wrapper["status"] == 200
        records[slug] = dict(
            path=str(path), source=wrapper["url"], status=200, cached=True
        )
    # Successive runs can reuse immutable, checksum-verified REST responses too.
    prior_index = RUNS / "step4a.json"
    if prior_index.exists():
        prior = read(prior_index)
        if prior["status"] == "complete":
            import hashlib

            fingerprints = read(prior["artifacts"]["input_checksums"])
            for slug, record in read(prior["artifacts"]["collection"]).items():
                if slug in records or record["status"] != 200:
                    continue
                path = record["path"]
                if hashlib.sha256(
                    Path(path).read_bytes()
                ).hexdigest() == fingerprints.get(path):
                    records[slug] = dict(record, reused_from=prior["run_id"])
    slugs = list(PRODUCTS)
    for pid in ["ccip", "portal"] + [
        p for r in rows(COHORT) for p in r["正式项目ID"].split()
    ]:
        slugs.extend(
            r["repo_url"].split("github.com/")[1] for r in project(pid)["repositories"]
        )
    limited = None
    for slug in dict.fromkeys(x.lower() for x in slugs):
        if slug in records and records[slug]["status"] in (200, 404):
            continue
        url = "https://api.github.com/repos/" + slug
        rec = dict(source=url, cached=False)
        if limited:
            rec.update(status=limited, reason="rate_limited", skipped=True)
        else:
            path = raw / (slug.replace("/", "__") + ".json")
            for attempt in range(2):
                time.sleep(1)
                try:
                    with urlopen(
                        Request(url, headers={"User-Agent": "atlas-step4a"}), timeout=15
                    ) as response:
                        path.write_bytes(response.read())
                        rec.update(status=response.status, path=str(path))
                        break
                except HTTPError as exc:
                    path.write_bytes(exc.read())
                    rec.update(
                        status=exc.code,
                        path=str(path),
                        reset=exc.headers.get("X-RateLimit-Reset"),
                    )
                    if exc.code in (403, 429):
                        limited = exc.code
                        rec["reason"] = "rate_limited"
                    if exc.code < 500:
                        break
                except (TimeoutError, URLError) as exc:
                    rec.update(status=0, reason=str(exc))
        records[slug] = rec
        save(cursor, records)
    save(cursor, records)
    # Pin a representative first-party file, without cloning or spending REST quota.
    pins_file = folder / "pins.json"
    pins = read(pins_file) if pins_file.exists() else {}
    for slug in list(PRODUCTS) + [
        "aave-dao/aave-price-feeds",
        "aave-dao/aave-v3-origin",
    ]:
        if pins.get(slug, {}).get("path") or records[slug.lower()]["status"] != 200:
            continue
        filename = {
            "smartcontractkit/chainlink-evm": ".github/CODEOWNERS",
            "ethena-labs/bbp-public-assets": "contracts/contracts/USDe.sol",
        }.get(slug, "README.md")
        try:
            remote = subprocess.check_output(
                [
                    "git",
                    "-c",
                    "credential.helper=",
                    "ls-remote",
                    f"https://github.com/{slug}.git",
                    "HEAD",
                ],
                timeout=25,
                text=True,
            ).split()[0]
            assert re.fullmatch("[0-9a-f]{40}", remote)
            url = f"https://raw.githubusercontent.com/{slug}/{remote}/{filename}"
            with urlopen(url, timeout=20) as response:
                data = response.read(2_000_001)
            assert len(data) <= 2_000_000
            path = Path("warehouse/repos") / slug / remote / filename
            path.parent.mkdir(exist_ok=True, parents=True)
            if path.exists():
                assert path.read_bytes() == data
            else:
                path.write_bytes(data)
            pins[slug] = dict(path=str(path), source=url, commit=remote)
        except (HTTPError, URLError, TimeoutError, subprocess.SubprocessError) as exc:
            pins[slug] = dict(error=str(exc))
        save(pins_file, pins)
    alias_file = folder / "aliases.json"
    aliases = read(alias_file) if alias_file.exists() else {}
    for old in [
        "bgd-labs/aave-address-book",
        "bgd-labs/aave-price-feeds",
        "bgd-labs/aave-v3-origin",
        "centrehq/centre-tokens",
    ]:
        if old in aliases:
            continue
        try:
            req = Request("https://github.com/" + old, method="HEAD")
            with urlopen(req, timeout=15) as response:
                aliases[old] = dict(url=response.url, status=response.status)
        except (HTTPError, URLError, TimeoutError) as exc:
            aliases[old] = dict(error=str(exc))
        save(alias_file, aliases)
    return run


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "run", nargs="?", default="atlas-step4a-" + uuid.uuid4().hex[:12]
    )
    args = parser.parse_args()
    print(collect(args.run))
