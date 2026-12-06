"""Stage evidence-backed candidates. Run python pipelines/crawl_claims.py --help."""
import argparse
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import quote as url_quote, urlsplit
import re

import yaml

if __package__:
    from .claim_extraction import Catalog, ChatExtractor, RuleExtractor, context, mentioned_terms, passages
    from .claim_sources import Fetcher, document_text, atomic, digest, is_html, linked_docs, repo_urls, site_urls
else:
    from claim_extraction import Catalog, ChatExtractor, RuleExtractor, context, mentioned_terms, passages
    from claim_sources import Fetcher, document_text, atomic, digest, is_html, linked_docs, repo_urls, site_urls

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/staging/claims'


def projects(candidate_path):
    records = {}
    canonical = []
    for path in sorted((ROOT / 'data/projects').glob('*.yaml')):
        row = yaml.safe_load(path.read_text())
        pid = row['project_id']
        canonical.append(pid)
        records[pid] = row
    if candidate_path:
        for line in candidate_path.read_text().splitlines():
            if not line.strip():
                continue
            row = json.loads(line)
            pid = row.get('project_id') or row.get('slug')
            if not pid:
                continue
            # Curated project fields win. Allow candidates to supply missing sources.
            if pid in records:
                for field in ('docs_url', 'website_url', 'repositories'):
                    if not records[pid].get(field) and row.get(field):
                        records[pid][field] = row[field]
            else:
                records[pid] = row
    return records, canonical


def claims_filename(pid):
    if not re.fullmatch(r'[a-z0-9][a-z0-9._/-]*', pid):
        raise ValueError(f'invalid project identifier {pid!r}')
    return url_quote(pid, safe='') + '_claims.yaml'


def write_json(name, value):
    atomic(OUT / name, (json.dumps(value, indent=2, ensure_ascii=False) + '\n').encode())


