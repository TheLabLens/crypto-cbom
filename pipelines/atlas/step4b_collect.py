"""Collect only explicitly reviewed official URLs. Run from repository root."""

import csv
import gzip
import hashlib
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import requests

SOURCES = Path(__file__).with_name("step4b_sources.tsv")


def registry():
    with SOURCES.open() as f:
        return list(csv.DictReader(f, delimiter="\t"))


def capture_path(run, url):
    key = hashlib.sha256(url.encode()).hexdigest()[:16]
    return Path("warehouse/raw") / run / (key + ".json.gz")


def collect(run):
    assert run.startswith("atlas-step4b-") and "/" not in run
    manifest = Path("warehouse/runs") / run / "manifest.json"
    assert (
        not manifest.exists()
        or json.loads(manifest.read_text())["status"] == "incomplete"
    )
    blocked = json.loads(
        next(Path("warehouse/runs").glob("*ecdff*/gaps.json")).read_text()
    )

    def fetch(url):
        assert not any(url in s for s in blocked["failed_optional_sources"].values())
        p = capture_path(run, url)
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.exists():
            return
        result = dict(url=url, observed_at=datetime.now(timezone.utc).isoformat())
        try:
            r = requests.get(url, timeout=(6, 25))
            result.update(status=r.status_code, final_url=r.url, body=r.text)
        except requests.RequestException as exc:
            result.update(status=0, body=str(exc))
        tmp = p.with_suffix(".tmp")
        with gzip.open(tmp, "wt") as f:
            json.dump(result, f)
        tmp.replace(p)
        time.sleep(0.4)

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(fetch, dict.fromkeys(r["url"] for r in registry())))


if __name__ == "__main__":
    collect(sys.argv[1])
