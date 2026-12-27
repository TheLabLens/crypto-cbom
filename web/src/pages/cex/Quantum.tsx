import { Panel } from '../../components/Panel'
import { GradeBadge } from '../../components/report'
import { Term } from '../../components/Term'
import { ShareBar } from '../../components/viz'
import { useT } from '../../i18n'
import { QSTATES } from '../../lib/quantumOption'
import { href } from '../../router'
import type { Model } from './model'
import { AlgoLinks, Limit, ProjectCell, Quotes, RepoCell } from './shared'

const Q_COLOR = { exposed_nopq: 'var(--q-shor)', exposed_pq: 'var(--q-grover)', clear: 'var(--q-safe)' } as const

export function Quantum({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const split = Object.fromEntries(QSTATES.map(k => [k, m.rows.filter(r => r.state === k).length])) as Record<(typeof QSTATES)[number], number>
  const c = m.d.counts
  return <>
    <Panel title={t('cex.q.title')} flush testid="cex-quantum">
      <div className="cex-pad">
        <p data-testid="cex-q-sentence">{t('cex.q.lede', { exposed: num(c.exposed), members: num(c.members), pq: num(c.with_pq), same: num(c.same_function) })}</p>
        <ShareBar testid="cex-q-share" segments={QSTATES.map(k => ({ key: k, label: t(`qs.${k}`), short: t(`qs.${k}.short`), title: t(`qs.${k}`), value: split[k], color: Q_COLOR[k] }))} />
      </div>
      <div className="table-scroll"><table className="table bld-mini" style={{ minWidth: 640 }} data-testid="cex-q-members">
        <thead><tr><th>{t('tbl.name')}</th><th className="r">{t('cex.col.shorN')}</th><th>{t('cex.col.pq')}</th>
          <th>{t('q.col.ready')}</th><th className="r">Q</th></tr></thead>
        <tbody>{m.rows.map(r => <tr key={r.m.id}>
          <td><ProjectCell m={m} id={r.m.id} /></td>
          <td className="r num">{num(r.m.shor)}</td>
          <td><AlgoLinks m={m} algos={r.pqAll} /></td>
          <td>{r.score?.ready ? <span className="chip dot" style={{ ['--c' as string]: 'var(--q-grover)' }}>✓</span> : <span className="faint">—</span>}</td>
          <td className="r num">{r.score && r.score.status !== 'unscored' ? num(r.score.q) : '—'}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="muted small cex-pad">{t('cex.q.membersNote')} <a href={href(lang, 'quantum', '', { state: 'exposed_pq' })}>{t('page.quantum')} →</a></p>
    </Panel>
    <Panel title={t('cex.q.chains')} count={num(m.d.pq_chains.length)} flush testid="cex-pq-chains">
      <p className="cex-pad" data-testid="cex-pq-sentence">{t('cex.q.chainsLede', { chains: num(c.pq_sig_chains), stacks: num(c.pq_sig_stacks) })} <Term id="pqc" /></p>
      {m.d.pq_chains.length > 0 && <div className="table-scroll"><table className="table bld-mini" style={{ minWidth: 560 }}>
        <thead><tr><th>{t('cex.col.chain')}</th><th>{t('cex.col.pqSig')}</th><th>{t('tbl.grade')}</th></tr></thead>
        <tbody>{m.d.pq_chains.map(([p, algos]) => {
          const s = m.idx.scores.get(p)
          return <tr key={p} data-testid="cex-pq-chain">
            <td><ProjectCell m={m} id={p} /></td>
            <td><AlgoLinks m={m} algos={algos} /></td>
            <td><GradeBadge grade={s && s.status !== 'unscored' ? s.grade : null} scope={s?.scope} size="sm" /></td>
          </tr>
        })}</tbody>
      </table></div>}
      <Limit>{t('cex.q.chainsNote')}</Limit>
    </Panel>
    <Panel title={t('cex.q.blind')} flush testid="cex-blind">
      <ul className="cex-lines">{m.d.blind_spots.map(b => <li key={b.id} data-testid="cex-blind-spot">
        <RepoCell m={m} id={b.repo} /><span>{b.text[lang]}</span></li>)}</ul>
    </Panel>
    <Panel flush><div className="cex-pad"><Quotes m={m} topic="quantum" />
      <p className="small"><a href={href(lang, 'ethereum', '', { tab: 'concerns', concern: 'pq-account-signatures' })}>{t('cex.q.concern')} →</a>
        {' · '}<a href={href(lang, 'method')}>{t('page.method')} →</a></p></div></Panel>
  </>
}
