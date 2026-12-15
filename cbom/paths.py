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


class PipelineUnavailable(RuntimeError):
    """The pipelines/ scripts are only present in a crypto-cbom checkout."""


def load_pipeline(name: str):
    """Import pipelines/<name>.py from the dataset checkout.

    pipelines/ is not a package, so its scripts import each other by putting the folder on
    sys.path (as build_db.py does with `from validate import ...`). An installed package
    falls back to site-packages in find_root(), which has no pipelines/ or data/ tree."""
    import importlib.util
    import sys

    root = find_root()
    folder = root / "pipelines"
    path = folder / f"{name}.py"
    if not ((folder / "validate.py").is_file() and path.is_file() and (root / "data" / "projects").is_dir()):
        raise PipelineUnavailable(f"pipelines/{name}.py requires a crypto-cbom checkout (looked in {root})")
    loaded = sys.modules.get(name)
    if loaded is not None and Path(getattr(loaded, "__file__", "") or "").resolve() == path.resolve():
        return loaded
    if str(folder) not in sys.path:
        sys.path.insert(0, str(folder))
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    try:
        spec.loader.exec_module(module)
    except BaseException:
        sys.modules.pop(name, None)
        raise
    return module


def cache_dir() -> Path:
    """Large, reproducible scan inputs (source snapshots, blob results, RPC replies).

    Kept outside version control. Override with CBOM_CACHE to place it on a big disk.
    """
    path = Path(os.environ.get("CBOM_CACHE") or ROOT / ".cache")
    path.mkdir(parents=True, exist_ok=True)
    return path
