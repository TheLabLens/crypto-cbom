"""Positive static call witnesses for Solidity and JS/TS; unresolved dispatch stays unknown.

Walk direct lexical calls inside the same contract or JS module. A module export is an
entry for its consumers. CLI files must be explicitly launched by an npm script or bin.
An enclosing function does not imply execution of a nested callback.
"""
import json
import posixpath
import re
import shlex
from collections import defaultdict, deque
from functools import lru_cache
from pathlib import PurePosixPath

from cbom.source_ast import ancestors, match_kind, parse, text, walk
from cbom.t2 import load_rules
from cbom.paths import DATA
import yaml

FUNCTIONS = {"function_definition", "function_declaration", "arrow_function",
             "function_expression", "generator_function_declaration", "method_definition"}


def cli_files(snapshot, files):
    result = {}
    for manifest in sorted(files):
        if PurePosixPath(manifest).name != "package.json":
            continue
        doc = json.loads((snapshot / manifest).read_bytes())
        parent = posixpath.dirname(manifest)
        bins = doc.get("bin", {})
        for target in ([bins] if isinstance(bins, str) else bins.values()):
            if isinstance(target, str):
                result[posixpath.normpath(posixpath.join(parent, target))] = manifest + "#bin"
        for name, script in doc.get("scripts", {}).items():
            if not isinstance(script, str):
                continue
            for command in re.split(r"\s*&&\s*", script):
                try:
                    args = shlex.split(command)
                except ValueError:
                    continue
                while args and re.match(r"^\w+=", args[0]):
                    args.pop(0)
                if args[:2] == ["hardhat", "run"]:
                    args = ["node", *args[2:]]
                if len(args) == 2 and args[0] in {"node", "tsx", "ts-node"} and not args[1].startswith("-"):
                    path = posixpath.normpath(posixpath.join(parent, args[1]))
                    result.setdefault(path, f"{manifest}#scripts.{name}")
    return result


def reviewed_cli_entries(repo, files):
    # A dynamic dispatcher cannot be followed from package.json alone. Accept
    # reviewed edges only for the exact revision whose dispatch table was read.
    path = DATA / "kb/cli_entries.yaml"
    for entry in yaml.safe_load(path.read_text()) or []:
        if repo.slug == entry["repo"] and repo.commit == entry["commit"] and entry["script"] in files:
            yield entry["script"], entry["entry"]


def owner(node):
    return next((n for n in ancestors(node) if n.type in FUNCTIONS), None)


def function_name(node):
    return text(node.child_by_field_name("name"))


@lru_cache
def api_patterns():
    rules, _ = load_rules()
    return {r.id: r.regex for r in rules}


def file_results(path, source, rows, cli_entry):
    sol = path.endswith(".sol")
    root = parse(path, source)
    module = "<module>"
    symbols, sites, edges, reached = defaultdict(list), {}, defaultdict(set), {}
    nodes = list(walk(root))

    for node in nodes:
        if node.type not in FUNCTIONS:
            continue
        name = function_name(node)
        # Include the declaration location to distinguish overloads and callbacks.
        unit = f"{path}:{node.start_point.row + 1}:{node.start_point.column + 1}#{name or '<callback>'}"
        sites[node.id] = unit
        if sol:
            contract = next((a for a in ancestors(node) if a.type in {"contract_body", "library_body"}), None)
            if contract and name:
                symbols[(contract.id, name)].append(unit)
            if any(c.type == "visibility" and text(c) in {"external", "public"} for c in node.named_children):
                reached[unit] = (unit, "library")
        elif owner(node.parent) is None:
            if name:
                symbols[(root.id, name)].append(unit)
            if node.parent.type == "export_statement":
                reached[unit] = (unit, "library")

    if not sol and cli_entry:
        reached[module] = (cli_entry, "binary")
    for node in nodes:
        if not sol and node.type == "assignment_expression" and owner(node) is None:
            lhs, rhs = node.child_by_field_name("left"), node.child_by_field_name("right")
            if text(lhs) == "module.exports" and rhs and rhs.type == "object":
                for item in rhs.named_children:
                    if item.type == "shorthand_property_identifier":
                        for unit in symbols.get((root.id, text(item)), ()):
                            reached[unit] = (unit, "library")
        if node.type != "call_expression":
            continue
        caller = owner(node)
        callee = node.child_by_field_name("function")
        if not callee:
            continue
        name = text(callee)
        if not re.fullmatch(r"[A-Za-z_$][\w$]*", name):
            continue
        space = next((a for a in ancestors(node) if a.type in {"contract_body", "library_body"}), None) if sol else root
        if space and len(choices := symbols.get((space.id, name), [])) == 1:
            edges[sites[caller.id] if caller else module].add(choices[0])

    todo = deque(reached)
    while todo:
        unit = todo.popleft()
        for dest in sorted(edges[unit]):
            if dest not in reached:
                reached[dest] = reached[unit]
                todo.append(dest)

    lines = source.splitlines()
    for r in rows:
        # Locate the actual call on the evidence line, not the outermost function
        # whose source range happens to contain a nested callback.
        line = r["line"] - 1
        line_bytes = lines[line]
        pattern = api_patterns().get(r["rule_id"])
        owners = set()
        for match in pattern.finditer(line_bytes.decode()) if pattern else ():
            col = len(line_bytes.decode()[:match.start()].encode())
            if match_kind(root, line + 1, col) == "call":
                point = (line, col)
                enclosing = owner(root.descendant_for_point_range(point, point))
                owners.add(sites[enclosing.id] if enclosing else module)
        unit = next(iter(owners)) if len(owners) == 1 else None
        witness = reached.get(unit)
        yield r, dict(method="solidity-entry-calls" if sol else "js-entry-calls",
                      unit=unit if unit and unit != module else f"{path}:{line + 1}",
                      reachable=1 if witness else None,
                      entry_kind=witness[1] if witness else "unknown",
                      **({"entry_unit": witness[0]} if witness else {}))
