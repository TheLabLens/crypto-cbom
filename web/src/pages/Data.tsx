import { REPO } from '../nav'
import { CodeBlock } from '../components/CodeBlock'
import { Loading, PageHead, Section, useAsync } from '../components/ui'
import { useSectionParam } from './Project'
import { loadSummary } from '../data'
import { href } from '../router'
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
// Site data file and the d.file.<key> text that describes it.
const FILES: [string, string][] = [['summary.json', 'summary'], ['atlas.json', 'atlas'], ['libs.json', 'libs'], ['lib-versions.json', 'libVersions'],
  ['onchain.json', 'onchain'], ['methodology.json', 'methodology'], ['glossary.json', 'glossary'], ['project/<id>.json', 'project'], ['cyclonedx/<id>.cdx.json', 'cyclonedx']]

// MCP setup, as documented in README.md "MCP server".
const MCP_INSTALL = `pip install "git+https://github.com/TheLabLens/crypto-cbom"
cbom db download      # latest release database to ~/.cache/crypto-cbom/crypto_cbom.sqlite, SHA-256 checked
cbom mcp              # or: cbom mcp --db dist/crypto_cbom.sqlite after \`make build-db\``
// [client, config file, configuration]
const MCP_CLIENTS: [string, string | null, string][] = [
  ['Claude Desktop', 'claude_desktop_config.json', `{
  "mcpServers": {
    "crypto-cbom": {
      "command": "cbom",
      "args": ["mcp"]
    }
  }
}`],
  ['Claude Code', null, 'claude mcp add crypto-cbom -- cbom mcp'],
  ['Cursor', '.cursor/mcp.json', `{
  "mcpServers": {
    "crypto-cbom": {
      "command": "cbom",
      "args": ["mcp"]
    }
  }
}`],
]
const ASK: [number, string][] = [[1, 'get_project_report'], [2, 'get_library'], [3, 'get_primitive_risk'], [4, 'list_projects']]
const MCP_TOOLS = ['search', 'get_project_report', 'get_project_scores', 'get_primitive_risk', 'get_library', 'list_projects']

export default function DataPage() {
  const { data, error } = useAsync(loadSummary, [])
  const { t, lang } = useT()
  useSectionParam()
  if (!data) return <Loading error={error} />
  return (
    <div className="page">
      <PageHead kicker={t('nav.participate')} title={t('d.title')} lede={t('d.lede')}>
        <div className="head-actions">
          <a className="btn primary" href={`${REPO}/releases`}>{t('common.download')} <span className="arrow">→</span></a>
          <a className="btn" href={REPO}>{t('common.github')}</a>
          <a className="btn" href={href(lang, 'contribute')}>{t('page.contribute')} →</a>
        </div>
      </PageHead>
      <Section id="mcp" kicker={t('d.k.mcp')} title={t('d.mcp')} lede={t('d.mcp.d')}>
        <CodeBlock code={MCP_INSTALL} label="MCP" />
        <p className="muted small">{t('d.mcp.db')}</p>
        <div className="table-scroll">
          <table className="table mcp-tools">
            <thead><tr><th>{t('d.mcp.tool')}</th><th>{t('d.mcp.returns')}</th><th>{t('d.ask.col')}</th></tr></thead>
            <tbody>{MCP_TOOLS.map((k) => {
              const ask = ASK.find(([, tool]) => tool === k)
              return <tr key={k}><td className="mono">{k}</td><td className="muted small">{t(`d.mcp.${k}`)}</td><td className="small">{ask ? `“${t(`d.ask.${ask[0]}`)}”` : <span className="faint">—</span>}</td></tr>
            })}</tbody>
          </table>
        </div>
        <div className="mcp-clients">
          {MCP_CLIENTS.map(([name, file, code]) => (
            <div key={name} className="mcp-client">
              <div className="mcp-client-name"><h3 className="sub-h small">{name}</h3>{file && <span className="mono faint small">{file}</span>}</div>
              <CodeBlock code={code} label={name} />
            </div>
          ))}
        </div>
        <p className="faint small">{t('d.mcp.venv')}</p>
      </Section>
      <Section id="cli" title={t('d.cli')}><CodeBlock code={CLI} label={t('d.cli')} /></Section>
      <Section id="tables" title={t('d.tables')}>
        <table className="table"><tbody>{TABLES.map(([a, b]) => <tr key={a}><td className="mono">{a}</td><td className="muted mono small">{b}</td></tr>)}</tbody></table>
      </Section>
      <Section id="files" title={t('d.files')}>
        <table className="table files-table">
          <thead><tr><th>{t('d.file.col')}</th><th>{t('d.file.contents')}</th></tr></thead>
          <tbody>{FILES.map(([f, k]) => (
            <tr key={f}><td><a className="mono small" href={f.includes('<') ? undefined : `./data/${f}`}>{f}</a></td><td className="muted small">{t(`d.file.${k}`)}</td></tr>
          ))}</tbody>
        </table>
        <p className="faint small mono">{data.generated_at}</p>
      </Section>
    </div>
  )
}
