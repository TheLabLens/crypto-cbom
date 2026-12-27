"""Bounded discovery, public HTTP retrieval and content-addressed evidence snapshots."""
import ast
import gzip
import hashlib
import ipaddress
import json
import os
import re
import socket
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import PurePosixPath
from urllib.parse import quote, urldefrag, urljoin, urlsplit

import requests

KEY = re.compile(r'cryptograph|crypto|specification|architecture|consensus|proof|\bzk(?:p|proof|snark|stark|rollup|[-/])|signature|security|hash|curve|cipher|encryption|validator.key|precompile|merkle|key.derivation|preimage|signing|attestation|commitment|elliptic|密钥|密码|签名', re.I)
REPO_KEY = re.compile(r'crypto|spec|architecture|consensus|proof|zk|signatur|signing|security|whitepaper|hash|merkle|precompil|commitment|key.derivation', re.I)
LINK = re.compile(r'\[([^\]\n]+)\]\(([^)\s]+)\)')


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        out.write(data)
    os.replace(out.name, path)


def public(url):
    p = urlsplit(url)
    if p.scheme not in ('http', 'https') or not p.hostname or p.username or p.password:
        raise ValueError('unsupported URL')
    for info in socket.getaddrinfo(p.hostname, p.port or 443, type=socket.SOCK_STREAM):
        address = ipaddress.ip_address(info[4][0])
        # Some desktop proxies resolve public hostnames to the benchmarking ranges (RFC 2544 IPv4, RFC 5180 IPv6).
        if (any(address in ipaddress.ip_network(n) for n in ('198.18.0.0/15', '2001:2::/48')) and '.' in p.hostname
                and re.search('[a-z]', p.hostname, re.I) and not p.hostname.endswith('.local')):
            continue
        if not address.is_global:
            raise ValueError('nonpublic address')


class Fetcher:
    max_bytes = 8_000_000

    def __init__(self, cache, refresh, timeout, gate):
        self.gate = gate
        self.cache, self.refresh, self.timeout = cache, refresh, timeout
        self.events = []
        self.failed = {}

    def get(self, url, purpose):
        # One caller per distinct URL per discovery phase. Each cache entry is atomic.
        cache = self.cache / 'http' / (digest(url) + '.json.gz')
        if url in self.failed:
            return None
        try:
            if cache.exists() and not self.refresh:
                record = json.loads(gzip.decompress(cache.read_bytes()))
                status = 'cached'
            else:
                with self.gate:
                    record = self.download(url)
                    if purpose == 'repo_revision':
                        match = re.search(r'"currentOid":"([a-f0-9]{40})"', record['body'])
                        record['body'] = match[1] if match else ''
                    if purpose == 'repo_web_index':
                        record['body'] = json.dumps(github_directory(record['body']))
                atomic(cache, gzip.compress(json.dumps(record, ensure_ascii=False).encode()))
                status = 'fetched'
            self.events.append(dict(url=url, final_url=record['url'], purpose=purpose, status=status))
            return record
        except (OSError, ValueError, requests.RequestException) as exc:
            self.failed[url] = str(exc)
            self.events.append(dict(url=url, purpose=purpose, status='failed', error=str(exc)))
            return None

    def download(self, url):
        for attempt in range(3):
            current = url
            try:
                for _ in range(6):
                    public(current)
                    with requests.get(current, stream=True, timeout=self.timeout, allow_redirects=False,
                                      headers={'User-Agent': 'Crypto-CBOM-public-docs/1.0',
                                               'Accept': 'application/json' if '/tree-list/' in current else '*/*'}) as r:
                        if r.is_redirect:
                            current = urljoin(current, r.headers['Location'])
                            continue
                        r.raise_for_status()
                        buf = bytearray()
                        for chunk in r.iter_content(65536):
                            buf.extend(chunk)
                            if len(buf) > self.max_bytes:
                                raise ValueError(f'response exceeds {self.max_bytes // 1_000_000} MB')
                        if buf.startswith(b'%PDF-'):
                            try:
                                extracted = subprocess.run(['pdftotext', '-nopgbrk', '-', '-'], input=buf,
                                                           capture_output=True, timeout=15, check=True)
                            except (OSError, subprocess.SubprocessError) as exc:
                                raise ValueError('PDF text extraction failed') from exc
                            buf = extracted.stdout
                        return dict(url=current, body=buf.decode('utf-8-sig', errors='replace'),
                                    mime=r.headers.get('Content-Type', ''))
                raise ValueError('too many redirects')
            except requests.RequestException as exc:
                if attempt == 2 or (exc.response is not None and exc.response.status_code not in
                                     (408, 429, 500, 502, 503, 504)):
                    raise
                delay = 0.5 * 2 ** attempt
                if exc.response is not None:
                    after = exc.response.headers.get('Retry-After', '')
                    if after.isdigit():
                        if int(after) > 15:
                            raise
                        delay = max(delay, int(after))
                time.sleep(delay)


