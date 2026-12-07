import { REPO } from '../nav'
import { Loading, PageHead, Section, useAsync } from '../components/ui'
import { loadSummary } from '../data'
import { useT } from '../i18n'

const CLI = `python -m pip install .
make validate build-db
cbom fetch --bench                     # pinned source snapshots into $CBOM_CACHE
cbom scan code --bench --tiers t0,t2   # path rules, source matches, T3 confirmation
cbom scan onchain --bench              # EVM bytecode and Solana programs
cbom scan code --all --tiers t1        # Sourcegraph search for repos without snapshots
cbom scan reach --bench                # L4 crate / package reachability (Rust, Go)
cbom kb candidates && cbom kb promote  # long-tail library mapping with review
cbom export cyclonedx                  # CycloneDX 1.6 CBOM per project
cbom bench --confirmed-only            # score every evidence track
cbom export site                       # sharded JSON for this website`

const TABLES = [
  ['projects · repositories', 'project_id, repo_id'], ['crypto_libs · lib_algorithm_map', 'lib_id (PURL), algo_id'],
  ['repo_lib_deps', 'repo_id, package_purl, scope, is_vendored'], ['code_findings', 'repo_id, commit_sha, path, line, tier, rule_id'],
  ['onchain_targets · onchain_findings', 'target_id, chain, address, method'], ['project_algo_claims', 'project_id, algo_id, evidence_url'],
  ['bench_labels', 'project_id, algo_id, present, status'],
]
const FILES = ['summary.json', 'atlas.json', 'libs.json', 'onchain.json', 'methodology.json', 'project/<id>.json', 'cyclonedx/<id>.cdx.json']

export default function DataPage() {
  const { data, error } = useAsync(loadSummary, [])
  const { t } = useT()
  if (!data) return <Loading error={error} />
  return (
    <div className="page">
      <PageHead kicker={t('nav.data')} title={t('d.title')} lede={t('d.lede')}>
        <div className="head-actions">
          <a className="btn primary" href={`${REPO}/releases`}>{t('common.download')} <span className="arrow">→</span></a>
          <a className="btn" href={REPO}>{t('common.github')}</a>
        </div>
      </PageHead>
      <Section title={t('d.cli')}><pre className="code-block"><code>{CLI}</code></pre></Section>
      <Section title={t('d.tables')}>
        <table className="table"><tbody>{TABLES.map(([a, b]) => <tr key={a}><td className="mono">{a}</td><td className="muted mono small">{b}</td></tr>)}</tbody></table>
      </Section>
      <Section title={t('d.files')}>
        <ul className="tag-cloud">{FILES.map((f) => <li key={f}><a className="mono" href={f.includes('<') ? undefined : `./data/${f}`}>{f}</a></li>)}</ul>
        <p className="faint small mono">{data.generated_at}</p>
      </Section>
    </div>
  )
}
