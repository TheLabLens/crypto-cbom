"""Repository and cache locations shared by every cbom command."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SCHEMA = ROOT / "schema"
DIST = ROOT / "dist"
REPORTS = ROOT / "reports"
SQLITE_DB = DIST / "crypto_cbom.sqlite"


def cache_dir() -> Path:
    """Large, reproducible scan inputs (source snapshots, blob results, RPC replies).

    Kept outside version control. Override with CBOM_CACHE to place it on a big disk.
    """
    path = Path(os.environ.get("CBOM_CACHE") or ROOT / ".cache")
    path.mkdir(parents=True, exist_ok=True)
    return path