class Page(HTMLParser):
    block = set('p div section article main li br h1 h2 h3 h4 h5 h6 td tr dt dd pre blockquote'.split())
    omit = set('script style nav header footer aside svg noscript form template pre'.split())

    def __init__(self, body, discovery=False):
        super().__init__()
        if discovery:
            self.omit = self.omit - {'nav', 'header', 'footer', 'aside'}
        self.parts, self.links, self.hidden = [], [], []
        self.anchor = None
        self.feed(body)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag in self.omit:
            self.hidden.append(tag)
        if self.hidden:
            return
        if tag in self.block:
            self.parts.append('\n')
        if tag == 'a':
            self.anchor = (dict(attrs).get('href', ''), [])

    def handle_endtag(self, tag):
        if self.hidden:
            if self.hidden[-1] == tag:
                self.hidden.pop()
            return
        if tag == 'a' and self.anchor:
            href, label = self.anchor
            self.links.append((''.join(label), href))
            self.anchor = None
        if tag in self.block:
            self.parts.append('\n')

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(re.sub(r'\s+', ' ', data))
            if self.anchor:
                self.anchor[1].append(data)

    def text(self):
        return '\n\n'.join(s.strip() for s in ''.join(self.parts).splitlines() if s.strip())


def github_directory(html):
    """Keep only published directory entries and the resolved revision."""
    for script in re.findall(r'<script[^>]*type="application/json"[^>]*>(.*?)</script>', html, re.S):
        try:
            payload = json.loads(script).get('payload', {})
            route = payload.get('codeViewTreeRoute', {})
            if 'tree' in route:
                return {'ref': route['refInfo']['currentOid'], 'items': route['tree']['items']}
        except (ValueError, AttributeError, KeyError):
            continue
    return {}


def fallback_docs(path, ref, fetch):
    paths = ['README.md', 'SECURITY.md']
    queue = ['docs', 'specs', 'specifications']
    for _ in range(6):
        if not queue:
            break
        folder = queue.pop(0)
        doc = fetch.get(f'https://github.com/{path}/tree/{ref}/{quote(folder)}', 'repo_web_index')
        if not doc:
            continue
        page = json.loads(doc['body'])
        ref = page.get('ref', ref)
        for item in page.get('items', []):
            name = item['path']
            if item['contentType'] == 'directory':
                if REPO_KEY.search(name) or PurePosixPath(name).name in ('src', 'en', 'content', 'specs', 'protocol'):
                    queue.append(name)
            elif name.lower().endswith(('.md', '.mdx', '.rst', '.adoc', '.pdf')) and REPO_KEY.search(name):
                paths.append(name)
    return ref, paths


def repo_urls(repo, fetch, budget):
    url = urlsplit(repo['repo_url'])
    path = url.path.strip('/').removesuffix('.git')
    if url.hostname != 'github.com' or not re.fullmatch(r'[\w.-]+/[\w.-]+', path):
        return []
    ref = quote(repo.get('last_commit_sha') or repo.get('default_branch') or 'HEAD', safe='')
    tree = fetch.get(f'https://api.github.com/repos/{path}/git/trees/{ref}?recursive=1', 'repo_index')
    wanted = ['README.md', 'SECURITY.md']
    if not tree:
        revision = fetch.get(f'https://github.com/{path}/tree/{ref}', 'repo_revision')
        if revision and re.fullmatch('[a-f0-9]{40}', revision['body']):
            ref = revision['body']
            listing = fetch.get(f'https://github.com/{path}/tree-list/{ref}', 'repo_path_index')
            if listing:
                try:
                    paths = json.loads(listing['body'])['paths']
                    tree = {'body': json.dumps({'sha': ref, 'tree': [
                        {'type': 'blob', 'path': p} for p in paths]})}
                except (ValueError, KeyError, TypeError):
                    pass
    if tree:
        try:
            data = json.loads(tree['body'])
            if not isinstance(data.get('tree'), list) or 'sha' not in data:
                raise ValueError('invalid Git tree')
        except (AttributeError, ValueError):
            data = {'sha': ref, 'tree': [dict(type='blob', path=p) for p in wanted]}
        ref = data['sha']
        paths = [i['path'] for i in data['tree'] if i['type'] == 'blob']
        wanted = sorted((p for p in paths if p.lower() in ('readme.md', 'security.md', '.github/security.md')),
                        key=lambda p: (p.lower() != 'readme.md', len(p)))
        candidates = [p for p in paths if p.lower().endswith(('.md', '.mdx', '.rst', '.adoc', '.pdf')) and
                      REPO_KEY.search(p) and not re.search(r'(^|/)(vendor|node_modules|testdata|i18n)/', p)]
        wanted += sorted(candidates, key=lambda p: (
            not bool(re.search(r'cryptograph|ecdsa|signature|signing|whitepaper|precompile|hash', p, re.I)),
            p.count('/'), len(p), p))
        # Public API documentation comments accompany exported crypto operations.
        api_docs = [p for p in paths if re.search(r'(?:^|/)(?:crypto|signature|hashing|signing|keccak|secp256k1|eddsa|merkle|eip712|BTCUtils|Hashing|ECDSA|BLS|Bip39|keys|wallet)\.(?:go|rs|sol|ts|py)$',p,re.I)
                    and not re.search(r'(?:^|/)(?:tests?|examples?|vendor|node_modules|mocks?)/',p,re.I)]
        wanted = wanted[:2] + sorted(api_docs, key=lambda p: (p.count('/'), len(p)))[:4] + wanted[2:]
    if not tree:
        ref, wanted = fallback_docs(path, ref, fetch)
    return [f'https://raw.githubusercontent.com/{path}/{ref}/{quote(p)}' for p in wanted[:budget]]


