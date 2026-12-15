"""Intake Issue forms: read .github/ISSUE_TEMPLATE/intake-<kind>.yml and parse submitted Issue bodies.

GitHub renders a submitted form as one `### <label>` section per field, in form order, with
`_No response_` for fields left empty, the chosen option(s) for dropdowns (comma-separated when
multiple) and `- [X] <option>` lines for checkboxes. The templates are the only definition of the
labels: the parser maps each label back to the field id, which is the converter's field name.
"""
import re
from pathlib import Path
from typing import NamedTuple

import yaml

KINDS = ("project", "dependency", "security", "mapping")
MAX_BODY_BYTES = 20_000
NO_RESPONSE = "_No response_"
FIELD_TYPES = ("input", "textarea", "dropdown", "checkboxes")
HEADING = re.compile(r"^### (.+?)[ \t]*$")
CHECKBOX = re.compile(r"^\s*[-*] \[([ xX])\] (.*?)\s*$")


class Field(NamedTuple):
    id: str
    label: str
    type: str
    required: bool
    options: tuple  # dropdown options, or checkbox option labels


class Form(NamedTuple):
    kind: str
    path: Path
    fields: tuple

    @property
    def by_label(self):
        return {f.label: f for f in self.fields}

    @property
    def by_id(self):
        return {f.id: f for f in self.fields}

    @property
    def required_labels(self):
        return frozenset(f.label for f in self.fields if f.required)


def template_dir(root: Path) -> Path:
    return root / ".github" / "ISSUE_TEMPLATE"


def load_form(kind: str, root: Path) -> Form:
    path = template_dir(root) / f"intake-{kind}.yml"
    doc = yaml.safe_load(path.read_text(encoding="utf-8"))
    fields = []
    for item in doc["body"]:
        if item["type"] not in FIELD_TYPES:
            continue
        attrs = item["attributes"]
        if item["type"] == "checkboxes":
            options = tuple(o["label"] for o in attrs["options"])
            required = any(o.get("required") for o in attrs["options"])
        else:
            options = tuple(str(o) for o in attrs.get("options", ()))
            required = bool(item.get("validations", {}).get("required"))
        fields.append(Field(item["id"], attrs["label"].strip(), item["type"], required, options))
    labels = [f.label for f in fields]
    if len(set(labels)) != len(labels) or len({f.id for f in fields}) != len(fields):
        raise ValueError(f"{path}: duplicate field label or id")
    return Form(kind, path, tuple(fields))


def load_forms(root: Path) -> dict:
    return {kind: load_form(kind, root) for kind in KINDS}


def normalise(body: str) -> str:
    return body.replace("\r\n", "\n").replace("\r", "\n")


def headings(body: str) -> set:
    """Every `### ` heading text in the body (used to infer the form when no label is given)."""
    return {m.group(1).strip() for line in normalise(body).split("\n") if (m := HEADING.match(line))}


def parse(body: str, form: Form) -> dict:
    """Field id -> value. Text fields give the stripped section text ("" for `_No response_` or a
    missing section); checkboxes give the list of checked option labels. Only headings equal to a
    label of this form start a section, so a `### ` line typed inside a text field stays text."""
    labels = form.by_label
    sections, current = {}, None
    for line in normalise(body).split("\n"):
        m = HEADING.match(line)
        if m and m.group(1).strip() in labels:
            current = labels[m.group(1).strip()].id
            sections[current] = []
        elif current is not None:
            sections[current].append(line)
    values = {}
    for field in form.fields:
        text = "\n".join(sections.get(field.id, [])).strip()
        if text == NO_RESPONSE:
            text = ""
        if field.type == "checkboxes":
            values[field.id] = [m.group(2) for line in text.split("\n")
                                if (m := CHECKBOX.match(line)) and m.group(1) in "xX"]
        else:
            values[field.id] = text
    return values
