"""Syntax trees shared by EVM source confirmation and entry-point analysis."""
from functools import lru_cache
from pathlib import PurePosixPath

from tree_sitter import Language, Parser
import tree_sitter_javascript
import tree_sitter_solidity
import tree_sitter_typescript

GRAMMARS = {".sol": tree_sitter_solidity.language, ".js": tree_sitter_javascript.language,
            ".jsx": tree_sitter_javascript.language, ".cjs": tree_sitter_javascript.language,
            ".mjs": tree_sitter_javascript.language, ".ts": tree_sitter_typescript.language_typescript,
            ".tsx": tree_sitter_typescript.language_tsx}


@lru_cache
def parser(suffix):
    return Parser(Language(GRAMMARS[suffix]()))


def parse(path, source):
    return parser(PurePosixPath(path).suffix).parse(source).root_node


def ancestors(node):
    while node is not None:
        yield node
        node = node.parent


def walk(node):
    stack = [node]
    while stack:
        current = stack.pop()
        yield current
        stack.extend(reversed(current.named_children))


def text(node):
    return node.text.decode() if node else ""


def match_kind(root, line, byte_column):
    point = (line - 1, byte_column)
    node = root.descendant_for_point_range(point, point)
    for parent in ancestors(node):
        if parent.type in {"comment", "line_comment", "block_comment"}:
            return "comment"
        if parent.type in {"string", "template_string", "string_literal", "regex"}:
            return "import" if any(p.type == "import_directive" for p in ancestors(parent.parent)) else "literal"
        if parent.type in {"import_statement", "import_directive"}:
            return "import"
        if parent.type in {"call_expression", "yul_function_call"}:
            callee = parent.child_by_field_name("function")
            if callee and callee.start_byte <= node.start_byte < callee.end_byte:
                return "call"
            break
    return "other"


def wallet_binding(root, line, column, rule):
    """Require library imports and local-account bindings before inferring a signing primitive."""
    point = (line - 1, column)
    node = root.descendant_for_point_range(point, point)
    call = next((n for n in ancestors(node) if n.type == "call_expression"), None)
    if call is None:
        return False
    imports = {}
    for item in root.named_children:
        if item.type == "import_statement":
            package = text(item.child_by_field_name("source"))[1:-1]
            imports[package] = imports.get(package, set()) | {
                text(n) for n in walk(item) if n.type == "import_specifier"}
    fn = next((n for n in ancestors(call) if n.type in {"function_declaration", "arrow_function"}), root)
    if rule == "api.js.ethers-personal-sign-request":
        return "ethers" in imports or any(
            text(n.child_by_field_name("name")) == "{ ethers }" and
            text(n.child_by_field_name("value")) in {'require("ethers")', 'require("hardhat")'}
            for item in root.named_children if item.type == "lexical_declaration"
            for n in item.named_children if n.type == "variable_declarator")
    if rule == "api.wagmi.personal-sign-request":
        return "useSignMessage" in imports.get("wagmi", ()) and any(
            text(n.child_by_field_name("name")).replace(" ", "") == "{signMessageAsync}" and
            text(n.child_by_field_name("value")) == "useSignMessage()"
            for n in walk(root) if n.type == "variable_declarator")
    if "privateKeyToAccount" not in imports.get("viem/accounts", ()):
        return False
    bindings = {}
    for n in walk(fn):
        if n.type == "variable_declarator" and n.start_byte < call.start_byte:
            bindings[text(n.child_by_field_name("name"))] = n.child_by_field_name("value")
    account = bindings.get("account")
    if not account or text(account.child_by_field_name("function")) != "privateKeyToAccount":
        return False
    if rule == "api.js.viem-local-sign":
        return True
    receiver = text(call.child_by_field_name("function")).split(".")[0]
    factory = bindings.get(receiver)
    if not factory or "createWalletClient" not in imports.get("viem", ()) or text(factory.child_by_field_name("function")) != "createWalletClient":
        return False
    options = factory.child_by_field_name("arguments").named_children
    if len(options) != 1 or options[0].type != "object":
        return False
    opts = options[0]
    args = call.child_by_field_name("arguments").named_children
    return (any(c.type == "shorthand_property_identifier" and text(c) == "account" for c in opts.named_children)
            and len(args) == 1 and args[0].type == "object"
            and not any(c.type == "spread_element" or text(c.child_by_field_name("key")) == "account"
                        for c in args[0].named_children))
