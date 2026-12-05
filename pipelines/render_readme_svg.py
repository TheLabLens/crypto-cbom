"""Render the README dependency flow using only the exported JSON snapshots."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import unicodedata
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ("projects", "crypto_libs", "algorithms")
START, END = "<!-- AUTO_PREVIEW_START -->", "<!-- AUTO_PREVIEW_END -->"
THEMES = {
    "light": ("#172c43", "#465d72", "#f8fbff", "#c5d6e4", "#1868b2", "#087e78", "#8150a5"),
    "dark": ("#eef5fc", "#b7c8d8", "#172534", "#394d60", "#76baff", "#69d5c6", "#d1a5fa"),
}
# Keep differently classified observations distinct when collapsing repeated evidence.
DASHES = {"direct": "", "transitive": "6 4", "unresolved": "1 4",
          "submodule": "7 3 1 3", "implements": ""}


def select_flow(graph):
    neighbors = defaultdict(set)
    routes = set()
    for e in graph["edges"]:
        if e["type"] == "uses_lib":
            kind = e["dep_type"] or "unresolved"
        elif e["type"] == "implements_algo":
            kind = "implements"
        else:
            continue
        source, target = e["source"], e["target"]
        neighbors[source].add(target)
        neighbors[target].add(source)
        routes.add((source, target, kind))

    def ranked(layer, eligible, limit):
        return sorted((n for n in graph[layer] if eligible(n["id"])),
                      key=lambda n: (-len(neighbors[n["id"]]), n["id"]))[:limit]

    def bridges(node):
        kinds = {other.partition(":")[0] for other in neighbors[node]}
        return {"project", "algorithm"} <= kinds

    libs = ranked("crypto_libs", bridges, 12)
    adjacent = {other for lib in libs for other in neighbors[lib["id"]]}
    projects = ranked("projects", adjacent.__contains__, 12)
    algorithms = ranked("algorithms", adjacent.__contains__, 10)
    ends = {n["id"] for n in projects + algorithms}
    libs = [n for n in libs if neighbors[n["id"]] & ends]
    selected = ends | {n["id"] for n in libs}
    return (projects, libs, algorithms), sorted(r for r in routes if set(r[:2]) <= selected)


def element(parent, tag, **attrs):
    return ET.SubElement(parent, tag, {k.replace("_", "-"): str(v) for k, v in attrs.items()})


def label(parent, x, y, value, size, color, *, bold=False, width=None):
    node = element(parent, "text", x=x, y=y, fill=color, font_size=size,
                   font_weight="bold" if bold else "normal")
    node.text = value
    # Fit long package paths into their card while preserving every character.
    units = sum(1 if unicodedata.east_asian_width(c) in "WF" or c in "MW@" else
                0.82 if c.isupper() else 0.66 for c in value)
    if width and size * units > width:
        node.set("textLength", str(width))
        node.set("lengthAdjust", "spacingAndGlyphs")


def render(graph, columns, routes, theme):
    ink, muted, card, border, blue, teal, violet = THEMES[theme]
    svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", version="1.1",
                     width="1120", height="620", viewBox="0 0 1120 620")
    element(svg, "title").text = "Crypto-cbom · Top Dependencies"
    element(svg, "desc").text = "Highest-degree projects, cryptographic libraries and primitives, connected left to right."
    body = element(svg, "g", font_family="Verdana, Arial, sans-serif")
    label(body, 28, 39, "Crypto-cbom · Top Dependencies", 26, ink, bold=True)
    p, l, a = (len(graph[key]) for key in LAYERS)
    label(body, 29, 63, f"From {p:,} projects / {l:,} libraries / {a:,} primitives", 14, muted)
    xs = (28, 424, 820)
    width, height = 272, 36
    coords = {}
    for nodes, x, name, accent in zip(columns, xs, ("PROJECTS", "CRYPTO LIBRARIES", "PRIMITIVES"),
                                      (blue, teal, violet)):
        label(body, x, 93, f"{name}  /  {len(nodes):02}", 13, accent, bold=True)
        for i, node in enumerate(nodes):
            y = 105 + round(i * 440 / (len(nodes) - 1)) if len(nodes) > 1 else 325
            coords[node["id"]] = (x, y)

    for source, target, kind in routes:
        x, y = coords[source]
        tx, ty = coords[target]
        x += width
        y += height // 2
        ty += height // 2
        mid = (x + tx) // 2
        path = element(body, "path", d=f"M{x} {y} C{mid} {y} {mid} {ty} {tx} {ty}",
                       fill="none", stroke=teal if kind == "implements" else blue,
                       stroke_opacity="0.52", stroke_width="1.3", stroke_linecap="round")
        if DASHES[kind]:
            path.set("stroke-dasharray", DASHES[kind])

    for nodes, field, accent in zip(columns, ("category", "pkg_ecosystem", "family"), (blue, teal, violet)):
        for node in nodes:
            x, y = coords[node["id"]]
            group = element(body, "g")
            element(group, "title").text = node["id"]
            element(group, "rect", x=x, y=y, width=width, height=height, rx=7, fill=card, stroke=border)
            element(group, "rect", x=x+8, y=y+8, width=3, height=20, rx=1.5, fill=accent)
            label(group, x+19, y+16, node["name"], 14, ink, bold=True, width=width-30)
            label(group, x+19, y+30, node[field] or "Unspecified", 11, muted, width=width-30)

    x = 28
    for kind, name in (("direct", "Direct"), ("transitive", "Transitive"), ("unresolved", "Unresolved"),
                       ("submodule", "Submodule"), ("implements", "Implements")):
        line = element(body, "line", x1=x, x2=x+33, y1=603, y2=603,
                       stroke=teal if kind == "implements" else blue, stroke_width=2)
        if DASHES[kind]:
            line.set("stroke-dasharray", DASHES[kind])
        label(body, x+42, 607, name, 12, muted)
        x += 165
    ET.indent(svg)
    return ET.tostring(svg, encoding="utf-8", xml_declaration=True) + b"\n"


def summary(graph, lenses):
    projects, libs, algos = (len(graph[k]) for k in LAYERS)
    repos = sum(len(n["repositories"]) for n in graph["projects"])
    edges = len(graph["edges"])
    counts = Counter(e["type"] for e in graph["edges"])
    lines = [
        "## 依赖流向预览", "", "<picture>",
        '  <source media="(prefers-color-scheme: dark)" srcset="assets/preview-flow-dark.svg">',
        '  <source media="(prefers-color-scheme: light)" srcset="assets/preview-flow-light.svg">',
        '  <img alt="Crypto-cbom Dependency Flow Preview" src="assets/preview-flow-light.svg" width="100%">',
        "</picture>", "",
        "按不同相邻节点数选取核心节点。同一对节点的同类证据在图中合并为一条线，表中按原始证据记录计数。", "",
        "### 当前数据规模", "", "| 指标 | 数量 | 计数口径 |", "| --- | ---: | --- |",
        f"| 项目 | {projects:,} | 正式收录的项目 |", f"| 仓库 | {repos:,} | 各项目登记的仓库 |",
        f"| 加密库 | {libs:,} | 独立 PURL |", f"| 密码学原语 | {algos:,} | 算法字典条目 |",
        f"| 前端图谱节点 | {projects + libs + algos:,} | 项目、加密库和原语 |",
        f"| 前端图谱总边数 | {edges:,} | {counts['uses_lib']:,} 条依赖观测、"
        f"{counts['implements_algo']:,} 条实现映射、{counts['claims_algo']:,} 条官方声明 |",
        f"| 四层图谱总边数 | {edges + repos:,} | 含项目到仓库的归属边 |",
        f"| SQL 透镜 | {len(lenses)} | 下列计数按节点 ID 去重，依次为项目数 / 原语数 |",
    ]
    for lens in lenses:
        name = lens["title"].replace("|", r"\|")
        seeds = {s["id"] for s in lens["seeds"]}
        def hits(nodes):
            counts = Counter(n.partition(":")[0] for n in set(nodes))
            return f"{counts['project']} / {counts['algorithm']}"
        lines.append(f"| {name} | {hits(seeds)} | SQL 直接命中，沿图展开后为 {hits(lens['nodes'])} |")
    return "\n".join(lines)


def readme_bytes(path, block):
    original = path.read_bytes().decode("utf-8")
    newline = "\r\n" if "\r\n" in original else "\n"
    block = (START + "\n" + block + "\n" + END).replace("\n", newline)
    if START in original or END in original:
        if original.count(START) != 1 or original.count(END) != 1 or original.index(START) > original.index(END):
            raise ValueError("README.md contains incomplete or duplicated preview markers")
        return (original.split(START)[0] + block + original.split(END)[1]).encode()
    heading = re.search(r"^## ", original, re.MULTILINE)
    pos = heading.start() if heading else len(original)
    prefix = original[:pos]
    gap = "" if prefix.endswith(newline * 2) else newline if prefix.endswith(newline) else newline * 2
    return (prefix + gap + block + newline * 2 + original[pos:]).encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--update-readme", action="store_true")
    args = parser.parse_args()
    try:
        graph, lenses = (json.loads((ROOT / "web/public/data" / name).read_bytes())
                         for name in ("graph.json", "lenses.json"))
    except FileNotFoundError as exc:
        parser.exit(1, f"Missing {exc.filename}. Run pipelines/export_graph.py first.\n")
    columns, routes = select_flow(graph)
    outputs = {ROOT / "assets" / f"preview-flow-{theme}.svg": render(graph, columns, routes, theme)
               for theme in THEMES}
    if args.update_readme:
        path = ROOT / "README.md"
        outputs[path] = readme_bytes(path, summary(graph, lenses))
    for path, content in outputs.items():
        path.parent.mkdir(exist_ok=True)
        if not path.exists() or path.read_bytes() != content:
            path.write_bytes(content)
    print(f"Preview: {' / '.join(str(len(col)) for col in columns)} nodes by layer, {len(routes)} connections")


if __name__ == "__main__":
    main()