def crawl(row, args, catalog, extractor):
    pid = row.get('project_id') or row['slug']
    filename = claims_filename(pid)
    fetch = Fetcher(OUT / 'raw_cache', args.refresh, args.timeout, args.gate)
    existing = row.get('claims') or []
    urls = [c['evidence_url'] for c in existing if c.get('source_type') == 'official_docs'][:args.pages]
    urls += args.seeds.get(pid, [])[:args.pages]
    repos = row.get('repositories') or row.get('core_repos') or row.get('repo_urls') or []
    if isinstance(repos, str):
        repos = [repos]
    repos = [r if isinstance(r, dict) else {'repo_url': r} for r in repos]
    repos = [r for r in repos if r.get('core', True)]
    def rank(repo):
        owner, _, name = repo.get('repo_url', '').lower().rstrip('/').removesuffix('.git').rpartition('/')
        org = owner.rsplit('/', 1)[-1]
        return (repo.get('role', 'other') == 'other', name in ('.github', 'website'),
                name != pid, name not in (pid + 'core', pid + '-core', pid + '-node'),
                pid not in org, -int(repo.get('stars') or 0), name)
    supplemental = [{'repo_url': 'https://github.com/' + path} for path in args.repo_seeds.get(pid, [])]
    ordered = {r['repo_url']: r for r in [*supplemental, *sorted(repos, key=rank)] if r.get('repo_url')}
    for repo in list(ordered.values())[:args.repos]:
        if repo.get('repo_url'):
            urls += repo_urls(repo, fetch, args.pages)
    website = row.get('website_url')
    docs = row.get('docs_url')
    if website:
        urls.append(website)
        if not docs:
            docs = linked_docs(fetch.get(website, 'landing_index'))
    for base in dict.fromkeys(filter(None, (docs, website))):
        urls += site_urls(base, fetch, args.pages, lambda s: catalog.hits(s, locating=True))
    # Shared publishing domains host unrelated products under the same hostname.
    # Apply the project boundary to discovered links as well as seed redirects.
    def in_scope(url):
        parts = urlsplit(url)
        host, path = parts.hostname or '', parts.path.lower()
        if pid == 'ccip' and host in ('chain.link', 'docs.chain.link'):
            return path.startswith('/ccip/')
        if pid == 'x-layer' and (host == 'okx.com' or host.endswith('.okx.com')):
            return 'xlayer' in path or 'x-layer' in path
        return True
    claims, terms, snapshots, seen = [], {}, {}, set()
    uses = {}
    with ThreadPoolExecutor(args.workers) as pool:
        for doc in pool.map(lambda u: fetch.get(u, 'document'), dict.fromkeys(u for u in urls if in_scope(u))):
            if not doc:
                continue
            url = doc['url']
            if not in_scope(url):
                continue
            text = document_text(doc)
            if not text.strip():
                continue
            snapshot = Path('raw_cache/text') / (digest(text) + '.txt')
            atomic(OUT / snapshot, text.encode())
            snapshots[url] = str(snapshot)
            for quote in passages(text):
                # An algorithm in a link destination alone provides no evidence.
                visible = re.sub(r'\]\([^)]+\)', ']', quote)
                for name in mentioned_terms(visible):
                    term = name.lower()
                    if not catalog.hits(term, locating=True):
                        terms.setdefault(term, dict(evidence_url=url, verbatim_quote=quote))
                hits = catalog.hits(visible)
                if not hits:
                    continue
                selected = extractor.select(quote, hits, project_id=pid, evidence_url=url)
                for algo in sorted(selected & hits):
                    key = (algo, ' '.join(quote.casefold().split()))
                    if key in seen:
                        continue
                    seen.add(key)
                    usage = context(quote)
                    evidence = dict(evidence_url=url, verbatim_quote=quote)
                    if (algo, usage) in uses:
                        uses[algo, usage].setdefault('supporting_evidence', []).append(evidence)
                        continue
                    claim = dict(claim_id=f'{pid}-{digest(algo + "/" + usage)[:16]}', project_id=pid,
                                 algo_id=algo, usage_context=usage, source_type=('audit_report' if 'audit' in url.lower() and url.endswith('.pdf')
                                             else 'whitepaper' if '/whitepapers/' in url else 'official_docs'),
                                 confidence='medium', **evidence)
                    uses[algo, usage] = claim
                    claims.append(claim)
    # Re-open persisted snapshots and verify URL association and literal containment.
    for claim in claims:
        for evidence in [claim, *claim.get('supporting_evidence', [])]:
            source = (OUT / snapshots[evidence['evidence_url']]).read_text()
            if evidence['verbatim_quote'] not in source:
                raise ValueError(f'quote verification failed for {pid}')
    new = {c['algo_id'] for c in claims} - {c['algo_id'] for c in existing}
    data = dict(project_id=pid, claims=claims, new_algo_ids=sorted(new),
                unaligned_terms=terms, evidence_snapshots=snapshots)
    serialized = yaml.safe_dump(data, allow_unicode=True, sort_keys=False, width=110).encode()
    destination = OUT / 'preview' if args.run_name == 'preview' else OUT
    atomic(destination / filename, serialized)
    if args.run_name == 'trial':
        atomic(OUT / 'trial' / filename, serialized)
    pages = [e for e in fetch.events if e['purpose'] == 'document']
    return (dict(project_id=pid, claims=len(claims), verified_quotes=len(claims),
                 documents_attempted=len(pages), documents_ok=len(snapshots),
                 new_algo_ids=sorted(new), unaligned_terms=sorted(terms),
                 distinct_usages=len({(c['algo_id'], c['usage_context']) for c in claims}),
                 successful_fetches=sum(e['status'] != 'failed' for e in pages)),
            [dict(project_id=pid, **e) for e in fetch.events])


