"""Repository and cache locations shared by every cbom command."""
import os
from pathlib import Path



def find_root() -> Path:
    """The dataset checkout: CBOM_ROOT, else the nearest parent of the working directory
    that holds data/algorithms.yaml, else the source tree this module lives in."""
    if os.environ.get("CBOM_ROOT"):
        return Path(os.environ["CBOM_ROOT"]).resolve()
    for folder in (Path.cwd(), *Path.cwd().parents):
        if (folder / "data" / "algorithms.yaml").is_file():
            return folder
    return Path(__file__).resolve().parents[1]


ROOT = find_root()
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
