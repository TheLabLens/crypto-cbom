"""AC-18: gzip budget of the exported site data, plus the score fields the explorer reads."""
import json

import pytest

from cbom import site
from cbom.paths import SQLITE_DB

SUMMARY_MAX = 150 * 1024
SHARD_MEDIAN_MAX = 60 * 1024


@pytest.mark.skipif(not SQLITE_DB.exists(), reason="needs dist/crypto_cbom.sqlite from make build-db")
def test_exported_data_fits_the_budget(tmp_path):
    site.export(tmp_path, SQLITE_DB)
    sizes = site.gzip_sizes(tmp_path)
    assert sizes["summary"] <= SUMMARY_MAX, sizes
    assert sizes["shard_median"] <= SHARD_MEDIAN_MAX, sizes
    summary = json.loads((tmp_path / "summary.json").read_text())
    assert summary["grading"]["cuts"] and len(summary["single_points"]) <= site.SINGLE_POINTS
    assert all(len(p["score"]) == 9 for p in summary["projects"])
    methodology = json.loads((tmp_path / "methodology.json").read_text())
    assert methodology["scoring"]["constants"]["scoring_version"] == summary["grading"]["scoring_version"]
    assert len(json.loads((tmp_path / "glossary.json").read_text())) >= 40