def positive(raw):
    value = int(raw)
    if value <= 0:
        raise argparse.ArgumentTypeError('must be positive')
    return value


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--projects', nargs='+', help='explicit project IDs, including candidates')
    p.add_argument('--seeds', type=Path, default=OUT / 'source_pages.json',
                   help='optional project-to-official-document URL mapping')
    p.add_argument('--candidates', type=Path, help='additional ecosystem project JSONL')
    p.add_argument('--limit', type=positive, default=50, help='projects in input YAML filename order')
    p.add_argument('--pages', type=positive, default=20, help='document budget per site or repository')
    p.add_argument('--repos', type=positive, default=3)
    p.add_argument('--workers', type=positive, default=4)
    p.add_argument('--jobs', type=positive, default=4, help='parallel projects sharing the HTTP worker limit')
    p.add_argument('--run-name', choices=['trial', 'canonical', 'preview'], default='preview')
    p.add_argument('--timeout', type=positive, default=10)
    p.add_argument('--refresh', action='store_true', help='bypass successful HTTP cache')
    p.add_argument('--llm-endpoint', help='full chat completions URL, optionally set CLAIMS_LLM_API_KEY')
    p.add_argument('--model')
    args = p.parse_args()
    if bool(args.llm_endpoint) != bool(args.model):
        p.error('--llm-endpoint and --model must be specified together')
    default = ROOT / 'data/staging/ecosystems/merged_candidates.jsonl'
    records = {}
    canonical = []
    if args.run_name == 'preview':
        preview_dir = ROOT / 'data/staging/ecosystems/preview'
        default_ids = []
        for path in sorted(preview_dir.glob('*.yaml')):
            row = yaml.safe_load(path.read_text())
            pid = row['project_id']
            default_ids.append(pid)
            records[pid] = row
        if not default_ids:
            p.error('no ecosystem project previews found')
    else:
        records, canonical = projects(args.candidates or (default if default.exists() else None))
        default_ids = canonical
    selected = list(dict.fromkeys(args.projects or default_ids[:args.limit]))
    unknown = set(selected) - records.keys()
    if unknown:
        p.error(f'unknown projects: {sorted(unknown)}')
    catalog = Catalog(yaml.safe_load((ROOT / 'data/algorithms.yaml').read_text()))
    extractor = ChatExtractor(args.llm_endpoint, args.model) if args.model else RuleExtractor()
    rows, events = [], []
    args.seeds = json.loads(args.seeds.read_text()) if args.seeds.exists() else {}
    repo_file = OUT / 'source_repositories.json'
    args.repo_seeds = json.loads(repo_file.read_text()) if repo_file.exists() else {}
    args.gate = BoundedSemaphore(args.workers)
    def run(pid):
        result, requests_log = crawl(records[pid], args, catalog, extractor)
        print(f"{pid}: {result['documents_ok']}/{result['documents_attempted']} documents, "
              f"{result['verified_quotes']} verified quotes", flush=True)
        return result, requests_log
    with ThreadPoolExecutor(args.jobs) as jobs:
        results = list(jobs.map(run, selected))
    for result, requests_log in results:
        rows.append(result)
        events.extend(requests_log)
    target_ids = default_ids[:50]
    covered = [r['project_id'] for r in rows if r['project_id'] in target_ids and r['verified_quotes'] >= 2]
    attempted = sum(r['documents_attempted'] for r in rows)
    successful = sum(r['successful_fetches'] for r in rows)
    summary = {
        'completed_utc': datetime.now(timezone.utc).isoformat(),
        'input_group': args.run_name,
        'options': dict(pages=args.pages, repos=args.repos, workers=args.workers,
                        jobs=args.jobs, timeout_seconds=args.timeout, refresh=args.refresh),
        'document_fetches': dict(attempted=attempted, successful=successful,
                                 success_rate=successful / attempted if attempted else None),
        'projects_with_two_claims': sum(r['claims'] >= 2 for r in rows),
        'project_order': 'filename ascending',
        'catalog_ids': sorted(catalog.entries),
        'mode': 'llm' if args.model else 'rule',
        'projects': rows,
        'input_pool_size': len(default_ids),
        'first_50': target_ids,
        'cohort_projects_processed': len(set(selected) & set(target_ids)),
        'target_size': 50,
        'required_projects': 40,
        'qualified_projects': covered,
        'multiple_usage_projects': [r['project_id'] for r in rows
                                   if r['project_id'] in target_ids and r['distinct_usages'] >= 2],
        'target_met': len(target_ids) == 50 and len(set(selected) & set(target_ids)) == 50 and len(covered) >= 40,
    }
    write_json(f'{args.run_name}_summary.json', summary)
    atomic(OUT / f'{args.run_name}_log.jsonl', ''.join(json.dumps(e) + '\n' for e in events).encode())


if __name__ == '__main__':
    main()