def linked_docs(record):
    """Follow at most one explicitly linked first-party documentation entry."""
    if not record or not is_html(record):
        return None
    base = urlsplit(record['url']).hostname.removeprefix('www.')
    for label, href in Page(record['body'], discovery=True).links:
        if not re.fullmatch(r'\s*(?:developer\s+docs|documentation|docs|开发文档)\s*', label, re.I):
            continue
        target = urldefrag(urljoin(record['url'], href))[0]
        host = urlsplit(target).hostname or ''
        if (host == base or host.endswith('.' + base)) and target.rstrip('/') != record['url'].rstrip('/'):
            return target
    return None


def site_urls(base, fetch, budget, algo_keyword):
    root = urljoin(base, '/')
    found = {}
    def collect(links, origin):
        for label, href in links:
            url = urldefrag(urljoin(origin, href))[0]
            p = urlsplit(url)
            if p.hostname != urlsplit(origin).hostname or p.scheme not in ('http', 'https'):
                continue
            if p.query or re.search(r'\.(?:xml|txt|png|jpg|zip|js|css)$', p.path, re.I):
                continue
            term = p.path + ' ' + label
            hits = KEY.findall(term)
            aligned = algo_keyword(term)
            if hits or aligned:
                # Favor specific reference pages and the default/English documentation.
                lang = bool(re.match(r'^/(?!en(?:/|$))[a-z]{2}(?:-[A-Za-z]+)?/', p.path))
                editorial = bool(re.search(r'/(?:blog|news|press|events|jobs|glossary)/', p.path, re.I))
                found[url] = (lang, editorial, -int(bool(aligned)), -len(set(h.lower() for h in hits)),
                              len(p.path), url)

    for origin in dict.fromkeys((base.rstrip('/') + '/', root)):
        url = urljoin(origin, 'llms.txt')
        doc = fetch.get(url, 'llms_index')
        if doc and not is_html(doc):
            collect(LINK.findall(doc['body']), doc['url'])
        if found:
            break
    if len(found) < budget:
        queue = [urljoin(root, 'sitemap.xml')]
        for _ in range(4):
            if not queue:
                break
            url = queue.pop(0)
            doc = fetch.get(url, 'sitemap')
            if not doc:
                continue
            try:
                xml = ET.fromstring(doc['body'])
            except ET.ParseError:
                continue
            locs = [e.text.strip() for e in xml.findall('.//{*}loc') if e.text]
            if xml.tag.rsplit('}', 1)[-1] == 'sitemapindex':
                queue.extend(sorted((u for u in locs if urlsplit(u).hostname == urlsplit(doc['url']).hostname
                                     and u != url), key=lambda u: ('/en' not in u, len(u))))
            else:
                collect((('', u) for u in locs), doc['url'])
    if not found:
        doc = fetch.get(base, 'landing_index')
        if doc:
            page = Page(doc['body'], discovery=True)
            collect(page.links, doc['url'])
            title = re.search(r'<title[^>]*>(.*?)</title>', doc['body'], re.I | re.S)
            collect([(title[1] if title else '', doc['url'])], doc['url'])
    return sorted(found, key=found.get)[:budget]


def is_html(doc):
    return 'html' in doc['mime'].lower() or doc['body'].lstrip().lower().startswith(('<!doctype html', '<html'))

def document_text(doc):
    if is_html(doc):
        return Page(doc['body']).text()
    if urlsplit(doc['url']).path.endswith('.cs'):
        return '\n\n'.join(re.findall(r'Description\s*=\s*"([^"]+)"', doc['body']))
    if urlsplit(doc['url']).path.endswith('.py'):
        try:
            tree = ast.parse(doc['body'])
        except SyntaxError:
            return ''
        return '\n\n'.join(ast.get_docstring(n, clean=False) or '' for n in ast.walk(tree)
                            if isinstance(n, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)))
    if re.search(r'\.(go|rs|sol|ts|py)$', urlsplit(doc['url']).path):
        # Only prose in API comments is eligible; code tokens cannot make claims.
        paragraphs = []
        for line in doc['body'].splitlines():
            match = re.match(r'^\s*(?://[/!]?|/\*\*|\*|#)\s*(?:@(?:notice|dev)\s+)?(.*)', line)
            if match:
                if re.match(r'^\s*(?://[/!]?|\*)\s*@', line):
                    paragraphs.append('')
                paragraphs.append(match[1].removesuffix('*/').strip())
            elif paragraphs and paragraphs[-1]:
                paragraphs.append('')
        return '\n'.join(paragraphs)
    return doc['body']
