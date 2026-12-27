import { Tip } from '../../components/kit'
import { Panel } from '../../components/Panel'
import { Term } from '../../components/Term'
import { useT } from '../../i18n'
import { repoKinds, repoStats } from '../../lib/cex'
import { href } from '../../router'
import type { Model } from './model'
import { AlgoLinks, CodeQuote, Limit, ProjectCell, Quotes, RepoCell } from './shared'

/** A count with the primitive links it counts; "0" when there are none. */
function Counted({ m, algos, testid }: { m: Model; algos: string[]; testid: string }) {
  const { num } = useT()
  if (!algos.length) return <span className="num" data-testid={testid}>0</span>
  return <span className="cex-counted"><span className="num cell-strong" data-testid={testid}>{num(algos.length)}</span><AlgoLinks m={m} algos={algos} /></span>
}

export function Reserves({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const owner = (repo: string) => m.d.members.find(x => x.repos.some(r => r[0] === repo))?.id ?? ''
  const rows = m.d.reserves_repos.map(repo => ({
    repo, project: owner(repo), claims: m.d.claims.filter(c => c.role === 'reserves' && c.repo === repo),
    s: repoStats(m.d, repo, m.idx.algoById), k: repoKinds(m.d, repo),
  }))
  return <>
    <Panel title={t('cex.res.title')} count={`${num(rows.length)} · ${num(new Set(rows.map(r => r.project)).size)}`} flush testid="cex-reserves">
      <p className="muted small cex-pad">{t('cex.res.lede')} <Term id="proof-of-reserves" /> <Term id="trusted-setup" /></p>
      <div className="table-scroll"><table className="table bld-mini cex-wrap" style={{ minWidth: 980 }}>
        <thead><tr><th>{t('cex.col.exchange')}</th><th>{t('cex.col.repo')}</th><th>{t('cex.col.fromClaims')}</th>
          <th className="r">{t('cex.col.shor')}</th><th>{t('cex.col.trusted')}</th><th>{t('cex.col.unknown')}</th><th>{t('cex.col.kinds2')}</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.repo} data-testid="cex-res-row" data-repo={r.repo}>
          <td><ProjectCell m={m} id={r.project} /></td>
          <td><RepoCell m={m} id={r.repo} /></td>
          <td className="cex-context">{r.claims.length ? r.claims.map(c => <div key={c.id} className="cex-claim">
            <span>{c.context}</span><CodeQuote quote={c.quote} url={c.url} /></div>) : <span className="faint">{t('cex.res.noClaim')}</span>}</td>
          <td className="r num">{r.s.shor.length ? <Tip content={r.s.shor.join(', ')}><span tabIndex={0} className="cell-strong" data-testid="cex-res-shor">{num(r.s.shor.length)}</span></Tip>
            : <span data-testid="cex-res-shor">0</span>}</td>
          <td><Counted m={m} algos={r.s.trusted} testid="cex-res-trusted" /></td>
          <td><Counted m={m} algos={r.s.unknown} testid="cex-res-unknown" /></td>
          <td className="muted small">{t('cex.res.kinds', { dep: num(r.k.dep), code: num(r.k.code) })}</td>
        </tr>)}</tbody>
      </table></div>
      <Limit>{t('cex.res.note')}</Limit>
      <Limit>{t('cex.res.evidence')}</Limit>
    </Panel>
    <Panel flush><div className="cex-pad"><Quotes m={m} topic="reserves" />
      <p className="small"><a href={href(lang, 'ethereum', '', { tab: 'concerns', concern: 'proof-of-solvency' })}>{t('cex.res.concern')} →</a></p></div></Panel>
  </>
}
