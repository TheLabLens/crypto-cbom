import { Panel } from '../../components/Panel'
import { Term } from '../../components/Term'
import { QuantumChip } from '../../components/ui'
import { useT } from '../../i18n'
import { repoStats } from '../../lib/cex'
import { href } from '../../router'
import { repoName, type Model } from './model'
import { AlgoLinks, CodeQuote, LibLink, ProjectCell, Quotes, RepoCell } from './shared'

import { KIND_COLOR } from '../builders/model'

// Use kinds in deps.json order, with the builders section's colours.
const KINDS = (['direct', 'bundled', 'transitive', 'unknown'] as const).map((k, i) => [k, KIND_COLOR[i]] as const)

export function Threshold({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const claims = m.d.claims.filter(c => c.role === 'threshold')
  const order = new Map(m.d.members.map((x, i) => [x.id, i]))
  claims.sort((a, b) => (order.get(a.project)! - order.get(b.project)!) || a.id.localeCompare(b.id))
  const q = (id: string) => m.idx.algoById.get(id)?.quantum ?? 'unknown'
  // Per-repository lines: key-management repositories that carry a threshold claim and were scanned.
  const claimRepos = new Set(claims.map(c => c.repo))
  const keyRepos = m.d.members.flatMap(x => x.repos.filter(r => r[1] === 'key_management' && claimRepos.has(r[0]) && (m.d.repos[r[0]] ?? []).length)
    .map(r => [x.id, r[0]] as const))
  const kryptology = m.d.threshold_libs.find(r => r[0] === 'pkg:golang/github.com/coinbase/kryptology')
  return <>
    <Panel title={t('cex.th.claims')} count={`${num(claims.length)} · ${num(new Set(claims.map(c => c.project)).size)}`} flush testid="cex-threshold">
      <p className="muted small cex-pad">{t('cex.th.lede')} <Term id="threshold-signature" /></p>
      <div className="table-scroll"><table className="table bld-mini cex-wrap" style={{ minWidth: 900 }}>
        <thead><tr><th>{t('cex.col.custodian')}</th><th>{t('cex.col.repo')}</th><th>{t('cex.col.protocol')}</th><th>{t('cex.col.output')}</th><th>{t('cex.col.evidence')}</th></tr></thead>
        <tbody>{claims.map(c => <tr key={c.id}>
          <td><ProjectCell m={m} id={c.project} /></td>
          <td><RepoCell m={m} id={c.repo} /></td>
          <td className="cex-context">{c.protocol?.[lang] ?? c.context}</td>
          <td><span className="cex-algo"><AlgoLinks m={m} algos={[c.algo]} /> <QuantumChip q={q(c.algo)} /></span></td>
          <td><CodeQuote quote={c.quote} url={c.url} /></td>
        </tr>)}</tbody>
      </table></div>
      <ul className="cex-lines" data-testid="cex-threshold-repos">
        {keyRepos.map(([p, repo]) => {
          const s = repoStats(m.d, repo, m.idx.algoById)
          return <li key={repo}><ProjectCell m={m} id={p} /> <span className="mono">{repoName(repo)}</span>
            <span>{t('cex.th.repoLine', { n: num(s.algos.length), shor: num(s.shor.length) })}</span>
            <AlgoLinks m={m} algos={s.shor} n={6} /></li>
        })}
      </ul>
      <p className="muted small cex-pad">{t('cex.th.output')}</p>
    </Panel>
    <Panel title={t('cex.th.libs')} count={num(m.d.threshold_libs.length)} flush testid="cex-threshold-libs">
      <p className="muted small cex-pad">{t('cex.th.libsLede')}</p>
      <div className="table-scroll"><table className="table bld-mini" style={{ minWidth: 760 }}>
        <thead><tr><th>{t('kind.library')}</th><th className="r">{t('cex.col.users')}</th><th>{t('cex.col.kinds')}</th>
          <th className="r">{t('bld.col.alone')}</th><th>{t('cex.col.upstream')}</th></tr></thead>
        <tbody>{m.d.threshold_libs.map(([lib, users, kinds, alone, repo, active]) => <tr key={lib} data-testid="cex-tlib">
          <td><LibLink m={m} id={lib} /></td>
          <td className="r num">{num(users)}</td>
          <td><div className="cex-kinds"><span className="cex-stack" role="img" aria-label={KINDS.map(([k], i) => `${t(`bld.kind.${k}`)} ${kinds[i]}`).join(', ')}>
            {KINDS.map(([k, color], i) => kinds[i] > 0 && <i key={k} style={{ flex: kinds[i], background: color }} />)}</span>
            <span className="muted small">{KINDS.map(([k], i) => kinds[i] ? `${t(`bld.kind.${k}`)} ${num(kinds[i])}` : '').filter(Boolean).join(' · ')}</span></div></td>
          <td className="r num">{num(alone)}</td>
          <td>{repo ? <span className="cex-repo"><span className="mono">{repoName(repo)}</span>
            <span className={`chip${active ? '' : ' cex-off'}`}>{t(active ? 'cex.active' : 'cex.inactive')}</span></span> : <span className="faint">—</span>}</td>
        </tr>)}</tbody>
      </table></div>
      {kryptology && <p className="cex-pad cex-note" data-testid="cex-kryptology">{t('cex.th.kryptology', {
        n: num(kryptology[1]), direct: num(kryptology[2][0]), unknown: num(kryptology[2][3]) })}{' '}
        <a href={href(lang, 'builders', '', { tab: 'impact', lib: kryptology[0] })}>{t('cex.th.impact')} →</a></p>}
      <p className="muted small cex-pad" data-testid="cex-catalog-note">{t('cex.th.catalog', { n: num(m.d.counts.threshold_catalog) })}{' '}
        <a href={href(lang, 'primitive', 'gg20')}>GG20</a> · <a href={href(lang, 'primitive', 'frost')}>FROST</a></p>
    </Panel>
    <Panel flush><div className="cex-pad"><Quotes m={m} topic="threshold" />
      <p className="small"><a href={href(lang, 'ethereum', '', { tab: 'concerns', concern: 'mpc-recovery' })}>{t('cex.th.concern')} →</a></p></div></Panel>
  </>
}
