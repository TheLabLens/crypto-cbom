"""Synchronize the six public catalogs. Python 3.11+, requests, duckdb and PyYAML."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import re
import tarfile
import tempfile
import time
import unicodedata
from urllib.parse import urlsplit

import duckdb
import requests
import yaml

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/staging/universe'
RAW = OUT / 'raw'
LL, L2, EC, COS, WAL, ZK = SOURCES = (
    'DefiLlama', 'L2BEAT', 'Electric Capital', 'Cosmos Chain Registry', 'Walletbeat', 'Awesome ZK')
INPUTS = {
    'chains': (LL, 'https://api.llama.fi/v2/chains'),
    'protocols': (LL, 'https://api.llama.fi/protocols'),
    'l2': (L2, 'l2beat/l2beat'),
    'electric': (EC, 'electric-capital/open-dev-data'),
    'cosmos': (COS, 'cosmos/chain-registry'),
    'wallet': (WAL, 'walletbeat/walletbeat'),
    'zk': (ZK, 'ventali/awesome-zk'),
}


def utc():
    return datetime.now(timezone.utc).isoformat()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def fetch(item, refresh):
    key, (source, origin) = item
    folder = RAW / key
    folder.mkdir(parents=True, exist_ok=True)
    index = folder / 'latest.json'
    if index.exists() and not refresh:
        meta = json.loads(index.read_text())
        path = RAW / meta['file']
        if path.exists() and digest(path) == meta['sha256']:
            return meta
    start = time.monotonic()
    for attempt in range(3):
        try:
            url = origin
            sha = None
            ext = 'json'
            if not origin.startswith('https:'):
                r = requests.get(f'https://api.github.com/repos/{origin}/commits/HEAD', timeout=45)
                r.raise_for_status()
                sha = r.json()['sha']
                url = f'https://codeload.github.com/{origin}/tar.gz/{sha}'
                ext = 'tgz'
            with requests.get(url, stream=True, timeout=(20, 100)) as r:
                r.raise_for_status()
                with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
                    path = Path(tmp.name)
                    for chunk in r.iter_content(1024 * 1024):
                        tmp.write(chunk)
            h = digest(path)
            dest = folder / f'{h}.{ext}'
            path.replace(dest)
            meta = dict(source=source, input=origin, url=url, commit=sha, file=str(dest.relative_to(RAW)),
                        sha256=h, fetched_at=utc(), seconds=round(time.monotonic()-start, 2))
            history = folder / (meta['fetched_at'].replace(':', '-') + '.json')
            history.write_text(json.dumps(meta, indent=2))
            scratch = index.with_suffix('.tmp')
            scratch.write_bytes(history.read_bytes())
            scratch.replace(index)
            print(key, dest.stat().st_size, flush=True)
            return meta
        except (requests.RequestException, ValueError, KeyError) as exc:
            if 'path' in locals() and path.exists() and path.parent == folder and path.name.startswith('tmp'):
                path.unlink()
            if attempt == 2:
                raise RuntimeError(f'{source} {origin}: {exc}') from exc
            time.sleep(2**attempt)


def snapshots(refresh):
    with ThreadPoolExecutor(max_workers=8) as pool:
        tasks = {k: pool.submit(fetch, (k, v), refresh) for k, v in INPUTS.items()}
        return {k: f.result() for k, f in tasks.items()}
