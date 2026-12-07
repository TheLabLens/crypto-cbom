PYTHON ?= python
.PHONY: validate build-db export-graph
validate:
	$(PYTHON) pipelines/validate.py
build-db:
	$(PYTHON) pipelines/build_db.py
export-graph: build-db
	$(PYTHON) pipelines/export_layers.py export-graph
	$(PYTHON) pipelines/export_graph.py

.PHONY: update-preview
update-preview:
	$(PYTHON) pipelines/export_graph.py
	$(PYTHON) pipelines/render_readme_svg.py --update-readme
