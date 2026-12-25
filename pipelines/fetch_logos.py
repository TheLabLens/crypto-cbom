"""Run python pipelines/fetch_logos.py after exporting web data (pip install requests Pillow).

Existing assets are never overwritten. To override a generated WebP, add a PNG
with the same project ID and rerun to refresh the bundled index.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from PIL import Image, ImageStat
import requests

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "web/public"
LOGOS = PUBLIC / "logos"
INDEX = ROOT / "web/src/lib/logos.ts"
ACCOUNT_CACHE = ROOT / ".cache/logo-accounts.json"
EXTENSIONS = ("png", "svg", "jpg", "jpeg", "avif", "webp")
# Last resorts for retired repository owners without a usable site favicon.
# zkMove's current organization is linked on www.zkmove.net. The other two
# projects have archived icons on DefiLlama. loopring.org now hosts unrelated content.
ARCHIVED_SOURCES = {
    "zkmove": "https://github.com/zkmove.png?size=128",
    "loopring-c75da9fc14": "https://icons.llama.fi/loopring.png",
    "sherpa-cash": "https://icons.llama.fi/sherpa-cash.png",
}
Image.MAX_IMAGE_PIXELS = 4096 ** 2


def source(data):
    project = data["project"]
    owner = project.get("github_org")
    for repo in data.get("repos", []):
        if owner:
            break
        url = urlsplit(repo["url"])
        if url.hostname == "github.com":
            owner = url.path.strip("/").split("/")[0]
    if owner and not re.fullmatch(r"[A-Za-z0-9-]+", owner):
        raise ValueError(f"Invalid GitHub owner: {owner}")
    return owner or "", urlsplit(project.get("website_url") or "").hostname


def get(url):
    try:
        response = requests.get(url, timeout=12)
        response.raise_for_status()
        return response.content
    except requests.RequestException:
        return b""


def account_type(owner):
    # Public profile markup avoids requiring a token for the 247-account audit.
    profile = get(f"https://github.com/{owner}")
    match = re.search(rb'itemtype="https?://schema.org/(Organization|Person)"', profile)
    if match:
        return "Organization" if match[1] == b"Organization" else "User"
    try:
        return json.loads(get(f"https://api.github.com/users/{owner}")).get("type")
    except ValueError:
        return None


def thumbnail(url):
    try:
        with Image.open(BytesIO(get(url))) as original:
            image = original.convert("RGBA")
    except (OSError, ValueError, Image.DecompressionBombError):
        return None
    if min(image.size) < 16 or not image.getbbox():
        return None
    for size in (128, 96, 80):
        image.thumbnail((size, size), Image.Resampling.LANCZOS)
        out = BytesIO()
        image.save(out, "WEBP", quality=90, method=6)
        if out.tell() <= 15_000:
            return out.getvalue()
    return None


def fetch(group):
    owner, projects = group
    avatar = None
    if owner:
        avatar = thumbnail(f"https://github.com/{owner}.png?size=128")
        if not avatar:
            avatar = thumbnail(f"https://github.com/{owner}.png")
    for pid, host in projects:
        image = avatar
        if not image and host and host not in {"loopring.org", "www.loopring.org"}:
            image = thumbnail(f"https://www.google.com/s2/favicons?domain={host}&sz=128")
            if image:
                print(f"favicon: {pid} ({host})")
        if not image and pid in ARCHIVED_SOURCES:
            image = thumbnail(ARCHIVED_SOURCES[pid])
            if image:
                print(f"alternate: {pid} ({ARCHIVED_SOURCES[pid]})")
        if image:
            with (LOGOS / f"{pid}.webp").open("xb") as file:
                file.write(image)
        else:
            print(f"missing: {pid} ({owner})")


def existing(pid):
    return next((f"logos/{pid}.{ext}" for ext in EXTENSIONS if (LOGOS / f"{pid}.{ext}").is_file()), None)


def contrast_backing(path):
    """Use the visible pixels of transparent marks to choose their inner backdrop."""
    if path.endswith(".svg"):
        return None
    try:
        with Image.open(PUBLIC / path) as image:
            alpha = image.convert("RGBA").getchannel("A")
            if ImageStat.Stat(alpha).mean[0] > 230:
                return None
            visible = alpha.point(lambda a: 255 if a > 128 else 0)
            if visible.getbbox():
                brightness = ImageStat.Stat(image.convert("L"), visible).mean[0]
                if brightness > 165:
                    return "dark"
                if brightness < 110:
                    return "light"
    except (ValueError, OSError, Image.DecompressionBombError):
        print(f"无法检查手动资源: {path}")
    return None


def main():
    projects = {}
    for path in sorted((PUBLIC / "data/project").glob("*.json")):
        data = json.loads(path.read_text())
        pid = data["project"]["project_id"]
        if pid != path.stem or not re.fullmatch(r"[\w.-]+", pid):
            raise ValueError(path)
        projects[pid] = source(data)
    if not projects:
        raise SystemExit("No project data in web/public/data/project")
    LOGOS.mkdir(exist_ok=True)
    pending, owners = defaultdict(list), defaultdict(list)
    for pid, (owner, host) in projects.items():
        if not existing(pid):
            pending[owner].append((pid, host))
        if owner:
            owners[owner.lower()].append(pid)
    accounts = json.loads(ACCOUNT_CACHE.read_text()) if ACCOUNT_CACHE.exists() else {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(fetch, pending.items()))
        unknown = sorted(owners.keys() - accounts.keys())
        for owner, kind in zip(unknown, pool.map(account_type, unknown)):
            if kind:
                accounts[owner] = kind
    ACCOUNT_CACHE.parent.mkdir(exist_ok=True)
    ACCOUNT_CACHE.write_text(json.dumps(accounts, sort_keys=True))
    index = {pid: path for pid in projects if (path := existing(pid))}
    backing = {pid: color for pid, path in index.items() if (color := contrast_backing(path))}
    INDEX.write_text("// Generated by pipelines/fetch_logos.py\n"
                     "export const logos: Readonly<Record<string, string>> = "
                     + json.dumps(index, indent=2, sort_keys=True)
                     + "\nexport const backing: Readonly<Partial<Record<string, 'light' | 'dark'>>> = "
                     + json.dumps(backing, indent=2, sort_keys=True) + "\n")
    total = sum(f.stat().st_size for f in LOGOS.iterdir() if f.is_file())
    print(f"{len(index)}/{len(projects)} logos, {total:,} bytes")
    print("缺失列表", sorted(projects.keys() - index.keys()))
    print("非组织/个人账号 owner 列表", {o: ids for o, ids in owners.items()
                                      if accounts.get(o) not in (None, "Organization")})
    print("账号类型待核实", sorted(owners.keys() - accounts.keys()))
    print("共享 owner", {o: ids for o, ids in owners.items() if len(ids) > 1})
    if total > 3_000_000:
        raise SystemExit("Logo directory exceeds 3 MB")


if __name__ == "__main__":
    main()
