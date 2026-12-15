"""Point edits of catalogue YAML that leave every other byte of the file unchanged.

Rewriting a file with yaml.safe_dump changes quoting, wrapping and comments, so writers
(pipelines/add_repos.py, later `cbom intake`) insert or replace only the lines they own:

- append_item(text, key_path, item, location_map): add an entry at the end of a block sequence,
  or turn an empty flow sequence (`repositories: []`) into a block sequence;
- set_field(text, key_path, field, value, location_map, after=None): replace a one-line scalar
  value, or insert the `field: value` line into a block mapping.

`location_map` is pipelines/validate.location_map, passed in by the caller because cbom/ does
not import pipelines/. It rejects duplicate keys and aliases and gives the line of each node.
Every edit is re-parsed; the result must equal the original data plus the change, else ValueError.
"""
import copy

import yaml
from yaml.nodes import MappingNode, ScalarNode, SequenceNode

WIDTH = 120


def _compose(text, location_map):
    loader = yaml.SafeLoader(text)
    try:
        node = loader.get_single_node()
    finally:
        loader.dispose()
    if node is None:
        raise ValueError("empty YAML document")
    marks = {(): 1}
    location_map(node, "<yaml>", marks)
    return node, marks


def _walk(node, key_path):
    """Return (key node or None, value node) at key_path."""
    key = None
    for part in key_path:
        if isinstance(node, MappingNode) and isinstance(part, str):
            pair = next(((k, v) for k, v in node.value if k.value == part), None)
            if pair is None:
                raise ValueError(f"no key {part!r} at {list(key_path)}")
            key, node = pair
        elif isinstance(node, SequenceNode) and isinstance(part, int) and 0 <= part < len(node.value):
            key, node = None, node.value[part]
        else:
            raise ValueError(f"cannot follow {part!r} in {list(key_path)}")
    return key, node


def _last_line(node):
    """0-based index of the last line that holds content of node."""
    if isinstance(node, ScalarNode) or node.flow_style:
        end = node.end_mark
        return end.line - 1 if end.column == 0 and end.line > node.start_mark.line else end.line
    children = [c for pair in node.value for c in pair] if isinstance(node, MappingNode) else node.value
    return max(_last_line(c) for c in children) if children else node.start_mark.line


def _dump(data, indent):
    text = yaml.safe_dump(data, sort_keys=False, allow_unicode=True, width=WIDTH, default_flow_style=False)
    return [" " * indent + line for line in text.splitlines(True)]


def _get(data, key_path):
    for part in key_path:
        data = data[part]
    return data


def _verified(new, data, location_map):
    _compose(new, location_map)
    if yaml.safe_load(new) != data:
        raise ValueError("edited YAML does not re-parse to the expected data")
    return new


def append_item(text, key_path, item, location_map):
    root, marks = _compose(text, location_map)
    key, seq = _walk(root, tuple(key_path))
    if not isinstance(seq, SequenceNode):
        raise ValueError(f"{list(key_path)} is not a sequence")
    expected = yaml.safe_load(text)
    _get(expected, key_path).append(copy.deepcopy(item))
    lines = text.splitlines(True)
    if seq.flow_style:
        if seq.value:
            raise ValueError(f"{list(key_path)} is a non-empty flow sequence")
        if key is None:
            raise ValueError("an empty flow sequence can only be extended under a mapping key")
        head = text[:seq.start_mark.index].rstrip(" ")
        block = "".join(_dump([item], key.start_mark.column)).rstrip("\n")
        return _verified(head + "\n" + block + text[seq.end_mark.index:], expected, location_map)
    last = len(seq.value) - 1
    first_line = lines[marks[tuple(key_path) + (last,)] - 1]
    indent = len(first_line) - len(first_line.lstrip(" "))
    at = _last_line(seq.value[-1]) + 1
    if at == len(lines) and lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    lines[at:at] = _dump([item], indent)
    return _verified("".join(lines), expected, location_map)


def set_field(text, key_path, field, value, location_map, after=None):
    root, _ = _compose(text, location_map)
    _, mapping = _walk(root, tuple(key_path))
    if not isinstance(mapping, MappingNode) or mapping.flow_style or not mapping.value:
        raise ValueError(f"{list(key_path)} is not a non-empty block mapping")
    expected = yaml.safe_load(text)
    target = _get(expected, key_path)
    target[field] = copy.deepcopy(value)
    lines = text.splitlines(True)
    pairs = {k.value: (k, v) for k, v in mapping.value}
    column = mapping.value[0][0].start_mark.column
    dumped = _dump({field: value}, column)
    if field in pairs:
        key, old = pairs[field]
        row = key.start_mark.line
        if not isinstance(old, ScalarNode) or old.start_mark.line != row or old.end_mark.line != row:
            raise ValueError(f"{field!r} is not a one-line scalar on its key line")
        if len(dumped) != 1:
            raise ValueError(f"the new value of {field!r} does not fit on one line")
        line = lines[row]
        # Keep the indentation before the key and anything after the old value (a trailing comment).
        lines[row] = line[:key.start_mark.column] + dumped[0].strip(" \n") + line[old.end_mark.column:]
        return _verified("".join(lines), expected, location_map)
    anchor = pairs[after][1] if after in pairs else mapping
    at = _last_line(anchor) + 1
    if at == len(lines) and lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    lines[at:at] = dumped
    return _verified("".join(lines), expected, location_map)
