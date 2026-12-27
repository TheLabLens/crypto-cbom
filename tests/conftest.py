"""Shared fixtures."""
import pytest

from cbom.paths import SQLITE_DB


@pytest.fixture(scope="session")
def site_export(tmp_path_factory):
    """One `cbom export site` of the real database for the post-export checks (skipped without the database)."""
    if not SQLITE_DB.exists():
        pytest.skip("needs dist/crypto_cbom.sqlite from make build-db")
    from cbom import site
    out = tmp_path_factory.mktemp("site")
    site.export(out, SQLITE_DB)
    return out
