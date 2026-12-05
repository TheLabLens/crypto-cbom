"""Independently re-fetch staged evidence URLs and check the schema and exact quotes."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from threading import BoundedSemaphore

from jsonschema import FormatChecker, Draft202012Validator
import yaml

if __package__:
    from .crawl_claims import ROOT, OUT, claims_filename, write_json
    from .claim_sources import Fetcher, document_text, digest
else:
    from crawl_claims import ROOT, OUT, claims_filename, write_json
    from claim_sources import Fetcher, document_text, digest


def verify(run_name):
    report = json.loads((OUT / f'{run_name}_summary.json').read_text())
    directory = OUT if run_name == 'canonical' else OUT / run_name
    schema = json.loads((ROOT / 'schema/project.schema.json').read_text())['properties']['claims']['items']
    validate = Draft202012Validator(schema, format_checker=FormatChecker()).validate
    catalog = {r['algo_id'] for r in yaml.safe_load((ROOT / 'data/algorithms.yaml').read_text())}
    sources, ids = {}, set()
    for row in report['projects']:
        pid = row['project_id']
        project = yaml.safe_load((directory / claims_filename(pid)).read_text())
        if project['project_id'] != pid or len(project['claims']) != row['claims']:
            raise ValueError(f'run and output disagree for {pid}')
        for claim in project['claims']:
            validate({k: v for k, v in claim.items() if k in schema['properties']})
            cid = claim['claim_id']
            if cid in ids or claim['project_id'] != pid or claim['algo_id'] not in catalog:
                raise ValueError(f'invalid claim identity: {cid}')
            ids.add(cid)
            for evidence in [claim, *claim.get('supporting_evidence', [])]:
                url, quote = evidence['evidence_url'], evidence['verbatim_quote']
                snapshot = OUT / project['evidence_snapshots'][url]
                if not quote or quote not in snapshot.read_text():
                    raise ValueError(f'missing cached evidence: {cid}')
                sources.setdefault(url, []).append((cid, quote))

    fetch = Fetcher(OUT / 'raw_cache', True, 12, BoundedSemaphore(4))

    def check(item):
        url, entries = item
        doc = fetch.get(url, 'live_verification')
        text = document_text(doc) if doc else ''
        result = dict(url=url, final_url=doc['url'] if doc else None,
                      quotes=[dict(claim_id=cid, quote_sha256=digest(q), exact_match=q in text)
                              for cid, q in entries])
        if not doc:
            result['error'] = fetch.failed[url]
        return result

    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(check, sources.items()))
    checks = [q for doc in results for q in doc['quotes']]
    summary = dict(checked_utc=datetime.now(timezone.utc).isoformat(), projects=len(report['projects']),
                   claims=len(ids), documents=len(results), quotes=len(checks),
                   mismatches=sum(not q['exact_match'] for q in checks), results=results)
    write_json(f'{run_name}_live_verification.json', summary)
    print(json.dumps({k: v for k, v in summary.items() if k != 'results'}))
    return bool(summary['mismatches'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run-name', choices=['canonical', 'trial', 'preview'], default='trial')
    raise SystemExit(verify(parser.parse_args().run_name))
