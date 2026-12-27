PYTHON ?= python
.PHONY: validate build-db export-graph verify-vitalik
validate:
	$(PYTHON) pipelines/validate.py
build-db:
	$(PYTHON) pipelines/build_db.py
# Network check of the quotes in data/kb/ethereum.yaml against the live posts (manual; not in CI).
verify-vitalik:
	$(PYTHON) pipelines/verify_vitalik.py
export-graph: build-db
	$(PYTHON) pipelines/export_graph.py

.PHONY: update-preview
update-preview:
	$(PYTHON) pipelines/export_graph.py
	$(PYTHON) pipelines/render_readme_svg.py --update-readme
